import hmac

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.services import notice_sync
from app.services.notices import NoticeSourceError, board
from app.services.supabase_client import get_supabase

router = APIRouter(prefix="/api/v1", tags=["notices"])


@router.get("/notices")
async def notices(
    offset: int = Query(0, ge=0, le=5000),
    limit: int = Query(10, ge=1, le=30),
    q: str = Query("", max_length=50),
) -> JSONResponse:
    """생활관 홈페이지 공지사항 (제목 · 날짜 · 원문 링크). 원본은 1시간마다 새로 읽는다.
    q 가 있으면 제목 검색 (모든 공지 중에서, 최신 글부터)"""
    try:
        query = " ".join(q.split())
        if query:
            data = await run_in_threadpool(board.search, query, offset, limit)
        else:
            data = await run_in_threadpool(board.list, offset, limit)
            board.warm_index()  # 이 탭에서 곧 검색할 수 있게 전체 제목 목록을 뒤에서 미리
    except NoticeSourceError:
        raise HTTPException(status_code=503, detail="생활관 홈페이지의 공지사항을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.")
    # 브라우저 · Vercel 앞단은 5분만 기억 (서버는 원본을 1시간마다 읽는다)
    return JSONResponse(data, headers={"Cache-Control": "public, max-age=300"})


def _run_sync() -> dict:
    """생활관 홈페이지 공지 목록을 Supabase notices 표에 채운다."""
    client = get_supabase()
    if client is None:
        return {"error": "서버에 데이터베이스가 연결되지 않았어요."}
    return notice_sync.sync(notice_sync.SupabaseSyncStore(client), board)


def _sync_state() -> dict | None:
    client = get_supabase()
    if client is None:
        return None
    try:
        store = notice_sync.SupabaseSyncStore(client)
        return {**store.get_state(), "count": store.count()}
    except Exception:  # 표가 아직 없음 (마이그레이션 전)
        return None


def require_admin(authorization: str | None = Header(default=None)) -> str:
    """Supabase 로그인 토큰을 확인하고 admins 테이블에 있는 계정인지 본다 → 사용자 id"""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="관리자로 로그인해 주세요.")
    client = get_supabase()
    if client is None:
        raise HTTPException(status_code=503, detail="서버에 데이터베이스가 연결되지 않았어요.")
    token = authorization.split(" ", 1)[1].strip()
    try:
        user = client.auth.get_user(token).user
    except Exception:
        user = None
    if user is None:
        raise HTTPException(status_code=401, detail="로그인이 만료됐어요. 다시 로그인해 주세요.")
    res = client.table("admins").select("user_id").eq("user_id", user.id).execute()
    if not res.data:
        raise HTTPException(status_code=403, detail="관리자만 할 수 있어요.")
    return user.id


# ── 1시간마다: Supabase pg_cron → 여기 (비밀 값 확인) ──
# 기존 DB 예약(private.app_secrets 의 notice_job_url) 호환을 위해 /notice-alerts/run 도 함께 받는다.
@router.post("/notices/sync", status_code=202)
@router.post("/notice-alerts/run", status_code=202, include_in_schema=False)
def sync_from_cron(background: BackgroundTasks, x_job_secret: str | None = Header(default=None)) -> dict:
    secret = get_settings().notice_job_secret
    if not secret:
        raise HTTPException(status_code=503, detail="NOTICE_JOB_SECRET 이 설정되지 않았어요.")
    if not x_job_secret or not hmac.compare_digest(x_job_secret, secret):
        raise HTTPException(status_code=403, detail="forbidden")
    # 바로 응답하고 동기화는 이어서 (pg_net 이 오래 기다리지 않게)
    background.add_task(_run_sync)
    return {"accepted": True}


# ── 관리자: 공지 목록 DB 동기화 상태 · 지금 채우기 ──
@router.get("/admin/notices/status")
def admin_sync_status(_: str = Depends(require_admin)) -> dict:
    settings = get_settings()
    return {
        "jobConfigured": bool(settings.notice_job_secret),
        "sync": _sync_state(),
    }


@router.post("/admin/notices/sync")
async def admin_sync_now(_: str = Depends(require_admin)) -> dict:
    """지금 바로 공지 목록을 DB 에 채운다 (1시간을 기다리지 않고)"""
    return await run_in_threadpool(_run_sync)
