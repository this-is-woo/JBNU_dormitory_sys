// JBNU Dormi 서비스 워커: 홈 화면에 추가(앱으로 설치)
// 화면 · 파일은 캐시하지 않는다 (배포하면 바로 새 화면이 보이게).

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
