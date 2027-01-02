-- 점수 계산 기록에 학년 추가 + admin_first_scores 에 grade 포함
-- 적용 방법: 앞의 마이그레이션을 모두 실행한 뒤, 이 파일을 Supabase SQL Editor 에서 실행
--
--   · 학년을 저장하기 전의 예전 기록은 grade = null 로 남는다.
--   · admin_list_activity 는 행 전체(to_jsonb)를 반환하므로 별도 수정 없이 grade 가 함께 내려간다.

-- ── 1) 점수 계산 기록에 학년 열 추가 ──
alter table public.score_submissions add column if not exists grade text;

alter table public.score_submissions drop constraint if exists score_submissions_grade_check;
alter table public.score_submissions add constraint score_submissions_grade_check
  check (grade in ('1학년', '2학년', '3학년', '4학년', '대학원'));

grant insert (grade) on public.score_submissions to anon, authenticated;

-- ── 2) admin_first_scores: IP별 첫 계산 목록에 grade 포함 ──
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
      s.client_key, s.created_at, s.college_code, s.gender, s.grade, s.gpa, s.distance_score, s.converted_score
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
               'grade', p.grade,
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
