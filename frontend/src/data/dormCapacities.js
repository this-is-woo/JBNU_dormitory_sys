// 전북대학교 전주캠퍼스 생활관 공식 수용인원(TO) 및 선발 방식 기준
// 출처: 전북대학교 생활관 홈페이지 (https://likehome.jbnu.ac.kr)
//   - 시설안내 > 시설규모 (sMenu=C1000)
//   - 시설안내 > 생활관 시설 현황: 2026년 학생수용 운영 계획 (sMenu=DB000)
//   - 규정 > 생활관운영세칙 제3조 (sMenu=B2000)
//   - 공지사항 > 2026학년도 1학기 생활관생 모집안내[재학생, 복학예정자] (sMenu=D1000, no=3340)
//   - 공지사항 > 2027학년도 1학기 생활관 수용 인원 변경(예정) 안내 (sMenu=D1000, no=3542)

/** 운영세칙 제3조 ②항: 우선선발(국제처·HRC 등) 제외 잔여 정원의 신입생 55% · 재학생 45% 원칙 */
export const CURRENT_STUDENT_RATIO = 0.45

/** 공식 출처 요약 */
export const TO_SOURCE_META = {
  baseYear: '2026학년도 기준',
  sourceUrl: 'https://likehome.jbnu.ac.kr/home/main/inner.php?sMenu=DB000',
  sources: [
    { label: '시설규모 (성별·호실별 정원)', url: 'https://likehome.jbnu.ac.kr/home/main/inner.php?sMenu=C1000' },
    { label: '2026년 학생수용 운영 계획 (내·외국인 구분)', url: 'https://likehome.jbnu.ac.kr/home/main/inner.php?sMenu=DB000' },
    { label: '생활관운영세칙 제3조 (재학생 45% 원칙)', url: 'https://likehome.jbnu.ac.kr/home/main/inner.php?sMenu=B2000' },
    { label: '2026-1 재학생 모집안내 (선발·배정 기준)', url: 'https://likehome.jbnu.ac.kr/home/main/inner.php?sMenu=D1000&mode=view&no=3340' },
    { label: '2027-1 수용인원 변경 예정안 (자치위원회)', url: 'https://likehome.jbnu.ac.kr/home/main/inner.php?sMenu=D1000&mode=view&no=3542' },
  ],
  rules: [
    '1학기 정기선발은 우선선발(국제처·HRC·기초생활수급·장애 등) 제외 잔여 정원의 신입생 55% · 재학생 45% 원칙 (생활관운영세칙 제3조)',
    '2026학년도 1학기부터 일반선발(B·D타입)은 단과대학 통합, 성별·학년별(1~4학년·대학원) 환산점수(성적 90% + 거리 10%) 고득점순 선발',
    'B타입(남)은 한빛·대동관 통합선발 후 고득점순으로 한빛관 2인실 → 한빛관 4인실 → 대동관 2인실 순 배정',
    '1인실(창의·혜민관)은 1·2인실 통합선발 후 합격자 중 1인실 신청자를 고득점순 배정 (미선발 시 2인실)',
    'C타입(혜민관)은 의과대학·간호대학·의학/간호 계열 일반대학원 전용, 단대·학년별 선발 유지',
  ],
  upcomingNote:
    '2027-1학기 예정안(생활관자치위원회 공지): 참빛관 내국인 912명 → 554명 축소, 신축 진리관(5차 BTL) 내국인 862명 개관 예정',
}

/**
 * 호관별 공식 수용인원 (전주캠퍼스 내국인 일반선발 기준)
 * - totalDomestic: 내국인 일반선발 가능 정원 (외국인·기혼자·장애우 지정실 제외)
 * - singleDomestic: 그중 1인실 정원
 * - currentEst: 재학생 45% 원칙 적용 추정 정원 (우선선발 포함 상한)
 */
export const DORM_CAPACITIES = [
  {
    code: 'changui',
    name: '창의관',
    type: 'D',
    rooms: '1·2인실',
    eligibility: '전 단과대학 (약학·치과·법전원 포함)',
    note: '기혼자 36명·장애우 4명 별도',
    byGender: {
      남: { totalAll: 331, totalDomestic: 329, singleDomestic: 27, roomDetail: '2인실 302 · 1인실 27' },
      여: { totalAll: 385, totalDomestic: 383, singleDomestic: 27, roomDetail: '2인실 356 · 1인실 27' },
    },
  },
  {
    code: 'hanbit',
    name: '한빛관',
    type: 'B',
    rooms: '2·4인실',
    eligibility: '학부 · 일반대학원 (남)',
    note: '장애우 4명 별도 · B타입 통합선발',
    byGender: {
      남: { totalAll: 540, totalDomestic: 536, room2Domestic: 416, room4Domestic: 120, roomDetail: '2인실 416 · 4인실 120' },
    },
  },
  {
    code: 'daedong',
    name: '대동관',
    type: 'B',
    rooms: '2인실',
    eligibility: '학부 · 일반대학원 (남)',
    note: '내국인 37실(74명), 나머지 외국인 · B타입 통합선발',
    byGender: {
      남: { totalAll: 292, totalDomestic: 74, roomDetail: '내국인 2인실 74 (1층 12 · 공용 62)' },
    },
  },
  {
    code: 'saebit',
    name: '새빛관',
    type: 'B',
    rooms: '2인실',
    eligibility: '학부 · 일반대학원 (여)',
    note: '장애우 5명 별도 · 1관 398 + 2관 560',
    byGender: {
      여: { totalAll: 963, totalDomestic: 958, roomDetail: '1관 398 · 2관 560' },
    },
  },
  {
    code: 'chambit',
    name: '참빛관',
    type: 'A',
    rooms: '2인실',
    eligibility: '학부 · 일반대학원',
    note: '2026-2 내국인 456실(912명) 기준 남·여 균등 배분 추정',
    byGender: {
      남: { totalAll: 882, totalDomestic: 456, roomDetail: '내국인 2인실 약 456 (2·5관 중심)' },
      여: { totalAll: 930, totalDomestic: 456, roomDetail: '내국인 2인실 약 456 (3·4관 중심)' },
    },
  },
  {
    code: 'hyemin',
    name: '혜민관',
    type: 'C',
    rooms: '1·2인실',
    eligibility: '의과대학 · 간호대학 전용',
    note: '장애우 3명 별도 · 일반관과 별도 풀 선발',
    byGender: {
      남: { totalAll: 224, totalDomestic: 223, singleDomestic: 5, roomDetail: '1관 2인실 218 · 1인실 5' },
      여: { totalAll: 279, totalDomestic: 277, singleDomestic: 7, roomDetail: '2관 2인실 270 · 1인실 7' },
    },
  },
]

