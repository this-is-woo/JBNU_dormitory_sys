import { useEffect, useState } from 'react'
import { CURRENT_STUDENT_CUTOFFS, CUTOFF_SOURCE, FRESHMAN_CUTOFFS } from '../../data/cutoffs.js'
import { buildCutoffCards, sameCollege } from '../../lib/cutoffMatch.js'
import { formatScore } from '../../lib/score.js'
import { IconChevronRight, IconExternal, IconInfo } from '../common/Icons.jsx'
import './CutoffBoard.css'

const KINDS = [
  { value: 'current', label: '재학생' },
  { value: 'freshman', label: '신입생' },
]
const GRADES = ['1학년', '2학년', '3학년', '4학년', '대학원']
const DATA = { current: CURRENT_STUDENT_CUTOFFS, freshman: FRESHMAN_CUTOFFS }

function Value({ v }) {
  if (v === '') return <span className="co-empty" aria-label="해당 없음" />
  if (v === '-') return <span className="co-none" title="지원자 없음">–</span>
  if (v === '전원합격') return <span className="co-pass">전원합격</span>
  if (v === '미배정' || v === '잔여석 없음') return <span className="co-unassigned">{v}</span>
  const tie = v.endsWith('*')
  const text = tie ? v.slice(0, -1) : v
  return (
    <span className={/^\d/.test(text) ? 'tabular' : undefined}>
      {text}
      {tie && (
        <sup className="co-tie" title="동점자 처리">
          *
        </sup>
      )}
    </span>
  )
}

