import { COLLEGES_SORTED, findCollege, koCompare } from '../data/colleges.js'
import { CURRENT_STUDENT_CUTOFFS } from '../data/cutoffs.js'
import { getPlacementDorms } from '../data/dormCapacities.js'
import { sameCollege } from './cutoffMatch.js'

export const ALL_COLLEGES_CODE = '__all__'
export const SMALL_SAMPLE = 5

/** 현재 표본 중 상위 몇 %를 생활관에 배치할지 (기본: 100% 전원 배치) */
export const PLACE_RATIO_PRESETS = [
  { value: '1', ratio: 1, label: '전원 배치 (100%)' },
  { value: '0.8', ratio: 0.8, label: '상위 80% 배치' },
  { value: '0.7', ratio: 0.7, label: '상위 70% 배치' },
  { value: '0.6', ratio: 0.6, label: '상위 60% 배치' },
]

const round2 = (x) => Math.round(x * 100) / 100

function summarizeDesc(values) {
  const desc = values.filter(Number.isFinite).sort((a, b) => b - a)
  const n = desc.length
  if (!n) return { n: 0, desc, mean: null, min: null, median: null, max: null }
  const mid = Math.floor(n / 2)
  const median = n % 2 ? desc[mid] : (desc[mid - 1] + desc[mid]) / 2
  return {
    n,
    desc,
    mean: round2(desc.reduce((s, x) => s + x, 0) / n),
    max: round2(desc[0]),
    median: round2(median),
    min: round2(desc[n - 1]),
  }
}

function parseNumericCutoff(raw) {
  if (raw == null || raw === '') return null
  const m = String(raw).trim().match(/^(\d+(?:\.\d+)?)\*?$/)
  return m ? Number(m[1]) : null
}

/** 2026-1 공식 커트라인 참고값 (grade 지정 시 해당 학년 값 우선) */
function getOfficial2026(gender, grade = '') {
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
    if (grade) {
      const gi = section.groups.indexOf(grade)
      if (gi >= 0) {
        const raw = row[1 + gi * section.sub.length + si]
        if (raw === '전원합격') return '전원합격'
        const v = parseNumericCutoff(raw)
        if (v != null) return v.toFixed(2)
      }
    }
    const nums = []
    let allPass = false
    for (let gi = 0; gi < section.groups.length; gi++) {
      const raw = row[1 + gi * section.sub.length + si]
      if (raw === '전원합격') allPass = true
      const v = parseNumericCutoff(raw)
      if (v != null) nums.push(v)
    }
    if (!nums.length) return allPass ? '전원합격' : null
    nums.sort((a, b) => a - b)
    const min = round2(nums[0])
    const max = round2(nums[nums.length - 1])
    return min === max ? min.toFixed(2) : `${min.toFixed(2)}~${max.toFixed(2)}`
  }

  const tableSingle = (section, colIdx, rowName) => {
    const row = section.rows.find(([l]) => l === rowName)
    if (!row || colIdx <= 0) return null
    const v = parseNumericCutoff(row[colIdx])
    return v == null ? null : v.toFixed(2)
  }

  return {
    changui: gridRange(main, '창의관'),
    'changui-1': tableSingle(alloc, ci, '창의관 1인실'),
    'hanbit-2': gender === '남' ? tableSingle(alloc, ci, '한빛관 2인실') : null,
    'hanbit-4': gender === '남' ? tableSingle(alloc, ci, '한빛관 4인실') : null,
    daedong: gender === '남' ? tableSingle(alloc, ci, '대동관') : null,
    saebit: gender === '여' ? gridRange(main, '새빛관') : null,
    chambit: gridRange(main, '참빛관'),
    'hyemin-nursing': gender === '남' ? '전원합격' : gridRange(hyeminNurse, '간호대학'),
    'hyemin-medicine': '전원합격',
    'hyemin-1-nursing': tableSingle(hyeminSingle, hci, '간호대학'),
    'hyemin-1-medicine': tableSingle(hyeminSingle, hci, '의과대학'),
  }
}

/** 2025-1 공식 단과대학별 커트라인 참고값 */
function getOfficial2025College(college, gender) {
  const term = CURRENT_STUDENT_CUTOFFS.find((t) => t.term === '2025-1')
  if (!term || !college) return {}
  const result = {}

  const extractGrid = (section, keys) => {
    const si = section.sub.indexOf(gender)
    if (si < 0) return
    let text = null
    if (college.code === 'graduate') {
      const m = section.extra?.match(new RegExp(`${gender}\\s+(\\d+(?:\\.\\d+)?)`))
      if (m) text = Number(m[1]).toFixed(2)
    } else {
      const row = section.rows.find(([l]) => sameCollege(l, college))
      if (!row) return
      const nums = []
      for (let gi = 0; gi < section.groups.length; gi++) {
        const v = parseNumericCutoff(row[1 + gi * section.sub.length + si])
        if (v != null) nums.push(v)
      }
      if (!nums.length) return
      nums.sort((a, b) => a - b)
      text = nums.length === 1 ? nums[0].toFixed(2) : `${nums[0].toFixed(2)}~${nums[nums.length - 1].toFixed(2)}`
    }
    if (text) keys.forEach((k) => { result[k] = text })
  }

  for (const s of term.sections) {
    if (s.type !== 'grid') continue
    if (s.title.startsWith('창의관')) extractGrid(s, ['changui'])
    else if (s.title.startsWith('참빛관')) extractGrid(s, ['chambit'])
    else if (s.title.startsWith('B타입 (')) {
      extractGrid(s, gender === '남' ? ['hanbit-2', 'hanbit-4', 'daedong'] : ['saebit'])
    }
  }
  return result
}

