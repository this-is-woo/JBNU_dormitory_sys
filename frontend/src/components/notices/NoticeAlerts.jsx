import { useEffect, useRef, useState } from 'react'
import {
  MAX_KEYWORDS,
  MAX_KEYWORD_LENGTH,
  SUGGESTED_KEYWORDS,
  cleanKeywords,
  fetchMyKeywords,
  saveMyKeywords,
  turnOffKeywords,
} from '../../lib/noticeAlerts.js'
import { pushHelp, pushPermission, pushSupport, pushUnavailable } from '../../lib/push.js'
import { IconBell, IconClose, IconPlus } from '../common/Icons.jsx'
import PushHelpAction from '../common/PushHelpAction.jsx'

/**
 * 공지사항 위 "키워드 알림" 칸.
 *   꺼져 있음 → 한 줄 소개 + [키워드 알림 받기] · 켜져 있음 → 등록한 키워드 + [수정] · 수정 중 → 키워드 넣고 빼기 + [저장]
 *   알림을 받을 수 없는 곳(카카오톡 안 · 아이폰 Safari 등)이면 받을 수 있는 브라우저로 안내한다.
 */
export default function NoticeAlerts() {
  const support = pushSupport()
  const [saved, setSaved] = useState(null) // null: 확인 중, [] 꺼짐
  const [draft, setDraft] = useState(null) // 수정 중인 키워드 (null 이면 보기)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    if (support !== 'supported') return setSaved([])
    let active = true
    fetchMyKeywords()
      .then((k) => active && setSaved(k))
      .catch(() => active && setSaved([]))
    return () => {
      active = false
    }
  }, [support])

  useEffect(() => {
    if (draft) inputRef.current?.focus()
  }, [draft === null]) // eslint-disable-line react-hooks/exhaustive-deps

  if (support === 'off') return null

  const editing = draft !== null
  const on = saved?.length > 0

  function startEdit() {
    setMessage('')
    setDraft(saved?.length ? [...saved] : [])
  }

  function add(word) {
    const next = cleanKeywords([...(draft ?? []), word])
    if (next.length > MAX_KEYWORDS) return setMessage(`키워드는 ${MAX_KEYWORDS}개까지 등록할 수 있어요.`)
    setMessage('')
    setDraft(next)
  }

  function addInput(e) {
    e.preventDefault()
    const word = input.trim()
    if (!word) return
    if (word.length > MAX_KEYWORD_LENGTH) return setMessage(`키워드는 ${MAX_KEYWORD_LENGTH}자까지 쓸 수 있어요.`)
    add(word)
    setInput('')
  }

  async function save() {
    // 입력칸에 남은 단어도 함께
    const pending = input.trim()
    const list = pending ? cleanKeywords([...draft, pending]) : draft
    if (!list.length) return setMessage('키워드를 하나 이상 넣어 주세요.')
    setBusy(true)
    setMessage('')
    try {
      const { keywords, permission } = await saveMyKeywords(list)
      if (permission !== 'granted') {
        setMessage(
          permission === 'denied'
            ? '알림이 차단되어 있어요. 브라우저(또는 휴대폰) 설정에서 이 사이트의 알림을 허용해 주세요.'
            : '알림을 허용해야 받을 수 있어요.',
        )
        return
      }
      setSaved(keywords)
      setDraft(null)
      setInput('')
      setMessage('저장했어요. 새 공지 제목에 키워드가 있으면 알려 드릴게요.')
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function turnOff() {
    setBusy(true)
    setMessage('')
    try {
      await turnOffKeywords()
      setSaved([])
      setDraft(null)
      setMessage('키워드 알림을 껐어요.')
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  // 알림을 받을 수 없는 곳
  if (pushUnavailable(support)) {
    const help = pushHelp(support)
    return (
      <section className="na-card is-help" aria-label="키워드 알림">
        <span className="na-icon" aria-hidden="true">
          <IconBell width={18} height={18} />
        </span>
        <div className="na-body">
          <strong>키워드 알림</strong>
          <p>{help.message}</p>
          <PushHelpAction action={help.action} />
        </div>
      </section>
    )
  }

  return (
    <section className={`na-card${on ? ' is-on' : ''}`} aria-labelledby="na-title">
      <span className="na-icon" aria-hidden="true">
        <IconBell width={18} height={18} />
      </span>
      <div className="na-body">
        <div className="na-head">
          <strong id="na-title">키워드 알림 {on && !editing && <span className="na-badge">켜짐</span>}</strong>
          {!editing && saved !== null && (
            <button type="button" className={`btn btn-sm ${on ? 'btn-ghost' : 'btn-primary'}`} onClick={startEdit}>
              {on ? '수정' : '키워드 알림 받기'}
            </button>
          )}
        </div>

        {!editing &&
          (on ? (
            <ul className="na-chips" aria-label="등록한 키워드">
              {saved.map((k) => (
                <li key={k} className="na-chip">
                  {k}
                </li>
              ))}
            </ul>
          ) : (
            <p>등록한 단어가 제목에 들어간 새 공지가 올라오면 휴대폰 알림으로 알려 드려요. 1시간마다 확인해요.</p>
          ))}

        {editing && (
          <div className="na-editor">
            <form className="na-input" onSubmit={addInput}>
              <input
                ref={inputRef}
                className="input"
                value={input}
                maxLength={MAX_KEYWORD_LENGTH}
                placeholder="예: 충원, 합격자 발표"
                aria-label="키워드"
                onChange={(e) => setInput(e.target.value)}
              />
              <button type="submit" className="btn btn-secondary" aria-label="키워드 추가">
                <IconPlus width={16} height={16} />
                추가
              </button>
            </form>

            {draft.length > 0 && (
              <ul className="na-chips" aria-label="등록할 키워드">
                {draft.map((k) => (
                  <li key={k} className="na-chip is-removable">
                    {k}
                    <button type="button" aria-label={`${k} 빼기`} onClick={() => setDraft(draft.filter((x) => x !== k))}>
                      <IconClose width={12} height={12} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="na-suggest">
              <span>자주 쓰는 키워드</span>
              <ul>
                {SUGGESTED_KEYWORDS.filter((k) => !draft.some((d) => d.toLowerCase() === k.toLowerCase())).map((k) => (
                  <li key={k}>
                    <button type="button" className="na-suggest-btn" onClick={() => add(k)}>
                      + {k}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="na-actions">
              {on && (
                <button type="button" className="btn btn-ghost btn-sm na-off" onClick={turnOff} disabled={busy}>
                  알림 끄기
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft(null)} disabled={busy}>
                취소
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={busy}>
                {busy && <span className="spinner" aria-hidden="true" />}
                {on ? '저장' : '알림 받기'}
              </button>
            </div>
            {pushPermission() === 'denied' && !message && (
              <p className="na-warn">이 기기는 알림이 차단되어 있어요. 브라우저(또는 휴대폰) 설정에서 허용해 주세요.</p>
            )}
          </div>
        )}

        {message && (
          <p className="na-message" role="status">
            {message}
          </p>
        )}
      </div>
    </section>
  )
}
