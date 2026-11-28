import { isSupabaseConfigured } from '../config.js'
import { currentSubscription, subscribePush, unsubscribePush } from './push.js'

// 공지 키워드 알림 (supabase/migrations/20261101000000_notice_alerts.sql)
//   로그인 없이 기기마다: 이 기기의 푸시 구독(주소 · 키)과 키워드를 함께 저장한다.
//   1시간마다 서버가 새 공지 제목에 키워드가 있는지 보고 이 기기로 알림을 보낸다 (backend/app/services/notice_alerts.py).
// Supabase 미연결(데모)이면 이 브라우저에만 저장한다 (알림은 가지 않는다).

export const MAX_KEYWORDS = 10
export const MAX_KEYWORD_LENGTH = 20
/** 자주 쓰는 키워드 (누르면 바로 추가) */
export const SUGGESTED_KEYWORDS = ['충원', '합격자 발표', '여석', '입사', '퇴사', '기말고사', '방학', '식당']

const LOCAL_KEY = 'jbnu-dorm:notice-keywords'

const ERRORS = {
  too_many: `키워드는 ${MAX_KEYWORDS}개까지 등록할 수 있어요.`,
  too_long: `키워드는 ${MAX_KEYWORD_LENGTH}자까지 쓸 수 있어요.`,
}

async function rpc(name, args) {
  const { supabase } = await import('./supabase.js')
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(ERRORS[error.hint] ?? '키워드 알림을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.')
  return data
}

/** 키워드 정리 (서버와 같은 규칙): 앞뒤 공백 · 빈 값 · 대소문자 무시 중복 제거 */
export function cleanKeywords(list) {
  const seen = new Set()
  return list
    .map((k) => String(k).trim())
    .filter((k) => k && !seen.has(k.toLowerCase()) && seen.add(k.toLowerCase()))
}

/** 이 기기에 등록된 키워드 (꺼져 있으면 []) */
export async function fetchMyKeywords() {
  if (!isSupabaseConfigured) {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_KEY)) ?? []
    } catch {
      return []
    }
  }
  const sub = await currentSubscription()
  if (!sub) return []
  return (await rpc('get_notice_subscription', { p_endpoint: sub.endpoint })) ?? []
}

/**
 * 키워드 저장 (알림 켜기 · 바꾸기). 버튼을 누른 순간에 불러야 권한 창이 뜬다.
 * @returns {Promise<{ keywords: string[], permission: string }>}
 */
export async function saveMyKeywords(keywords) {
  const cleaned = cleanKeywords(keywords)
  if (cleaned.length > MAX_KEYWORDS) throw new Error(ERRORS.too_many)
  if (cleaned.some((k) => k.length > MAX_KEYWORD_LENGTH)) throw new Error(ERRORS.too_long)
  const { permission, subscription } = await subscribePush()
  if (!subscription) return { keywords: [], permission }
  if (!isSupabaseConfigured) {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(cleaned))
    } catch {
      // 저장하지 못하면 새로고침하면 사라질 뿐
    }
    return { keywords: cleaned, permission }
  }
  const saved = await rpc('save_notice_subscription', {
    p_endpoint: subscription.endpoint,
    p_p256dh: subscription.p256dh,
    p_auth: subscription.auth,
    p_keywords: cleaned,
  })
  return { keywords: saved ?? [], permission }
}

/** 알림 끄기: 서버에서 지우고 이 기기의 구독도 해지한다 */
export async function turnOffKeywords() {
  if (!isSupabaseConfigured) {
    try {
      localStorage.removeItem(LOCAL_KEY)
    } catch {
      // 무시
    }
    return
  }
  const sub = await currentSubscription()
  if (sub) await rpc('delete_notice_subscription', { p_endpoint: sub.endpoint })
  await unsubscribePush()
}
