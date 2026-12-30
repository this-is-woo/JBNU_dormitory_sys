import { useEffect, useMemo, useState } from 'react'
import { findCollege, koCompare } from '../../data/colleges.js'
import { fetchGpaStats } from '../../lib/admin.js'
import { IconAlert } from '../common/Icons.jsx'
import GpaRangeChart, { SMALL_SAMPLE } from './GpaRangeChart.jsx'
import StatTile from './StatTile.jsx'
import { formatCount, formatGpa, formatGpaRange } from './adminFormat.js'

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
const SORTS = [
  { value: 'mean', label: '평균 높은 순' },
  { value: 'count', label: '기록 많은 순' },
  { value: 'name', label: '이름순' },
]

const byName = (a, b) => koCompare(a.name, b.name)
const isSparse = (r) => r.n < SMALL_SAMPLE

function sortRows(rows, sort) {
  if (sort === 'name') return [...rows].sort(byName)
  if (sort === 'count') return [...rows].sort((a, b) => b.n - a.n || byName(a, b))
  return [...rows].sort((a, b) => Number(isSparse(a)) - Number(isSparse(b)) || b.mean - a.mean || byName(a, b))
}

function StatsTable({ overall, rows }) {
  const cells = (s) => (
    <>
      <td className="is-num tabular">{formatCount(s.n)}</td>
      <td className="is-num tabular">{formatGpa(s.mean)}</td>
      <td className="is-num tabular">{formatGpa(s.median)}</td>
      <td className="is-num tabular">{formatGpa(s.q1)}</td>
      <td className="is-num tabular">{formatGpa(s.q3)}</td>
      <td className="is-num tabular">{formatGpa(s.min)}</td>
      <td className="is-num tabular">{formatGpa(s.max)}</td>
    </>
  )
  return (
    <details className="adm-table-toggle">
      <summary>표로 보기</summary>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th scope="col">단과대학</th>
              <th scope="col" className="is-num">기록</th>
              <th scope="col" className="is-num">평균</th>
              <th scope="col" className="is-num">중앙값</th>
              <th scope="col" className="is-num">하위 25%</th>
              <th scope="col" className="is-num">상위 25%</th>
              <th scope="col" className="is-num">최저</th>
              <th scope="col" className="is-num">최고</th>
            </tr>
          </thead>
          <tbody>
            <tr className="is-total">
              <th scope="row">전체</th>
              {cells(overall)}
            </tr>
            {rows.map((r) => (
              <tr key={r.code}>
                <th scope="row">{r.name}</th>
                {cells(r)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

export default function AdminGpaStats() {
  const [days, setDays] = useState('')
  const [gender, setGender] = useState('')
  const [onePerClient, setOnePerClient] = useState(true)
  const [sort, setSort] = useState('mean')
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    let active = true
    setState((s) => ({ ...s, loading: true }))
    fetchGpaStats({ days: days ? Number(days) : null, gender: gender || null, onePerClient })
      .then((data) => active && setState({ status: 'ready', data, loading: false }))
      .catch((err) => active && setState({ status: 'error', message: err.message }))
    return () => {
      active = false
    }
  }, [days, gender, onePerClient])

  const data = state.data
  const rows = useMemo(
    () => sortRows((data?.colleges ?? []).map((c) => ({ ...c, name: findCollege(c.code)?.name ?? c.code })), sort),
    [data, sort],
  )

  return (
    <div className="adm-stack">
      <div className="adm-toolbar">
        <label className="adm-check">
          <input type="checkbox" checked={onePerClient} onChange={(e) => setOnePerClient(e.target.checked)} />
          <span>같은 IP 최근 1건만</span>
        </label>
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

      {state.status === 'ready' && (
        <div className={`adm-stack${state.loading ? ' is-loading' : ''}`}>
          {data.total === 0 ? (
            <p className="adm-empty">조건에 맞는 기록이 없어요.</p>
          ) : (
            <>
              <div className="adm-stats-row is-three">
                <StatTile
                  label="집계 기록"
                  value={data.total}
                  sub={onePerClient && data.repeatExcluded > 0 ? `반복 ${formatCount(data.repeatExcluded)}건 제외` : undefined}
                />
                <StatTile label="평균 학점" value={formatGpa(data.overall.mean)} sub={`중앙값 ${formatGpa(data.overall.median)}`} />
                <StatTile label="가운데 50%" value={formatGpaRange(data.overall.q1, data.overall.q3)} />
              </div>

              <section className="adm-section" aria-labelledby="adm-gpa-colleges-title">
                <div className="adm-section-head">
                  <h3 id="adm-gpa-colleges-title">단과대학별 분포</h3>
                  <select className="select adm-select" aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value)}>
                    {SORTS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <GpaRangeChart rows={rows} labelledBy="adm-gpa-colleges-title" />
                {rows.some(isSparse) && (
                  <p className="adm-hint">표본이 {SMALL_SAMPLE}건 미만인 단과대학은 흐리게 표시했어요.</p>
                )}
                <StatsTable overall={data.overall} rows={rows} />
              </section>
            </>
          )}
        </div>
      )}
    </div>
  )
}
