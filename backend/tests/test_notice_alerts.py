import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app
from app.routers import notice_alerts as routes
from app.services import notice_alerts
from app.services.notice_alerts import matched_keywords, notification_for, preview, run
from app.services.notices import Notice
from app.services.webpush import FAILED, GONE, SENT


def notice(i, title):
    return Notice(id=i, number=i, title=title, date="2026-11-25", pinned=False, views=1, url=f"https://x/view?no={i}")


class FakeBoard:
    def __init__(self, notices):
        self.notices = notices

    def latest(self):
        return list(self.notices)


class FakeStore:
    def __init__(self, subs, last=None):
        self.subs = subs
        self.state = {} if last is None else {"last_notice_id": last}
        self.deleted, self.marked = [], []

    def get_state(self):
        return dict(self.state)

    def save_state(self, last_id, result):
        self.state = {"last_notice_id": last_id, "last_result": result}

    def subscriptions(self):
        return list(self.subs)

    def keywords_of(self, endpoint):
        return next((s["keywords"] for s in self.subs if s["endpoint"] == endpoint), None)

    def count(self):
        return len(self.subs)

    def delete(self, endpoints):
        self.deleted += endpoints

    def mark_sent(self, endpoints):
        self.marked += endpoints


def sub(name, keywords):
    return {"endpoint": f"https://push/{name}", "p256dh": "p", "auth": "a", "keywords": keywords}


class Sender:
    def __init__(self, results=None):
        self.calls = []
        self.results = results or {}

    def __call__(self, s, n):
        self.calls.append((s["endpoint"], n))
        return self.results.get(s["endpoint"], SENT)


def test_matching_ignores_case_and_spaces():
    assert matched_keywords("2026학년도 2학기 12차 충원 합격자발표", ["합격자 발표", "충원", "기말"]) == ["합격자 발표", "충원"]
    assert matched_keywords("Room Inspection Notice", ["inspection"]) == ["inspection"]
    assert matched_keywords("공지", ["", "  "]) == []


def test_notification_shape():
    n = notification_for(notice(7, "12차 충원 여석"), ["충원"])
    assert n == {"title": "새 공지 · 충원", "body": "12차 충원 여석", "url": "https://x/view?no=7", "tag": "notice-7"}
    assert notification_for(notice(7, "t"), ["a"], preview=True)["title"].startswith("[미리 보기]")


def test_first_run_only_records():
    store = FakeStore([sub("a", ["충원"])])
    send = Sender()
    r = run(store, FakeBoard([notice(10, "충원 안내"), notice(9, "충원 여석")]), send)
    assert r["initialized"] and send.calls == [] and store.state["last_notice_id"] == 10


def test_sends_only_new_matching_notices():
    store = FakeStore([sub("a", ["충원"]), sub("b", ["기말고사"]), sub("c", ["입사"])], last=10)
    send = Sender()
    board = FakeBoard([notice(12, "13차 충원 안내"), notice(11, "기말고사 야간 출입"), notice(10, "충원 예전 글"), notice(3, "고정 공지 충원")])
    r = run(store, board, send)
    assert r["new"] == 2 and r["devices"] == 2 and r["sent"] == 2
    assert sorted(e for e, _ in send.calls) == ["https://push/a", "https://push/b"]
    assert store.state["last_notice_id"] == 12
    # 다시 실행하면 같은 공지로 또 보내지 않는다
    send2 = Sender()
    assert run(store, board, send2)["new"] == 0 and send2.calls == []


def test_max_three_per_device_newest_first():
    store = FakeStore([sub("a", ["충원"])], last=0)
    send = Sender()
    run(store, FakeBoard([notice(i, f"{i}차 충원") for i in range(1, 6)]), send)
    assert [n["tag"] for _, n in send.calls] == ["notice-3", "notice-4", "notice-5"]


def test_gone_devices_are_removed():
    store = FakeStore([sub("a", ["충원"]), sub("b", ["충원"])], last=0)
    send = Sender({"https://push/a": GONE, "https://push/b": FAILED})
    r = run(store, FakeBoard([notice(1, "충원")]), send)
    assert store.deleted == ["https://push/a"] and r["removed"] == 1 and r["failed"] == 1 and store.marked == []


def test_preview_sends_latest_match():
    store = FakeStore([sub("a", ["여석"])])
    send = Sender()
    r = preview(store, FakeBoard([notice(5, "11차 여석"), notice(8, "12차 충원 여석"), notice(9, "기말")]), send, sub("a", []))
    assert r["matched"]["id"] == 8 and r["status"] == SENT
    assert send.calls[0][1]["title"] == "[미리 보기] 새 공지 · 여석"
    none = preview(FakeStore([]), FakeBoard([]), Sender(), sub("x", []))
    assert none["matched"] is None and none["keywords"] == []


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_cron_route_requires_secret(client, monkeypatch):
    monkeypatch.setenv("NOTICE_JOB_SECRET", "s3cret")
    get_settings.cache_clear()
    ran = []
    monkeypatch.setattr(routes, "_run_job", lambda: ran.append(1) or {})
    try:
        assert client.post("/api/v1/notice-alerts/run").status_code == 403
        assert client.post("/api/v1/notice-alerts/run", headers={"x-job-secret": "nope"}).status_code == 403
        ok = client.post("/api/v1/notice-alerts/run", headers={"x-job-secret": "s3cret"})
        assert ok.status_code == 202 and ran == [1]
    finally:
        get_settings.cache_clear()


def test_admin_routes_need_admin(client, monkeypatch):
    assert client.get("/api/v1/admin/notice-alerts/status").status_code in (401, 503)
    store = FakeStore([sub("a", ["충원"])], last=4)
    monkeypatch.setattr(routes, "get_store", lambda: store)
    app.dependency_overrides[routes.require_admin] = lambda: "admin-id"
    sent = []
    monkeypatch.setattr(routes, "send_push", lambda s, n: sent.append((s, n)) or SENT)
    try:
        st = client.get("/api/v1/admin/notice-alerts/status").json()
        assert st["subscriptions"] == 1 and st["state"]["last_notice_id"] == 4
        body = {"subscription": {"endpoint": "https://push/me", "p256dh": "p", "auth": "a"}}
        assert client.post("/api/v1/admin/notice-alerts/test", json=body).json() == {"status": SENT}
        assert sent[0][1]["tag"] == "notice-test"
        bad = {"subscription": {"endpoint": "http://insecure", "p256dh": "p", "auth": "a"}}
        assert client.post("/api/v1/admin/notice-alerts/test", json=bad).status_code == 422
    finally:
        app.dependency_overrides.clear()


def test_run_lock_skips_overlap(monkeypatch):
    notice_alerts._run_lock.acquire()
    try:
        assert "skipped" in run(FakeStore([]), FakeBoard([notice(1, "a")]), Sender())
    finally:
        notice_alerts._run_lock.release()
