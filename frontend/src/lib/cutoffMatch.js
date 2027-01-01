import { findCollege } from '../data/colleges.js'

const round2 = (x) => Math.round(x * 100) / 100
const round1 = (x) => Math.round(x * 10) / 10

// 단과대학 이름 비교: 띄어쓰기 · "대학" · 괄호 제거 + '상과' ↔ '경상' 별칭 처리
const core = (name) => String(name ?? '').replace(/\s|대학|\(.*?\)/g, '')
export function sameCollege(rowLabel, college) {
  if (!college) return false
  const a = core(rowLabel)
  const b = core(college.name)
  if ((a === '상과' && b === '경상') || (a === '경상' && b === '상과')) return true
  return a.length >= 2 && b.length >= 2 && (a.startsWith(b) || b.startsWith(a))
}

function parseScoreVal(raw) {
  if (raw == null || raw === '') return { kind: 'empty', raw: '' }
  const text = String(raw).trim()
  if (text === '-') return { kind: 'none', raw: text }
  if (text === '전원합격') return { kind: 'allPass', raw: text }
  if (text === '미배정' || text === '잔여석 없음') return { kind: 'unavailable', raw: text }
  const m = text.match(/^(\d+(?:\.\d+)?)(\*?)$/)
  if (m) return { kind: 'num', num: Number(m[1]), tie: Boolean(m[2]), raw: text }
  return { kind: 'text', raw: text }
}

function parseKmVal(raw) {
  if (raw == null || raw === '') return { kind: 'empty', raw: '' }
  const text = String(raw).trim()
  if (text === '-') return { kind: 'none', raw: text }
  if (text === '전원합격') return { kind: 'allPass', raw: text }
  const m = text.match(/^(.*?)\s*\((\d+(?:\.\d+)?)km\)(\*?)$/)
  if (m) return { kind: 'km', region: m[1].trim(), km: Number(m[2]), tie: Boolean(m[3]), raw: text }
  return { kind: 'text', raw: text }
}

/** '대학원: 남 90* · 여 96.58' 같은 extra 문구에서 성별 값 추출 */
function parseExtra(extra, gender) {
  if (!extra || !gender) return ''
  const re = new RegExp(`${gender}\\s+([^·\\s]+(?:\\s+합격)?)`)
  const m = extra.match(re)
  if (!m) return ''
  return m[1].replace(/\s+/g, '')
}

function getGridCell(section, row, grade, gender) {
  if (!gender) return ''
  if (section.allPass === gender) return '전원합격'
  if (grade === '대학원' && !section.groups.includes('대학원')) {
    return parseExtra(section.extra, gender)
  }
  const gi = section.groups.indexOf(grade)
  const si = section.sub.indexOf(gender)
  if (gi < 0 || si < 0 || !row) return ''
  return row[1 + gi * section.sub.length + si] ?? ''
}

function getTableCell(section, row, gender) {
  if (!section || !row || !gender) return ''
  const ci = section.columns.indexOf(gender)
  return ci > 0 ? (row[ci] ?? '') : ''
}

function evaluateScore(parsed, score) {
  if (parsed.kind === 'allPass') {
    return { cutoffText: '전원합격', status: 'allPass', badge: '전원합격', diffText: null, tie: false, cutoffNum: 0, rank: 1 }
  }
  if (parsed.kind === 'unavailable') {
    return { cutoffText: parsed.raw, status: 'unavailable', badge: parsed.raw, diffText: null, tie: false, cutoffNum: -1, rank: 5 }
  }
  if (parsed.kind === 'none' || parsed.kind === 'empty') {
    return { cutoffText: '기록 없음', status: 'empty', badge: null, diffText: null, tie: false, cutoffNum: -1, rank: 6 }
  }
  if (parsed.kind === 'num') {
    const cutoffText = `${parsed.num.toFixed(2)}점`
    if (score == null) {
      return { cutoffText, status: 'neutral', badge: null, diffText: null, tie: parsed.tie, cutoffNum: parsed.num, rank: 2 }
    }
    const diff = round2(score - parsed.num)
    if (diff >= 2) {
      return { cutoffText, status: 'safe', badge: '여유', diffText: `+${diff.toFixed(2)}`, tie: parsed.tie, cutoffNum: parsed.num, rank: 0 }
    }
    if (diff >= 0) {
      return { cutoffText, status: 'pass', badge: '가능', diffText: `+${diff.toFixed(2)}`, tie: parsed.tie, cutoffNum: parsed.num, rank: 1 }
    }
    if (diff >= -2) {
      return { cutoffText, status: 'close', badge: '아슬', diffText: diff.toFixed(2), tie: parsed.tie, cutoffNum: parsed.num, rank: 3 }
    }
    return { cutoffText, status: 'short', badge: '부족', diffText: diff.toFixed(2), tie: parsed.tie, cutoffNum: parsed.num, rank: 4 }
  }
  return { cutoffText: parsed.raw, status: 'neutral', badge: null, diffText: null, tie: false, cutoffNum: -1, rank: 6 }
}

