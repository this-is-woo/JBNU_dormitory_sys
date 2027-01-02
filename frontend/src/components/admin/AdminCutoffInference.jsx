import { useEffect, useMemo, useRef, useState } from 'react'
import { CURRENT_STUDENT_RATIO, DORM_CAPACITIES, TO_SOURCE_META } from '../../data/dormCapacities.js'
import { fetchFirstScores } from '../../lib/admin.js'
import {
  ALL_COLLEGES_CODE,
  PLACE_RATIO_PRESETS,
  SMALL_SAMPLE,
  buildRankedPlacements,
} from '../../lib/cutoffInference.js'
import { IconAlert, IconInfo } from '../common/Icons.jsx'
import StatTile from './StatTile.jsx'
import { formatCount, formatGpa } from './adminFormat.js'

const PERIODS = [
  { value: '', label: '전체 기간' },
  { value: '90', label: '최근 90일' },
  { value: '30', label: '최근 30일' },
  { value: '7', label: '최근 7일' },
]

const GENDERS = ['남', '여']
const GRADES = [
  { value: '', label: '전체 학년' },
  { value: '1학년', label: '1학년' },
  { value: '2학년', label: '2학년' },
  { value: '3학년', label: '3학년' },
  { value: '4학년', label: '4학년' },
  { value: '대학원', label: '대학원' },
]

const formatScore = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—')
const formatRankRange = (start, end) => (start === end ? `${start}등` : `${start}~${end}등`)

function OfficialToDetails({ gender }) {
  const rows = DORM_CAPACITIES.filter((d) => d.byGender[gender]).map((d) => {
    const info = d.byGender[gender]
    return {
      code: d.code,
      name: d.name,
      type: `${d.type}타입`,
      totalDomestic: info.totalDomestic,
      currentEst: Math.max(1, Math.round(info.totalDomestic * CURRENT_STUDENT_RATIO)),
      roomDetail: info.roomDetail,
      note: d.note,
    }
  })

  return (
    <details className="adm-table-toggle adm-infer-ref">
      <summary>호관별 공식 TO · 배치 기준 · 출처</summary>
      <div className="adm-infer-ref-body">
        <div className="adm-infer-rules">
          <h4>배치 방식</h4>
          <p className="adm-hint">
            선택한 단과대학·성별의 첫 계산 점수를 높은 순으로 줄세워, 인기 호관부터 공식 재학생 추정 TO(45%) 비중대로
            순차 배치합니다. 각 호관에 마지막으로 들어간 등수의 실제 점수가 그대로 합격선으로 표시돼요.
          </p>
          <p className="adm-hint">{TO_SOURCE_META.upcomingNote}</p>
        </div>

        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">호관 ({gender})</th>
                <th scope="col">타입</th>
                <th scope="col" className="is-num">
                  내국인 정원
                </th>
                <th scope="col" className="is-num">
                  재학생 TO (45%)
                </th>
                <th scope="col">호실 구성 · 비고</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code}>
                  <th scope="row">{r.name}</th>
                  <td>{r.type}</td>
                  <td className="is-num tabular">{formatCount(r.totalDomestic)}명</td>
                  <td className="is-num tabular">약 {formatCount(r.currentEst)}명</td>
                  <td className="adm-muted">
                    {r.roomDetail} · {r.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="adm-infer-sources">
          {TO_SOURCE_META.sources.map((s) => (
            <a key={s.url} href={s.url} target="_blank" rel="noreferrer">
              {s.label} ↗
            </a>
          ))}
        </div>
      </div>
    </details>
  )
}

