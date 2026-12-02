import hmac
import logging

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.config import get_settings
from app.routers.notices import board
from app.services import notice_alerts, notice_sync
from app.services.notices import NoticeSourceError
from app.services.supabase_client import get_supabase
from app.services.webpush import PushNotConfigured, send_push

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1", tags=["notice-alerts"])


def get_store():
    client = get_supabase()
    if client is None:
        raise HTTPException(status_code=503, detail="서버에 데이터베이스가 연결되지 않았어요.")
    return notice_alerts.SupabaseStore(client)


def _run_job() -> dict:
    """1시간마다: ① 공지 목록을 DB 에 채우고(화면이 바로 읽는다) ② 새 공지로 키워드 알림"""
    client = get_supabase()
    synced = notice_sync.sync(notice_sync.SupabaseSyncStore(client), board) if client is not None else None
    try:
        result = notice_alerts.run(get_store(), board, send_push)
    except (NoticeSourceError, PushNotConfigured) as exc:
        logger.warning("공지 키워드 알림을 확인하지 못했습니다: %s", exc)
        result = {"error": str(exc)}
    return {**result, "sync": synced}


def _sync_state() -> dict | None:
    client = get_supabase()
    if client is None:
        return None
    try:
        store = notice_sync.SupabaseSyncStore(client)
        return {**store.get_state(), "count": store.count()}
    except Exception:  # 표가 아직 없음 (마이그레이션 전)
        return None


# ── 1시간마다: Supabase pg_cron → 여기 (비밀 값 확인) ──
@router.post("/notice-alerts/run", status_code=202)
def run_from_cron(background: BackgroundTasks, x_job_secret: str | None = Header(default=None)) -> dict:
    secret = get_settings().notice_job_secret
    if not secret:
        raise HTTPException(status_code=503, detail="NOTICE_JOB_SECRET 이 설정되지 않았어요.")
    if not x_job_secret or not hmac.compare_digest(x_job_secret, secret):
        raise HTTPException(status_code=403, detail="forbidden")
    # 바로 응답하고 확인 · 발송은 이어서 (pg_net 이 오래 기다리지 않게)
    background.add_task(_run_job)
    return {"accepted": True}


# ── 관리자 ──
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


class PushSubscription(BaseModel):
    endpoint: str = Field(pattern=r"^https://", max_length=1000)
    p256dh: str = Field(min_length=1, max_length=200)
    auth: str = Field(min_length=1, max_length=100)


class SubscriptionBody(BaseModel):
    subscription: PushSubscription


@router.get("/admin/notice-alerts/status")
def admin_status(_: str = Depends(require_admin)) -> dict:
    settings = get_settings()
    store = get_store()
    return {
        "pushConfigured": settings.push_enabled,
        "jobConfigured": bool(settings.notice_job_secret),
        "subscriptions": store.count(),
        "state": store.get_state(),
        "sync": _sync_state(),
    }


@router.post("/admin/notice-alerts/run")
async def admin_run(_: str = Depends(require_admin)) -> dict:
    """지금 바로 한 번 확인하고 보낸다 (1시간을 기다리지 않고)"""
    return await run_in_threadpool(_run_job)


@router.post("/admin/notice-alerts/test")
async def admin_test(body: SubscriptionBody, _: str = Depends(require_admin)) -> dict:
    """이 기기로 테스트 알림"""
    try:
        status = await run_in_threadpool(
            send_push,
            body.subscription.model_dump(),
            {
                "title": "테스트 알림 · JBNU Dormi",
                "body": "알림이 잘 와요. 공지 키워드 알림도 이렇게 받아요.",
                "url": "/notices",
                "tag": "notice-test",
            },
        )
    except PushNotConfigured:
        raise HTTPException(status_code=503, detail="서버에 알림 키(VAPID)가 설정되지 않았어요.")
    return {"status": status}


@router.post("/admin/notice-alerts/preview")
async def admin_preview(body: SubscriptionBody, _: str = Depends(require_admin)) -> dict:
    """이 기기의 키워드로 최근 공지 하나를 [미리 보기] 알림으로"""
    try:
        return await run_in_threadpool(notice_alerts.preview, get_store(), board, send_push, body.subscription.model_dump())
    except PushNotConfigured:
        raise HTTPException(status_code=503, detail="서버에 알림 키(VAPID)가 설정되지 않았어요.")
    except NoticeSourceError:
        raise HTTPException(status_code=503, detail="생활관 홈페이지의 공지사항을 불러오지 못했어요.")
