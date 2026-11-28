// JBNU Dormi 서비스 워커: 홈 화면에 추가(앱으로 설치)할 수 있게 등록만 해 둔다 (lib/install.js).
// 화면 · 파일은 캐시하지 않는다 (배포하면 바로 새 화면이 보이게).
// 예전에 채팅 알림을 켠 기기는 이 워커가 새로 깔리면서 알림 구독도 함께 정리된다.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      await self.clients.claim()
      // 채팅 알림을 없앴으므로 남아 있는 푸시 구독을 해지한다
      const subscription = await self.registration.pushManager?.getSubscription?.()
      await subscription?.unsubscribe()
    })().catch(() => {}),
  ),
)
