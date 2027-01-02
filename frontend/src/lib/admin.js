import { isSupabaseConfigured } from '../config.js'
import { readLocalScores } from './scoreLog.js'
import { applySiteSettings } from './siteSettings.js'

// 관리자 페이지 (supabase/migrations/20261010000000_admin.sql)
// 모든 관리 기능은 admin_* 함수(RPC)로만 하며, 함수마다 DB 가 관리자인지 다시 확인한다.
// Supabase 미연결(데모)일 때는 아래 LOCAL 이 이 브라우저의 데이터로 같은 모양의 결과를 만든다.
export const ADMIN_PAGE_SIZE = 20

const ERRORS = {
  forbidden: '관리자만 할 수 있어요. 관리자 계정으로 다시 로그인해 주세요.',
  not_found: '대상을 찾을 수 없어요.',
  invalid: '잘못된 요청이에요. 새로고침한 뒤 다시 시도해 주세요.',
  missing: '서버에 아직 이 기능이 없어요. supabase/migrations 의 새 파일을 SQL Editor 에서 실행해 주세요.',
}

async function call(name, args, fallback) {
  if (!isSupabaseConfigured) {
    try {
      return LOCAL[name](args ?? {})
    } catch (err) {
      throw new Error(ERRORS[err.hint] ?? fallback)
    }
  }
  const { supabase } = await import('./supabase.js')
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(error.code === 'PGRST202' ? ERRORS.missing : (ERRORS[error.hint] ?? fallback))
  return data
}

const num = (v) => Number(v ?? 0)
const numOrNull = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v))
const offsetOf = (page) => (Math.max(1, page) - 1) * ADMIN_PAGE_SIZE

// ── 개요 ──

export async function fetchOverview() {
  const o = await call('admin_overview', undefined, '개요를 불러오지 못했어요.')
  return {
    scores: num(o.scores),
    scoresToday: num(o.scores_today),
    daily: (o.daily ?? []).map((d) => ({
      day: d.day,
      scores: num(d.scores),
    })),
  }
}

// ── 점수 계산 기록 ──

/**
 * 점수 계산 기록 목록 → { items, total }
 * client: 이 IP 키(client_key)의 기록만 보기 (null 이면 전체)
 */
export async function fetchScoreLogs(page = 1, client = null) {
  const data = await call(
    'admin_list_activity',
    { p_kind: 'scores', p_limit: ADMIN_PAGE_SIZE, p_offset: offsetOf(page), ...(client ? { p_client: client } : {}) },
    '기록을 불러오지 못했어요.',
  )
  return { items: data.items ?? [], total: num(data.total) }
}

// ── 사이트 설정 ──

/** 후원(개발자 삼각김밥 사주기) 메뉴·페이지 켜기/끄기 */
export async function setSupportEnabled(enabled) {
  await call('admin_set_setting', { p_key: 'support_enabled', p_value: enabled }, '설정을 바꾸지 못했어요.')
  applySiteSettings({ supportEnabled: enabled })
}

// ── 학점 통계 ──

const toGpaSummary = (s) => ({
  n: num(s?.n),
  mean: numOrNull(s?.mean),
  min: numOrNull(s?.min),
  q1: numOrNull(s?.q1),
  median: numOrNull(s?.median),
  q3: numOrNull(s?.q3),
  max: numOrNull(s?.max),
})

export async function fetchGpaStats({ days = null, gender = null, onePerClient = false } = {}) {
  const data = await call(
    'admin_gpa_stats',
    { p_days: days, p_gender: gender, ...(onePerClient ? { p_one_per_client: true } : {}) },
    '학점 통계를 불러오지 못했어요.',
  )
  return {
    total: num(data?.total),
    noGender: num(data?.no_gender),
    repeatExcluded: num(data?.repeat_excluded),
    overall: toGpaSummary(data?.overall),
    colleges: (data?.colleges ?? []).map((c) => ({ code: c.college_code, ...toGpaSummary(c) })),
  }
}

// ── IP별 첫 환산점수 ──

export async function fetchFirstScores({ days = null, gender = null } = {}) {
  const data = await call('admin_first_scores', { p_days: days, p_gender: gender }, '첫 계산 기록을 불러오지 못했어요.')
  return {
    total: num(data?.total),
    records: num(data?.records),
    noKey: num(data?.no_key),
    items: (data?.items ?? []).map((i) => ({
      createdAt: i.created_at,
      collegeCode: i.college_code,
      gender: i.gender ?? null,
      grade: i.grade ?? null,
      gpa: numOrNull(i.gpa),
      distanceScore: numOrNull(i.distance_score),
      convertedScore: numOrNull(i.converted_score),
    })),
  }
}

