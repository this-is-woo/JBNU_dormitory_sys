import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { IconAlert, IconClose, IconExternal, IconSearch } from '../components/common/Icons.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import NoticeAlerts from '../components/notices/NoticeAlerts.jsx'
import { OFFICIAL_DORM_URL } from '../config.js'
import { fetchNotices } from '../lib/api.js'
import './NoticesPage.css'

const PAGE_SIZE = 10
const SEARCH_DELAY_MS = 250 // 입력을 멈추고 이만큼 지나면 서버에서 전체 공지를 찾는다
const SOURCE_URL = `${OFFICIAL_DORM_URL}/home/main/inner.php?sMenu=D1000`

// 이번 방문 동안 불러온 목록 (다른 탭에 다녀와도 처음부터 다시 받지 않게). 키: 검색어 ('' = 전체)
const feedCache = new Map()
const emptyFeed = () => ({ status: 'loading', items: [], hasMore: true, nextOffset: 0, total: null, loadingMore: false, moreError: false })

// 검색어 → 낱말 (띄어 쓴 낱말마다 찾는다. 서버와 같은 규칙)
const normQuery = (q) => q.trim().split(/\s+/).filter(Boolean).join(' ')
const termsOf = (q) => normQuery(q).toLowerCase().split(' ').filter(Boolean)
const matches = (title, terms) => terms.every((t) => title.toLowerCase().includes(t))
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// "2026-11-25" → "11.25" (올해) / "25.11.25" (지난해 이전)
function shortDate(date) {
  const [y, m, d] = date.split('-')
  return y === String(new Date().getFullYear()) ? `${m}.${d}` : `${y.slice(2)}.${m}.${d}`
}

/** 제목에서 검색어와 같은 부분을 색으로 (대소문자 무시) */
function Highlight({ text, terms }) {
  if (!terms.length) return text
  // 긴 낱말부터 (짧은 낱말이 긴 낱말의 일부를 먼저 가로채지 않게)
  const re = new RegExp(`(${[...terms].sort((a, b) => b.length - a.length).map(escapeRe).join('|')})`, 'gi')
  return text.split(re).map((part, i) =>
    i % 2 ? (
      <mark key={i} className="notice-mark">
        {part}
      </mark>
    ) : (
      part
    ),
  )
}

