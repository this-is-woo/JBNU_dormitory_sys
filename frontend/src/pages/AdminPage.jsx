import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import AdminActivity from '../components/admin/AdminActivity.jsx'
import AdminCutoffInference from '../components/admin/AdminCutoffInference.jsx'
import AdminFirstScores from '../components/admin/AdminFirstScores.jsx'
import AdminGpaStats from '../components/admin/AdminGpaStats.jsx'
import AdminNotices from '../components/admin/AdminNotices.jsx'
import AdminOverview from '../components/admin/AdminOverview.jsx'
import AdminSettings from '../components/admin/AdminSettings.jsx'
import LoginModal from '../components/auth/LoginModal.jsx'
import { IconAlert, IconInfo } from '../components/common/Icons.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import { useAdmin } from '../hooks/useAdmin.js'
import { fetchOverview } from '../lib/admin.js'
import NotFoundPage from './NotFoundPage.jsx'
import './AdminPage.css'

const TABS = [
  { id: 'overview', label: '개요' },
  { id: 'stats', label: '통계' },
  { id: 'activity', label: '기록' },
  { id: 'manage', label: '운영' },
]

const STATS_VIEWS = [
  { id: 'first', label: '첫 환산점수' },
  { id: 'infer', label: '합격선 추론' },
  { id: 'gpa', label: '단과대 학점' },
]

// 예전 6탭 주소(?tab=first, ?tab=gpa, ?tab=notices, ?tab=settings) 호환
function resolveTab(rawTab, rawView) {
  if (rawTab === 'first') return { tab: 'stats', view: 'first' }
  if (rawTab === 'gpa') return { tab: 'stats', view: 'gpa' }
  if (rawTab === 'notices' || rawTab === 'settings') return { tab: 'manage', view: 'first' }
  const tab = TABS.some((t) => t.id === rawTab) ? rawTab : 'overview'
  const view = STATS_VIEWS.some((v) => v.id === rawView) ? rawView : 'first'
  return { tab, view }
}

const LOGIN_POINTS = ['관리자 구글 계정으로 로그인해 주세요.', '관리 권한은 서버에서 한 번 더 확인해요.']

function AdminShell({ children }) {
  return (
    <>
      <title>관리자 | JBNU Dormi</title>
      <meta name="robots" content="noindex, nofollow" />
      {children}
    </>
  )
}

export default function AdminPage() {
  const { status, adminStatus, isAdminEmail, signIn, signInWithIdToken } = useAdmin()
  const [params, setParams] = useSearchParams()
  const { tab, view } = resolveTab(params.get('tab'), params.get('view'))
  const [overview, setOverview] = useState({ status: 'loading' })
  const [flash, setFlash] = useState(null)
  const [loginOpen, setLoginOpen] = useState(false)
  const flashTimer = useRef(null)
  const tabsRef = useRef(null)

  const loadOverview = useCallback(() => {
    setOverview((o) => ({ ...o, loading: true }))
    fetchOverview()
      .then((data) => setOverview({ status: 'ready', data, loading: false }))
      .catch((err) => setOverview({ status: 'error', message: err.message }))
  }, [])

  useEffect(() => {
    if (adminStatus === 'yes') loadOverview()
  }, [adminStatus, loadOverview])

  useEffect(() => () => clearTimeout(flashTimer.current), [])

  const notify = useCallback((message, tone = 'ok') => {
    clearTimeout(flashTimer.current)
    setFlash({ message, tone, key: Date.now() })
    flashTimer.current = setTimeout(() => setFlash(null), 4000)
  }, [])

  const go = useCallback(
    (nextTab, { view: nextView } = {}) => {
      const next = { tab: nextTab }
      if (nextTab === 'stats' && nextView) next.view = nextView
      setParams(next)
      tabsRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    },
    [setParams],
  )

  if (status === 'loading' || adminStatus === 'loading') {
    return (
      <AdminShell>
        <div className="container adm-gate">
          <p className="adm-empty">확인하는 중…</p>
        </div>
      </AdminShell>
    )
  }

  if (status === 'signedOut') {
    return (
      <AdminShell>
        <PageHeader title="관리자" lead="관리자 계정으로 로그인하면 이용할 수 있어요." />
        <div className="container adm-gate">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setLoginOpen(true)}>
            구글 계정으로 로그인
          </button>
        </div>
        <LoginModal
          open={loginOpen}
          reason="관리자 페이지는 로그인이 필요해요."
          points={LOGIN_POINTS}
          onClose={() => setLoginOpen(false)}
          onSignIn={signIn}
          onIdToken={signInWithIdToken}
        />
      </AdminShell>
    )
  }

  if (adminStatus !== 'yes') {
    if (!isAdminEmail) return <NotFoundPage />
    return (
      <AdminShell>
        <PageHeader title="관리자 등록이 필요해요" />
        <div className="container adm-gate">
          <div className="notice notice-warning">
            <IconInfo width={18} height={18} />
            <div>
              <p>
                이 계정은 관리자 이메일이지만 서버의 관리자 목록(admins)에 아직 없어요. Supabase SQL Editor 에서{' '}
                <code>supabase/migrations/20261010000000_admin.sql</code> 을 실행해 주세요.
              </p>
              <p>이미 실행했다면, 이 계정으로 로그인한 지금 파일 맨 아래 “관리자 등록” insert 문만 다시 실행하면 돼요.</p>
            </div>
          </div>
        </div>
      </AdminShell>
    )
  }

  return (
    <AdminShell>
      <PageHeader title="관리자" />

      <div className="container adm-page">
        <nav className="adm-tabs" role="tablist" aria-label="관리 메뉴" ref={tabsRef}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`adm-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="adm-tabpanel"
              className={`adm-tab${tab === t.id ? ' is-active' : ''}`}
              onClick={() => go(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div id="adm-tabpanel" role="tabpanel" aria-labelledby={`adm-tab-${tab}`}>
          {tab === 'overview' && <AdminOverview overview={overview} onGo={go} />}

          {tab === 'stats' && (
            <div className="adm-stack">
              <div className="adm-seg" role="tablist" aria-label="통계 종류">
                {STATS_VIEWS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="tab"
                    aria-selected={view === v.id}
                    className={view === v.id ? 'is-selected' : ''}
                    onClick={() => go('stats', { view: v.id })}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
              {view === 'first' && <AdminFirstScores />}
              {view === 'infer' && <AdminCutoffInference />}
              {view === 'gpa' && <AdminGpaStats />}
            </div>
          )}

          {tab === 'activity' && <AdminActivity />}

          {tab === 'manage' && (
            <div className="adm-stack is-loose">
              <AdminNotices notify={notify} />
              <AdminSettings notify={notify} />
            </div>
          )}
        </div>
      </div>

      <div className="adm-toast-region" role="status" aria-live="polite">
        {flash && (
          <div key={flash.key} className={`adm-toast${flash.tone === 'error' ? ' is-error' : ''}`}>
            {flash.tone === 'error' && <IconAlert width={16} height={16} />}
            {flash.message}
          </div>
        )}
      </div>
    </AdminShell>
  )
}