function AllCollegesOverview({ result, activeCode, onPick }) {
  const rows = result.activeColleges.filter((c) => c.code !== 'medicine' && c.code !== 'nursing' && c.code !== 'law')
  if (!rows.length) return null

  const dorms = result.generalDorms

  return (
    <details className="adm-table-toggle">
      <summary>일반 단과대학 한눈에 비교 ({rows.length}개)</summary>
      <div className="adm-table-wrap">
        <table className="adm-table adm-infer-table">
          <thead>
            <tr>
              <th scope="col" className="is-sticky">
                단과대학
              </th>
              <th scope="col" className="is-num">
                인원
              </th>
              <th scope="col" className="is-num">
                평균
              </th>
              {dorms.map((d) => (
                <th key={d.id} scope="col" className="is-num">
                  {d.shortName}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const byDorm = new Map(c.placements.map((p) => [p.id, p]))
              const isSelected = c.code === activeCode
              return (
                <tr
                  key={c.code}
                  className={`adm-infer-row${c.n < SMALL_SAMPLE ? ' is-low' : ''}${isSelected ? ' is-selected' : ''}`}
                  onClick={() => onPick(c.code)}
                >
                  <th scope="row" className="is-sticky">
                    <button
                      type="button"
                      className="adm-infer-row-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        onPick(c.code)
                      }}
                    >
                      {c.name}
                    </button>
                  </th>
                  <td className="is-num tabular">{formatCount(c.n)}</td>
                  <td className="is-num tabular">{formatScore(c.score.mean)}</td>
                  {dorms.map((d) => {
                    const p = byDorm.get(d.id)
                    return (
                      <td key={d.id} className="is-num tabular">
                        {p?.cutoff != null ? formatScore(p.cutoff) : '—'}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </details>
  )
}

/** 첫 계산 데이터를 높은 점수순으로 줄세워 인기 호관부터 TO 비중대로 배치한 합격선 */
export default function AdminCutoffInference() {
  const [gender, setGender] = useState('남')
  const [grade, setGrade] = useState('')
  const [collegeCode, setCollegeCode] = useState('')
  const [days, setDays] = useState('')
  const [placeRatio, setPlaceRatio] = useState('1')
  const [state, setState] = useState({ status: 'loading' })
  const topRef = useRef(null)

  useEffect(() => {
    let active = true
    setState((s) => ({ ...s, loading: true }))
    fetchFirstScores({ days: days ? Number(days) : null, gender })
      .then((data) => active && setState({ status: 'ready', data, gender, loading: false }))
      .catch((err) => active && setState({ status: 'error', message: err.message }))
    return () => {
      active = false
    }
  }, [days, gender])

  const result = useMemo(() => {
    if (state.status !== 'ready') return null
    return buildRankedPlacements(state.data.items, { gender: state.gender, grade, placeRatio: Number(placeRatio) })
  }, [state, grade, placeRatio])

  const defaultCode = useMemo(() => {
    if (!result) return ''
    return result.activeColleges[0]?.code ?? ALL_COLLEGES_CODE
  }, [result])

  const activeCode = collegeCode || defaultCode

  const collegeGroups = useMemo(() => {
    if (!result) return { withData: [], empty: [], special: [] }
    return {
      withData: result.colleges.filter((c) => !c.specialCampus && c.n > 0),
      empty: result.colleges.filter((c) => !c.specialCampus && c.n === 0),
      special: result.colleges.filter((c) => c.specialCampus),
    }
  }, [result])

  const selected = useMemo(() => {
    if (!result || !activeCode) return null
    if (activeCode === ALL_COLLEGES_CODE) return result.overall
    return result.colleges.find((c) => c.code === activeCode) ?? result.overall
  }, [result, activeCode])

  const pickCollege = (code) => {
    setCollegeCode(code)
    topRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  return (
    <div className="adm-stack" ref={topRef}>
      <div className="adm-infer-controls">
        <div className="adm-infer-primary">
          <select
            className="select adm-infer-college-select"
            aria-label="단과대학 선택"
            value={activeCode}
            disabled={!result}
            onChange={(e) => setCollegeCode(e.target.value)}
          >
            {!result && <option value="">단과대학 불러오는 중…</option>}
            {result && (
              <>
                <option value={ALL_COLLEGES_CODE}>
                  전체 단과대학 ({formatCount(result.overall.n)}명)
                </option>
                {collegeGroups.withData.length > 0 && (
                  <optgroup label="단과대학">
                    {collegeGroups.withData.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({formatCount(c.n)}명)
                      </option>
                    ))}
                  </optgroup>
                )}
                {collegeGroups.empty.length > 0 && (
                  <optgroup label="기록 없음">
                    {collegeGroups.empty.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} (0명)
                      </option>
                    ))}
                  </optgroup>
                )}
                {collegeGroups.special.length > 0 && (
                  <optgroup label="특성화캠퍼스 (익산)">
                    {collegeGroups.special.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({formatCount(c.n)}명)
                      </option>
                    ))}
                  </optgroup>
                )}
              </>
            )}
          </select>

          <div className="adm-seg is-compact" role="group" aria-label="성별">
            {GENDERS.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={gender === g}
                className={gender === g ? 'is-selected' : ''}
                onClick={() => setGender(g)}
              >
                {g === '남' ? '남자' : '여자'}
              </button>
            ))}
          </div>
        </div>

        <div className="adm-selects">
          <select className="select adm-select" aria-label="학년" value={grade} onChange={(e) => setGrade(e.target.value)}>
            {GRADES.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
          <select
            className="select adm-select"
            aria-label="배치 비율"
            value={placeRatio}
            onChange={(e) => setPlaceRatio(e.target.value)}
          >
            {PLACE_RATIO_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <select className="select adm-select" aria-label="기간" value={days} onChange={(e) => setDays(e.target.value)}>
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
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

      {result && selected && (
        <div className={`adm-stack${state.loading ? ' is-loading' : ''}`}>
          <div className="adm-stats-row is-three">
            <StatTile
              label={`${selected.name} · ${result.gender}${result.grade ? ` · ${result.grade}` : ''}`}
              value={`${formatCount(selected.n)}명`}
              sub={
                selected.specialCampus
                  ? '특성화캠퍼스 (익산)'
                  : selected.n > 0
                    ? `${formatCount(selected.placedTotal)}명 배치`
                    : '기록 없음'
              }
            />
            <StatTile
              label="평균 점수"
              value={selected.n > 0 ? `${formatScore(selected.score.mean)}점` : '—'}
              sub={
                selected.n > 0
                  ? `중앙 ${formatScore(selected.score.median)} · 학점 ${formatGpa(selected.gpa.mean)}`
                  : undefined
              }
            />
            <StatTile
              label="최고 ~ 최저"
              value={selected.n > 0 ? `${formatScore(selected.score.max)} ~ ${formatScore(selected.score.min)}` : '—'}
              sub={selected.n > 0 ? '실제 첫 계산 점수 범위' : undefined}
            />
          </div>

          {selected.specialCampus ? (
            <div className="notice notice-info">
              <IconInfo width={18} height={18} />
              <p>
                <strong>{selected.name}</strong>은 익산 특성화캠퍼스(청운관) 지원 대상이라 전주캠퍼스 호관 배치에서
                제외돼요.
              </p>
            </div>
          ) : selected.n === 0 ? (
            <div className="adm-infer-empty">
              <strong>
                {selected.name} ({result.gender}) 첫 계산 기록이 아직 없어요.
              </strong>
              <p className="adm-hint">다른 단과대학이나 성별을 선택해 확인해 보세요.</p>
            </div>
          ) : (
            <section className="adm-section" aria-labelledby="adm-infer-result-title">
              <div className="adm-section-head">
                <div className="adm-infer-title-row">
                  <h3 id="adm-infer-result-title">호관별 배치 합격선</h3>
                  {selected.n < SMALL_SAMPLE && (
                    <span className="adm-infer-badge is-medium">표본 적음 ({selected.n}명)</span>
                  )}
                </div>
                <p className="adm-hint">
                  공식 전체 TO 비중 기준 단순 줄세우기 (참고용) · 각 호관의 마지막 등수 점수
                </p>
              </div>

              <ul className="adm-infer-list">
                {selected.placements.map((p) => (
                  <li key={p.id} className={`adm-infer-item${p.count === 0 ? ' is-empty' : ''}`}>
                    <div className="adm-infer-item-main">
                      <div className="adm-infer-item-head">
                        <strong>{p.name}</strong>
                        <span className="adm-infer-type">
                          {p.type}타입 · 비중 {p.sharePct}%
                        </span>
                      </div>
                      <p className="adm-infer-item-sub">
                        <span>전체 TO 약 {formatCount(p.to)}명</span>
                        {p.officialRef && <span>{p.officialRef}</span>}
                      </p>
                    </div>

                    <div className="adm-infer-item-score">
                      {p.count > 0 ? (
                        <>
                          <strong className="tabular">{formatScore(p.cutoff)}점</strong>
                          <span className="tabular">
                            {formatRankRange(p.startRank, p.endRank)} ({formatCount(p.count)}명)
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="adm-infer-none">배정 없음</span>
                          <span className="tabular">0명</span>
                        </>
                      )}
                    </div>
                  </li>
                ))}

                {selected.unplaced && (
                  <li className="adm-infer-item is-unplaced">
                    <div className="adm-infer-item-main">
                      <div className="adm-infer-item-head">
                        <strong>미배정 (탈락권)</strong>
                        <span className="adm-infer-type">상위 {Math.round(result.placeRatio * 100)}% 밖</span>
                      </div>
                      <p className="adm-infer-item-sub">
                        <span>
                          {formatScore(selected.unplaced.topScore)} ~ {formatScore(selected.unplaced.minScore)}점
                        </span>
                      </p>
                    </div>

                    <div className="adm-infer-item-score">
                      <span className="adm-infer-none">
                        {formatRankRange(selected.unplaced.startRank, selected.unplaced.endRank)}
                      </span>
                      <span className="tabular">{formatCount(selected.unplaced.count)}명</span>
                    </div>
                  </li>
                )}
              </ul>
            </section>
          )}

          <AllCollegesOverview result={result} activeCode={activeCode} onPick={pickCollege} />
          <OfficialToDetails gender={result.gender} />
        </div>
      )}
    </div>
  )
}
