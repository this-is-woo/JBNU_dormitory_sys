import { useEffect, useMemo, useState } from 'react'
import { IconAlert, IconChevronRight } from '../components/common/Icons.jsx'
import CutoffBoard from '../components/predict/CutoffBoard.jsx'
import { FormulaDisplay } from '../components/predict/ScoreFormula.jsx'
import ScoreInputTable, { GRADES } from '../components/predict/ScoreInputTable.jsx'
import { findCollege } from '../data/colleges.js'
import { useRegions } from '../hooks/useRegions.js'
import { calcScoreBreakdown, parseGpa, parsePoint } from '../lib/score.js'
import { recordScore } from '../lib/scoreLog.js'
import './PredictPage.css'

const INITIAL_FORM = {
  collegeCode: '',
  gender: '',
  grade: '',
  gpa: '',
  merit: '',
  demerit: '',
  sidoCode: '',
  sigunguCode: '',
}
const SAVED_KEY = 'jbnu-dorm:score-profile'
// 입력을 멈추고 이만큼 지나면 환산점수를 기록한다 (타이핑 중간값은 기록하지 않음)
const RECORD_DELAY_MS = 1500
const VALID_GRADES = new Set(GRADES)

function loadSavedForm() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY))
    if (!raw || typeof raw !== 'object') return INITIAL_FORM
    return {
      ...INITIAL_FORM,
      collegeCode: typeof raw.collegeCode === 'string' ? raw.collegeCode : '',
      gender: raw.gender === '남' || raw.gender === '여' ? raw.gender : '',
      grade: VALID_GRADES.has(raw.grade) ? raw.grade : '',
      sidoCode: typeof raw.sidoCode === 'string' ? raw.sidoCode : '',
      sigunguCode: typeof raw.sigunguCode === 'string' ? raw.sigunguCode : '',
    }
  } catch {
    return INITIAL_FORM
  }
}

function saveProfile({ collegeCode, gender, grade, sidoCode, sigunguCode }) {
  try {
    if (!collegeCode && !gender && !grade && !sidoCode && !sigunguCode) {
      localStorage.removeItem(SAVED_KEY)
    } else {
      localStorage.setItem(SAVED_KEY, JSON.stringify({ collegeCode, gender, grade, sidoCode, sigunguCode }))
    }
  } catch {
    // 저장소를 못 쓰면 무시
  }
}

function BlockHead({ id, title, desc }) {
  return (
    <header className="block-head">
      <h2 id={id}>{title}</h2>
      {desc && <p>{desc}</p>}
    </header>
  )
}

export default function PredictPage() {
  const { regions, error: regionsError } = useRegions()
  const [form, setForm] = useState(loadSavedForm)
  const [rulesOpen, setRulesOpen] = useState(false)

  const updateForm = (patch) =>
    setForm((prev) => {
      const next = { ...prev, ...patch }
      saveProfile(next)
      return next
    })

  const sigungu = useMemo(() => {
    const sido = regions?.sido.find((s) => s.code === form.sidoCode)
    return sido?.sigungu.find((g) => g.code === form.sigunguCode) ?? null
  }, [regions, form.sidoCode, form.sigunguCode])

  const college = findCollege(form.collegeCode)
  const gpa = parseGpa(form.gpa)
  const merit = parsePoint(form.merit)
  const demerit = parsePoint(form.demerit)
  const breakdown =
    gpa !== null && sigungu ? calcScoreBreakdown({ gpa, merit, demerit, distanceScore: sigungu.distanceScore }) : null

  // 단과대학·성별·(학년)·학점·주소지(시/군/구)가 정해져 점수가 나오면 잠시 뒤 익명으로 기록.
  const recordKey =
    college && form.gender && breakdown
      ? [college.code, form.gender, form.grade || '', gpa, breakdown.distanceScore, breakdown.convertedScore].join('|')
      : null
  useEffect(() => {
    if (!recordKey) return
    const [collegeCode, gender, grade, g, distanceScore, convertedScore] = recordKey.split('|')
    const timer = setTimeout(
      () =>
        recordScore({
          collegeCode,
          gender,
          grade: grade || null,
          gpa: Number(g),
          distanceScore: Number(distanceScore),
          convertedScore: Number(convertedScore),
        }),
      RECORD_DELAY_MS,
    )
    return () => clearTimeout(timer)
  }, [recordKey])

  function handleReset() {
    setForm(INITIAL_FORM)
    saveProfile(INITIAL_FORM)
  }

  return (
    <>
      <title>환산점수 계산 | JBNU Dormi</title>
      {/* 페이지 제목 없이 바로 환산점수 계산부터 */}
      <div className="container home-blocks">
        <section className="home-block" aria-labelledby="block-score">
          <BlockHead id="block-score" title="환산점수 계산" />
          {regionsError && (
            <div className="notice notice-danger" role="alert">
              <IconAlert width={18} height={18} />
              <p>행정구역 데이터를 불러오지 못했습니다. 페이지를 새로고침해 주세요.</p>
            </div>
          )}
          <ScoreInputTable
            form={form}
            onChange={updateForm}
            regions={regions}
            college={college}
            sigungu={sigungu}
            breakdown={breakdown}
          />
          <div className="block-actions is-end">
            <button type="button" className="btn btn-ghost btn-lg" onClick={handleReset}>
              초기화
            </button>
          </div>
        </section>

        <section className="home-block" aria-labelledby="block-rules">
          {/* 계산 방법은 필요할 때만 보도록 기본은 접어 둔다 */}
          <header className="block-head">
            <h2 id="block-rules">
              <button
                type="button"
                className="block-toggle"
                aria-expanded={rulesOpen}
                aria-controls="block-rules-body"
                onClick={() => setRulesOpen((open) => !open)}
              >
                환산점수 계산 방법
                <span className="block-toggle-hint">
                  {rulesOpen ? '접기' : '펼치기'}
                  <IconChevronRight width={18} height={18} />
                </span>
              </button>
            </h2>
          </header>
          <div id="block-rules-body" className="rules-body" hidden={!rulesOpen}>
            <div className="formula-card">
              <FormulaDisplay />
              <p className="formula-note">최종 점수는 소수점 셋째 자리에서 반올림합니다.</p>
            </div>
          </div>
        </section>

        <section className="home-block" aria-labelledby="block-cutoffs">
          <BlockHead id="block-cutoffs" title="커트라인" />
          <CutoffBoard
            collegeCode={form.collegeCode}
            gender={form.gender}
            grade={form.grade}
            convertedScore={breakdown?.convertedScore ?? null}
            distanceKm={sigungu?.km ?? null}
          />
        </section>
      </div>
    </>
  )
}
