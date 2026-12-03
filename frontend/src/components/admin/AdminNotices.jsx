import { useCallback, useEffect, useState } from 'react'
import { fetchNoticeSyncStatus, runNoticeSyncNow } from '../../lib/api.js'
import { IconAlert, IconInfo } from '../common/Icons.jsx'
import StatTile from './StatTile.jsx'
import { formatKst } from './adminFormat.js'

/** 공지 목록 채우기 결과 한 줄 (backend/app/services/notice_sync.py) */
function syncText(r) {
  if (!r) return '아직 채운 적이 없어요.'
  if (r.error) return `오류: ${r.error}`
  if (r.skipped) return r.skipped
  if (r.mode === 'full') return `전체 ${r.saved.toLocaleString('ko-KR')}개를 새로 채웠어요${r.removed ? ` (지워진 글 ${r.removed}개 정리)` : ''}.`
  return r.new ? `새 공지 ${r.new}개를 넣었어요.` : '새 공지가 없었어요.'
}

/**
 * [공지] 탭: 공지사항 DB 동기화 상태와 수동 채우기
 *   · 공지 탭은 Supabase notices 표를 바로 읽는다 (1시간마다 새 공지 · 하루 한 번 전체 동기화)
 */
export default function AdminNotices({ notify }) {
  const [status, setStatus] = useState({ state: 'loading' })
  const [busy, setBusy] = useState(false)
  const [lastAction, setLastAction] = useState('')

  const load = useCallback(() => {
    fetchNoticeSyncStatus()
      .then((data) => setStatus({ state: 'ready', data }))
      .catch((err) => setStatus({ state: 'error', message: err.message }))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function syncNow() {
    setBusy(true)
    setLastAction('')
    try {
      const r = await runNoticeSyncNow()
      const text = `공지 목록: ${syncText(r)}`
      setLastAction(text)
      notify(text)
    } catch (err) {
      setLastAction(err.message)
      notify(err.message, 'error')
    } finally {
      setBusy(false)
      load()
    }
  }

  const d = status.data
  const sync = d?.sync

  return (
    <section className="adm-panel" aria-labelledby="adm-notices-title">
      <div className="adm-panel-head">
        <h2 id="adm-notices-title">공지 목록 동기화</h2>
        <p>1시간마다 생활관 홈페이지 새 공지를, 하루 한 번 전체 공지를 DB에 채워 공지 탭과 검색을 빠르게 보여 줘요.</p>
      </div>

      {status.state === 'loading' && <p className="adm-empty">불러오는 중…</p>}
      {status.state === 'error' && (
        <div className="notice notice-danger" role="alert">
          <IconAlert width={18} height={18} />
          <p>{status.message}</p>
        </div>
      )}

      {d && (
        <div className="adm-gpa">
          {!d.jobConfigured && (
            <div className="notice notice-warning">
              <IconInfo width={18} height={18} />
              <p>서버(Render)에 NOTICE_JOB_SECRET 이 없어 1시간마다 자동 채우기가 동작하지 않아요. README 의 공지 목록 저장 안내를 확인해 주세요.</p>
            </div>
          )}

          <div className="adm-stats-row">
            <StatTile
              label="저장된 공지"
              value={sync ? sync.count.toLocaleString('ko-KR') : '—'}
              sub={sync ? '공지 탭이 바로 읽는 목록' : '표가 없어요 (마이그레이션 20261202 실행 필요)'}
            />
            <StatTile label="마지막 채움" value={sync?.synced_at ? formatKst(sync.synced_at) : '—'} sub="1시간마다 새 공지 · 하루 한 번 전체" />
          </div>
          {sync && <p className="adm-sync-result">마지막 결과: {syncText(sync.last_result)}</p>}

          <div className="adm-sync-actions">
            <button type="button" className="btn btn-secondary" onClick={syncNow} disabled={busy}>
              {busy && <span className="spinner" aria-hidden="true" />}
              지금 채우기
            </button>
          </div>
          {lastAction && (
            <p className="adm-sync-result" role="status">
              {lastAction}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
