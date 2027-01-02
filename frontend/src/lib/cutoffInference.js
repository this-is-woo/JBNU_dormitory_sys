import { COLLEGES_SORTED, findCollege, koCompare } from '../data/colleges.js'
import { CURRENT_STUDENT_CUTOFFS } from '../data/cutoffs.js'
import { getInferenceSlots } from '../data/dormCapacities.js'
import { sameCollege } from './cutoffMatch.js'

/** 유효 표본 기준 */
export const MIN_COLLEGE_SAMPLE = 5 // 5명 미만은 표본 부족으로 추정치 숨김
export const RELIABLE_COLLEGE_SAMPLE = 10 // 10명 이상이면 신뢰도 높음
export const MIN_OVERALL_SAMPLE = 8 // 전체(성별) 표본 최소 기준
const SHRINKAGE_K = 5 // 경험베이즈 보정 강도: n / (n + 5)

export const COMPETITION_PRESETS = [
  { value: '1.2', ratio: 1.2, label: '경쟁률 1.2배 (완화)' },
  { value: '1.5', ratio: 1.5, label: '경쟁률 1.5배 (기본)' },
  { value: '1.8', ratio: 1.8, label: '경쟁률 1.8배 (보통↑)' },
  { value: '2.2', ratio: 2.2, label: '경쟁률 2.2배 (보수)' },
]

const round2 = (x) => Math.round(x * 100) / 100
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

/** 정렬된 숫자 배열의 선형보간 백분위수 (p in [0, 1]) */
function quantileSorted(sorted, p) {
  const n = sorted.length
  if (!n) return null
  if (n === 1) return round2(sorted[0])
  const pos = clamp(p, 0, 1) * (n - 1)
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return round2(sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo))
}

function summarize(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  const n = sorted.length
  if (!n) return { n: 0, sorted, mean: null, min: null, q1: null, median: null, q3: null, max: null }
  return {
    n,
    sorted,
    mean: round2(sorted.reduce((s, x) => s + x, 0) / n),
    min: round2(sorted[0]),
    q1: quantileSorted(sorted, 0.25),
    median: quantileSorted(sorted, 0.5),
    q3: quantileSorted(sorted, 0.75),
    max: round2(sorted[n - 1]),
  }
}

function parseNumericCutoff(raw) {
  if (raw == null || raw === '') return null
  const m = String(raw).trim().match(/^(\d+(?:\.\d+)?)\*?$/)
  return m ? Number(m[1]) : null
}

/**
 * 2026-1 공식 커트라인 요약 (호관별 1~4학년·대학원 범위 및 중앙값)
 */
function getOfficial2026Summary(gender) {
  const term = CURRENT_STUDENT_CUTOFFS.find((t) => t.term === '2026-1')
  if (!term) return {}
  const main = term.sections[0]
  const alloc = term.sections[1]
  const hyeminNurse = term.sections[2]
  const hyeminSingle = term.sections[4]

  const si = main.sub.indexOf(gender)
  const ci = alloc.columns.indexOf(gender)
  const hci = hyeminSingle.columns.indexOf(gender)

  const gridRange = (section, rowName) => {
    const row = section.rows.find(([l]) => l === rowName)
    if (!row || si < 0) return null
    const nums = []
    let allPass = false
    for (let gi = 0; gi < section.groups.length; gi++) {
      const raw = row[1 + gi * section.sub.length + si]
      if (raw === '전원합격') allPass = true
      const v = parseNumericCutoff(raw)
      if (v != null) nums.push(v)
    }
    if (!nums.length) return allPass ? { text: '전원합격', median: null, min: null, max: null } : null
    nums.sort((a, b) => a - b)
    const min = round2(nums[0])
    const max = round2(nums[nums.length - 1])
    const median = quantileSorted(nums, 0.5)
    return {
      min,
      max,
      median,
      text: min === max ? `${min.toFixed(2)}` : `${min.toFixed(2)}~${max.toFixed(2)}`,
    }
  }

  const tableSingle = (rowName) => {
    const row = alloc.rows.find(([l]) => l === rowName)
    if (!row || ci <= 0) return null
    const v = parseNumericCutoff(row[ci])
    return v == null ? null : { min: v, max: v, median: v, text: v.toFixed(2) }
  }

  const hyeminSingleOf = (rowName) => {
    const row = hyeminSingle.rows.find(([l]) => l === rowName)
    if (!row || hci <= 0) return null
    const v = parseNumericCutoff(row[hci])
    return v == null ? null : { min: v, max: v, median: v, text: v.toFixed(2) }
  }

  return {
    changui: gridRange(main, '창의관'),
    'changui-1': tableSingle('창의관 1인실'),
    'b-male': gender === '남' ? gridRange(main, '대동관 · 한빛관') : null,
    'hanbit-2': gender === '남' ? tableSingle('한빛관 2인실') : null,
    saebit: gender === '여' ? gridRange(main, '새빛관') : null,
    chambit: gridRange(main, '참빛관'),
    hyemin:
      gender === '남'
        ? { text: '전원합격', median: null, min: null, max: null }
        : gridRange(hyeminNurse, '간호대학'),
    'hyemin-medicine': { text: '전원합격', median: null, min: null, max: null },
    'hyemin-1-nursing': hyeminSingleOf('간호대학'),
    'hyemin-1-medicine': hyeminSingleOf('의과대학'),
  }
}

