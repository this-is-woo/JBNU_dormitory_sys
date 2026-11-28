-- 관리자 페이지 [첫 계산] 탭: IP 마다 가장 처음 남긴 환산점수 계산 기록만 모아 본다
-- 적용 방법: 앞의 마이그레이션을 모두 실행한 뒤 SQL Editor 에서 실행.
--
--   · 같은 IP(client_key, 20261018000000_score_client_key.sql)에서 여러 번 계산해도 맨 처음 1건만 센다
--     → 한 사람이 점수를 바꿔 가며 여러 번 눌러 본 기록이 분포를 흐리지 않게
--   · 기간(p_days)은 "그 IP 의 첫 계산"이 언제였는지로 거른다 (= 그 기간에 새로 온 IP)
--   · IP 키가 없는 기록(키를 남기기 전의 기록)은 같은 사람인지 알 수 없어 빼고, 몇 건인지만 알려 준다
--   · 결과: total(IP 수) · records(같은 조건의 전체 기록 수) · no_key · items(첫 기록들, 최근 10,000건까지)

create or replace function public.admin_first_scores(
  p_days integer default null,
  p_gender text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  since timestamptz;
  result jsonb;
begin
  perform public.admin_guard();
  if (p_days is not null and p_days not between 1 and 3650)
     or (p_gender is not null and p_gender not in ('남', '여')) then
    raise exception 'invalid filter' using errcode = '22023', hint = 'invalid';
  end if;
  if p_days is not null then
    since := now() - make_interval(days => p_days);
  end if;

  with firsts as (
    select distinct on (s.client_key)
      s.client_key, s.created_at, s.college_code, s.gender, s.gpa, s.distance_score, s.converted_score
    from public.score_submissions s
    where s.client_key is not null
    order by s.client_key, s.created_at, s.id
  ),
  picked as (
    select f.*
    from firsts f
    where (since is null or f.created_at >= since)
      and (p_gender is null or f.gender = p_gender)
  )
  select jsonb_build_object(
    'total',   (select count(*) from picked),
    'records', (select count(*) from public.score_submissions s
                where s.client_key is not null
                  and (since is null or s.created_at >= since)
                  and (p_gender is null or s.gender = p_gender)),
    'no_key',  (select count(*) from public.score_submissions s
                where s.client_key is null
                  and (since is null or s.created_at >= since)
                  and (p_gender is null or s.gender = p_gender)),
    'items',   coalesce((
      select jsonb_agg(jsonb_build_object(
               'created_at', p.created_at,
               'college_code', p.college_code,
               'gender', p.gender,
               'gpa', p.gpa,
               'distance_score', p.distance_score,
               'converted_score', p.converted_score
             ) order by p.created_at)
      from (select * from picked order by created_at desc limit 10000) p
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke all on function public.admin_first_scores(integer, text) from public, anon, authenticated;
grant execute on function public.admin_first_scores(integer, text) to authenticated;
