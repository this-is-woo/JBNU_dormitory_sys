import { useState } from 'react'
import { findCollege } from '../../data/colleges.js'
import { CURRENT_STUDENT_CUTOFFS, CUTOFF_SOURCE, FRESHMAN_CUTOFFS } from '../../data/cutoffs.js'
import { formatScore } from '../../lib/score.js'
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

/** 내 환산점수로 합격권인지 (재학생 표의 숫자 칸 또는 '전원합격') */
function isPassable(v, score) {
  if (score == null || !v) return false
  if (v === '전원합격') return true
  const m = String(v).match(/^(\d+(?:\.\d+)?)\*?$/)
  return m ? score >= Number(m[1]) : false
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
function GridSection({ s, college, gender, compareScore }) {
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
                {values.map((v, i) => {
                  const colGender = s.sub[i % width]
                  const genderOk = !gender || colGender === gender
                  const hit = genderOk && isPassable(v, compareScore)
                  const cls = [width > 1 ? (colGender === '남' ? 'co-m' : 'co-f') : '', hit ? 'is-hit' : ''].filter(Boolean).join(' ')
                  return (
                    <td key={i} className={cls || undefined}>
                      <Value v={v} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Notes notes={s.notes} />
    </section>
  )
}

function TableSection({ s, gender, compareScore }) {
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
                {values.map((v, i) => {
                  const col = s.columns[i + 1]
                  const genderOk = !gender || (col !== '남' && col !== '여') || col === gender
                  const hit = genderOk && isPassable(v, compareScore)
                  return (
                    <td key={i} className={hit ? 'is-hit' : undefined}>
                      <Value v={v} />
                    </td>
                  )
                })}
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
 * 커트라인: [재학생 | 신입생] + 학기 드롭다운 → 그 학기의 표들.
 * 재학생은 환산점수(내 점수 이상인 합격권 칸 강조), 신입생은 원거리순이라 지역(거리).
 */
export default function CutoffBoard({ collegeCode = '', gender = '', convertedScore = null }) {
  const [kind, setKind] = useState('current')
  const terms = DATA[kind]
  const [termByKind, setTermByKind] = useState({ current: terms[0].term, freshman: FRESHMAN_CUTOFFS[0].term })
  const term = terms.find((t) => t.term === termByKind[kind]) ?? terms[0]
  const college = findCollege(collegeCode)
  const compareScore = kind === 'current' ? convertedScore : null

  // 실제로 이 학기 표에 선택한 단과대학 줄이 있을 때만 강조 안내 문구를 보여 준다
  const hasMatchedCollege =
    Boolean(college) &&
    kind === 'current' &&
    term.sections.some((s) => s.type === 'grid' && s.rows.some(([label]) => sameCollege(label, college)))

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
        {hasMatchedCollege && (
          <>
            {' '}
            고른 <b>{college.name}</b> 줄을 강조했어요.
          </>
        )}
        {compareScore != null && (
          <>
            {' '}
            <span className="co-hit-legend">
              내 점수(<b className="tabular">{formatScore(compareScore)}</b>점{gender ? ` · ${gender}` : ''}) 이상은 초록색
            </span>
            으로 표시했어요.
          </>
        )}
      </p>

      <div className="co-sections" key={`${kind}-${term.term}`}>
        {term.sections.map((s, i) =>
          s.type === 'grid' ? (
            <GridSection key={i} s={s} college={college} gender={gender} compareScore={compareScore} />
          ) : s.type === 'table' ? (
            <TableSection key={i} s={s} gender={gender} compareScore={compareScore} />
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
