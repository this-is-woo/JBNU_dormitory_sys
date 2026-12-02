import { OFFICIAL_DORM_URL, isSupabaseConfigured } from '../config.js'
import { fetchNotices as fetchFromServer } from './api.js'

// 공지사항 목록 · 검색
//   Supabase 의 notices 표(supabase/migrations/20261202000000_notices_table.sql)를 브라우저에서 바로 읽는다 (빠름).
//   표는 서버가 1시간마다 생활관 홈페이지에서 채운다 (backend/app/services/notice_sync.py).
//   표가 아직 비어 있거나(설정 전) 읽지 못하면 예전처럼 서버(Render)에 묻는다.

const BOARD_URL = `${OFFICIAL_DORM_URL}/home/main/inner.php?sMenu=D1000`
let table = 'unknown' // 'ready' | 'empty' | 'unknown'

const toNotice = (r) => ({ id: r.id, title: r.title, date: r.posted_on, pinned: r.pinned, url: `${BOARD_URL}&mode=view&no=${r.id}` })

// LIKE 패턴 안의 특수 문자는 글자 그대로 찾게 (* 는 PostgREST 에서 % 와 같아서 뺀다)
const likeTerm = (t) => t.replace(/\*/g, '').replace(/[\\%_]/g, '\\$&')

async function fromTable(offset, limit, terms) {
  const { supabase } = await import('./supabase.js')
  let q = supabase.from('notices').select('id,title,posted_on,pinned', { count: 'exact' })
  for (const t of terms) q = q.ilike('title', `%${t}%`)
  // 목록: 고정 공지 먼저 · 검색: 최신 글부터 (서버 검색과 같은 순서)
  if (!terms.length) q = q.order('pinned', { ascending: false })
  const { data, count, error } = await q.order('id', { ascending: false }).range(offset, offset + limit - 1)
  if (error) throw error
  const items = data.map(toNotice)
  return { items, total: count ?? null, hasMore: offset + items.length < (count ?? 0), nextOffset: offset + items.length }
}

async function tableHasRows() {
  const { supabase } = await import('./supabase.js')
  const { count, error } = await supabase.from('notices').select('id', { count: 'exact', head: true })
  if (error) throw error
  return count > 0
}

/**
 * 공지 offset 부터 limit 개 (query 가 있으면 제목 검색: 띄어 쓴 낱말이 모두 들어간 글)
 * @returns {Promise<{ items, total, hasMore, nextOffset }>}
 */
export async function loadNotices(offset = 0, limit = 10, query = '') {
  const q = query.trim().split(/\s+/).filter(Boolean).join(' ')
  if (isSupabaseConfigured && table !== 'empty') {
    try {
      const terms = q ? q.split(' ').map(likeTerm).filter(Boolean) : []
      const res = await fromTable(offset, limit, terms)
      if (res.items.length || offset > 0) {
        table = 'ready'
        return res
      }
      // 하나도 없으면: 검색 결과가 없는 건지, 표가 아직 비어 있는 건지
      if (table === 'unknown') table = terms.length && (await tableHasRows()) ? 'ready' : 'empty'
      if (table === 'ready') return res
    } catch {
      // 표가 아직 없거나(마이그레이션 전) 잠깐 연결이 안 됨 → 서버에 묻는다
    }
  }
  return fetchFromServer(offset, limit, q)
}
