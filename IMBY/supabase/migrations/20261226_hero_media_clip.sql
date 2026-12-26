-- 배너 영상 재생 구간(초). 원본 파일은 그대로 두고 이 구간만 튼다. clip_end 가 비어 있으면 끝까지.
alter table public.hero_media add column if not exists clip_start numeric not null default 0 check (clip_start >= 0);
alter table public.hero_media add column if not exists clip_end numeric check (clip_end is null or clip_end > clip_start);
