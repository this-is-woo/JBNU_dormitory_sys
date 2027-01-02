import { useEffect, useMemo, useState } from 'react'
import { CURRENT_STUDENT_RATIO, DORM_CAPACITIES, TO_SOURCE_META } from '../../data/dormCapacities.js'
import { fetchFirstScores } from '../../lib/admin.js'
import {
  COMPETITION_PRESETS,
  MIN_COLLEGE_SAMPLE,
  RELIABLE_COLLEGE_SAMPLE,
  inferCutoffs,
} from '../../lib/cutoffInference.js'
import { IconAlert } from '../common/Icons.jsx'
import StatTile from './StatTile.jsx'
import { formatCount, formatGpa } from './adminFormat.js'

const PERIODS = [
  { value: '', label: '전체 기간' },
  { value: '90', label: '최근 90일' },
  { value: '30', label: '최근 30일' },
  { value: '7', label: '최근 7일' },
]

const GENDERS = ['남', '여']

const formatScore = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—')
const formatDelta = (d) => {
  if (!Number.isFinite(d)) return null
  if (d === 0) return '공식 중앙과 동일'
  return `공식 중앙 대비 ${d > 0 ? '+' : ''}${d.toFixed(2)}`
}

const CONFIDENCE_LABEL = {
  high: '신뢰도 높음',
  medium: '참고 (보정 적용)',
  low: '표본 부족',
}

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
      <summary>공식 TO · 선발 방식 · 추론 기준 보기</summary>
      <div className="adm-infer-ref-body">
        <div className="adm-infer-rules">
          <h4>2026학년도 선발 방식 핵심</h4>
          <ul>
            {TO_SOURCE_META.rules.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p className="adm-hint">
            추론 방식: 각 호관의 내국인 일반 정원(재학생 45% 기준)을 선호·배정 순서대로 누적해 목표 합격 백분위를
            산출하고, IP별 첫 계산 분포에 적용합니다. 단과대학별 추정은 표본 {MIN_COLLEGE_SAMPLE}명 이상만 표시하며
            소표본 극단치를 줄이기 위해 전체 분포와 경험베이즈 보정(가중치 n/(n+5))을 적용해요.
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
                  내국인 일반 정원
                </th>
                <th scope="col" className="is-num">
                  재학생 추정 TO (45%)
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

        <p className="adm-hint">
          출처:{' '}
          <a href={TO_SOURCE_META.sourceUrl} target="_blank" rel="noreferrer">
            전북대학교 생활관 시설 현황 · 2026년 학생수용 운영 계획 ({TO_SOURCE_META.baseYear})
          </a>
        </p>
      </div>
    </details>
  )
}

