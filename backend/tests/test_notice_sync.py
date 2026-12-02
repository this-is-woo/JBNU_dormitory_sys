from datetime import datetime, timedelta, timezone

from app.services import notice_sync
from app.services.notices import NoticeBoard
from tests.test_notices import page_html


class Site:
    """가짜 생활관 게시판: pages = {쪽: [(글 번호, 제목, 고정)]}"""

    def __init__(self, pages):
        self.pages = pages
        self.calls = []

    def __call__(self, page):
        self.calls.append(page)
        total = len(self.pages)
        shown = min(page, total)
        rows = [{"number": no, "no": no, "title": t, "date": "2026.11.25", "pinned": p} for no, t, p in self.pages[shown]]
        return page_html(shown, total, rows)


def regular(start, count):
    return [(start - i, f"공지 {start - i}", False) for i in range(count)]


class MemStore:
    def __init__(self):
        self.rows = {}
        self.state = {}

    def get_state(self):
        return dict(self.state)

    def save_state(self, synced_at, full, result):
        self.state.update({"synced_at": synced_at, "last_result": result})
        if full:
            self.state["full_synced_at"] = synced_at

    def count(self):
        return len(self.rows)

    def known_ids(self, ids):
        return {i for i in ids if i in self.rows}

    def upsert(self, rows):
        for r in rows:
            self.rows[r["id"]] = dict(r)

    def unpin_except(self, pinned_ids):
        for r in self.rows.values():
            if r["pinned"] and r["id"] not in pinned_ids:
                r["pinned"] = False

    def delete_unseen_since(self, seen_at):
        gone = [i for i, r in self.rows.items() if r["seen_at"] < seen_at]
        for i in gone:
            del self.rows[i]
        return len(gone)


T0 = datetime(2026, 12, 2, 3, 7, tzinfo=timezone.utc)


def test_first_run_fills_everything():
    site = Site({1: [(900, "고정 안내", True)] + regular(500, 19), 2: regular(481, 20), 3: regular(461, 5)})
    store = MemStore()
    r = notice_sync.sync(store, NoticeBoard(fetch=site), now=T0)
    assert r == {"mode": "full", "saved": 45, "removed": 0}
    assert store.rows[900]["pinned"] and store.rows[500]["posted_on"] == "2026-11-25"
    assert store.state["full_synced_at"] == T0.isoformat()


def test_hourly_reads_only_first_page_and_unpins():
    site = Site({1: [(900, "고정 안내", True)] + regular(500, 19), 2: regular(481, 20)})
    store = MemStore()
    notice_sync.sync(store, NoticeBoard(fetch=site), now=T0)
    # 1시간 뒤: 새 글 2개, 고정이 풀림
    site.pages[1] = regular(502, 20)
    site.calls.clear()
    r = notice_sync.sync(store, NoticeBoard(fetch=site), now=T0 + timedelta(hours=1))
    assert r == {"mode": "new", "new": 2, "pages": 1}
    assert site.calls == [1]
    assert 502 in store.rows and not store.rows[900]["pinned"]


def test_many_new_posts_read_next_pages():
    site = Site({1: regular(100, 20), 2: regular(80, 20), 3: regular(60, 20)})
    store = MemStore()
    notice_sync.sync(store, NoticeBoard(fetch=site), now=T0)
    # 새 글 25개: 1쪽 전부 + 2쪽 5개가 새 글
    site.pages = {1: regular(125, 20), 2: regular(105, 20), 3: regular(85, 20), 4: regular(65, 20)}
    site.calls.clear()
    r = notice_sync.sync(store, NoticeBoard(fetch=site), now=T0 + timedelta(hours=1))
    assert r["new"] == 25 and r["pages"] == 2 and site.calls == [1, 2]
    assert all(i in store.rows for i in range(101, 126))


def test_daily_full_sync_removes_deleted_posts():
    site = Site({1: regular(100, 20), 2: regular(80, 5)})
    store = MemStore()
    notice_sync.sync(store, NoticeBoard(fetch=site), now=T0)
    site.pages[2] = regular(80, 3)  # 원문에서 2개 지워짐
    r = notice_sync.sync(store, NoticeBoard(fetch=site), now=T0 + timedelta(hours=24))
    assert r == {"mode": "full", "saved": 23, "removed": 2}
    assert 76 not in store.rows


def test_errors_are_reported_not_raised():
    def down(page):
        raise RuntimeError("down")

    r = notice_sync.sync(MemStore(), NoticeBoard(fetch=down), now=T0)
    assert "error" in r


def pinned(start, count):
    return [(start - i, f"고정 {start - i}", True) for i in range(count)]


def test_first_page_full_of_pinned_reads_second_page():
    # 2026-12 의 실제 모양: 고정 24개 → 1쪽 20개 모두 고정, 2쪽 앞 4개 고정 + 일반 글
    site = Site({1: pinned(900, 20), 2: pinned(880, 4) + regular(500, 16), 3: regular(484, 20)})
    store = MemStore()
    notice_sync.sync(store, NoticeBoard(fetch=site), now=T0)
    # 새 일반 글 1개는 2쪽에 나온다 · 고정 하나(881)가 풀림
    site.pages[2] = pinned(880, 3) + [(501, "새 일반 글", False)] + regular(500, 16)
    site.calls.clear()
    r = notice_sync.sync(store, NoticeBoard(fetch=site), now=T0 + timedelta(hours=1))
    assert r == {"mode": "new", "new": 1, "pages": 2}
    assert site.calls == [1, 2]
    assert 501 in store.rows and not store.rows[877]["pinned"] and store.rows[878]["pinned"]


def test_latest_reads_until_regular_posts():
    site = Site({1: pinned(900, 20), 2: pinned(880, 4) + regular(500, 16), 3: regular(484, 20)})
    ids = [n.id for n in NoticeBoard(fetch=site).latest()]
    assert site.calls == [1, 2] and 500 in ids and 484 not in ids
    site = Site({1: pinned(900, 3) + regular(500, 17), 2: regular(483, 20)})
    NoticeBoard(fetch=site).latest()
    assert site.calls == [1]
