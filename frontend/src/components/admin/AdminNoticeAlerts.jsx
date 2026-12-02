import { useCallback, useEffect, useState } from 'react'
import { fetchNoticeAlertStatus, runNoticeAlertsNow, sendPreviewPush, sendTestPush } from '../../lib/api.js'
import { pushHelp, pushSupport, pushUnavailable, subscribePush } from '../../lib/push.js'
import { IconAlert, IconInfo } from '../common/Icons.jsx'
import StatTile from './StatTile.jsx'
import { formatKst } from './adminFormat.js'

const PUSH_STATUS = { sent: '보냈어요', gone: '이 기기는 더 이상 알림을 받지 않아요 (구독 만료)', failed: '보내지 못했어요' }

/** 마지막 실행 결과 한 줄 */
function resultText(r) {
  if (!r) return '아직 실행한 적이 없어요.'
  if (r.error) return `오류: ${r.error}`
  if (r.skipped) return r.skipped
  if (r.initialized) return '처음 실행: 지금까지의 공지를 "이미 본 것"으로 기록했어요 (알림은 보내지 않음).'
  if (!r.new) return '새 공지가 없었어요.'
  return `새 공지 ${r.new}개 · 알림 받은 기기 ${r.devices}대 · 보낸 알림 ${r.sent}개${r.failed ? ` · 실패 ${r.failed}` : ''}${
    r.removed ? ` · 만료된 기기 ${r.removed}대 정리` : ''
  }`
}

/** 공지 목록 채우기 결과 한 줄 (backend/app/services/notice_sync.py) */
function syncText(r) {
  if (!r) return '아직 채운 적이 없어요.'
  if (r.error) return `오류: ${r.error}`
  if (r.skipped) return r.skipped
  if (r.mode === 'full') return `전체 ${r.saved.toLocaleString('ko-KR')}개를 새로 채웠어요${r.removed ? ` (지워진 글 ${r.removed}개 정리)` : ''}.`
  return r.new ? `새 공지 ${r.new}개를 넣었어요.` : '새 공지가 없었어요.'
}

/**
 * [알림] 탭: 공지 키워드 알림의 상태와 테스트
 *   · 상태: 서버에 알림 키 · 예약 비밀 값이 있는지, 알림을 켠 기기 수, 마지막 확인 시각과 결과
 *   · [지금 확인] 1시간을 기다리지 않고 바로 한 번 확인 · 발송
 *   · [이 기기로 테스트 알림] · [최근 공지로 미리 보내기] (이 기기의 키워드 · 공지 탭에서 등록)
 */
