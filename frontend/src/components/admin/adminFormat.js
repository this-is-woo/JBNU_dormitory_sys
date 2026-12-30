// 관리 화면의 시각은 모두 한국 시간으로, 연도는 두 자리로 보여 준다: "26. 10. 4. 14:05"
// (DB 는 UTC 시각 전체를 그대로 저장한다. 표시만 줄인다)
const KST = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: '2-digit',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const validDate = (iso) => {
  const d = iso ? new Date(iso) : null
  return d && !Number.isNaN(d.getTime()) ? d : null
}

export const formatKst = (iso) => {
  const d = validDate(iso)
  return d ? KST.format(d) : '—'
}

export const formatCount = (n) => Number(n ?? 0).toLocaleString('ko-KR')
/** 학점: 3.5 → "3.50", 값이 없으면 "—" */
export const formatGpa = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—')
export const formatGpaRange = (lo, hi) => (Number.isFinite(lo) && Number.isFinite(hi) ? `${formatGpa(lo)} ~ ${formatGpa(hi)}` : '—')
