// JBNU Dormi 서비스 워커: 홈 화면에 추가(앱으로 설치) · 공지 키워드 알림
// 화면 · 파일은 캐시하지 않는다 (배포하면 바로 새 화면이 보이게).
// 알림 내용은 백엔드(backend/app/services/notice_alerts.py)가 보낸다: { title, body, url, tag }

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || '새 공지', {
      body: data.body || '생활관 홈페이지에 새 공지가 올라왔어요.',
      tag: data.tag || 'notice', // 같은 공지의 알림은 하나로
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      lang: 'ko',
      data: { url: data.url || '/notices' },
    }),
  )
})

// 알림을 누르면 원문(생활관 홈페이지) 또는 이 사이트의 페이지를 연다
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/notices', self.location.origin)
  event.waitUntil(
    (async () => {
      // 이 사이트의 페이지면 열려 있는 창을 재사용
      if (url.origin === self.location.origin) {
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        for (const w of windows) {
          await w.focus()
          if ('navigate' in w) return w.navigate(url.href)
          return
        }
      }
      return self.clients.openWindow(url.href)
    })(),
  )
})
