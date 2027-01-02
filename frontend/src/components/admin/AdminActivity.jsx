import { useEffect, useState } from 'react'
import { ADMIN_PAGE_SIZE, fetchScoreLogs } from '../../lib/admin.js'
import { collegeName } from '../../lib/labels.js'
import { IconAlert } from '../common/Icons.jsx'
import Pagination from '../common/Pagination.jsx'
import { formatCount, formatKst } from './adminFormat.js'

/** 같은 IP 키 표시: 누르면 그 키의 기록만 필터링 */
function ClientKey({ item, active, onPick }) {
  if (!item.client_key) return <span className="adm-muted">—</span>
  const count = Number(item.client_count ?? 0)
  return (
    <span className="adm-client">
      <button
        type="button"
        className={`adm-client-key tabular${active ? ' is-active' : ''}`}
        onClick={() => onPick(item.client_key)}
        title="이 IP 키만 보기"
      >
        {item.client_key}
      </button>
      {count > 1 && (
        <span className={`adm-client-count tabular${count >= 5 ? ' is-many' : ''}`}>
          ×{formatCount(count)}
        </span>
      )}
    </span>
  )
}

export default function AdminActivity() {
  const [page, setPage] = useState(1)
  const [client, setClient] = useState(null)
  const [state, setState] = useState({ status: 'loading', items: [], total: 0 })

  useEffect(() => {
    let active = true
    setState((s) => ({ ...s, loading: true }))
    fetchScoreLogs(page, client)
      .then((res) => active && setState({ status: 'ready', ...res, loading: false }))
      .catch((err) => active && setState({ status: 'error', items: [], total: 0, message: err.message }))
    return () => {
      active = false
    }
  }, [page, client])

  const pickClient = (key) => {
    setClient((c) => (c === key ? null : key))
    setPage(1)
  }

  const pageCount = Math.max(1, Math.ceil(state.total / ADMIN_PAGE_SIZE))

  return (
    <section className="adm-stack" aria-label="점수 계산 기록">
      <div className="adm-result-bar">
        <p aria-live="polite">
          {state.status === 'ready' && (
            <>
              점수 계산 <strong className="tabular">{formatCount(state.total)}</strong>건
            </>
          )}
        </p>
        {client && (
          <p className="adm-client-filter">
            <code className="tabular">{client}</code>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => pickClient(client)}>
              필터 해제
            </button>
          </p>
        )}
      </div>

      {state.status === 'error' && (
        <div className="notice notice-danger" role="alert">
          <IconAlert width={18} height={18} />
          <p>{state.message}</p>
        </div>
      )}
      {state.status === 'loading' && <p className="adm-empty">불러오는 중…</p>}
      {state.status === 'ready' && !state.items.length && <p className="adm-empty">아직 기록이 없어요.</p>}

      {state.items.length > 0 && (
        <div className={`adm-table-wrap${state.loading ? ' is-loading' : ''}`}>
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">시각</th>
                <th scope="col">단과대학</th>
                <th scope="col">성별 · 학년</th>
                <th scope="col" className="is-num">학점</th>
                <th scope="col" className="is-num">거리</th>
                <th scope="col" className="is-num">환산점수</th>
                <th scope="col">IP 키</th>
              </tr>
            </thead>
            <tbody>
              {state.items.map((item) => (
                <tr key={item.id}>
                  <td className="tabular">{formatKst(item.created_at)}</td>
                  <td>{collegeName(item.college_code) || item.college_code}</td>
                  <td>{[item.gender, item.grade].filter(Boolean).join(' · ') || '—'}</td>
                  <td className="is-num tabular">{Number(item.gpa).toFixed(2)}</td>
                  <td className="is-num tabular">{Number(item.distance_score).toFixed(2)}</td>
                  <td className="is-num tabular">{Number(item.converted_score).toFixed(2)}</td>
                  <td>
                    <ClientKey item={item} active={item.client_key === client} onPick={pickClient} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={page} pageCount={pageCount} onChange={setPage} />
    </section>
  )
}
