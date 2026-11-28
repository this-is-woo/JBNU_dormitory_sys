import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { NavLink } from 'react-router'
import { IconCalculator, IconClipboard, IconHome, IconUser } from '../common/Icons.jsx'
import './TabBar.css'

const TABS = [
  { to: '/', label: '홈', Icon: IconHome, end: true },
  { to: '/notices', label: '공지사항', Icon: IconClipboard },
  { to: '/predict', label: '환산점수 계산', Icon: IconCalculator },
  { to: '/me', label: '내 정보', Icon: IconUser },
]

/**
 * 모바일 하단 탭 바: 홈(생활관 안내) · 공지사항 · 환산점수 계산 · 내 정보 (760px 이하에서만 보인다)
 * 헤더는 backdrop-filter 때문에 fixed 위치의 기준이 되므로, body 에 따로 그린다.
 */
export default function TabBar() {
  // 탭 바가 있는 동안: 페이지 맨 아래 내용이 가리지 않게 여백을 준다 (TabBar.css 의 body.has-tabbar)
  useEffect(() => {
    document.body.classList.add('has-tabbar')
    return () => document.body.classList.remove('has-tabbar')
  }, [])

  return createPortal(
    <nav className="tabbar" aria-label="하단 메뉴">
      <ul>
        {TABS.map(({ to, label, Icon, end }) => (
          <li key={to}>
            <NavLink to={to} end={end} className="tabbar-item">
              <span className="tabbar-icon">
                <Icon width={22} height={22} />
              </span>
              <span className="tabbar-label">{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>,
    document.body,
  )
}