function evaluateKm(parsed, distanceKm) {
  if (parsed.kind === 'allPass') {
    return { cutoffText: '전원합격', cutoffSub: null, status: 'allPass', badge: '전원합격', diffText: null, tie: false, cutoffNum: 0, rank: 1 }
  }
  if (parsed.kind === 'none' || parsed.kind === 'empty') {
    return { cutoffText: '기록 없음', cutoffSub: null, status: 'empty', badge: null, diffText: null, tie: false, cutoffNum: -1, rank: 6 }
  }
  if (parsed.kind === 'km') {
    const cutoffText = `${parsed.km}km`
    const cutoffSub = parsed.region
    if (distanceKm == null) {
      return { cutoffText, cutoffSub, status: 'neutral', badge: null, diffText: null, tie: parsed.tie, cutoffNum: parsed.km, rank: 2 }
    }
    const diff = round1(distanceKm - parsed.km)
    if (diff >= 20) {
      return { cutoffText, cutoffSub, status: 'safe', badge: '여유', diffText: `+${diff.toFixed(1)}km`, tie: parsed.tie, cutoffNum: parsed.km, rank: 0 }
    }
    if (diff >= 0) {
      return { cutoffText, cutoffSub, status: 'pass', badge: '가능', diffText: `+${diff.toFixed(1)}km`, tie: parsed.tie, cutoffNum: parsed.km, rank: 1 }
    }
    if (diff >= -20) {
      return { cutoffText, cutoffSub, status: 'close', badge: '아슬', diffText: `${diff.toFixed(1)}km`, tie: parsed.tie, cutoffNum: parsed.km, rank: 3 }
    }
    return { cutoffText, cutoffSub, status: 'short', badge: '부족', diffText: `${diff.toFixed(1)}km`, tie: parsed.tie, cutoffNum: parsed.km, rank: 4 }
  }
  return { cutoffText: parsed.raw, cutoffSub: null, status: 'neutral', badge: null, diffText: null, tie: false, cutoffNum: -1, rank: 6 }
}

function findCollegeRow(section, college) {
  if (!section?.rows || !college) return null
  if (college.code === 'medicine') {
    return section.rows.find(([l]) => l.includes('의학과')) ?? section.rows.find(([l]) => sameCollege(l, college)) ?? null
  }
  return section.rows.find(([l]) => sameCollege(l, college)) ?? null
}

/**
 * 재학생: 선택 학기·학년·성별·단과대학 기준으로 지원 가능한 호관별 커트라인 카드를 만든다.
 */
