import { useEffect, useMemo, useState } from 'react'
import { findCollege, koCompare } from '../../data/colleges.js'
import { fetchFirstScores } from '../../lib/admin.js'
import ChoiceGroup from '../common/ChoiceGroup.jsx'
import { IconAlert, IconInfo } from '../common/Icons.jsx'
import ScoreHistogram, { toBins } from './ScoreHistogram.jsx'
import StatTile from './StatTile.jsx'
import TrendChart, { dayLabel } from './TrendChart.jsx'
import { formatCount, formatGpa } from './adminFormat.js'

const PERIODS = [
  { value: null, label: '전체 기간' },
  { value: 90, label: '최근 90일' },
  { value: 30, label: '최근 30일' },
  { value: 7, label: '최근 7일' },
]
const GENDERS = [
  { value: null, label: '남녀 전체' },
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

/** 최근 14일 동안 날마다 처음 온 IP 수 */
function dailyNew(items) {
  const counts = new Map()
  items.forEach((i) => counts.set(kstDay(i.createdAt), (counts.get(kstDay(i.createdAt)) ?? 0) + 1))
  return Array.from({ length: 14 }, (_, k) => {
    const day = kstDay(new Date(Date.now() - (13 - k) * 86400000).toISOString())
    return { day, value: counts.get(day) ?? 0 }
  })
}

/** 단과대학별: IP 수 · 평균 환산점수 · 평균 학점 (많은 순) */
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

/**
 * [첫 계산] 탭: 같은 IP 에서 처음 남긴 환산점수 계산 기록만 모아 분포를 본다
 * (한 사람이 값을 바꿔 가며 여러 번 계산한 기록은 빼고, 처음 입력한 점수만)
 */
export default function AdminFirstScores() {
  const [days, setDays] = useState(null)
  const [gender, setGender] = useState(null)
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    let active = true
    setState((s) => ({ ...s, loading: true }))
    fetchFirstScores({ days, gender })
      .then((data) => active && setState({ status: 'ready', data }))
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
    <section className="adm-panel" aria-labelledby="adm-first-title">
      <div className="adm-panel-head">
        <h2 id="adm-first-title">IP별 첫 환산점수</h2>
        <p>
          같은 IP 에서 여러 번 계산해도 <b>가장 처음 1건</b>만 모았어요. 한 사람이 값을 바꿔 가며 눌러 본 기록이 빠져서 실제로 온 사람들의
          점수 분포에 가까워요. 기간은 그 IP 가 처음 계산한 날 기준이에요.
        </p>
      </div>

      <div className="adm-gpa-filters">
        <ChoiceGroup label="기간" size="sm" options={PERIODS} value={days} onChange={setDays} />
        <ChoiceGroup label="성별" size="sm" options={GENDERS} value={gender} onChange={setGender} />
      </div>

      {state.status === 'error' && (
        <div className="notice notice-danger" role="alert">
          <IconAlert width={18} height={18} />
          <p>{state.message}</p>
        </div>
      )}
      {state.status === 'loading' && <p className="adm-empty">불러오는 중…</p>}

      {view && (
        <div className={`adm-gpa${state.loading ? ' is-loading' : ''}`}>
          <div className="adm-stats-row">
            <StatTile label="처음 온 IP" value={state.data.total} sub="= 첫 계산 기록 수" />
            <StatTile label="평균 환산점수" value={formatScore(mean(view.scores))} sub="첫 계산 기준" />
            <StatTile label="중앙값" value={formatScore(median(view.scores))} sub="가운데 사람의 점수" />
            <StatTile
              label="뺀 반복 기록"
              value={Math.max(0, state.data.records - state.data.total)}
              sub={`같은 조건 전체 ${formatCount(state.data.records)}건 중`}
            />
          </div>

          {state.data.noKey > 0 && (
            <div className="notice">
              <IconInfo width={18} height={18} />
              <p>IP 키를 남기기 전의 기록 {formatCount(state.data.noKey)}건은 같은 사람인지 알 수 없어 넣지 않았어요.</p>
            </div>
          )}

          {view.scores.length === 0 ? (
            <p className="adm-empty">이 조건의 기록이 없어요.</p>
          ) : (
            <>
              <div className="adm-section">
                <ScoreHistogram title="환산점수 분포 (2점 구간)" bins={view.bins} total={view.scores.length} />
              </div>

              <div className="adm-trends">
                <TrendChart title="날마다 처음 온 IP" unit="명" data={view.daily} />
              </div>

              <div className="adm-section">
                <div className="adm-section-head">
                  <h3>단과대학별</h3>
                  <p>처음 온 IP 가 많은 순</p>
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
                          평균 환산점수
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
              </div>

              <details className="adm-table-toggle">
                <summary>날짜별 표로 보기</summary>
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th scope="col">날짜</th>
                        <th scope="col" className="is-num">
                          처음 온 IP
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...view.daily].reverse().map((d) => (
                        <tr key={d.day}>
                          <th scope="row">{dayLabel(d.day)}</th>
                          <td className="is-num tabular">{formatCount(d.value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </div>
      )}
    </section>
  )
}
