-- Tower Empire cloud saves.
-- Run this once in Supabase → SQL Editor (or with `supabase db push`).
-- Also enable: Authentication → Providers → "Allow anonymous sign-ins".

create table if not exists public.tower_saves (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slot            smallint not null check (slot between 1 and 3),
  tower_name      text not null default 'Tower',
  stars           smallint not null default 1,
  population      integer not null default 0,
  funds           bigint not null default 0,
  game_day        integer not null default 1,
  save_version    integer not null default 1,
  revision        bigint not null default 1,
  payload         text not null check (length(payload) < 8000000), -- gzip+base64 JSON
  client_saved_at timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, slot)
);

alter table public.tower_saves enable row level security;

-- Each player can only see and change their own saves.
create policy "read own saves"   on public.tower_saves for select using (auth.uid() = user_id);
create policy "insert own saves" on public.tower_saves for insert with check (auth.uid() = user_id);
create policy "update own saves" on public.tower_saves for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete own saves" on public.tower_saves for delete using (auth.uid() = user_id);

-- Keep updated_at fresh.
create or replace function public.touch_tower_saves() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists tower_saves_touch on public.tower_saves;
create trigger tower_saves_touch before update on public.tower_saves
  for each row execute function public.touch_tower_saves();
