import { useEffect, useMemo, useState } from 'react'
import { findCollege, koCompare } from '../../data/colleges.js'
import { fetchFirstScores } from '../../lib/admin.js'
import { IconAlert } from '../common/Icons.jsx'
import ScoreHistogram, { toBins } from './ScoreHistogram.jsx'
import StatTile from './StatTile.jsx'
import TrendChart from './TrendChart.jsx'
import { formatCount, formatGpa } from './adminFormat.js'

const PERIODS = [
  { value: '', label: '전체 기간' },
  { value: '90', label: '최근 90일' },
  { value: '30', label: '최근 30일' },
  { value: '7', label: '최근 7일' },
]
const GENDERS = [
  { value: '', label: '남녀 전체' },
  { value: '남', label: '남자' },
  { value: '여', label: '여자' },
]

const round2 = (x) => Math.round(x * 100) / 100
const mean = (v) => (v.length ? round2(v.reduce((s, x) => s + x, 0) / v.length) : null)
function median(v) {
  if (!v.length) return null
  const s = [...v].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return round2(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2)
}
const formatScore = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—')
const kstDay = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date(iso))

function dailyNew(items) {
  const counts = new Map()
  items.forEach((i) => counts.set(kstDay(i.createdAt), (counts.get(kstDay(i.createdAt)) ?? 0) + 1))
  return Array.from({ length: 14 }, (_, k) => {
    const day = kstDay(new Date(Date.now() - (13 - k) * 86400000).toISOString())
    return { day, value: counts.get(day) ?? 0 }
  })
}

function byCollege(items) {
  const groups = new Map()
  items.forEach((i) => groups.set(i.collegeCode, [...(groups.get(i.collegeCode) ?? []), i]))
  return [...groups]
    .map(([code, list]) => ({
      code,
      name: findCollege(code)?.name ?? code,
      n: list.length,
      score: mean(list.map((i) => i.convertedScore).filter(Number.isFinite)),
      gpa: mean(list.map((i) => i.gpa).filter(Number.isFinite)),
    }))
    .sort((a, b) => b.n - a.n || koCompare(a.name, b.name))
}

/** IP별 첫 환산점수 분포 (같은 IP에서 여러 번 계산해도 최초 1건만 집계) */
export default function AdminFirstScores() {
  const [days, setDays] = useState('')
  const [gender, setGender] = useState('')
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    let active = true
    setState((s) => ({ ...s, loading: true }))
    fetchFirstScores({ days: days ? Number(days) : null, gender: gender || null })
      .then((data) => active && setState({ status: 'ready', data, loading: false }))
      .catch((err) => active && setState({ status: 'error', message: err.message }))
    return () => {
      active = false
    }
  }, [days, gender])

  const view = useMemo(() => {
    if (state.status !== 'ready') return null
    const { items } = state.data
    const scores = items.map((i) => i.convertedScore).filter(Number.isFinite)
    return {
      scores,
      bins: toBins(scores, 2),
      daily: dailyNew(items),
      colleges: byCollege(items),
    }
  }, [state])

  return (
    <div className="adm-stack">
      <div className="adm-toolbar">
        <p className="adm-hint">같은 IP 기준 최초 1건만 집계</p>
        <div className="adm-selects">
          <select className="select adm-select" aria-label="기간" value={days} onChange={(e) => setDays(e.target.value)}>
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <select className="select adm-select" aria-label="성별" value={gender} onChange={(e) => setGender(e.target.value)}>
            {GENDERS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state.status === 'error' && (
        <div className="notice notice-danger" role="alert">
          <IconAlert width={18} height={18} />
          <p>{state.message}</p>
        </div>
      )}
      {state.status === 'loading' && <p className="adm-empty">불러오는 중…</p>}

      {view && (
        <div className={`adm-stack${state.loading ? ' is-loading' : ''}`}>
          <div className="adm-stats-row is-three">
            <StatTile label="고유 IP" value={state.data.total} sub={`전체 ${formatCount(state.data.records)}건 중`} />
            <StatTile label="평균 환산점수" value={formatScore(mean(view.scores))} />
            <StatTile label="중앙값" value={formatScore(median(view.scores))} />
          </div>

          {view.scores.length === 0 ? (
            <p className="adm-empty">조건에 맞는 기록이 없어요.</p>
          ) : (
            <>
              <ScoreHistogram title="환산점수 분포 (2점 구간)" bins={view.bins} total={view.scores.length} />
              <TrendChart title="일별 신규 IP" unit="명" data={view.daily} />

              <section className="adm-section" aria-labelledby="adm-first-colleges">
                <div className="adm-section-head">
                  <h3 id="adm-first-colleges">단과대학별</h3>
                </div>
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th scope="col">단과대학</th>
                        <th scope="col" className="is-num">
                          IP 수
                        </th>
                        <th scope="col" className="is-num">
                          평균 점수
                        </th>
                        <th scope="col" className="is-num">
                          평균 학점
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {view.colleges.map((c) => (
                        <tr key={c.code}>
                          <th scope="row">{c.name}</th>
                          <td className="is-num tabular">{formatCount(c.n)}</td>
                          <td className="is-num tabular">{formatScore(c.score)}</td>
                          <td className="is-num tabular">{formatGpa(c.gpa)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  )
}