function Notes({ notes }) {
  if (!notes?.length) return null
  return (
    <ul className="co-notes">
      {notes.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  )
}

function GridSection({ s, college }) {
  const width = s.sub.length
  return (
    <section className="co-section">
      <h4>
        {s.title}
        {s.allPass && <span className="co-chip">{s.allPass}자 전원합격</span>}
      </h4>
      {s.extra && (
        <p className="co-extra">
          {s.extra.split(/(\d+(?:\.\d+)?\*?)/).map((part, i) => (/^\d/.test(part) ? <Value key={i} v={part} /> : part))}
        </p>
      )}
      <div className="co-scroll" tabIndex={0} role="region" aria-label={`${s.title} 표`}>
        <table className="co-table">
          <thead>
            <tr>
              <th rowSpan={width > 1 ? 2 : 1} scope="col" className="co-stick">
                구분
              </th>
              {s.groups.map((g) => (
                <th key={g} colSpan={width} scope="colgroup">
                  {width > 1 ? g : `${g} ${s.sub[0]}`}
                </th>
              ))}
            </tr>
            {width > 1 && (
              <tr>
                {s.groups.flatMap((g) =>
                  s.sub.map((x) => (
                    <th key={`${g}-${x}`} scope="col" className={x === '남' ? 'co-m' : 'co-f'}>
                      {x}
                    </th>
                  )),
                )}
              </tr>
            )}
          </thead>
          <tbody>
            {s.rows.map(([label, ...values]) => (
              <tr key={label} className={sameCollege(label, college) ? 'is-mine' : undefined}>
                <th scope="row" className="co-stick">
                  {label}
                </th>
                {values.map((v, i) => (
                  <td key={i} className={width > 1 ? (s.sub[i % width] === '남' ? 'co-m' : 'co-f') : undefined}>
                    <Value v={v} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Notes notes={s.notes} />
    </section>
  )
}

function TableSection({ s }) {
  return (
    <section className="co-section">
      <h4>{s.title}</h4>
      <div className="co-scroll" tabIndex={0} role="region" aria-label={`${s.title} 표`}>
        <table className="co-table is-simple">
          <thead>
            <tr>
              {s.columns.map((c, i) => (
                <th key={c} scope="col" className={i === 0 ? 'co-stick' : c === '남' ? 'co-m' : c === '여' ? 'co-f' : undefined}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.rows.map(([label, ...values]) => (
              <tr key={label}>
                <th scope="row" className="co-stick">
                  {label}
                </th>
                {values.map((v, i) => (
                  <td key={i}>
                    <Value v={v} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Notes notes={s.notes} />
    </section>
  )
}

function DormCompareRow({ item }) {
  return (
    <li className={`co-card is-${item.status}`}>
      <div className="co-card-top">
        <div className="co-card-main">
          <strong className="co-card-name">{item.dorm}</strong>
          <span className="co-card-meta">
            {item.cutoffSub ? `${item.cutoffSub} · ${item.meta}` : item.meta}
          </span>
        </div>
        <span className="co-card-cutoff tabular">
          {item.cutoffText}
          {item.tie && <sup className="co-tie">*</sup>}
        </span>
      </div>
      {item.message && <p className={`co-card-msg is-${item.status} tabular`}>{item.message}</p>}
    </li>
  )
}

/**
 * 커트라인: 입력한 성별 · 단과대학 · 환산점수(신입생은 거리) 기준으로 지원 가능한 호관만
 * 커트라인과 나란히 비교해 보여 준다. 원본 전체 표는 하단 접이식으로 제공.
 */
export default function CutoffBoard({ collegeCode = '', gender = '', grade: formGrade = '', convertedScore = null, distanceKm = null }) {
  const [kind, setKind] = useState('current')
  const [grade, setGrade] = useState(formGrade || '1학년')
  const terms = DATA[kind]
  const [termByKind, setTermByKind] = useState({ current: terms[0].term, freshman: FRESHMAN_CUTOFFS[0].term })
  const term = terms.find((t) => t.term === termByKind[kind]) ?? terms[0]

  // 위 계산 폼에서 학년을 고르면 커트라인 비교도 자동으로 그 학년에 맞춘다
  useEffect(() => {
    if (formGrade) setGrade(formGrade)
  }, [formGrade])

  const isGraduate = collegeCode === 'graduate' || collegeCode === 'law'
  const effectiveGrade = isGraduate ? '대학원' : grade
  const result = buildCutoffCards(kind, term, {
    collegeCode,
    gender,
    grade: effectiveGrade,
    score: convertedScore,
    distanceKm,
  })

  const hasScore = kind === 'current' ? convertedScore != null : distanceKm != null
  const passCount = result.items.filter((i) => i.status === 'safe' || i.status === 'pass' || i.status === 'allPass').length

  return (
    <div className="co-board">
      <div className="co-controls">
        <div className="co-seg" role="radiogroup" aria-label="구분">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={kind === k.value}
              className={kind === k.value ? 'is-selected' : ''}
              onClick={() => setKind(k.value)}
            >
              {k.label}
            </button>
          ))}
        </div>

        <div className="co-selects">
          <select
            className="select co-term-select"
            aria-label="학기 선택"
            value={term.term}
            onChange={(e) => setTermByKind((m) => ({ ...m, [kind]: e.target.value }))}
          >
            {terms.map((t) => (
              <option key={t.term} value={t.term}>
                {t.label.replace('학년도', '')}
              </option>
            ))}
          </select>

          {kind === 'current' && !isGraduate && (
            <select
              className="select co-grade-select"
              aria-label="학년 선택"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
            >
              {GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* 입력 조건 상태별 안내 또는 내 점수 요약 */}
      {result.status === 'special' ? (
        <div className="notice">
          <IconInfo width={18} height={18} />
          <p>{result.college.name}은 특성화캠퍼스(익산 · 청운관) 대상이라 전주캠퍼스 커트라인에는 해당하지 않아요.</p>
        </div>
      ) : result.status === 'need-gender' ? (
        <div className="co-prompt">
          <p>위에서 <b>성별</b>을 선택하면 지원 가능한 호관만 골라 커트라인과 비교해 드려요.</p>
        </div>
      ) : result.status === 'need-college' ? (
        <div className="co-prompt">
          <p>이 학기는 단과대학별 커트라인이에요. 위에서 <b>단과대학</b>을 선택해 주세요.</p>
        </div>
      ) : (
        <>
          <div className="co-summary">
            <span className="co-summary-text">
              {kind === 'current' ? (
                convertedScore != null ? (
                  <>
                    내 점수 <b className="tabular">{formatScore(convertedScore)}점</b> · {gender} · {result.effectiveGrade}
                  </>
                ) : (
                  <>
                    {gender} · {result.effectiveGrade} 기준 (학점·주소지 입력 시 비교)
                  </>
                )
              ) : distanceKm != null ? (
                <>
                  내 거리 <b className="tabular">약 {distanceKm}km</b> · {gender} 신입생
                </>
              ) : (
                <>{gender} 신입생 기준 (주소지 입력 시 거리 비교)</>
              )}
            </span>
            {hasScore && result.items.length > 0 && (
              <span className="co-summary-count tabular">
                합격권 <b>{passCount}</b> / {result.items.length}
              </span>
            )}
          </div>

          {result.items.length > 0 ? (
            <ul className="co-list" aria-label="호관별 커트라인 비교">
              {result.items.map((item) => (
                <DormCompareRow key={item.id} item={item} />
              ))}
            </ul>
          ) : (
            <div className="co-prompt">
              <p>선택한 조건의 커트라인 기록이 없어요.</p>
            </div>
          )}
        </>
      )}

      {/* 원본 전체 표 (필요할 때만 펼쳐 보기) */}
      <details className="co-raw">
        <summary>
          <span>원본 전체 표 보기</span>
          <IconChevronRight width={16} height={16} aria-hidden="true" />
        </summary>
        <div className="co-sections" key={`${kind}-${term.term}`}>
          {term.sections.map((s, i) =>
            s.type === 'grid' ? (
              <GridSection key={i} s={s} college={result.college} />
            ) : s.type === 'table' ? (
              <TableSection key={i} s={s} />
            ) : (
              <p key={i} className="co-text">
                {s.text}
              </p>
            ),
          )}
        </div>
      </details>

      <div className="co-foot">
        <p>학년은 선발 당시 학적 기준 · <sup className="co-tie">*</sup> 동점자 처리</p>
        <a href={CUTOFF_SOURCE} target="_blank" rel="noreferrer">
          출처: 전북대학교 생활관 FAQ
          <IconExternal width={13} height={13} />
        </a>
      </div>
    </div>
  )
}
