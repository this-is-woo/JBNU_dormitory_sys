import { useEffect, useMemo, useRef, useState } from 'react'
import { CURRENT_STUDENT_RATIO, DORM_CAPACITIES, TO_SOURCE_META } from '../../data/dormCapacities.js'
import { fetchFirstScores } from '../../lib/admin.js'
import {
  COMPETITION_PRESETS,
  MIN_COLLEGE_SAMPLE,
  RELIABLE_COLLEGE_SAMPLE,
  inferCutoffs,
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

const formatScore = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—')

const CONFIDENCE_LABEL = {
  high: '신뢰도 높음',
  medium: '참고 (소표본 보정)',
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
      <summary>공식 TO · 선발 방식 · 출처 보기</summary>
      <div className="adm-infer-ref-body">
        <div className="adm-infer-rules">
          <h4>추론 기준 및 선발 방식</h4>
          <ul>
            {TO_SOURCE_META.rules.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p className="adm-hint">
            각 호관의 내국인 일반 정원(재학생 45% 기준) 누적 비중과 예상 경쟁률로 목표 백분위를 산출해 선택한
            단과대학의 첫 계산 분포에 적용해요. 표본 {MIN_COLLEGE_SAMPLE}명 이상만 추론하며, 소표본 극단치를 줄이기
            위해 전체 분포와 경험베이즈 보정(n/(n+5))을 함께 반영합니다.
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
                  재학생 추정 TO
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

function AllCollegesOverview({ result, selectedCode, onPick }) {
  const rows = result.activeColleges
  if (!rows.length) return null

  const hasMed = rows.some((c) => c.code === 'medicine' || c.code === 'nursing')
  const dorms = result.dorms.filter((d) => (!d.medicalOnly || hasMed) && d.id !== 'hyemin_1')

  return (
    <details className="adm-table-toggle">
      <summary>전체 단과대학 한눈에 비교 ({rows.length}개)</summary>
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
              {dorms.map((d) => (
                <th key={d.id} scope="col" className="is-num">
                  {d.shortName}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const active = c.code === selectedCode
              return (
                <tr
                  key={c.code}
                  className={`adm-infer-row is-${c.confidence}${active ? ' is-selected' : ''}`}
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
                  <td className="is-num tabular">
                    {formatCount(c.n)}
                    {c.confidence === 'medium' && <span className="adm-infer-tag">참고</span>}
                  </td>
                  <td className="is-num tabular">{formatScore(c.score.mean)}</td>
                  {dorms.map((d) => {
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
    </details>
  )
}

/** 단과대학 · 성별 선택 기반 호관별 합격선 추론 */
export default function AdminCutoffInference() {
  const [gender, setGender] = useState('남')
  const [collegeCode, setCollegeCode] = useState('')
  const [days, setDays] = useState('')
  const [ratio, setRatio] = useState('1.5')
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
    return inferCutoffs(state.data.items, { gender: state.gender, competitionRatio: Number(ratio) })
  }, [state, ratio])

  const defaultCode = useMemo(() => {
    if (!result) return ''
    const best = result.colleges.find((c) => c.valid) ?? result.activeColleges[0] ?? result.colleges[0]
    return best?.code ?? ''
  }, [result])

  const activeCode = collegeCode || defaultCode

  const collegeGroups = useMemo(() => {
    if (!result) return { valid: [], sparse: [], special: [] }
    return {
      valid: result.colleges.filter((c) => c.valid),
      sparse: result.colleges.filter((c) => !c.specialCampus && !c.valid),
      special: result.colleges.filter((c) => c.specialCampus),
    }
  }, [result])

  const selected = useMemo(
    () => (result && activeCode ? result.colleges.find((c) => c.code === activeCode) ?? null : null),
    [result, activeCode],
  )

  // 선택한 단과대학의 지원 가능 호관 목록 (의과·간호는 전용 혜민관을 최상단 배치)
  const dormCards = useMemo(() => {
    if (!result || !selected || selected.specialCampus) return []
    const isMed = selected.code === 'medicine' || selected.code === 'nursing'
    const list = result.dorms
      .filter((d) => selected.estimates[d.id]?.eligible)
      .map((d) => ({ dorm: d, est: selected.estimates[d.id] }))

    if (isMed) {
      list.sort((a, b) => Number(b.dorm.medicalOnly) - Number(a.dorm.medicalOnly))
    }
    return list
  }, [result, selected])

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
            {collegeGroups.valid.length > 0 && (
              <optgroup label={`추론 가능 (${MIN_COLLEGE_SAMPLE}명 이상)`}>
                {collegeGroups.valid.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({formatCount(c.n)}명)
                  </option>
                ))}
              </optgroup>
            )}
            {collegeGroups.sparse.length > 0 && (
              <optgroup label={`표본 부족 (${MIN_COLLEGE_SAMPLE}명 미만)`}>
                {collegeGroups.sparse.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.n > 0 ? `${formatCount(c.n)}명` : '기록 없음'})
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

      {result && selected && (
        <div className={`adm-stack${state.loading ? ' is-loading' : ''}`}>
          <div className="adm-stats-row is-three">
            <StatTile
              label={`${selected.name} · ${result.gender} 표본`}
              value={`${formatCount(selected.n)}명`}
              sub={selected.specialCampus ? '특성화캠퍼스 (익산)' : CONFIDENCE_LABEL[selected.confidence]}
            />
            <StatTile
              label="평균 환산점수"
              value={selected.n > 0 ? `${formatScore(selected.score.mean)}점` : '—'}
              sub={
                selected.n > 0
                  ? `중앙 ${formatScore(selected.score.median)} · 학점 ${formatGpa(selected.gpa.mean)}`
                  : '기록 없음'
              }
            />
            <StatTile
              label="가운데 50%"
              value={selected.n >= 2 ? `${formatScore(selected.score.q1)} ~ ${formatScore(selected.score.q3)}` : '—'}
              sub={
                selected.n > 0
                  ? `최저 ${formatScore(selected.score.min)} ~ 최고 ${formatScore(selected.score.max)}`
                  : undefined
              }
            />
          </div>

          {selected.specialCampus ? (
            <div className="notice notice-info">
              <IconInfo width={18} height={18} />
              <p>
                <strong>{selected.name}</strong>은 익산 특성화캠퍼스(청운관) 지원 대상이라 전주캠퍼스 호관별 추론에서
                제외돼요.
              </p>
            </div>
          ) : !selected.valid ? (
            <div className="adm-infer-empty">
              <strong>
                {selected.n === 0
                  ? `${selected.name} (${result.gender}) 첫 계산 기록이 아직 없어요.`
                  : `표본이 ${formatCount(selected.n)}명이라 합격선을 추론하기 부족해요.`}
              </strong>
              <p className="adm-hint">
                최소 {MIN_COLLEGE_SAMPLE}명 이상 모이면 호관별 추정 합격선이 자동으로 표시됩니다.
                {result.validCollegesCount > 0 && ` 위 목록에서 추론 가능한 단과대학(${result.validCollegesCount}곳)을 선택해 보세요.`}
              </p>
            </div>
          ) : (
            <section className="adm-section" aria-labelledby="adm-infer-result-title">
              <div className="adm-section-head">
                <div className="adm-infer-title-row">
                  <h3 id="adm-infer-result-title">호관별 추정 합격선</h3>
                  <span className={`adm-infer-badge is-${selected.confidence}`}>
                    {CONFIDENCE_LABEL[selected.confidence]}
                  </span>
                </div>
                <p className="adm-hint">
                  {selected.confidence === 'medium'
                    ? `표본 ${selected.n}명(${RELIABLE_COLLEGE_SAMPLE}명 미만)이라 전체 분포와 보정했어요.`
                    : `재학생 추정 TO · 예상 경쟁률 ${result.competitionRatio}배 기준`}
                </p>
              </div>

              <ul className="adm-infer-list">
                {dormCards.map(({ dorm, est }) => {
                  const officialText = est.ref2025
                    ? `2025-1 단대 ${est.ref2025.text}`
                    : est.ref2026
                      ? `2026-1 공식 ${est.ref2026.text}`
                      : null

                  return (
                    <li key={dorm.id} className="adm-infer-item">
                      <div className="adm-infer-item-main">
                        <div className="adm-infer-item-head">
                          <strong>{dorm.name}</strong>
                          <span className="adm-infer-type">
                            {dorm.type}타입{dorm.medicalOnly ? ' · 전용' : ''}
                          </span>
                        </div>
                        <p className="adm-infer-item-sub">
                          <span>TO 약 {formatCount(dorm.to)}명</span>
                          <span>상위 {dorm.passSharePct}%</span>
                          {officialText && <span>{officialText}</span>}
                        </p>
                      </div>

                      <div className="adm-infer-item-score">
                        <strong className="tabular">{formatScore(est.estimated)}점</strong>
                        <span className="tabular">
                          {formatCount(selected.n)}명 중 {formatCount(est.passCount)}명 통과권
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          <AllCollegesOverview result={result} selectedCode={selected.code} onPick={pickCollege} />
          <OfficialToDetails gender={result.gender} />
        </div>
      )}
    </div>
  )
}