// ── 데모(Supabase 미연결) 로컬 구현 ──

const localScoresWithKey = () => readLocalScores().map((s) => ({ ...s, client_key: s.client_key ?? 'demo00local' }))

function fail(hint) {
  const err = new Error(hint)
  err.hint = hint
  throw err
}

function kstDay(iso) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date(iso))
}

function gpaSummary(values) {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b)
  const n = v.length
  if (!n) return { n: 0, mean: null, min: null, q1: null, median: null, q3: null, max: null }
  const round2 = (x) => Math.round(x * 100) / 100
  const at = (p) => {
    const pos = p * (n - 1)
    const lo = Math.floor(pos)
    return v[lo] + (v[Math.ceil(pos)] - v[lo]) * (pos - lo)
  }
  return {
    n,
    mean: round2(v.reduce((sum, x) => sum + x, 0) / n),
    min: v[0],
    q1: round2(at(0.25)),
    median: round2(at(0.5)),
    q3: round2(at(0.75)),
    max: v[n - 1],
  }
}

const LOCAL = {
  admin_overview() {
    const scores = readLocalScores()
    const today = kstDay(new Date().toISOString())
    const days = Array.from({ length: 14 }, (_, i) => kstDay(new Date(Date.now() - (13 - i) * 86400000).toISOString()))
    return {
      scores: scores.length,
      scores_today: scores.filter((s) => kstDay(s.created_at) === today).length,
      daily: days.map((day) => ({
        day,
        scores: scores.filter((s) => kstDay(s.created_at) === day).length,
      })),
    }
  },

  admin_list_activity({ p_kind, p_limit = ADMIN_PAGE_SIZE, p_offset = 0, p_client = null }) {
    if (p_kind !== 'scores') fail('invalid')
    const all = localScoresWithKey()
    const rows = all.filter((s) => !p_client || s.client_key === p_client)
    const countOf = (key) => all.filter((s) => s.client_key === key).length
    return {
      total: rows.length,
      items: rows.slice(p_offset, p_offset + p_limit).map((s) => ({ ...s, client_count: countOf(s.client_key) })),
    }
  },

  admin_set_setting({ p_key, p_value }) {
    if (p_key !== 'support_enabled' || typeof p_value !== 'boolean') fail('invalid')
  },

  admin_gpa_stats({ p_days = null, p_gender = null, p_one_per_client = false }) {
    if ((p_days != null && !(p_days >= 1 && p_days <= 3650)) || (p_gender != null && p_gender !== '남' && p_gender !== '여')) {
      fail('invalid')
    }
    const since = p_days == null ? -Infinity : Date.now() - p_days * 86400000
    const base = localScoresWithKey().filter((s) => new Date(s.created_at).getTime() >= since)
    const seen = new Set()
    const period = p_one_per_client
      ? base.filter((s) => !s.client_key || (!seen.has(s.client_key) && seen.add(s.client_key)))
      : base
    const picked = period.filter((s) => !p_gender || s.gender === p_gender)
    const byCollege = new Map()
    picked.forEach((s) => byCollege.set(s.college_code, [...(byCollege.get(s.college_code) ?? []), Number(s.gpa)]))
    return {
      total: picked.length,
      no_gender: period.filter((s) => !s.gender).length,
      repeat_excluded: base.length - period.length,
      overall: gpaSummary(picked.map((s) => Number(s.gpa))),
      colleges: [...byCollege]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([code, values]) => ({ college_code: code, ...gpaSummary(values) })),
    }
  },

  admin_first_scores({ p_days = null, p_gender = null }) {
    if ((p_days != null && !(p_days >= 1 && p_days <= 3650)) || (p_gender != null && p_gender !== '남' && p_gender !== '여')) {
      fail('invalid')
    }
    const since = p_days == null ? -Infinity : Date.now() - p_days * 86400000
    const all = localScoresWithKey()
    const firsts = new Map()
    for (const s of all) firsts.set(s.client_key, s)
    const inPeriod = (s) => new Date(s.created_at).getTime() >= since && (!p_gender || s.gender === p_gender)
    const picked = [...firsts.values()].filter(inPeriod).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    return { total: picked.length, records: all.filter(inPeriod).length, no_key: 0, items: picked }
  },
}
