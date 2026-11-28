import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  IconChevronRight,
  IconDownload,
  IconExternal,
  IconFile,
  IconLogout,
  IconMoon,
  IconShare,
  IconShield,
  IconWave,
} from '../components/common/Icons.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import ShareButton from '../components/common/ShareButton.jsx'
import Switch from '../components/common/Switch.jsx'
import { OFFICIAL_DORM_URL } from '../config.js'
import { authMode, useAuth } from '../hooks/useAuth.js'
import { promptInstall, useInstallMode } from '../lib/install.js'
import { setPreference, usePreferences } from '../lib/preferences.js'
import { siteUrl } from '../lib/share.js'
import './MyPage.css'

const THEMES = [
  { value: 'system', label: '자동' },
  { value: 'light', label: '라이트' },
  { value: 'dark', label: '다크' },
]

/** 설정 한 줄: 아이콘 · 이름 · 설명 + 오른쪽 조작(스위치 등) */
function SettingRow({ Icon, title, desc, children, stacked = false }) {
  return (
    <li className={`me-set-row${stacked ? ' is-stacked' : ''}`}>
      <span className="me-set-icon" aria-hidden="true">
        <Icon width={18} height={18} />
      </span>
      <span className="me-set-text">
        <strong>{title}</strong>
        {desc && <span>{desc}</span>}
      </span>
      {children && <div className="me-set-control">{children}</div>}
    </li>
  )
}

/** 설정 안의 이동 줄 (약관 · 바깥 사이트) */
function SettingLink({ to, href, Icon, title }) {
  const inner = (
    <>
      <span className="me-set-icon" aria-hidden="true">
        <Icon width={18} height={18} />
      </span>
      <span className="me-set-text">
        <strong>{title}</strong>
      </span>
      {href ? (
        <IconExternal className="me-link-arrow" width={14} height={14} />
      ) : (
        <IconChevronRight className="me-link-arrow" width={16} height={16} />
      )}
    </>
  )
  return (
    <li>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="me-set-row me-set-link">
          {inner}
        </a>
      ) : (
        <Link to={to} className="me-set-row me-set-link">
          {inner}
        </Link>
      )}
    </li>
  )
}

