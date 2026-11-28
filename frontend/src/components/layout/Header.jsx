import { useCallback, useState } from 'react'
import { NavLink } from 'react-router'
import { useAdmin } from '../../hooks/useAdmin.js'
import { useSiteSettings } from '../../lib/siteSettings.js'
import { IconMenu, IconShield } from '../common/Icons.jsx'
import Logo from '../common/Logo.jsx'
import MobileDrawer from './MobileDrawer.jsx'
import TabBar from './TabBar.jsx'
import './Header.css'

export const NAV_ITEMS = [
  { to: '/', label: '생활관 안내', end: true },
  { to: '/notices', label: '공지사항' },
  { to: '/predict', label: '환산점수 계산' },
  { to: '/support', label: '개발자 삼각김밥 사주기' },
]

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const auth = useAdmin()
  const { supportEnabled } = useSiteSettings()
  // 후원을 끄면(관리자 [설정]) 메뉴에서 뺀다
  const navItems = supportEnabled ? NAV_ITEMS : NAV_ITEMS.filter((item) => item.to !== '/support')

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Logo onClick={closeMenu} />

        {/* 넓은 화면: 헤더 메뉴 */}
        <nav className="site-nav" aria-label="주요 메뉴">
          <ul>
            {navItems.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {auth.isAdmin && (
          <NavLink to="/admin" className="nav-admin" aria-label="관리자 페이지" title="관리자 페이지">
            <IconShield width={18} height={18} />
            <span>관리</span>
          </NavLink>
        )}

        {/* 모바일: 오른쪽에서 밀려 나오는 메뉴 (프로필 · 페이지 이동 · 로그아웃) */}
        <button
          type="button"
          className="nav-toggle"
          aria-expanded={menuOpen}
          aria-label="메뉴 열기"
          onClick={() => setMenuOpen(true)}
        >
          <IconMenu width={22} height={22} />
          {/* 로그인 상태(초록 점) */}
          {auth.status === 'signedIn' && <span className="nav-toggle-dot" aria-hidden="true" />}
        </button>
      </div>
      <MobileDrawer open={menuOpen} onClose={closeMenu} items={navItems} auth={auth} />
      {/* 모바일 하단 탭 바 */}
      <TabBar />
    </header>
  )
}
