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
const KST_DATE = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: '2-digit', month: 'numeric', day: 'numeric' })

// 잘못된 시각이면 Intl.DateTimeFormat 이 오류를 내므로 먼저 확인한다
const validDate = (iso) => {
  const d = iso ? new Date(iso) : null
  return d && !Number.isNaN(d.getTime()) ? d : null
}
export const formatKst = (iso) => {
  const d = validDate(iso)
  return d ? KST.format(d) : '—'
}
export const formatKstDate = (iso) => {
  const d = validDate(iso)
  return d ? KST_DATE.format(d) : '—'
}

export const formatCount = (n) => Number(n ?? 0).toLocaleString('ko-KR')
/** 학점: 3.5 → "3.50", 값이 없으면 "—" */
export const formatGpa = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—')
export const formatGpaRange = (lo, hi) => (Number.isFinite(lo) && Number.isFinite(hi) ? `${formatGpa(lo)} ~ ${formatGpa(hi)}` : '—')

// 관리 기록(admin_logs.action) 이름 (없앤 룸메이트 찾기 · 합격 제보의 예전 기록도 이름으로 보이게 남겨 둔다)
export const ACTION_LABEL = {
  hide_post: '글 숨김',
  show_post: '글 다시 보이기',
  close_post: '모집완료로 변경',
  reopen_post: '다시 모집으로 변경',
  delete_post: '글 삭제',
  review_report: '신고 처리 완료',
  dismiss_report: '신고 기각',
  reopen_report: '신고를 대기로 되돌림',
  note_report: '신고 메모',
  suspend_user: '이용 정지',
  unsuspend_user: '정지 해제',
  note_user: '사용자 메모',
  exclude_admission: '제보 학습 제외',
  include_admission: '제보 학습 포함',
  note_admission: '제보 메모',
  enable_support: '후원 메뉴 켜기',
  disable_support: '후원 메뉴 끄기',
  set_roommate_semester: '룸메이트 모집 학기 변경',
}

/** 정지 기한 안내: "2026. 10. 4. 14:00까지" / "무기한" */
export const suspendedUntilLabel = (until) => (until ? `${formatKst(until)}까지` : '무기한')
