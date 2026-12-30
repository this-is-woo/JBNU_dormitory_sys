import { useCallback, useEffect, useState } from 'react'
import { fetchNoticeSyncStatus, runNoticeSyncNow } from '../../lib/api.js'
import { IconAlert, IconInfo } from '../common/Icons.jsx'
import StatTile from './StatTile.jsx'
import { formatKst } from './adminFormat.js'

function syncText(r) {
  if (!r) return '아직 채운 적이 없어요.'
  if (r.error) return `오류: ${r.error}`
  if (r.skipped) return r.skipped
  if (r.mode === 'full') return `전체 ${r.saved.toLocaleString('ko-KR')}건 동기화${r.removed ? ` (${r.removed}건 정리)` : ''}`
  return r.new ? `새 공지 ${r.new}건 추가` : '새 공지 없음'
}

/** 공지사항 DB 동기화 상태 및 수동 동기화 */
export default function AdminNotices({ notify }) {
  const [status, setStatus] = useState({ state: 'loading' })
  const [busy, setBusy] = useState(false)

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
    try {
      const r = await runNoticeSyncNow()
      notify(`공지 동기화 완료 · ${syncText(r)}`)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
      load()
    }
  }

  const d = status.data
  const sync = d?.sync

  return (
    <section className="adm-section" aria-labelledby="adm-notices-title">
      <div className="adm-section-head">
        <div>
          <h2 id="adm-notices-title">공지 동기화</h2>
          <p>매시간 새 공지 · 하루 1회 전체 갱신</p>
        </div>
        {d && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={syncNow} disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            지금 동기화
          </button>
        )}
      </div>

      {status.state === 'loading' && <p className="adm-empty">불러오는 중…</p>}
      {status.state === 'error' && (
        <div className="notice notice-danger" role="alert">
          <IconAlert width={18} height={18} />
          <p>{status.message}</p>
        </div>
      )}

      {d && (
        <div className="adm-stack">
          {!d.jobConfigured && (
            <div className="notice notice-warning">
              <IconInfo width={18} height={18} />
              <p>서버에 NOTICE_JOB_SECRET 이 설정되지 않아 자동 동기화가 꺼져 있어요.</p>
            </div>
          )}

          <div className="adm-stats-row">
            <StatTile label="저장된 공지" value={sync ? sync.count : '—'} sub={sync ? syncText(sync.last_result) : '표 미생성'} />
            <StatTile label="마지막 동기화" value={sync?.synced_at ? formatKst(sync.synced_at) : '—'} />
          </div>
        </div>
      )}
    </section>
  )
}