export default function AdminNoticeAlerts({ notify }) {
  const [status, setStatus] = useState({ state: 'loading' })
  const [busy, setBusy] = useState('')
  const [lastAction, setLastAction] = useState('')
  const support = pushSupport()

  const load = useCallback(() => {
    fetchNoticeAlertStatus()
      .then((data) => setStatus({ state: 'ready', data }))
      .catch((err) => setStatus({ state: 'error', message: err.message }))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function act(name, fn) {
    setBusy(name)
    setLastAction('')
    try {
      const text = await fn()
      setLastAction(text)
      notify(text)
    } catch (err) {
      setLastAction(err.message)
      notify(err.message, 'error')
    } finally {
      setBusy('')
      load()
    }
  }

  // 이 기기의 구독 (없으면 권한을 묻고 만든다: 버튼을 누른 순간이라 권한 창이 뜰 수 있다)
  async function deviceSubscription() {
    const { permission, subscription } = await subscribePush()
    if (!subscription) {
      throw new Error(permission === 'denied' ? '이 기기는 알림이 차단되어 있어요. 브라우저 설정에서 허용해 주세요.' : '알림을 허용해야 보낼 수 있어요.')
    }
    return subscription
  }

  const runNow = () =>
    act('run', async () => {
      const r = await runNoticeAlertsNow()
      return `확인했어요. 공지 목록: ${syncText(r.sync)} 알림: ${resultText(r)}`
    })
  const test = () =>
    act('test', async () => {
      const { status: s } = await sendTestPush(await deviceSubscription())
      return `테스트 알림: ${PUSH_STATUS[s] ?? s}`
    })
  const preview = () =>
    act('preview', async () => {
      const r = await sendPreviewPush(await deviceSubscription())
      if (!r.keywords?.length) return '이 기기에 등록한 키워드가 없어요. 공지사항 탭에서 키워드를 먼저 등록해 주세요.'
      if (!r.matched) return `최근 공지(1쪽) 중 키워드(${r.keywords.join(', ')})가 들어간 글이 없어요.`
      return `미리 보기: "${r.matched.title}" — ${PUSH_STATUS[r.status] ?? r.status}`
    })

  const d = status.data
  const st = d?.state ?? {}
  const sync = d?.sync

  return (
    <section className="adm-panel" aria-labelledby="adm-alerts-title">
      <div className="adm-panel-head">
        <h2 id="adm-alerts-title">공지 키워드 알림</h2>
        <p>1시간마다 생활관 공지 1쪽을 새로 읽어, 새 공지 제목에 키워드가 있는 기기로 알림을 보내요. 한 번에 한 기기로 최대 3개.</p>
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
          {(!d.pushConfigured || !d.jobConfigured) && (
            <div className="notice notice-warning">
              <IconInfo width={18} height={18} />
              <p>
                {!d.pushConfigured && '서버(Render)에 VAPID_PUBLIC_KEY · VAPID_PRIVATE_KEY 가 없어 알림을 보낼 수 없어요. '}
                {!d.jobConfigured && '서버에 NOTICE_JOB_SECRET 이 없어 1시간마다 자동 확인이 동작하지 않아요. '}
                README 의 "⑥ 공지 키워드 알림" 순서대로 설정해 주세요.
              </p>
            </div>
          )}

          <div className="adm-stats-row">
            <StatTile label="알림을 켠 기기" value={d.subscriptions} sub="키워드를 등록한 브라우저 수" />
            <StatTile label="마지막 확인" value={st.last_run_at ? formatKst(st.last_run_at) : '—'} sub={`확인한 공지 번호 ${st.last_notice_id ?? '—'}`} />
          </div>

          <p className="adm-alerts-result">마지막 결과: {resultText(st.last_result)}</p>

          {/* 공지 탭은 이 목록(Supabase 표)을 바로 읽는다. 비어 있으면 서버가 생활관 홈페이지를 그때그때 읽어 느리다 */}
          <div className="adm-stats-row">
            <StatTile
              label="저장된 공지"
              value={sync ? sync.count.toLocaleString('ko-KR') : '—'}
              sub={sync ? '공지 탭이 바로 읽는 목록' : '표가 없어요 (마이그레이션 20261202 실행 필요)'}
            />
            <StatTile label="마지막 채움" value={sync?.synced_at ? formatKst(sync.synced_at) : '—'} sub="1시간마다 새 공지 · 하루 한 번 전체" />
          </div>
          {sync && <p className="adm-alerts-result">공지 목록: {syncText(sync.last_result)}</p>}

          <div className="adm-alerts-actions">
            <button type="button" className="btn btn-secondary" onClick={runNow} disabled={Boolean(busy)}>
              {busy === 'run' && <span className="spinner" aria-hidden="true" />}
              지금 확인
            </button>
            {support === 'supported' && (
              <>
                <button type="button" className="btn btn-secondary" onClick={test} disabled={Boolean(busy)}>
                  {busy === 'test' && <span className="spinner" aria-hidden="true" />}이 기기로 테스트 알림
                </button>
                <button type="button" className="btn btn-secondary" onClick={preview} disabled={Boolean(busy)}>
                  {busy === 'preview' && <span className="spinner" aria-hidden="true" />}최근 공지로 미리 보내기
                </button>
              </>
            )}
          </div>
          {pushUnavailable(support) && <p className="adm-alerts-result">이 기기: {pushHelp(support).message}</p>}
          {lastAction && (
            <p className="adm-alerts-result" role="status">
              {lastAction}
            </p>
          )}
          <p className="adm-alerts-note">
            [지금 확인]은 진짜 이용자에게도 알림을 보내요 (새 공지가 있을 때만). [미리 보기]는 이 기기에만 보내요.
          </p>
        </div>
      )}
    </section>
  )
}
