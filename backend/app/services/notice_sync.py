"""공지사항 목록을 Supabase 표(notices)에 채운다 (supabase/migrations/20261202000000_notices_table.sql)

화면(공지 탭 · 검색)은 이 표를 브라우저에서 바로 읽는다. 그래서 생활관 홈페이지를 그때그때 읽느라 기다리지 않는다.
1시간마다(pg_cron → /api/v1/notice-alerts/run) 부른다.

  · 하루 한 번(또는 표가 비어 있으면): 모든 쪽(약 65쪽)을 읽어 전체를 채우고, 원문에서 사라진 글은 지운다
  · 그 밖에는: 1쪽만 새로 읽어 새 글 · 고정 공지 바뀜을 반영한다.
      1쪽의 일반 글이 모두 처음 보는 글이면(새 글이 20개 넘게 올라옴) 다음 쪽도 읽는다 (최대 5쪽)
"""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timedelta, timezone

from app.services.notices import Notice, NoticeBoard

logger = logging.getLogger(__name__)

FULL_SYNC_EVERY = timedelta(hours=24)
MAX_NEW_PAGES = 5
CHUNK = 500
_lock = threading.Lock()


def _row(n: Notice, seen_at: str) -> dict:
    return {"id": n.id, "title": n.title, "posted_on": n.date, "pinned": n.pinned, "seen_at": seen_at}


class SupabaseSyncStore:
    """notices · notice_sync_state 쓰기 (서버 전용 secret 키)"""

    def __init__(self, client) -> None:
        self.c = client

    def get_state(self) -> dict:
        res = self.c.table("notice_sync_state").select("synced_at, full_synced_at, last_result").eq("id", True).execute()
        return res.data[0] if res.data else {}

    def save_state(self, synced_at: str, full: bool, result: dict) -> None:
        row = {"id": True, "synced_at": synced_at, "last_result": result}
        if full:
            row["full_synced_at"] = synced_at
        self.c.table("notice_sync_state").upsert(row).execute()

    def count(self) -> int:
        res = self.c.table("notices").select("id", count="exact").limit(1).execute()
        return res.count or 0

    def known_ids(self, ids: list[int]) -> set[int]:
        if not ids:
            return set()
        res = self.c.table("notices").select("id").in_("id", ids).execute()
        return {r["id"] for r in res.data or []}

    def upsert(self, rows: list[dict]) -> None:
        for i in range(0, len(rows), CHUNK):
            self.c.table("notices").upsert(rows[i : i + CHUNK]).execute()

    def unpin_except(self, pinned_ids: list[int]) -> None:
        q = self.c.table("notices").update({"pinned": False}).eq("pinned", True)
        if pinned_ids:
            q = q.not_.in_("id", pinned_ids)
        q.execute()

    def delete_unseen_since(self, seen_at: str) -> int:
        res = self.c.table("notices").delete().lt("seen_at", seen_at).execute()
        return len(res.data or [])


def _parse(ts: str | None) -> datetime | None:
    if not ts:
        return None
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00"))
    except ValueError:
        return None


def sync(store, board: NoticeBoard, now: datetime | None = None) -> dict:
    """한 번 채운다 → 결과 (관리자 페이지에 보여 준다). 실패해도 예외를 내지 않는다"""
    if not _lock.acquire(blocking=False):
        return {"skipped": "이미 채우는 중이에요"}
    try:
        now = now or datetime.now(timezone.utc)
        stamp = now.isoformat()
        state = store.get_state()
        full_at = _parse(state.get("full_synced_at"))
        full = full_at is None or now - full_at >= FULL_SYNC_EVERY or store.count() == 0

        if full:
            notices = board.fetch_all()
            if not notices:
                return {"error": "공지를 하나도 읽지 못했어요"}
            store.upsert([_row(n, stamp) for n in notices])
            removed = store.delete_unseen_since(stamp)  # 이번에 원문에서 보지 못한 글 = 지워진 글
            result = {"mode": "full", "saved": len(notices), "removed": removed}
        else:
            # 고정 공지가 1쪽을 넘쳐(2026-12 기준 24개) 새 일반 글은 2쪽부터 나올 수 있다.
            # 일반 글이 보이는 쪽까지 읽고, 그 일반 글이 모두 처음 보는 글이면(새 글이 많음) 다음 쪽도 읽는다
            collected: list[Notice] = []
            seen_regular = False  # 고정 공지 목록을 끝까지 봤는지 (일반 글이 나오면 고정은 끝)
            page = 0
            while True:
                page += 1
                current, total_pages = board.fetch_page(page)
                collected.extend(current)
                regular = [n.id for n in current if not n.pinned]
                seen_regular = seen_regular or bool(regular)
                if regular and store.known_ids(regular):
                    break
                if page >= min(total_pages, MAX_NEW_PAGES):
                    break
            if not collected:
                return {"error": "공지를 하나도 읽지 못했어요"}
            unique = list({n.id: n for n in collected}.values())
            ids = [n.id for n in unique]
            new = len(set(ids) - store.known_ids(ids))
            store.upsert([_row(n, stamp) for n in unique])
            if seen_regular:  # 읽은 고정 공지가 전부이므로, 여기 없는 고정은 풀린 것
                store.unpin_except([n.id for n in unique if n.pinned])
            result = {"mode": "new", "new": new, "pages": page}

        store.save_state(stamp, full, result)
        logger.info("공지 목록을 채웠습니다: %s", result)
        return result
    except Exception as exc:  # 생활관 홈페이지 · DB 오류 (표가 아직 없을 때 포함)
        logger.warning("공지 목록을 채우지 못했습니다: %s", exc)
        return {"error": str(exc)[:200]}
    finally:
        _lock.release()