function buildCurrentCards(term, { college, gender, grade, score }) {
  const isLaw = college?.code === 'law'
  const isMedical = college?.code === 'medicine' || college?.code === 'nursing'
  const needsCollege = term.term !== '2026-1' && grade !== '대학원'
  const items = []

  const push = (id, dorm, meta, raw) => {
    const parsed = parseScoreVal(raw)
    if (parsed.kind === 'empty') return
    items.push({ id, dorm, meta, ...evaluateScore(parsed, score) })
  }

  // ── 2026-1: 호관·학년별 일반선발 구조 ──
  if (term.term === '2026-1') {
    const main = term.sections[0]
    const alloc = term.sections[1]
    const hyeminNurse = term.sections[2]
    const hyeminSingle = term.sections[4]

    const rowOf = (s, name) => s.rows.find(([l]) => l === name)

    // 창의관 (모든 단과대, 남·여)
    push('changui', '창의관', 'D타입 · 일반선발', getGridCell(main, rowOf(main, '창의관'), grade, gender))
    push('changui-1', '창의관 1인실', 'D타입 · 1인실 배정', getTableCell(alloc, rowOf(alloc, '창의관 1인실'), gender))

    if (!isLaw) {
      // 참빛관 (남·여)
      push('chambit', '참빛관', 'A타입 · 2인실 · 식사 포함', getGridCell(main, rowOf(main, '참빛관'), grade, gender))

      // B타입: 성별에 맞는 호관만!
      if (gender === '남') {
        push('b-male', '대동 · 한빛관', 'B타입 · 일반선발', getGridCell(main, rowOf(main, '대동관 · 한빛관'), grade, gender))
        push('daedong', '대동관', 'B타입 · 호관 배정', getTableCell(alloc, rowOf(alloc, '대동관'), gender))
        push('hanbit-2', '한빛관 2인실', 'B타입 · 호관 배정', getTableCell(alloc, rowOf(alloc, '한빛관 2인실'), gender))
        push('hanbit-4', '한빛관 4인실', 'B타입 · 호관 배정', getTableCell(alloc, rowOf(alloc, '한빛관 4인실'), gender))
      } else if (gender === '여') {
        push('saebit', '새빛관', 'B타입 · 2인실', getGridCell(main, rowOf(main, '새빛관'), grade, gender))
      }
    }

    // 혜민관 (의과대학 · 간호대학 전용)
    if (isMedical) {
      if (college.code === 'nursing') {
        push('hyemin', '혜민관', 'C타입 · 간호대학', getGridCell(hyeminNurse, rowOf(hyeminNurse, '간호대학'), grade, gender))
        push('hyemin-1', '혜민관 1인실', 'C타입 · 1인실', getTableCell(hyeminSingle, rowOf(hyeminSingle, '간호대학'), gender))
      } else {
        push('hyemin', '혜민관', 'C타입 · 의과대학', '전원합격')
        push('hyemin-1', '혜민관 1인실', 'C타입 · 1인실', getTableCell(hyeminSingle, rowOf(hyeminSingle, '의과대학'), gender))
      }
    }

    return { items, needsCollege: false }
  }

  // ── 2025-2 / 2025-1 / 2024-2 / 2024-1: 단과대학·학년별 구조 ──
  if (needsCollege && !college) {
    return { items: [], needsCollege: true }
  }

  for (const s of term.sections) {
    const title = s.title ?? s.text ?? ''

    // 창의관 일반
    if (s.type === 'grid' && title.startsWith('창의관')) {
      const row = grade === '대학원' ? null : findCollegeRow(s, college)
      push('changui', '창의관', 'D타입 · 일반선발', getGridCell(s, row, grade, gender))
      continue
    }

    // 창의관 1인실
    if (s.type === 'table' && title.startsWith('창의관 1인실')) {
      push('changui-1', '창의관 1인실', 'D타입 · 1인실', getTableCell(s, s.rows[0], gender))
      continue
    }

    if (isLaw) continue

    // 참빛관
    if (s.type === 'grid' && title.startsWith('참빛관')) {
      const row = grade === '대학원' ? null : findCollegeRow(s, college)
      push('chambit', '참빛관', 'A타입 · 2인실', getGridCell(s, row, grade, gender))
      continue
    }

    // B타입 일반선발 (표 or 전원합격 텍스트)
    if (s.type === 'text' && title.includes('한빛관') && title.includes('전원 합격')) {
      const name = gender === '여' ? '새빛관' : '대동 · 한빛관'
      push('b-type', name, 'B타입 · 일반선발', '전원합격')
      continue
    }
    if (s.type === 'grid' && (title.startsWith('B타입 (') || title.startsWith('대동 · 평화'))) {
      const row = grade === '대학원' ? null : findCollegeRow(s, college)
      const name = gender === '여' ? '새빛관' : '대동 · 한빛관'
      push('b-type', name, 'B타입 · 일반선발', getGridCell(s, row, grade, gender))
      continue
    }

    // B타입 호관 배정
    if ((s.type === 'table' || s.type === 'grid') && (title.includes('호관 배정') || title.startsWith('B타입 합격자'))) {
      for (const row of s.rows) {
        const name = row[0]
        if (gender === '여' && (name.includes('한빛') || name.includes('대동'))) continue
        if (gender === '남' && name.includes('새빛')) continue
        const raw = s.type === 'table' ? getTableCell(s, row, gender) : getGridCell(s, row, grade, gender)
        push(`alloc-${name}`, name, 'B타입 · 호관 배정', raw)
      }
      continue
    }

    // 혜민관 (의과·간호대학만)
    if (!isMedical) continue
    if (s.type === 'text' && title.startsWith('혜민관')) {
      push('hyemin', '혜민관', `C타입 · ${college.name}`, '전원합격')
      continue
    }
    if (s.type === 'grid' && title.startsWith('혜민관')) {
      if (title.includes('간호대학') && college.code !== 'nursing') continue
      const row = grade === '대학원' ? null : findCollegeRow(s, college)
      push('hyemin', '혜민관', `C타입 · ${college.name}`, getGridCell(s, row, grade, gender))
      continue
    }
    if (s.type === 'table' && title.startsWith('혜민관 1인실')) {
      const row = s.rows.length === 1 ? s.rows[0] : findCollegeRow(s, college)
      push('hyemin-1', '혜민관 1인실', `C타입 · 1인실`, getTableCell(s, row, gender))
    }
  }

  return { items, needsCollege: false }
}

