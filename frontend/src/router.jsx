import { createBrowserRouter, Navigate } from 'react-router'
import RouteError from './components/common/RouteError.jsx'
import Layout from './components/layout/Layout.jsx'
import DormsPage from './pages/DormsPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'

// 홈(생활관 안내) 말고는 그 페이지를 열 때 코드를 받는다 (첫 화면에서 받을 코드를 줄여 빨리 뜨게).
// 대신 첫 화면이 뜨고 나서 한가할 때 미리 받아 두므로(prefetchPages), 탭을 눌렀을 때 기다리지 않는다.
const pages = {
  predict: () => import('./pages/PredictPage.jsx'),
  notices: () => import('./pages/NoticesPage.jsx'),
  support: () => import('./pages/SupportPage.jsx'),
  policy: () => import('./pages/PolicyPage.jsx'),
  admin: () => import('./pages/AdminPage.jsx'),
  me: () => import('./pages/MyPage.jsx'),
}
const page = (load, name = 'default') => () => load().then((m) => ({ Component: m[name] }))

/** 자주 여는 페이지의 코드를 미리 받아 둔다 (첫 화면이 다 뜬 뒤, 브라우저가 한가할 때) */
export function prefetchPages() {
  const run = () => {
    for (const load of [pages.notices, pages.predict, pages.me]) load().catch(() => {})
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 2000)
}

// 없앤 기능(룸메이트 찾기 · 채팅 · 공유한 룸메이트 글)의 예전 주소는 홈으로 보낸다
const toHome = <Navigate to="/" replace />
const REMOVED = ['/roommates/*', '/chats/*', '/p/:postId', '/me/posts']

export const router = createBrowserRouter([
  {
    element: <Layout />,
    // 헤더·푸터까지 그리지 못한 경우
    errorElement: <RouteError />,
    // 첫 화면이 다른 페이지(예: /predict)여서 그 코드를 받는 동안: 빈 화면 (아주 잠깐)
    HydrateFallback: () => null,
    children: [
      {
        // 페이지에서 난 오류는 헤더·푸터를 둔 채로 본문 자리에 보여 준다
        errorElement: <RouteError />,
        children: [
          // 홈 = 생활관 안내
          { path: '/', element: <DormsPage /> },
          // 예전 주소 호환: 생활관 안내는 홈으로 옮겼다
          { path: '/dorms', element: toHome },
          // 생활관 홈페이지 공지사항 (10개씩 이어 불러오기)
          { path: '/notices', lazy: page(pages.notices) },
          // 환산점수 계산 · 호관별 예상 합격률
          { path: '/predict', lazy: page(pages.predict) },
          // 내 정보: 계정 · 설정 (모바일 하단 탭의 [내 정보])
          { path: '/me', lazy: page(pages.me) },
          { path: '/support', lazy: page(pages.support) },
          // 관리자만 (권한은 DB 가 확인하고, 다른 사용자에게는 없는 페이지로 보인다)
          { path: '/admin', lazy: page(pages.admin) },
          { path: '/privacy', lazy: page(pages.policy, 'PrivacyPage') },
          { path: '/terms', lazy: page(pages.policy, 'TermsPage') },
          ...REMOVED.map((path) => ({ path, element: toHome })),
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])
