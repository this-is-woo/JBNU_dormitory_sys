import { useCallback, useEffect, useRef, useState } from 'react'
import { IconAlert, IconExternal } from '../components/common/Icons.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import NoticeAlerts from '../components/notices/NoticeAlerts.jsx'
import { OFFICIAL_DORM_URL } from '../config.js'
import { fetchNotices } from '../lib/api.js'
import './NoticesPage.css'

const PAGE_SIZE = 10
const SOURCE_URL = `${OFFICIAL_DORM_URL}/home/main/inner.php?sMenu=D1000`

// 이번 방문 동안 불러온 목록 (다른 탭에 다녀와도 처음부터 다시 받지 않게)
let cache = null // { items, hasMore, nextOffset }

// "2026-11-25" → "11.25" (올해) / "25.11.25" (지난해 이전)
function shortDate(date) {
  const [y, m, d] = date.split('-')
  return y === String(new Date().getFullYear()) ? `${m}.${d}` : `${y.slice(2)}.${m}.${d}`
}

function NoticeItem({ notice }) {
  return (
    <li>
      <a className={`notice-item${notice.pinned ? ' is-pinned' : ''}`} href={notice.url} target="_blank" rel="noreferrer">
        <span className="notice-title">
          {notice.pinned && <span className="notice-badge">공지</span>}
          {notice.title}
        </span>
        <span className="notice-meta tabular">
          <time dateTime={notice.date}>{shortDate(notice.date)}</time>
          <IconExternal width={13} height={13} aria-hidden="true" />
        </span>
      </a>
    </li>
  )
}

/**
 * 공지사항 (/notices): 생활관 홈페이지 공지를 10개씩, 목록 끝에 가까워지면 다음 10개를 이어 붙인다.
 * 제목 · 날짜만 보여 주고, 누르면 생활관 홈페이지 원문이 새 탭으로 열린다. (서버가 원본을 1시간마다 새로 읽는다)
 */
export default function NoticesPage() {
  const [state, setState] = useState(() =>
    cache ? { status: 'ready', ...cache, loadingMore: false, moreError: false } : { status: 'loading', items: [], hasMore: true, nextOffset: 0 },
  )
  const sentinelRef = useRef(null)
  const busy = useRef(false)

  const load = useCallback(async (offset) => {
    if (busy.current) return
    busy.current = true
    if (offset > 0) setState((s) => ({ ...s, loadingMore: true, moreError: false }))
    try {
      const data = await fetchNotices(offset, PAGE_SIZE)
      setState((s) => {
        // 같은 글이 두 번 들어오지 않게 (원본에 새 글이 올라와 순서가 밀린 경우)
        const seen = new Set(offset ? s.items.map((n) => n.id) : [])
        const items = [...(offset ? s.items : []), ...data.items.filter((n) => !seen.has(n.id))]
        cache = { items, hasMore: data.hasMore, nextOffset: data.nextOffset }
        return { status: 'ready', ...cache, loadingMore: false, moreError: false }
      })
    } catch (err) {
      setState((s) => (offset ? { ...s, loadingMore: false, moreError: true } : { ...s, status: 'error', message: err.message }))
    } finally {
      busy.current = false
    }
  }, [])

  // 처음 들어오면 첫 10개 (받아 둔 목록이 있으면 그대로)
  useEffect(() => {
    if (!cache) load(0)
  }, [load])

  // 무한 스크롤: 목록 끝 표시가 화면에 가까워지면 다음 10개
  const canLoadMore = state.status === 'ready' && state.hasMore && !state.loadingMore && !state.moreError
  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !canLoadMore) return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && load(state.nextOffset), { rootMargin: '400px 0px' })
    observer.observe(el)
    return () => observer.disconnect()
  }, [canLoadMore, state.nextOffset, load])

  return (
    <>
      <title>공지사항 | JBNU Dormi</title>
      <PageHeader title="공지사항" lead="생활관 홈페이지의 공지를 모아 보여 드려요. 누르면 원문이 열려요." />

      <div className="container notices-page">
        {/* 키워드 알림 (알림 기능을 설정하지 않았으면 숨김) */}
        <NoticeAlerts />

        {state.status === 'loading' && (
          <ul className="notice-list" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="notice-skeleton" />
            ))}
          </ul>
        )}

        {state.status === 'error' && (
          <div className="notice notice-danger" role="alert">
            <IconAlert width={18} height={18} />
            <div>
              <p>{state.message}</p>
              <p className="notices-fallback">
                <a href={SOURCE_URL} target="_blank" rel="noreferrer">
                  생활관 홈페이지에서 보기
                </a>
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => load(0)}>
              다시 시도
            </button>
          </div>
        )}

        {state.status === 'ready' && (
          <>
            {state.items.length === 0 ? (
              <p className="notices-empty">공지가 없어요.</p>
            ) : (
              <ul className="notice-list">
                {state.items.map((n) => (
                  <NoticeItem key={n.id} notice={n} />
                ))}
              </ul>
            )}
            {state.hasMore && <div ref={sentinelRef} className="notices-sentinel" aria-hidden="true" />}
            {state.loadingMore && <p className="notices-status">불러오는 중…</p>}
            {state.moreError && (
              <div className="notices-status">
                <p>공지를 더 불러오지 못했어요.</p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => load(state.nextOffset)}>
                  다시 시도
                </button>
              </div>
            )}
            {!state.hasMore && state.items.length > 0 && <p className="notices-status">마지막 공지예요.</p>}
          </>
        )}
      </div>
    </>
  )
}
