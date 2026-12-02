import { API_BASE_URL } from '../config.js'

// Render 무료 플랜은 유휴 상태에서 잠들기 때문에 첫 요청이 50초 이상 걸릴 수 있다.
const DEFAULT_TIMEOUT_MS = 70_000

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function errorMessage(body, status) {
  const detail = body?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length) return detail.map((d) => d.msg).join(', ')
  return `요청을 처리하지 못했습니다. (HTTP ${status})`
}

async function request(path, { timeout = DEFAULT_TIMEOUT_MS, body, headers, ...options } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) throw new ApiError(errorMessage(data, res.status), res.status)
    // 200 인데 JSON 이 아니면(예: API 주소가 잘못돼 웹사이트의 HTML 이 돌아온 경우) 성공으로 보지 않는다
    if (data === null) throw new ApiError('서버 응답을 이해하지 못했어요. 잠시 후 다시 시도해 주세요.', res.status)
    return data
  } catch (err) {
    if (err instanceof ApiError) throw err
    if (err.name === 'AbortError') {
      throw new ApiError('서버 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.')
    }
    throw new ApiError('서버에 연결할 수 없습니다. 네트워크 상태를 확인해 주세요.')
  } finally {
    clearTimeout(timer)
  }
}

/** 서버 상태 확인 (잠든 Render 인스턴스를 깨우는 역할도 한다) */
export const checkHealth = () => request('/health')

/**
 * 호실 유형별 합격률 예측
 * @param {{collegeCode:string, gender:'남'|'여', gpa:number, merit:number, demerit:number, sidoCode:string, sigunguCode:string}} payload
 */
export async function predictAdmission(payload) {
  const data = await request('/api/v1/predict', { method: 'POST', body: payload })
  // 결과 화면이 기대하는 모양인지 확인 (다르면 화면이 멈추는 대신 오류 안내를 보여 준다)
  if (!data?.score || !Array.isArray(data.predictions) || !data.model) {
    throw new ApiError('서버 응답을 이해하지 못했어요. 잠시 후 다시 시도해 주세요.')
  }
  return data
}

/**
 * 생활관 홈페이지 공지사항 (서버가 1시간마다 새로 읽는다). query 가 있으면 모든 공지의 제목에서 검색 (결과에 total)
 * @returns {Promise<{items: {id:number, number:number|null, title:string, date:string, pinned:boolean, views:number|null, url:string}[], hasMore:boolean, nextOffset:number, fetchedAt:string, source:string}>}
 */
export async function fetchNotices(offset = 0, limit = 10, query = '') {
  const q = query.trim() ? `&q=${encodeURIComponent(query.trim())}` : ''
  const data = await request(`/api/v1/notices?offset=${offset}&limit=${limit}${q}`)
  if (!Array.isArray(data?.items)) throw new ApiError('공지사항을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.')
  return data
}

// ── 관리자: 공지 키워드 알림 (backend/app/routers/notice_alerts.py) ──
// 서버가 Supabase 로그인 토큰과 admins 테이블로 관리자인지 다시 확인한다.
async function adminRequest(path, options = {}) {
  const { isSupabaseConfigured } = await import('../config.js')
  if (!isSupabaseConfigured) throw new ApiError('데모에서는 서버 알림을 쓸 수 없어요. Supabase 를 연결해 주세요.')
  const { supabase } = await import('./supabase.js')
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new ApiError('관리자로 다시 로그인해 주세요.', 401)
  return request(path, { ...options, headers: { Authorization: `Bearer ${token}` } })
}

/** 상태: { pushConfigured, jobConfigured, subscriptions, state: { last_notice_id, last_run_at, last_result }, sync: { count, synced_at, last_result } | null } */
export const fetchNoticeAlertStatus = () => adminRequest('/api/v1/admin/notice-alerts/status')
/** 지금 바로 한 번 확인 · 발송 → 결과 */
// 처음(또는 하루 한 번)은 공지 전체를 다시 읽어 30초쯤 걸린다
export const runNoticeAlertsNow = () => adminRequest('/api/v1/admin/notice-alerts/run', { method: 'POST', timeout: 120_000 })
/** 이 기기로 테스트 알림 → { status } */
export const sendTestPush = (subscription) => adminRequest('/api/v1/admin/notice-alerts/test', { method: 'POST', body: { subscription } })
/** 이 기기의 키워드로 최근 공지 하나 미리 보내기 → { keywords, matched, status } */
export const sendPreviewPush = (subscription) => adminRequest('/api/v1/admin/notice-alerts/preview', { method: 'POST', body: { subscription } })