/**
 * 신입생: 원거리순 커트라인 카드 (내 주소지 km 와 비교, 성별·단과대학 필터 적용)
 */
function buildFreshmanCards(term, { college, gender, distanceKm }) {
  const isLaw = college?.code === 'law'
  const isMedical = college?.code === 'medicine' || college?.code === 'nursing'
  const items = []

  const push = (id, dorm, meta, raw) => {
    const parsed = parseKmVal(raw)
    if (parsed.kind === 'empty') return
    items.push({ id, dorm, meta, ...evaluateKm(parsed, distanceKm) })
  }

  for (const s of term.sections) {
    const isSingle = s.title.includes('1인실')
    const isHanbit = s.title.includes('한빛관')
    for (const row of s.rows) {
      const label = row[0]
      const raw = getTableCell(s, row, gender)
      if (!raw) continue

      if (label.includes('창의관')) {
        push(
          isSingle ? 'changui-1' : 'changui',
          isSingle ? '창의관 1인실' : '창의관',
          isSingle ? 'D타입 · 1인실' : 'D타입 · 일반선발',
          raw,
        )
        continue
      }
      if (isLaw) continue

      if (label.includes('참빛관')) {
        push('chambit', '참빛관', 'A타입 · 2인실', raw)
        continue
      }
      if (isHanbit || label.includes('한빛관 2인실') || label.includes('한빛관 4인실')) {
        if (gender === '여') continue
        push(`hb-${label}`, label, 'B타입 · 호실 배정', raw)
        continue
      }
      if (label.includes('B타입') || label.includes('한빛') || label.includes('새빛')) {
        const name = gender === '여' ? '새빛관' : '대동 · 한빛관'
        push('b-type', name, 'B타입 · 일반선발', raw)
        continue
      }
      if (label.includes('혜민관')) {
        if (!isMedical) continue
        if (label.includes('간호') && college.code !== 'nursing') continue
        if (label.includes('의과') && college.code !== 'medicine') continue
        push(isSingle ? 'hyemin-1' : 'hyemin', isSingle ? '혜민관 1인실' : '혜민관', `C타입 · ${college.name}`, raw)
      }
    }
  }

  return { items, needsCollege: false }
}

/**
 * 입력 조건에 맞는 호관별 비교 카드 목록을 만들어 정렬한다.
 * 점수가 있으면 합격 가능한 호관(그중 컷 높은 인기 호관)이 먼저 오도록 정렬해 선택을 돕는다.
 */
export function buildCutoffCards(kind, term, { collegeCode = '', gender = '', grade = '1학년', score = null, distanceKm = null }) {
  const college = findCollege(collegeCode)
  if (college?.specialCampus) {
    return { status: 'special', college, items: [] }
  }
  if (!gender) {
    return { status: 'need-gender', college, items: [] }
  }
  const effectiveGrade = college?.code === 'graduate' ? '대학원' : grade
  const built =
    kind === 'current'
      ? buildCurrentCards(term, { college, gender, grade: effectiveGrade, score })
      : buildFreshmanCards(term, { college, gender, distanceKm })

  if (built.needsCollege) {
    return { status: 'need-college', college, items: [] }
  }

  const hasUserValue = kind === 'current' ? score != null : distanceKm != null
  const items = [...built.items]
  if (hasUserValue) {
    // 1) 합격권(여유·가능·전원합격)을 위로 → 그중 컷이 높은 호관이 위(내 점수로 갈 수 있는 최상위 호관부터!)
    // 2) 아슬 → 부족 (차이가 적은 순) → 미배정/기록 없음
    items.sort((a, b) => {
      const aPass = a.rank <= 1 ? 0 : a.rank
      const bPass = b.rank <= 1 ? 0 : b.rank
      if (aPass !== bPass) return aPass - bPass
      if (aPass === 0) return b.cutoffNum - a.cutoffNum
      if (a.rank === b.rank && a.cutoffNum >= 0 && b.cutoffNum >= 0) return a.cutoffNum - b.cutoffNum
      return a.rank - b.rank
    })
  }

  return { status: 'ready', college, effectiveGrade, items }
}