/**
 * 2025-1 공식 단과대학별 커트라인 참고값 (단과대 상세 뷰에서 비교용)
 */
function getOfficial2025CollegeCutoffs(college, gender) {
  const term = CURRENT_STUDENT_CUTOFFS.find((t) => t.term === '2025-1')
  if (!term || !college) return {}
  const result = {}

  const extractGrid = (section, key) => {
    const si = section.sub.indexOf(gender)
    if (si < 0) return
    if (college.code === 'graduate') {
      const m = section.extra?.match(new RegExp(`${gender}\\s+(\\d+(?:\\.\\d+)?)`))
      if (m) result[key] = { text: Number(m[1]).toFixed(2), median: Number(m[1]) }
      return
    }
    const row = section.rows.find(([l]) => sameCollege(l, college))
    if (!row) return
    const nums = []
    for (let gi = 0; gi < section.groups.length; gi++) {
      const v = parseNumericCutoff(row[1 + gi * section.sub.length + si])
      if (v != null) nums.push(v)
    }
    if (!nums.length) return
    nums.sort((a, b) => a - b)
    result[key] = {
      min: round2(nums[0]),
      max: round2(nums[nums.length - 1]),
      median: quantileSorted(nums, 0.5),
      text: nums.length === 1 ? nums[0].toFixed(2) : `${nums[0].toFixed(2)}~${nums[nums.length - 1].toFixed(2)}`,
    }
  }

  for (const s of term.sections) {
    if (s.type !== 'grid') continue
    if (s.title.startsWith('창의관')) extractGrid(s, 'changui')
    else if (s.title.startsWith('참빛관')) extractGrid(s, 'chambit')
    else if (s.title.startsWith('B타입 (')) extractGrid(s, gender === '남' ? 'b-male' : 'saebit')
  }
  return result
}

function isSlotEligible(slot, collegeCode) {
  const isLaw = collegeCode === 'law'
  const isMedical = collegeCode === 'medicine' || collegeCode === 'nursing'
  if (slot.medicalOnly) return isMedical
  if (isLaw) return slot.allowLaw
  return true
}

function confidenceOf(n) {
  if (n >= RELIABLE_COLLEGE_SAMPLE) return 'high'
  if (n >= MIN_COLLEGE_SAMPLE) return 'medium'
  return 'low'
}

/**
 * 첫 계산 표본(admin_first_scores) + 공식 TO + 2026 선발 규칙으로
 * (1) 호관별 전체 통합 합격선과 (2) 단과대학별 × 호관별 추정 합격선을 계산한다.
 */