/**
 * 성별 · 단과대학 기준 인기순 비중복 호관 배치 목록 (위에서부터 순서대로 채움)
 * 각 호관의 to 합이 해당 그룹의 전체 재학생 추정 TO(100%)가 된다.
 */
export function getPlacementDorms(gender, collegeCode = '') {
  const est = (n) => Math.max(1, Math.round(n * CURRENT_STUDENT_RATIO))
  const changui = DORM_CAPACITIES.find((d) => d.code === 'changui').byGender[gender]
  const hyemin = DORM_CAPACITIES.find((d) => d.code === 'hyemin').byGender[gender]

  const withShares = (list) => {
    const totalTo = list.reduce((sum, d) => sum + d.to, 0)
    let cum = 0
    return list.map((d) => {
      cum += d.to
      return {
        ...d,
        totalTo,
        share: d.to / totalTo,
        sharePct: Math.round((d.to / totalTo) * 1000) / 10,
        cumShare: cum / totalTo,
      }
    })
  }

  // 법학전문대학원: 창의관 전용
  if (collegeCode === 'law') {
    const singleTo = est(changui.singleDomestic)
    const doubleTo = est(changui.totalDomestic - changui.singleDomestic)
    return withShares([
      { id: 'changui_1', name: '창의관 1인실', shortName: '창의 1인', type: 'D', to: singleTo, officialKey: 'changui-1' },
      { id: 'changui_2', name: '창의관 2인실', shortName: '창의 2인', type: 'D', to: doubleTo, officialKey: 'changui' },
    ])
  }

  // 의과대학 · 간호대학: 혜민관 전용 (C타입)
  if (collegeCode === 'medicine' || collegeCode === 'nursing') {
    const singleTo = est(hyemin.singleDomestic)
    const doubleTo = est(hyemin.totalDomestic - hyemin.singleDomestic)
    return withShares([
      { id: 'hyemin_1', name: '혜민관 1인실', shortName: '혜민 1인', type: 'C', to: singleTo, officialKey: 'hyemin-1', medicalOnly: true },
      { id: 'hyemin_2', name: '혜민관 2인실', shortName: '혜민 2인', type: 'C', to: doubleTo, officialKey: 'hyemin', medicalOnly: true },
    ])
  }

  const chambit = DORM_CAPACITIES.find((d) => d.code === 'chambit').byGender[gender]

  if (gender === '남') {
    const hanbit = DORM_CAPACITIES.find((d) => d.code === 'hanbit').byGender.남
    const daedong = DORM_CAPACITIES.find((d) => d.code === 'daedong').byGender.남

    return withShares([
      { id: 'changui_1', name: '창의관 1인실', shortName: '창의 1인', type: 'D', to: est(changui.singleDomestic), officialKey: 'changui-1' },
      { id: 'changui_2', name: '창의관 2인실', shortName: '창의 2인', type: 'D', to: est(changui.totalDomestic - changui.singleDomestic), officialKey: 'changui' },
      { id: 'hanbit_2', name: '한빛관 2인실', shortName: '한빛 2인', type: 'B', to: est(hanbit.room2Domestic), officialKey: 'hanbit-2' },
      { id: 'hanbit_4', name: '한빛관 4인실', shortName: '한빛 4인', type: 'B', to: est(hanbit.room4Domestic), officialKey: 'hanbit-4' },
      { id: 'daedong', name: '대동관', shortName: '대동관', type: 'B', to: est(daedong.totalDomestic), officialKey: 'daedong' },
      { id: 'chambit', name: '참빛관', shortName: '참빛관', type: 'A', to: est(chambit.totalDomestic), officialKey: 'chambit' },
    ])
  }

  // 여자
  const saebit = DORM_CAPACITIES.find((d) => d.code === 'saebit').byGender.여
  return withShares([
    { id: 'changui_1', name: '창의관 1인실', shortName: '창의 1인', type: 'D', to: est(changui.singleDomestic), officialKey: 'changui-1' },
    { id: 'changui_2', name: '창의관 2인실', shortName: '창의 2인', type: 'D', to: est(changui.totalDomestic - changui.singleDomestic), officialKey: 'changui' },
    { id: 'saebit', name: '새빛관', shortName: '새빛관', type: 'B', to: est(saebit.totalDomestic), officialKey: 'saebit' },
    { id: 'chambit', name: '참빛관', shortName: '참빛관', type: 'A', to: est(chambit.totalDomestic), officialKey: 'chambit' },
  ])
}
