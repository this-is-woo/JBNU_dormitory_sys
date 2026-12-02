-- 공지사항 목록을 DB 에 저장해 두고 화면은 여기서 바로 읽는다 (공지 탭 · 검색을 빠르게)
-- 적용 방법: 앞의 마이그레이션을 모두 실행한 뒤 SQL Editor 에서 실행. 여러 번 실행해도 된다.
--
--   · notices: 생활관 홈페이지 공지의 제목 · 등록일 · 고정 여부만 (본문은 저장하지 않는다. 누르면 원문으로 간다)
--       누구나 읽을 수 있다 (홈페이지에 공개된 정보). 쓰기는 서버(Render, secret 키)만.
--   · notice_sync_state: 마지막으로 채운 시각 · 결과 (전체를 다시 읽는 것은 하루 한 번)
--   · 채우는 쪽: 1시간마다 pg_cron → 백엔드 /api/v1/notice-alerts/run (20261101000000_notice_alerts.sql 의 예약)
--       백엔드가 새 공지를 읽어 여기에 넣고, 이어서 키워드 알림을 확인한다.
--       처음 한 번은 관리자 페이지 [알림] → [지금 확인] 을 누르면 바로 채워진다 (약 30초).

create table if not exists public.notices (
  id          integer primary key,                                   -- 원문 글 번호 (no=)
  title       text not null check (char_length(title) <= 500),
  posted_on   date not null,
  pinned      boolean not null default false,                        -- 게시판 맨 위 고정 공지
  seen_at     timestamptz not null default now()                     -- 마지막으로 원문에서 본 시각 (지워진 글 정리용)
);

-- 목록: 고정 공지 먼저, 그다음 최신 글
create index if not exists notices_list_idx on public.notices (pinned desc, id desc);

alter table public.notices enable row level security;
revoke all on public.notices from anon, authenticated;
grant select on public.notices to anon, authenticated;

drop policy if exists "notices are public" on public.notices;
create policy "notices are public" on public.notices for select to anon, authenticated using (true);

create table if not exists public.notice_sync_state (
  id              boolean primary key default true check (id),
  synced_at       timestamptz,
  full_synced_at  timestamptz,
  last_result     jsonb
);

alter table public.notice_sync_state enable row level security;
revoke all on public.notice_sync_state from anon, authenticated;
