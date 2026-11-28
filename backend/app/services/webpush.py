"""웹 푸시 보내기 (공지 키워드 알림 · 관리자 테스트)

브라우저가 준 구독 정보(endpoint · p256dh · auth)로 VAPID 서명을 붙여 보낸다.
키는 Render 환경변수 VAPID_PRIVATE_KEY · VAPID_PUBLIC_KEY (npx web-push generate-vapid-keys 형식 그대로).
"""

from __future__ import annotations

import json
import logging

from app.config import get_settings

logger = logging.getLogger(__name__)

SENT, GONE, FAILED = "sent", "gone", "failed"


class PushNotConfigured(Exception):
    """VAPID 키가 없어 보낼 수 없음"""


def send_push(subscription: dict, notification: dict) -> str:
    """알림 하나 보내기 → 'sent' | 'gone'(이 기기는 더 이상 받지 않음: 지워도 됨) | 'failed'

    subscription: { endpoint, p256dh, auth } · notification: { title, body, url, tag } (서비스 워커가 그대로 띄운다)
    """
    settings = get_settings()
    if not settings.push_enabled:
        raise PushNotConfigured("VAPID_PUBLIC_KEY · VAPID_PRIVATE_KEY 가 없습니다")
    from pywebpush import WebPushException, webpush

    try:
        webpush(
            subscription_info={
                "endpoint": subscription["endpoint"],
                "keys": {"p256dh": subscription["p256dh"], "auth": subscription["auth"]},
            },
            data=json.dumps(notification, ensure_ascii=False),
            vapid_private_key=settings.vapid_private_key,
            vapid_claims={"sub": settings.vapid_subject},
            ttl=60 * 60 * 12,  # 폰이 꺼져 있어도 12시간 안에 켜지면 받는다
            timeout=10,
        )
        return SENT
    except WebPushException as exc:
        status = getattr(exc.response, "status_code", None)
        if status in (404, 410):
            return GONE
        logger.warning("푸시를 보내지 못했습니다 (%s): %s", status, exc)
        return FAILED
    except Exception:
        logger.exception("푸시를 보내는 중 오류")
        return FAILED