function CollegeDetail({ college, dorms, gender, onClose }) {
  const eligibleDorms = dorms.filter((d) => college.estimates[d.id]?.eligible)

  return (
    <div className="adm-infer-detail" role="region" aria-label={`${college.name} 상세 추론`}>
      <div className="adm-infer-detail-head">
        <div>
          <h4>
            {college.name}{' '}
            <span className="adm-muted">
              ({gender} · {formatCount(college.n)}명)
            </span>
          </h4>
          <span className={`adm-infer-badge is-${college.confidence}`}>{CONFIDENCE_LABEL[college.confidence]}</span>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          닫기
        </button>
      </div>

      <dl className="adm-infer-metrics">
        <div>
          <dt>평균 점수</dt>
          <dd className="tabular">{formatScore(college.score.mean)}</dd>
        </div>
        <div>
          <dt>중앙값</dt>
          <dd className="tabular">{formatScore(college.score.median)}</dd>
        </div>
        <div>
          <dt>가운데 50%</dt>
          <dd className="tabular">
            {formatScore(college.score.q1)} ~ {formatScore(college.score.q3)}
          </dd>
        </div>
        <div>
          <dt>최저 ~ 최고</dt>
          <dd className="tabular">
            {formatScore(college.score.min)} ~ {formatScore(college.score.max)}
          </dd>
        </div>
        <div>
          <dt>평균 학점</dt>
          <dd className="tabular">{formatGpa(college.gpa.mean)}</dd>
        </div>
      </dl>

      {!college.valid ? (
        <p className="adm-hint">
          표본이 {MIN_COLLEGE_SAMPLE}명 미만이라 단과대학별 호관 합격선은 추론하지 않아요. 데이터가 더 쌓이면 자동으로
          표시됩니다.
        </p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">호관</th>
                <th scope="col" className="is-num">
                  단대 추정 컷
                </th>
                <th scope="col" className="is-num">
                  통합 컷 통과율
                </th>
                <th scope="col" className="is-num">
                  2025-1 공식 단대 컷
                </th>
              </tr>
            </thead>
            <tbody>
              {eligibleDorms.map((d) => {
                const est = college.estimates[d.id]
                return (
                  <tr key={d.id}>
                    <th scope="row">
                      {d.name} <span className="adm-muted">({d.type}타입)</span>
                    </th>
                    <td className="is-num tabular">
                      <strong>{formatScore(est.estimated)}</strong>
                    </td>
                    <td className="is-num tabular">
                      {est.overallPassRate != null ? `${est.overallPassRate}%` : '—'}
                    </td>
                    <td className="is-num tabular adm-muted">{est.ref2025 ? est.ref2025.text : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** IP별 첫 계산 표본 + 공식 생활관 TO 기반 호관별 · 단과대학별 합격선 추론 */
export default function AdminCutoffInference() {
  const [gender, setGender] = useState('남')
  const [days, setDays] = useState('')
  const [ratio, setRatio] = useState('1.5')
  const [hideSparse, setHideSparse] = useState(true)
  const [selectedCode, setSelectedCode] = useState(null)
  const [state, setState] = useState({ status: 'loading' })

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
    return inferCutoffs(state.data.items, { gender: state.gender, competitionRatio: Number(ratio) })
  }, [state, ratio])

  const visibleColleges = useMemo(() => {
    if (!result) return []
    if (hideSparse && result.validCollegesCount > 0) {
      return result.colleges.filter((c) => c.valid)
    }
    return result.colleges
  }, [result, hideSparse])

  // 성별·기간·필터 변경으로 선택된 단과대가 목록에서 사라지면 선택 해제
  useEffect(() => {
    if (!selectedCode) return
    if (!visibleColleges.some((c) => c.code === selectedCode)) setSelectedCode(null)
  }, [visibleColleges, selectedCode])

  // 매트릭스에 의과·간호대학이 있을 때만 혜민관 열 표시
  const tableDorms = useMemo(() => {
    if (!result) return []
    const hasMed = visibleColleges.some((c) => c.code === 'medicine' || c.code === 'nursing')
    return result.dorms.filter((d) => !d.medicalOnly || hasMed)
  }, [result, visibleColleges])

  const selectedCollege = useMemo(
    () => (result && selectedCode ? result.colleges.find((c) => c.code === selectedCode) ?? null : null),
    [result, selectedCode],
  )

  return (
    <div className="adm-stack">
      <div className="adm-toolbar">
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

        <div className="adm-selects">
          <select
            className="select adm-select"
            aria-label="예상 경쟁률"
            value={ratio}
            onChange={(e) => setRatio(e.target.value)}
          >
            {COMPETITION_PRESETS.map((p) => (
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

      {result && (
        <div className={`adm-stack${state.loading ? ' is-loading' : ''}`}>
          <div className="adm-stats-row is-three">
            <StatTile
              label="전주캠퍼스 유효 IP"
              value={result.validSamples}
              sub={
                result.validSamples > 0
                  ? `평균 ${formatScore(result.overall.mean)} · 중앙 ${formatScore(result.overall.median)}`
                  : '기록 없음'
              }
            />
            <StatTile
              label="추론 가능 단과대"
              value={`${result.validCollegesCount} / ${result.colleges.length}`}
              sub={`표본 ${MIN_COLLEGE_SAMPLE}명 이상 기준`}
            />
            <StatTile
              label="재학생 추정 TO"
              value={`약 ${formatCount(result.totalGeneralTo)}명`}
              sub={`일반관 45% 기준 · 혜민 별도`}
            />
          </div>

          {result.validSamples === 0 ? (
            <p className="adm-empty">선택한 조건에 맞는 첫 계산 기록이 없어요.</p>
          ) : (
            <>
              <section className="adm-section" aria-labelledby="adm-infer-dorms">
                <div className="adm-section-head">
                  <div>
                    <h3 id="adm-infer-dorms">호관별 예상 합격선</h3>
                    <p>2026 통합선발 방식 · 누적 TO 비중과 경쟁률({result.competitionRatio}배) 기준</p>
                  </div>
                </div>

                <div className="adm-infer-grid">
                  {result.dorms.map((d) => {
                    const deltaText = formatDelta(d.delta)
                    const deltaTone =
                      d.delta == null ? '' : d.delta > 1.5 ? 'is-up' : d.delta < -1.5 ? 'is-down' : 'is-flat'
                    return (
                      <article key={d.id} className={`adm-infer-card${d.valid ? '' : ' is-muted'}`}>
                        <div className="adm-infer-card-head">
                          <strong>{d.name}</strong>
                          <span className="adm-infer-type">
                            {d.type}타입{d.medicalOnly ? ' · 의·간호' : ''}
                          </span>
                        </div>

                        <div className="adm-infer-score-row">
                          {d.valid ? (
                            <>
                              <span className="adm-infer-score tabular">{formatScore(d.estimated)}점</span>
                              {deltaText && <span className={`adm-infer-delta ${deltaTone}`}>{deltaText}</span>}
                            </>
                          ) : (
                            <span className="adm-infer-lack">표본 부족 ({formatCount(d.sampleN)}명)</span>
                          )}
                        </div>

                        <div className="adm-infer-meta">
                          <span>
                            재학생 TO 약 {formatCount(d.to)}명 · 상위 {d.passSharePct}%
                          </span>
                          <span>
                            2026-1 공식 {d.official ? d.official.text : '—'}
                          </span>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>

              <section className="adm-section" aria-labelledby="adm-infer-colleges">
                <div className="adm-section-head">
                  <div>
                    <h3 id="adm-infer-colleges">단과대학별 호관 추정 컷</h3>
                    <p>
                      표본 {RELIABLE_COLLEGE_SAMPLE}명 이상은 높음, {MIN_COLLEGE_SAMPLE}~
                      {RELIABLE_COLLEGE_SAMPLE - 1}명은 보정 참고값이에요. 행을 눌러 상세를 확인하세요.
                    </p>
                  </div>
                  {result.validCollegesCount > 0 && result.validCollegesCount < result.colleges.length && (
                    <label className="adm-check">
                      <input type="checkbox" checked={hideSparse} onChange={(e) => setHideSparse(e.target.checked)} />
                      <span>표본 {MIN_COLLEGE_SAMPLE}명 미만 숨기기</span>
                    </label>
                  )}
                </div>

                {result.validCollegesCount === 0 && (
                  <p className="adm-hint">
                    아직 {MIN_COLLEGE_SAMPLE}명 이상 모인 단과대학이 없어요. 아래 표는 현재 표본 현황만 표시합니다.
                  </p>
                )}

                <div className="adm-table-wrap">
                  <table className="adm-table adm-infer-table">
                    <thead>
                      <tr>
                        <th scope="col" className="is-sticky">
                          단과대학
                        </th>
                        <th scope="col" className="is-num">
                          표본
                        </th>
                        <th scope="col" className="is-num">
                          평균
                        </th>
                        {tableDorms.map((d) => (
                          <th key={d.id} scope="col" className="is-num">
                            {d.shortName}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleColleges.map((c) => {
                        const isSelected = selectedCode === c.code
                        return (
                          <tr
                            key={c.code}
                            className={`adm-infer-row is-${c.confidence}${isSelected ? ' is-selected' : ''}`}
                            onClick={() => setSelectedCode(isSelected ? null : c.code)}
                          >
                            <th scope="row" className="is-sticky">
                              <button
                                type="button"
                                className="adm-infer-row-btn"
                                aria-expanded={isSelected}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setSelectedCode(isSelected ? null : c.code)
                                }}
                              >
                                {c.name}
                              </button>
                            </th>
                            <td className="is-num tabular">
                              {formatCount(c.n)}
                              {c.confidence === 'medium' && <span className="adm-infer-tag">참고</span>}
                            </td>
                            <td className="is-num tabular">{formatScore(c.score.mean)}</td>
                            {tableDorms.map((d) => {
                              const est = c.estimates[d.id]
                              if (!est?.eligible) {
                                return (
                                  <td key={d.id} className="is-num adm-muted">
                                    ·
                                  </td>
                                )
                              }
                              return (
                                <td key={d.id} className="is-num tabular">
                                  {est.estimated != null ? formatScore(est.estimated) : '—'}
                                </td>
                              )
                            })}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {selectedCollege && (
                  <CollegeDetail
                    college={selectedCollege}
                    dorms={result.dorms}
                    gender={result.gender}
                    onClose={() => setSelectedCode(null)}
                  />
                )}
              </section>

              {result.excludedSpecialCampus > 0 && (
                <p className="adm-hint">
                  특성화캠퍼스(익산 청운관 대상) 표본 {formatCount(result.excludedSpecialCampus)}건은 전주캠퍼스
                  추론에서 제외했어요.
                </p>
              )}
            </>
          )}

          <OfficialToDetails gender={gender} />
        </div>
      )}
    </div>
  )
}