function NoticeItem({ notice, terms }) {
  return (
    <li>
      <a className={`notice-item${notice.pinned ? ' is-pinned' : ''}`} href={notice.url} target="_blank" rel="noreferrer">
        <span className="notice-title">
          {notice.pinned && <span className="notice-badge">공지</span>}
          <Highlight text={notice.title} terms={terms} />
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
 * 검색: 글자를 치는 즉시 지금 보이는 목록을 거르고, 입력을 멈추면 서버가 모든 공지(약 1,300개)의 제목에서 찾아 채운다.
 * 검색어와 같은 부분은 색으로 표시한다. 누르면 생활관 홈페이지 원문이 새 탭으로 열린다.
 */
export default function NoticesPage() {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(() => params.get('q') ?? '')
  const [debounced, setDebounced] = useState(() => normQuery(params.get('q') ?? ''))
  const [feeds, setFeeds] = useState(() => Object.fromEntries(feedCache))
  const inflight = useRef(new Set())
  const sentinelRef = useRef(null)

  const typed = normQuery(query)
  const terms = useMemo(() => termsOf(typed), [typed])

  const load = useCallback(async (q, offset) => {
    const key = `${q}|${offset}`
    if (inflight.current.has(key)) return
    inflight.current.add(key)
    const update = (fn) =>
      setFeeds((all) => {
        const next = fn(all[q] ?? emptyFeed())
        feedCache.set(q, next)
        return { ...all, [q]: next }
      })
    if (offset > 0) update((f) => ({ ...f, loadingMore: true, moreError: false }))
    try {
      const data = await fetchNotices(offset, PAGE_SIZE, q)
      update((f) => {
        // 같은 글이 두 번 들어오지 않게 (원본에 새 글이 올라와 순서가 밀린 경우)
        const seen = new Set(offset ? f.items.map((n) => n.id) : [])
        const items = [...(offset ? f.items : []), ...data.items.filter((n) => !seen.has(n.id))]
        return { status: 'ready', items, hasMore: data.hasMore, nextOffset: data.nextOffset, total: data.total ?? null, loadingMore: false, moreError: false }
      })
    } catch (err) {
      update((f) => (offset ? { ...f, loadingMore: false, moreError: true } : { ...f, status: 'error', message: err.message }))
    } finally {
      inflight.current.delete(key)
    }
  }, [])

  // 입력을 멈추면 (잠깐 뒤) 서버 검색 + 주소에 검색어 남기기 (새로고침 · 공유해도 그대로)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(typed)
      setParams(typed ? { q: typed } : {}, { replace: true })
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [typed, setParams])

  // 처음 · 검색어가 바뀌면 첫 10개 (받아 둔 결과가 있으면 그대로)
  useEffect(() => {
    if (!feedCache.has('')) load('', 0)
    if (debounced && !feedCache.has(debounced)) load(debounced, 0)
  }, [debounced, load])

  const browse = feeds[''] ?? emptyFeed()
  const searched = typed ? feeds[typed] : null
  // 입력 중이라 아직 서버 결과가 없으면: 지금까지 받아 둔 공지 중에서 바로 거른다
  const waiting = Boolean(typed) && (!searched || searched.status === 'loading')
  // 서버 검색이 실패하면(서버가 잠깐 안 될 때) 받아 둔 공지 안에서만 찾은 결과를 보여 준다 (맞지 않는 글은 보이지 않게)
  const offline = Boolean(typed) && searched?.status === 'error'
  const local = useMemo(() => {
    if (!waiting && !offline) return []
    const pool = new Map()
    for (const f of Object.values(feeds)) for (const n of f.items) pool.set(n.id, n)
    return [...pool.values()].filter((n) => matches(n.title, terms)).sort((a, b) => b.id - a.id)
  }, [waiting, offline, feeds, terms])

  const feed = typed ? (waiting || offline ? { ...emptyFeed(), status: 'ready', items: local, hasMore: false } : searched) : browse
  const activeKey = typed && !waiting && !offline ? typed : ''

  // 무한 스크롤: 목록 끝 표시가 화면에 가까워지면 다음 10개
  const canLoadMore = !waiting && feed.status === 'ready' && feed.hasMore && !feed.loadingMore && !feed.moreError
  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !canLoadMore) return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && load(activeKey, feed.nextOffset), { rootMargin: '400px 0px' })
    observer.observe(el)
    return () => observer.disconnect()
  }, [canLoadMore, activeKey, feed.nextOffset, load])

  return (
    <>
      <title>공지사항 | JBNU Dormi</title>
      <PageHeader title="공지사항" lead="생활관 홈페이지의 공지를 모아 보여 드려요. 누르면 원문이 열려요." />

      <div className="container notices-page">
        {/* 키워드 알림 (알림 기능을 설정하지 않았으면 숨김) */}
        <NoticeAlerts />

        <div className="notice-search" role="search">
          <IconSearch className="notice-search-icon" width={18} height={18} aria-hidden="true" />
          <input
            type="search"
            className="input"
            value={query}
            maxLength={50}
            placeholder="검색"
            aria-label="공지 검색"
            enterKeyHint="search"
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button type="button" className="notice-search-clear" aria-label="검색어 지우기" onClick={() => setQuery('')}>
              <IconClose width={16} height={16} />
            </button>
          )}
        </div>

        {typed && (waiting || offline || searched?.items.length > 0) && (
          <p className="notices-summary" aria-live="polite">
            {waiting ? (
              <>
                <span className="spinner" aria-hidden="true" /> 찾는 중…
              </>
            ) : offline ? (
              '전체 공지에서 찾지 못해 지금까지 본 공지에서만 찾았어요.'
            ) : searched?.status === 'ready' && searched.items.length > 0 ? (
              <>
                검색 결과 <b className="tabular">{(searched.total ?? searched.items.length).toLocaleString('ko-KR')}개</b>
              </>
            ) : null}
          </p>
        )}

        {feed.status === 'loading' && (
          <ul className="notice-list" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="notice-skeleton" />
            ))}
          </ul>
        )}

        {feed.status === 'error' && (
          <div className="notice notice-danger" role="alert">
            <IconAlert width={18} height={18} />
            <div>
              <p>{feed.message}</p>
              <p className="notices-fallback">
                <a href={SOURCE_URL} target="_blank" rel="noreferrer">
                  생활관 홈페이지에서 보기
                </a>
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => load(activeKey, 0)}>
              다시 시도
            </button>
          </div>
        )}

        {feed.status === 'ready' && (
          <>
            {feed.items.length === 0 ? (
              typed ? (
                !waiting && (
                  <div className="notices-none" role="status">
                    <IconSearch width={28} height={28} aria-hidden="true" />
                    <strong>‘{typed}’ 검색 결과가 없어요</strong>
                    <p>다른 낱말로 찾아보거나 띄어쓰기를 바꿔 보세요.</p>
                  </div>
                )
              ) : (
                <p className="notices-empty">공지가 없어요.</p>
              )
            ) : (
              <ul className="notice-list">
                {feed.items.map((n) => (
                  <NoticeItem key={n.id} notice={n} terms={terms} />
                ))}
              </ul>
            )}
            {feed.hasMore && <div ref={sentinelRef} className="notices-sentinel" aria-hidden="true" />}
            {feed.loadingMore && <p className="notices-status">불러오는 중…</p>}
            {feed.moreError && (
              <div className="notices-status">
                <p>공지를 더 불러오지 못했어요.</p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => load(activeKey, feed.nextOffset)}>
                  다시 시도
                </button>
              </div>
            )}
            {!waiting && !offline && !feed.hasMore && feed.items.length > 0 && (
              <p className="notices-status">{typed ? '검색 결과를 모두 봤어요.' : '마지막 공지예요.'}</p>
            )}
          </>
        )}
      </div>
    </>
  )
}
