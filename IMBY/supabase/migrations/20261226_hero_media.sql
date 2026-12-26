-- 메인 첫 화면 배너: IMBY 픽셀이 사라진 뒤 순서대로 전환되는 사진·영상. 관리자 › 메인 배너 에서 관리한다.
create table if not exists public.hero_media (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('image', 'video')),
  url text not null,
  name text,                       -- 올린 파일 이름 (관리 화면 표시용)
  seconds numeric not null default 5 check (seconds between 1 and 60), -- 사진을 보여 줄 시간. 영상은 끝까지 재생
  sort_order int not null default 99,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hero_media_order_idx on public.hero_media (published, sort_order);

alter table public.hero_media enable row level security;
drop policy if exists "read published hero_media" on public.hero_media;
create policy "read published hero_media" on public.hero_media for select using (published or public.is_admin());
drop policy if exists "admin manage hero_media" on public.hero_media;
create policy "admin manage hero_media" on public.hero_media for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop trigger if exists hero_media_touch on public.hero_media;
create trigger hero_media_touch before update on public.hero_media for each row execute function public.touch_updated_at();
