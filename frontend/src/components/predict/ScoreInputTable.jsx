import { COLLEGES_SORTED } from '../../data/colleges.js'
import { formatScore, isGpaInputAllowed, isPointInputAllowed, normalizePoint } from '../../lib/score.js'
import { IconMapPin } from '../common/Icons.jsx'
import NumericInput from './NumericInput.jsx'
import RegionSelect from './RegionSelect.jsx'
import './ScoreInputTable.css'

export const GRADES = ['1학년', '2학년', '3학년', '4학년', '대학원']
const GRADUATE_COLLEGES = new Set(['graduate', 'law'])

/**
 * 단과대학 · 성별 · 학년 · 학점 · 주소지 · 상점 · 벌점 입력 + 환산점수 결과
 * @param {object} props.form       { collegeCode, gender, grade, gpa, merit, demerit, sidoCode, sigunguCode }
 * @param {object|null} props.college    선택된 단과대학
 * @param {object|null} props.sigungu    선택된 시/군/구 (거리점수 포함)
 * @param {object|null} props.breakdown  { gradeScore, distanceScore, convertedScore }
 */
export default function ScoreInputTable({ form, onChange, regions, college, sigungu, breakdown }) {
  const isGradCollege = GRADUATE_COLLEGES.has(form.collegeCode)

  function handleCollegeChange(nextCode) {
    const patch = { collegeCode: nextCode }
    if (GRADUATE_COLLEGES.has(nextCode)) {
      patch.grade = '대학원'
    } else if (isGradCollege && form.grade === '대학원') {
      patch.grade = ''
    }
    onChange(patch)
  }

  return (
    <div className="score-card" aria-label="생활관 선발 점수 입력">
      <div className="score-fields">
        <div className="score-field is-college">
          <label className="score-label" htmlFor="score-college">
            단과대학
          </label>
          <select
            id="score-college"
            className={`select${form.collegeCode ? '' : ' is-empty'}`}
            value={form.collegeCode}
            onChange={(e) => handleCollegeChange(e.target.value)}
          >
            <option value="" hidden>
              단과대학 선택
            </option>
            {COLLEGES_SORTED.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
          {college?.specialCampus && <p className="cell-note is-warning">특성화캠퍼스(익산) 생활관 대상</p>}
        </div>

        <div className="score-field is-gender">
          <label className="score-label" htmlFor="score-gender">
            성별
          </label>
          <select
            id="score-gender"
            className={`select${form.gender ? '' : ' is-empty'}`}
            value={form.gender}
            onChange={(e) => onChange({ gender: e.target.value })}
          >
            <option value="" hidden>
              성별
            </option>
            <option value="남">남자</option>
            <option value="여">여자</option>
          </select>
        </div>

        <div className="score-field is-grade">
          <label className="score-label" htmlFor="score-grade">
            학년
          </label>
          <select
            id="score-grade"
            className={`select${form.grade ? '' : ' is-empty'}`}
            value={form.grade}
            disabled={isGradCollege}
            onChange={(e) => onChange({ grade: e.target.value })}
          >
            <option value="" hidden>
              학년
            </option>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div className="score-field is-gpa">
          <label className="score-label" htmlFor="gpa">
            직전학기 학점
          </label>
          <NumericInput
            id="gpa"
            inputMode="decimal"
            placeholder="1.0 ~ 4.5"
            aria-label="직전학기 학점"
            value={form.gpa}
            onChange={(gpa) => onChange({ gpa })}
            isAllowed={isGpaInputAllowed}
            warning="1.0 ~ 4.5 사이, 소수 둘째 자리까지 입력할 수 있어요."
          />
        </div>

        <div className="score-field is-region">
          <span className="score-label">
            주소지 <span className="label-hint">JUMP에 등록된 주소 기준</span>
          </span>
          <RegionSelect regions={regions} value={form} onChange={onChange} />
          {sigungu && (
            <p className="cell-note">
              <IconMapPin width={14} height={14} />
              거리점수 <strong className="tabular">{formatScore(sigungu.distanceScore)}</strong>점
              <span className="tabular">· 약 {sigungu.km}km</span>
            </p>
          )}
        </div>

        <div className="score-field is-merit">
          <label className="score-label" htmlFor="merit">
            상점
          </label>
          <NumericInput
            id="merit"
            inputMode="numeric"
            placeholder="0"
            aria-label="상점"
            value={form.merit}
            onChange={(merit) => onChange({ merit })}
            isAllowed={isPointInputAllowed}
            normalize={normalizePoint}
            warning="0 ~ 99 사이의 정수만 입력할 수 있어요."
          />
        </div>

        <div className="score-field is-demerit">
          <label className="score-label" htmlFor="demerit">
            벌점
          </label>
          <NumericInput
            id="demerit"
            inputMode="numeric"
            placeholder="0"
            aria-label="벌점"
            value={form.demerit}
            onChange={(demerit) => onChange({ demerit })}
            isAllowed={isPointInputAllowed}
            normalize={normalizePoint}
            warning="0 ~ 99 사이의 정수만 입력할 수 있어요."
          />
        </div>
      </div>

      <div className="score-result">
        <span className="score-result-label">환산점수</span>
        <div className="score-result-wrap">
          <output className="score-output tabular" htmlFor="gpa merit demerit" aria-live="polite">
            {breakdown ? formatScore(breakdown.convertedScore) : '—'}
          </output>
          {breakdown && (
            <p className="score-sub tabular">
              성적 {formatScore(breakdown.gradeScore)} + 거리 {formatScore(breakdown.distanceScore)}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
