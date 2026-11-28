"""공지 키워드 알림 (supabase/migrations/20261101000000_notice_alerts.sql)

1시간마다(Supabase pg_cron → /api/v1/notice-alerts/run) 생활관 공지 1쪽을 새로 읽어,
마지막으로 확인한 공지 번호보다 새 글만 골라, 제목에 키워드가 들어간 기기로 알림을 보낸다.

  · 처음 실행할 때는 지금까지의 공지를 "이미 본 것"으로 기록만 한다 (설정하자마자 옛 공지로 알림이 쏟아지지 않게)
  · 키워드 비교는 대소문자 · 띄어쓰기를 무시한다 ("합격자 발표" ↔ "합격자발표")
  · 한 번 실행에 한 기기로 최대 3개 (새 공지가 많아도 알림이 쏟아지지 않게)
  · 더 이상 받지 않는 기기(404 · 410)는 목록에서 지운다
"""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timezone

from app.services.notices import Notice, NoticeBoard
from app.services.webpush import GONE, SENT

logger = logging.getLogger(__name__)

MAX_PER_DEVICE = 3
_run_lock = threading.Lock()


def _norm(text: str) -> str:
    return "".join(str(text).lower().split())


def matched_keywords(title: str, keywords: list[str]) -> list[str]:
    """제목에 들어 있는 키워드 (등록한 순서대로)"""
    t = _norm(title)
    return [k for k in keywords if _norm(k) and _norm(k) in t]


def notification_for(notice: Notice, keywords: list[str], preview: bool = False) -> dict:
    """서비스 워커가 띄울 알림 (public/sw.js: { title, body, url, tag })"""
    prefix = "[미리 보기] " if preview else ""
    return {
        "title": f"{prefix}새 공지 · {', '.join(keywords)}",
        "body": notice.title,
        "url": notice.url,
        "tag": f"notice-{notice.id}",
    }


class SupabaseStore:
    """notice_subscriptions · notice_alert_state 읽기 · 쓰기 (서버 전용 secret 키, RLS 를 거치지 않는다)"""

    def __init__(self, client) -> None:
        self.c = client

    def get_state(self) -> dict:
        res = self.c.table("notice_alert_state").select("last_notice_id, last_run_at, last_result").eq("id", True).execute()
        return res.data[0] if res.data else {}

    def save_state(self, last_notice_id: int | None, result: dict) -> None:
        self.c.table("notice_alert_state").upsert(
            {
                "id": True,
                "last_notice_id": last_notice_id,
                "last_run_at": datetime.now(timezone.utc).isoformat(),
                "last_result": result,
            }
        ).execute()

    def subscriptions(self) -> list[dict]:
        res = self.c.table("notice_subscriptions").select("endpoint, p256dh, auth, keywords").execute()
        return res.data or []

    def keywords_of(self, endpoint: str) -> list[str] | None:
        res = self.c.table("notice_subscriptions").select("keywords").eq("endpoint", endpoint).execute()
        return res.data[0]["keywords"] if res.data else None

    def count(self) -> int:
        res = self.c.table("notice_subscriptions").select("endpoint", count="exact").limit(1).execute()
        return res.count or 0

    def delete(self, endpoints: list[str]) -> None:
        if endpoints:
            self.c.table("notice_subscriptions").delete().in_("endpoint", endpoints).execute()

    def mark_sent(self, endpoints: list[str]) -> None:
        if endpoints:
            self.c.table("notice_subscriptions").update({"last_sent_at": datetime.now(timezone.utc).isoformat()}).in_(
                "endpoint", endpoints
            ).execute()


def run(store, board: NoticeBoard, send) -> dict:
    """한 번 확인하고 보낸다 → 결과 (관리자 페이지에 그대로 보여 준다)"""
    if not _run_lock.acquire(blocking=False):
        return {"skipped": "이미 확인하는 중이에요"}
    try:
        notices = board.latest()
        if not notices:
            return {"error": "공지를 하나도 읽지 못했어요"}
        newest = max(n.id for n in notices)
        state = store.get_state()
        last = state.get("last_notice_id")
        if last is None:
            result = {"initialized": True, "new": 0, "sent": 0, "removed": 0, "lastNoticeId": newest}
            store.save_state(newest, result)
            return result

        fresh = sorted((n for n in notices if n.id > last), key=lambda n: n.id)
        result = {"new": len(fresh), "devices": 0, "sent": 0, "failed": 0, "removed": 0, "lastNoticeId": max(newest, last)}
        if fresh:
            sent_to, gone = [], []
            for sub in store.subscriptions():
                hits = [(n, kw) for n in fresh if (kw := matched_keywords(n.title, sub.get("keywords") or []))]
                if not hits:
                    continue
                result["devices"] += 1
                for notice, kw in hits[-MAX_PER_DEVICE:]:  # 가장 새 것부터 최대 3개
                    status = send(sub, notification_for(notice, kw))
                    if status == SENT:
                        result["sent"] += 1
                        sent_to.append(sub["endpoint"])
                    elif status == GONE:
                        gone.append(sub["endpoint"])
                        break
                    else:
                        result["failed"] += 1
            store.delete(list(dict.fromkeys(gone)))
            store.mark_sent(list(dict.fromkeys(e for e in sent_to if e not in gone)))
            result["removed"] = len(set(gone))
            result["titles"] = [n.title for n in fresh][:5]
        store.save_state(result["lastNoticeId"], result)
        logger.info("공지 키워드 알림: %s", result)
        return result
    finally:
        _run_lock.release()


def preview(store, board: NoticeBoard, send, subscription: dict) -> dict:
    """관리자: 이 기기의 키워드로 최근 공지(1쪽) 중 가장 새 글 하나를 [미리 보기]로 보낸다"""
    keywords = store.keywords_of(subscription["endpoint"])
    if not keywords:
        return {"keywords": [], "matched": None, "status": None}
    notices = sorted(board.latest(), key=lambda n: n.id, reverse=True)
    for n in notices:
        kw = matched_keywords(n.title, keywords)
        if kw:
            status = send(subscription, notification_for(n, kw, preview=True))
            return {"keywords": keywords, "matched": n.as_dict(), "status": status}
    return {"keywords": keywords, "matched": None, "status": None}