export function inferCutoffs(items, { gender = '남', competitionRatio = 1.5 } = {}) {
  const slots = getInferenceSlots(gender)
  const official2026 = getOfficial2026Summary(gender)

  // 성별 일치 & 전주캠퍼스(특성화캠퍼스 제외) 유효 표본만 추출
  const genderItems = items.filter((i) => i.gender === gender && Number.isFinite(i.convertedScore))
  const specialItems = []
  const jeonjuItems = []

  for (const item of genderItems) {
    const col = findCollege(item.collegeCode)
    if (col?.specialCampus) specialItems.push(item)
    else jeonjuItems.push(item)
  }

  const medicalItems = jeonjuItems.filter((i) => i.collegeCode === 'medicine' || i.collegeCode === 'nursing')
  const generalSummary = summarize(jeonjuItems.map((i) => i.convertedScore))
  const medicalSummary = summarize(medicalItems.map((i) => i.convertedScore))

  const totalGeneralTo = slots.filter((s) => s.countsInTotal).reduce((sum, s) => sum + s.to, 0)
  const ratio = Math.max(1.05, Number(competitionRatio) || 1.5)

  // 1) 호관별 목표 백분위(TO 누적 비중 / 경쟁률) 및 전체 통합 추정 컷
  const dormResults = slots.map((slot) => {
    const isMed = slot.pool === 'medical'
    const poolSummary = isMed ? medicalSummary : generalSummary

    // 일반관: 누적 TO 비중 / 경쟁률 → 상위 passShare% 가 합격
    // 혜민관(의·간호): 의과·간호 전용 풀 (경쟁률이 일반관보다 낮은 구조 반영: ratio * 0.85, 최소 1.05)
    const medPoolTotal = slot.poolTotalTo || slot.to
    const passShare = isMed
      ? clamp(slot.cumTo / (medPoolTotal * Math.max(1.05, ratio * 0.85)), 0.01, 0.95)
      : clamp(slot.cumTo / (totalGeneralTo * ratio), 0.01, 0.95)
    const targetPercentile = clamp(1 - passShare, 0.05, 0.99)

    const minSample = isMed ? MIN_COLLEGE_SAMPLE : MIN_OVERALL_SAMPLE
    const valid = poolSummary.n >= minSample
    const estimated = valid ? quantileSorted(poolSummary.sorted, targetPercentile) : null

    const official = official2026[slot.officialKey] ?? null
    const delta = estimated != null && official?.median != null ? round2(estimated - official.median) : null
    const samplePassRate =
      estimated != null && poolSummary.n > 0
        ? Math.round((poolSummary.sorted.filter((v) => v >= estimated).length / poolSummary.n) * 100)
        : null

    return {
      ...slot,
      passSharePct: Math.round(passShare * 100),
      targetPercentile,
      sampleN: poolSummary.n,
      valid,
      estimated,
      official,
      delta,
      samplePassRate,
    }
  })

  const dormById = new Map(dormResults.map((d) => [d.id, d]))

  // 2) 단과대학별 그룹화 및 단과대 × 호관 추정 합격선 (전체 단과대학 포함)
  const byCollegeMap = new Map()
  for (const item of genderItems) {
    const list = byCollegeMap.get(item.collegeCode) ?? []
    list.push(item)
    byCollegeMap.set(item.collegeCode, list)
  }

  const allCodes = new Set([...COLLEGES_SORTED.map((c) => c.code), ...byCollegeMap.keys()])

  const colleges = [...allCodes]
    .map((code) => {
      const list = byCollegeMap.get(code) ?? []
      const college = findCollege(code)
      const name = college?.name ?? code
      const specialCampus = Boolean(college?.specialCampus)
      const scoreStats = summarize(list.map((i) => i.convertedScore))
      const gpaStats = summarize(list.map((i) => i.gpa))
      const confidence = confidenceOf(scoreStats.n)
      const valid = !specialCampus && confidence !== 'low'
      const weight = scoreStats.n / (scoreStats.n + SHRINKAGE_K)
      const ref2025 = specialCampus ? {} : getOfficial2025CollegeCutoffs(college, gender)

      const estimates = {}
      for (const slot of dormResults) {
        if (specialCampus || !isSlotEligible(slot, code)) {
          estimates[slot.id] = { eligible: false, estimated: null, passCount: null, overallPassRate: null, ref2025: null, ref2026: null }
          continue
        }

        // 호관별 공식 2026-1 참고값 (의과/간호 혜민관 개별 매핑 포함)
        let ref2026 = official2026[slot.officialKey] ?? null
        if (slot.id === 'hyemin' && code === 'medicine') ref2026 = official2026['hyemin-medicine'] ?? ref2026
        if (slot.id === 'hyemin_1') {
          ref2026 = code === 'medicine' ? official2026['hyemin-1-medicine'] : official2026['hyemin-1-nursing']
        }

        const overallEst = dormById.get(slot.id)?.estimated ?? null
        const overallPassRate =
          valid && overallEst != null
            ? Math.round((scoreStats.sorted.filter((v) => v >= overallEst).length / scoreStats.n) * 100)
            : null

        if (!valid) {
          estimates[slot.id] = {
            eligible: true,
            estimated: null,
            rawEstimated: null,
            passCount: null,
            overallPassRate: null,
            ref2025: ref2025[slot.officialKey] ?? null,
            ref2026,
          }
          continue
        }

        // 단과대 내 표본 백분위 + 전체 분포 경험베이즈 보정 (소표본 극단치 완화)
        const rawQ = quantileSorted(scoreStats.sorted, slot.targetPercentile)
        const blended = overallEst != null ? round2(weight * rawQ + (1 - weight) * overallEst) : rawQ
        const passCount = scoreStats.sorted.filter((v) => v >= blended).length

        estimates[slot.id] = {
          eligible: true,
          estimated: blended,
          rawEstimated: rawQ,
          passCount,
          overallPassRate,
          deltaFromOverall: overallEst != null ? round2(blended - overallEst) : null,
          ref2025: ref2025[slot.officialKey] ?? null,
          ref2026,
        }
      }

      return {
        code,
        name,
        specialCampus,
        n: scoreStats.n,
        confidence,
        valid,
        score: scoreStats,
        gpa: gpaStats,
        estimates,
      }
    })
    .sort((a, b) => Number(a.specialCampus) - Number(b.specialCampus) || Number(b.valid) - Number(a.valid) || b.n - a.n || koCompare(a.name, b.name))

  const activeColleges = colleges.filter((c) => !c.specialCampus && c.n > 0)
  const validCollegesCount = colleges.filter((c) => c.valid).length

  return {
    gender,
    competitionRatio: ratio,
    totalGenderSamples: genderItems.length,
    validSamples: jeonjuItems.length,
    excludedSpecialCampus: specialItems.length,
    totalGeneralTo,
    overall: generalSummary,
    dorms: dormResults,
    colleges,
    activeColleges,
    validCollegesCount,
  }
}
