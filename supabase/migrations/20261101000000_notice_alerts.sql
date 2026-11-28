-- 공지 키워드 알림: 생활관 공지 제목에 등록한 키워드가 들어 있으면 휴대폰 알림을 보낸다
-- 적용 방법: 앞의 마이그레이션을 모두 실행한 뒤 SQL Editor 에서 실행. 그다음 README "⑥ 공지 키워드 알림" 순서대로 설정.
--
--   · notice_subscriptions: 알림을 켠 기기(브라우저)마다 한 줄. 로그인 없이 쓰므로 계정과 연결하지 않는다.
--       브라우저가 준 푸시 주소(endpoint)와 암호 키, 키워드(최대 10개, 하나에 20자까지)만 저장한다.
--       누구도 표를 직접 읽거나 쓸 수 없고, 아래 함수로만 저장 · 조회 · 삭제한다 (푸시 주소를 아는 그 기기만 자기 줄을 다룰 수 있다).
--   · notice_alert_state: 마지막으로 확인한 공지 번호 · 실행 결과 (같은 공지로 두 번 알리지 않게)
--   · 1시간마다 pg_cron 이 백엔드(Render)의 /api/v1/notice-alerts/run 을 부른다. 백엔드가 새 공지를 읽고 키워드를 맞춰 보낸다.
--       부를 주소와 비밀 값은 private.app_secrets 에 넣는다 (notice_job_url · notice_job_secret)

-- ── 1) 기기 · 키워드 ──
create table if not exists public.notice_subscriptions (
  endpoint      text primary key check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh        text not null check (char_length(p256dh) <= 200),
  auth          text not null check (char_length(auth) <= 100),
  keywords      text[] not null default '{}' check (cardinality(keywords) <= 10),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  last_sent_at  timestamptz
);

alter table public.notice_subscriptions enable row level security;
revoke all on public.notice_subscriptions from anon, authenticated;

-- ── 2) 실행 상태 (한 줄) ──
create table if not exists public.notice_alert_state (
  id              boolean primary key default true check (id),
  last_notice_id  integer,
  last_run_at     timestamptz,
  last_result     jsonb
);

alter table public.notice_alert_state enable row level security;
revoke all on public.notice_alert_state from anon, authenticated;

-- 키워드 정리: 앞뒤 공백 제거 · 빈 값 제거 · 대소문자 무시 중복 제거 (넣은 순서 유지) · 하나에 1~20자 · 최대 10개
create or replace function public.clean_notice_keywords(p_keywords text[])
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  cleaned text[];
begin
  select coalesce(array_agg(k order by ord), '{}')
  into cleaned
  from (
    select distinct on (lower(btrim(t.k))) btrim(t.k) as k, t.ord
    from unnest(coalesce(p_keywords, '{}')) with ordinality as t(k, ord)
    where btrim(t.k) <> ''
    order by lower(btrim(t.k)), t.ord
  ) s;
  if cardinality(cleaned) > 10 then
    raise exception 'too many keywords' using errcode = '22023', hint = 'too_many';
  end if;
  if exists (select 1 from unnest(cleaned) k where char_length(k) > 20) then
    raise exception 'keyword too long' using errcode = '22023', hint = 'too_long';
  end if;
  return cleaned;
end;
$$;

-- 이 기기의 키워드 저장 (키워드가 비면 알림 끄기 = 줄 삭제)
create or replace function public.save_notice_subscription(p_endpoint text, p_p256dh text, p_auth text, p_keywords text[])
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  cleaned text[] := public.clean_notice_keywords(p_keywords);
begin
  if p_endpoint is null or p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or char_length(p_p256dh) > 200
     or coalesce(p_auth, '') = '' or char_length(p_auth) > 100 then
    raise exception 'invalid subscription' using errcode = '22023', hint = 'invalid';
  end if;
  if cardinality(cleaned) = 0 then
    delete from public.notice_subscriptions where endpoint = p_endpoint;
    return cleaned;
  end if;
  insert into public.notice_subscriptions (endpoint, p256dh, auth, keywords)
  values (p_endpoint, p_p256dh, p_auth, cleaned)
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, keywords = excluded.keywords, updated_at = now();
  return cleaned;
end;
$$;

-- 이 기기에 등록된 키워드 (없으면 null)
create or replace function public.get_notice_subscription(p_endpoint text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select s.keywords from public.notice_subscriptions s where s.endpoint = p_endpoint;
$$;

-- 이 기기 알림 끄기
create or replace function public.delete_notice_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.notice_subscriptions s where s.endpoint = p_endpoint;
$$;

revoke all on function public.clean_notice_keywords(text[]) from public, anon, authenticated;
revoke all on function public.save_notice_subscription(text, text, text, text[]) from public, anon, authenticated;
revoke all on function public.get_notice_subscription(text) from public, anon, authenticated;
revoke all on function public.delete_notice_subscription(text) from public, anon, authenticated;
grant execute on function public.save_notice_subscription(text, text, text, text[]) to anon, authenticated;
grant execute on function public.get_notice_subscription(text) to anon, authenticated;
grant execute on function public.delete_notice_subscription(text) to anon, authenticated;

-- ── 3) 1시간마다 백엔드를 부른다 ──
-- 백엔드가 잠들어 있으면 깨는 데 1분 가까이 걸릴 수 있어 넉넉히 기다린다 (응답은 바로 오고, 확인 · 발송은 백엔드가 이어서 한다)
create or replace function public.run_notice_alerts_job()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  job_url text;
  job_secret text;
begin
  if to_regnamespace('net') is null then
    return;
  end if;
  select s.value into job_url from private.app_secrets s where s.key = 'notice_job_url';
  select s.value into job_secret from private.app_secrets s where s.key = 'notice_job_secret';
  if job_url is null or job_secret is null then
    return;
  end if;
  perform net.http_post(
    url := job_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-job-secret', job_secret),
    timeout_milliseconds := 90000
  );
end;
$$;

revoke all on function public.run_notice_alerts_job() from public, anon, authenticated;

-- pg_cron 켜기 + 매시 7분에 실행 (pg_cron 이 없는 환경에서는 건너뛴다. Dashboard → Database → Extensions 에서 켤 수도 있다)
do $$
begin
  create extension if not exists pg_cron;
exception when others then
  raise notice 'pg_cron 을 켤 수 없어 공지 알림 예약을 건너뜁니다: %', sqlerrm;
end;
$$;

do $$
begin
  if to_regnamespace('cron') is null then
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'notice-alerts') then
    perform cron.unschedule('notice-alerts');
  end if;
  perform cron.schedule('notice-alerts', '7 * * * *', 'select public.run_notice_alerts_job()');
end;
$$;
