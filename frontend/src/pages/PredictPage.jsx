import { useEffect, useMemo, useState } from 'react'
import { IconAlert, IconChevronRight } from '../components/common/Icons.jsx'
import CutoffBoard from '../components/predict/CutoffBoard.jsx'
import { FormulaDisplay } from '../components/predict/ScoreFormula.jsx'
import ScoreInputTable from '../components/predict/ScoreInputTable.jsx'
import { findCollege } from '../data/colleges.js'
import { useRegions } from '../hooks/useRegions.js'
import { calcScoreBreakdown, parseGpa, parsePoint } from '../lib/score.js'
import { recordScore } from '../lib/scoreLog.js'
import './PredictPage.css'

const INITIAL_FORM = {
  collegeCode: '',
  gender: '',
  gpa: '',
  merit: '',
  demerit: '',
  sidoCode: '',
  sigunguCode: '',
}
// 입력을 멈추고 이만큼 지나면 환산점수를 기록한다 (타이핑 중간값은 기록하지 않음)
const RECORD_DELAY_MS = 1500

const SCORE_RULES = [
  {
    title: '성적점수',
    range: '최대 90점',
    body: '직전 학기 평점(4.5 만점)을 90점 만점으로 환산합니다.',
  },
  {
    title: '상점 · 벌점',
    // 평점에 ±0.009 → 90점 만점 환산 후 환산점수로는 1점당 ±0.18 (0.009 ÷ 4.5 × 90)
    range: '1점당 ±0.18',
    body: '상점 1점마다 환산점수가 0.18점 오르고, 벌점 1점마다 0.18점 내려갑니다. 전년도 생활관 입주생에게만 반영돼요.',
  },
  {
    title: '거리점수',
    range: '5 ~ 10점',
    body: ['거리(km) 기준: PC 카카오맵 → 길찾기', '출발지: 전북대학교 생활관 관리동', '도착지: 학생 주소의 시·군·구청'],
  },
]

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
  const [form, setForm] = useState(INITIAL_FORM)
  const [rulesOpen, setRulesOpen] = useState(false)

  const updateForm = (patch) => setForm((prev) => ({ ...prev, ...patch }))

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

  // 단과대학·성별·학점·주소지(시/군/구)가 모두 정해져 점수가 나오면 잠시 뒤 익명으로 기록.
  // 성별은 점수에 쓰이지 않지만 통계를 성별로 나눠 보려고 함께 남긴다. 성별을 나중에 고르면
  // 같은 계산이 성별 없이 한 번, 성별과 함께 한 번 두 번 남지 않도록 성별까지 정해진 뒤에 기록한다.
  const recordKey =
    college && form.gender && breakdown
      ? [college.code, form.gender, gpa, breakdown.distanceScore, breakdown.convertedScore].join('|')
      : null
  useEffect(() => {
    if (!recordKey) return
    const [collegeCode, gender, g, distanceScore, convertedScore] = recordKey.split('|')
    const timer = setTimeout(
      () =>
        recordScore({
          collegeCode,
          gender,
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
  }

  return (
    <>
      <title>환산점수 계산 | JBNU Dormi</title>
      {/* 페이지 제목 없이 바로 환산점수 계산부터 */}
      <div className="container home-blocks">
        <section className="home-block" aria-labelledby="block-score">
          <BlockHead id="block-score" title="환산점수 계산" desc="주소지는 JUMP에 등록된 주소 기준이에요." />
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
            <div className="rule-grid">
              {SCORE_RULES.map(({ title, range, body }) => (
                <article key={title} className="card rule-card">
                  <h3>{title}</h3>
                  <p className="rule-range">{range}</p>
                  {Array.isArray(body) ? (
                    <ul className="rule-lines">
                      {body.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  ) : (
                    <p>{body}</p>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="home-block" aria-labelledby="block-cutoffs">
          <BlockHead id="block-cutoffs" title="연도별 커트라인" desc="생활관 홈페이지에 공개된 지난 선발 결과예요." />
          <CutoffBoard collegeCode={form.collegeCode} />
        </section>
      </div>
    </>
  )
}