function resolveOfficialRef(dorm, collegeCode, ref2025, ref2026) {
  if (ref2025[dorm.officialKey]) return `2025-1 단대 ${ref2025[dorm.officialKey]}`
  if (dorm.id === 'hyemin_2') {
    const key = collegeCode === 'medicine' ? 'hyemin-medicine' : 'hyemin-nursing'
    return ref2026[key] ? `2026-1 공식 ${ref2026[key]}` : null
  }
  if (dorm.id === 'hyemin_1') {
    const key = collegeCode === 'medicine' ? 'hyemin-1-medicine' : 'hyemin-1-nursing'
    return ref2026[key] ? `2026-1 공식 ${ref2026[key]}` : null
  }
  return ref2026[dorm.officialKey] ? `2026-1 공식 ${ref2026[dorm.officialKey]}` : null
}

/**
 * 실제 첫 계산 점수들을 높은 순으로 줄세워, 인기 호관부터 TO 비중대로 순차 배치한다.
 * 보정·보간 없이 실제 줄세운 등수의 점수를 그대로 합격선으로 출력한다.
 */
function placeScores(scoreSummary, { gender, collegeCode, placeRatio, ref2025, ref2026 }) {
  const dorms = getPlacementDorms(gender, collegeCode)
  const { n, desc } = scoreSummary

  if (!n) {
    return {
      placedTotal: 0,
      unplaced: null,
      placements: dorms.map((d) => ({
        ...d,
        startRank: null,
        endRank: null,
        count: 0,
        cutoff: null,
        topScore: null,
        officialRef: resolveOfficialRef(d, collegeCode, ref2025, ref2026),
      })),
    }
  }

  const placedTotal = Math.min(n, Math.max(1, Math.round(n * placeRatio)))
  let prevEnd = 0

  const placements = dorms.map((d, idx) => {
    const rawEnd = idx === dorms.length - 1 ? placedTotal : Math.round(placedTotal * d.cumShare)
    const endRank = Math.min(placedTotal, Math.max(prevEnd, rawEnd))
    const count = endRank - prevEnd
    const startRank = count > 0 ? prevEnd + 1 : null
    const cutoff = count > 0 ? round2(desc[endRank - 1]) : null
    const topScore = count > 0 ? round2(desc[startRank - 1]) : null
    prevEnd = endRank

    return {
      ...d,
      startRank,
      endRank: count > 0 ? endRank : null,
      count,
      cutoff,
      topScore,
      officialRef: resolveOfficialRef(d, collegeCode, ref2025, ref2026),
    }
  })

  const unplacedCount = n - placedTotal
  const unplaced =
    unplacedCount > 0
      ? {
          count: unplacedCount,
          startRank: placedTotal + 1,
          endRank: n,
          topScore: round2(desc[placedTotal]),
          minScore: round2(desc[n - 1]),
        }
      : null

  return { placedTotal, unplaced, placements }
}

/**
 * 첫 계산 데이터(admin_first_scores)를 단과대학 · 성별 · (학년)별로 줄세워 호관별 배치 합격선을 계산한다.
 */
export function buildRankedPlacements(items, { gender = '남', grade = '', placeRatio = 1 } = {}) {
  const ratio = Math.min(1, Math.max(0.1, Number(placeRatio) || 1))
  const ref2026 = getOfficial2026(gender, grade)
  const genderItems = items.filter(
    (i) => i.gender === gender && Number.isFinite(i.convertedScore) && (!grade || i.grade === grade),
  )

  const byCollege = new Map()
  const jeonjuGeneralItems = []

  for (const item of genderItems) {
    const list = byCollege.get(item.collegeCode) ?? []
    list.push(item)
    byCollege.set(item.collegeCode, list)

    const col = findCollege(item.collegeCode)
    if (!col?.specialCampus) jeonjuGeneralItems.push(item)
  }

  const allCodes = new Set([...COLLEGES_SORTED.map((c) => c.code), ...byCollege.keys()])

  const colleges = [...allCodes]
    .map((code) => {
      const list = byCollege.get(code) ?? []
      const college = findCollege(code)
      const name = college?.name ?? code
      const specialCampus = Boolean(college?.specialCampus)
      const score = summarizeDesc(list.map((i) => i.convertedScore))
      const gpa = summarizeDesc(list.map((i) => i.gpa))
      const ref2025 = specialCampus ? {} : getOfficial2025College(college, gender)
      const placed = specialCampus
        ? { placedTotal: 0, unplaced: null, placements: [] }
        : placeScores(score, { gender, collegeCode: code, placeRatio: ratio, ref2025, ref2026 })

      return {
        code,
        name,
        specialCampus,
        n: score.n,
        score,
        gpa,
        ...placed,
      }
    })
    .sort((a, b) => Number(a.specialCampus) - Number(b.specialCampus) || b.n - a.n || koCompare(a.name, b.name))

  // 전주캠퍼스 전체 통합 줄세우기
  const overallScore = summarizeDesc(jeonjuGeneralItems.map((i) => i.convertedScore))
  const overallGpa = summarizeDesc(jeonjuGeneralItems.map((i) => i.gpa))
  const overallPlaced = placeScores(overallScore, {
    gender,
    collegeCode: '',
    placeRatio: ratio,
    ref2025: {},
    ref2026,
  })

  const overall = {
    code: ALL_COLLEGES_CODE,
    name: '전체 단과대학 (전주)',
    specialCampus: false,
    n: overallScore.n,
    score: overallScore,
    gpa: overallGpa,
    ...overallPlaced,
  }

  const activeColleges = colleges.filter((c) => !c.specialCampus && c.n > 0)

  return {
    gender,
    grade,
    placeRatio: ratio,
    overall,
    colleges,
    activeColleges,
    generalDorms: getPlacementDorms(gender, ''),
  }
}
