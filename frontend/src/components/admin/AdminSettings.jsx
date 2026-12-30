import { useState } from 'react'
import { setSupportEnabled } from '../../lib/admin.js'
import { useSiteSettings } from '../../lib/siteSettings.js'

/** 사이트 설정: 후원 메뉴 켜기/끄기 */
export default function AdminSettings({ notify }) {
  const { supportEnabled } = useSiteSettings()
  const [saving, setSaving] = useState(false)

  async function toggle() {
    if (saving) return
    const next = !supportEnabled
    setSaving(true)
    try {
      await setSupportEnabled(next)
      notify(next ? '후원 메뉴를 켰어요.' : '후원 메뉴를 껐어요.')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="adm-section" aria-labelledby="adm-settings-title">
      <div className="adm-section-head">
        <h2 id="adm-settings-title">사이트 설정</h2>
      </div>

      <div className="adm-setting">
        <div className="adm-setting-text">
          <strong id="adm-setting-support">후원 메뉴 (삼각김밥 사주기)</strong>
          <p>{supportEnabled ? '메뉴와 후원 페이지가 노출 중이에요.' : '메뉴와 후원 페이지가 숨겨져 있어요.'}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={supportEnabled}
          aria-labelledby="adm-setting-support"
          className={`adm-switch${supportEnabled ? ' is-on' : ''}`}
          disabled={saving}
          onClick={toggle}
        >
          <span className="adm-switch-knob" />
        </button>
      </div>
    </section>
  )
}
