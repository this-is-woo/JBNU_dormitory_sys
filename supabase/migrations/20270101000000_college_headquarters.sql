-- 단과대학 목록에 대학본부 추가 (score_submissions 외래키 참조 및 관리자 통계용)
-- 적용 방법: Supabase Dashboard → SQL Editor 에서 실행

insert into public.colleges (code, name, special_campus, sort_order) values
  ('headquarters', '대학본부', false, 19)
on conflict (code) do update set
  name = excluded.name,
  special_campus = excluded.special_campus,
  sort_order = excluded.sort_order;
