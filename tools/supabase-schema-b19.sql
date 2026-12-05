-- ============================================================================
-- Quisqueya Dugout V6 — Bloque 19 (Modo Online)
-- Pega y ejecuta este script una sola vez en el SQL Editor de tu proyecto Supabase.
-- ============================================================================

-- 1. Perfiles de Mánager Online
create table if not exists public.online_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  display_name text not null default 'Mánager LIDOM',
  duels_won integer not null default 0,
  duels_lost integer not null default 0,
  championships integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Salas Online (Duelo Rápido 1v1 y Carrera Online FM de 2-6 equipos)
create table if not exists public.online_rooms (
  room_code text primary key,
  name text not null default 'Sala LIDOM',
  mode text not null check (mode in ('duel', 'career')),
  roster_mode text not null default 'official' check (roster_mode in ('official', 'express_draft')),
  series_length integer not null default 1 check (series_length in (1, 3, 5, 7)),
  is_public boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting', 'drafting', 'in_progress', 'finished')),
  host_user_id uuid not null references auth.users(id) on delete cascade,
  member_user_ids text[] not null default '{}',
  players jsonb not null default '[]'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  series_state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Estado en la nube de Carreras Online estilo Football Manager
create table if not exists public.online_careers (
  room_code text primary key references public.online_rooms(room_code) on delete cascade,
  host_user_id uuid not null references auth.users(id) on delete cascade,
  member_user_ids text[] not null default '{}',
  season_label text not null default '2026-2027',
  current_date_iso text not null default '2026-10-15',
  career_snapshot jsonb not null default '{}'::jsonb,
  market_queue jsonb not null default '{}'::jsonb,
  chat_log jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- 4. Historial de Partidos Online 1v1
create table if not exists public.online_matches (
  match_uid uuid primary key default gen_random_uuid(),
  room_code text not null,
  home_user_id uuid references auth.users(id) on delete set null,
  away_user_id uuid references auth.users(id) on delete set null,
  winner_user_id uuid references auth.users(id) on delete set null,
  pace_mode text not null default 'turn',
  score_home integer not null default 0,
  score_away integer not null default 0,
  finished_at timestamptz not null default now()
);

-- Habilitar permisos de Data API y Row-Level Security (RLS)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.online_profiles, public.online_rooms, public.online_careers, public.online_matches to authenticated;
grant select on public.online_profiles, public.online_rooms, public.online_matches to anon;

alter table public.online_profiles enable row level security;
alter table public.online_rooms enable row level security;
alter table public.online_careers enable row level security;
alter table public.online_matches enable row level security;

-- Políticas RLS para online_profiles
drop policy if exists "Perfiles visibles para usuarios autenticados" on public.online_profiles;
create policy "Perfiles visibles para usuarios autenticados"
  on public.online_profiles for select to authenticated using (true);

drop policy if exists "Usuario crea o edita su propio perfil" on public.online_profiles;
create policy "Usuario crea o edita su propio perfil"
  on public.online_profiles for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Políticas RLS para online_rooms
drop policy if exists "Salas visibles para autenticados" on public.online_rooms;
create policy "Salas visibles para autenticados"
  on public.online_rooms for select to authenticated using (true);

drop policy if exists "Autenticados pueden crear salas" on public.online_rooms;
create policy "Autenticados pueden crear salas"
  on public.online_rooms for insert to authenticated
  with check (auth.uid() = host_user_id);

drop policy if exists "Participantes pueden actualizar la sala" on public.online_rooms;
create policy "Participantes pueden actualizar la sala"
  on public.online_rooms for update to authenticated
  using (true) with check (true);

drop policy if exists "Host puede borrar su sala" on public.online_rooms;
create policy "Host puede borrar su sala"
  on public.online_rooms for delete to authenticated
  using (auth.uid() = host_user_id);

-- Políticas RLS para online_careers
drop policy if exists "Miembros leen la carrera online" on public.online_careers;
create policy "Miembros leen la carrera online"
  on public.online_careers for select to authenticated
  using (auth.uid() = host_user_id or (auth.uid()::text = any(member_user_ids)));

drop policy if exists "Host guarda la carrera online" on public.online_careers;
create policy "Host guarda la carrera online"
  on public.online_careers for insert to authenticated
  with check (auth.uid() = host_user_id);

drop policy if exists "Miembros actualizan cola o estado de carrera" on public.online_careers;
create policy "Miembros actualizan cola o estado de carrera"
  on public.online_careers for update to authenticated
  using (auth.uid() = host_user_id or (auth.uid()::text = any(member_user_ids)));

-- Políticas RLS para online_matches
drop policy if exists "Historial de duelos visible" on public.online_matches;
create policy "Historial de duelos visible"
  on public.online_matches for select to authenticated using (true);

drop policy if exists "Participantes registran resultado de duelo" on public.online_matches;
create policy "Participantes registran resultado de duelo"
  on public.online_matches for insert to authenticated
  with check (auth.uid() = home_user_id or auth.uid() = away_user_id);