/** 앱 설치: 설치 창을 띄울 수 있으면 [설치], 아이폰 · 메뉴로만 되면 순서 안내. 이미 앱이면 보이지 않는다 */
function InstallRow() {
  const mode = useInstallMode()
  const [guide, setGuide] = useState(false)
  const [pending, setPending] = useState(false)
  if (mode === 'none') return null

  async function install() {
    if (mode !== 'prompt') return setGuide((v) => !v)
    setPending(true)
    try {
      await promptInstall()
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <SettingRow Icon={IconDownload} title="앱으로 설치" desc="홈 화면에서 앱처럼 바로 열어요">
        <button type="button" className="btn btn-secondary btn-sm" onClick={install} disabled={pending} aria-expanded={mode === 'prompt' ? undefined : guide}>
          {mode === 'prompt' ? '설치' : '방법'}
        </button>
      </SettingRow>
      {guide && (
        <li className="me-set-guide">
          <ol>
            {mode === 'ios' ? (
              <>
                <li>
                  Safari 아래(아이패드는 위)의 <b>[공유]</b> 버튼을 눌러요.
                </li>
                <li>
                  <b>[홈 화면에 추가]</b>를 누르고 <b>[추가]</b>를 눌러요.
                </li>
              </>
            ) : (
              <>
                <li>
                  주소창 오른쪽의 <b>[⋮] 메뉴</b>를 눌러요.
                </li>
                <li>
                  <b>[홈 화면에 추가]</b> 또는 <b>[앱 설치]</b>를 눌러요.
                </li>
              </>
            )}
            <li>홈 화면에 생긴 아이콘으로 열면 돼요.</li>
          </ol>
        </li>
      )}
    </>
  )
}

const siteShareData = () => ({
  title: 'JBNU Dormi | 전북대 생활관 안내 · 환산점수 계산',
  text: '전북대 생활관 안내랑 환산점수 · 예상 합격률 계산을 한 곳에서 볼 수 있어요.',
  url: siteUrl('/'),
})

/** 설정: 공유 · 화면 · 앱 · 정보. 화면 설정은 이 기기에만 저장된다 (lib/preferences.js) */
function Settings() {
  const prefs = usePreferences()
  return (
    <section className="card me-card me-settings" aria-labelledby="me-settings-title">
      <h2 id="me-settings-title" className="me-card-title">
        설정
      </h2>

      <div className="me-set-group">
        <h3>공유</h3>
        <ul className="me-set-list">
          <SettingRow Icon={IconShare} title="친구에게 알려 주기" desc="링크를 보내면 미리보기 카드로 보여요">
            <ShareButton tone="secondary" getData={siteShareData} />
          </SettingRow>
        </ul>
      </div>

      <div className="me-set-group">
        <h3>화면</h3>
        <ul className="me-set-list">
          <SettingRow Icon={IconMoon} title="테마" desc="자동은 휴대폰의 다크 모드 설정을 따라가요" stacked>
            <div className="me-seg" role="radiogroup" aria-label="테마">
              {THEMES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={prefs.theme === t.value}
                  className={prefs.theme === t.value ? 'is-selected' : ''}
                  onClick={() => setPreference('theme', t.value)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </SettingRow>
          <SettingRow Icon={IconWave} title="애니메이션 줄이기" desc="화면 전환 · 누를 때 움직임을 줄여요">
            <Switch
              label="애니메이션 줄이기"
              checked={prefs.motion === 'reduce'}
              onChange={(on) => setPreference('motion', on ? 'reduce' : 'system')}
            />
          </SettingRow>
        </ul>
      </div>

      <InstallGroup />

      <div className="me-set-group">
        <h3>정보</h3>
        <ul className="me-set-list">
          <SettingLink to="/privacy" Icon={IconShield} title="개인정보처리방침" />
          <SettingLink to="/terms" Icon={IconFile} title="서비스 약관" />
          <SettingLink href={OFFICIAL_DORM_URL} Icon={IconExternal} title="전북대 생활관 홈페이지" />
        </ul>
      </div>
    </section>
  )
}

/** 앱 설치 묶음 (설치할 수 없거나 이미 앱이면 묶음째 숨긴다) */
function InstallGroup() {
  const mode = useInstallMode()
  if (mode === 'none') return null
  return (
    <div className="me-set-group">
      <h3>앱</h3>
      <ul className="me-set-list">
        <InstallRow />
      </ul>
    </div>
  )
}

/**
 * 내 정보 (/me): 설정(공유 · 화면 · 앱 · 정보). 로그인한 경우(관리자 계정 등)에는 계정과 로그아웃도.
 * 모바일 하단 탭 바의 [내 정보]가 이 페이지로 온다.
 */
export default function MyPage() {
  const { status, user, signOut } = useAuth()
  const navigate = useNavigate()
  const signedIn = status === 'signedIn'

  async function logout() {
    await signOut()
    navigate('/', { replace: true })
  }

  const initial = (user?.name || user?.email || '?').trim().charAt(0).toUpperCase()

  return (
    <>
      <title>내 정보 | JBNU Dormi</title>
      <PageHeader title="내 정보" />

      <div className="container me-page">
        {signedIn && (
          <section className="card me-card me-account" aria-label="계정">
            <span className="me-avatar" aria-hidden="true">
              {initial}
            </span>
            <div className="me-account-text">
              <strong>
                {user.name}
                {authMode === 'demo' && <span className="chip">데모</span>}
              </strong>
              <span title={user.email}>{user.email}</span>
            </div>
          </section>
        )}

        {/* 설정은 로그인하지 않아도 바꿀 수 있다 (이 기기에만 저장) */}
        <Settings />

        {signedIn && (
          <button type="button" className="me-logout" onClick={logout}>
            <IconLogout width={18} height={18} />
            로그아웃
          </button>
        )}
      </div>
    </>
  )
}
