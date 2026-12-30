import { useState } from 'react'
import { findCollege } from '../../data/colleges.js'
import { CURRENT_STUDENT_CUTOFFS, CUTOFF_SOURCE, FRESHMAN_CUTOFFS } from '../../data/cutoffs.js'
import { IconExternal } from '../common/Icons.jsx'
import './CutoffBoard.css'

const KINDS = [
  { value: 'current', label: '재학생' },
  { value: 'freshman', label: '신입생' },
]
const DATA = { current: CURRENT_STUDENT_CUTOFFS, freshman: FRESHMAN_CUTOFFS }

// 단과대학 이름 비교용: 띄어쓰기 · "대학" 을 빼고 (예: "공 과" ↔ "공과대학", "농업생명" ↔ "농업생명과학대학")
const core = (name) => String(name ?? '').replace(/\s|대학|\(.*?\)/g, '')
function sameCollege(rowLabel, college) {
  if (!college) return false
  const a = core(rowLabel)
  const b = core(college.name)
  return a.length >= 2 && b.length >= 2 && (a.startsWith(b) || b.startsWith(a))
}

/** 칸 하나: 숫자는 고정폭, 전원합격 · 미배정 · 지원자 없음은 글자 모양으로 구분 */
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

/** 학년(남 · 여) 표: 첫 칸(대학 · 호관)은 가로로 밀어도 고정 */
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

/**
 * 연도별 커트라인: [재학생 | 신입생] → 학기 고르기 → 그 학기의 표들.
 * 재학생은 환산점수, 신입생은 원거리순이라 지역(거리). 환산점수 계산 표에서 고른 단과대학의 줄을 강조한다.
 */
export default function CutoffBoard({ collegeCode = '' }) {
  const [kind, setKind] = useState('current')
  const terms = DATA[kind]
  const [termByKind, setTermByKind] = useState({ current: terms[0].term, freshman: FRESHMAN_CUTOFFS[0].term })
  const term = terms.find((t) => t.term === termByKind[kind]) ?? terms[0]
  const college = findCollege(collegeCode)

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
      </div>

      <p className="co-lead">
        {kind === 'current'
          ? '환산점수가 표의 점수 이상이면 합격권이었어요. 학년은 선발 당시 학적 기준이에요.'
          : '신입생은 거리가 먼 순서로 뽑아요. 주소지가 표의 지역보다 멀면 합격권이었어요.'}
        {college && kind === 'current' && <> 위에서 고른 <b>{college.name}</b> 줄을 강조했어요.</>}
      </p>

      <div className="co-sections" key={`${kind}-${term.term}`}>
        {term.sections.map((s, i) =>
          s.type === 'grid' ? (
            <GridSection key={i} s={s} college={college} />
          ) : s.type === 'table' ? (
            <TableSection key={i} s={s} />
          ) : (
            <p key={i} className="co-text">
              {s.text}
            </p>
          ),
        )}
      </div>

      <div className="co-foot">
        <p>
          <span className="co-pass">전원합격</span> 지원자 모두 합격 · <span className="co-unassigned">미배정</span> 지원자 수에 비례해
          배정하다 자리가 나지 않음 · <span className="co-none">–</span> 지원자 없음 · <sup className="co-tie">*</sup> 동점자 처리
        </p>
        <a href={CUTOFF_SOURCE} target="_blank" rel="noreferrer">
          출처: 전북대학교 생활관 FAQ
          <IconExternal width={13} height={13} />
        </a>
      </div>
    </div>
  )
}
