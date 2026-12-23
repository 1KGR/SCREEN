create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  role text not null default 'Writer-Director',
  preferred_language text not null default 'Tanglish',
  daily_word_goal integer not null default 500 check (daily_word_goal >= 100 and daily_word_goal <= 10000),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create table if not exists public.scripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'UNTITLED SCREENPLAY',
  logline text not null default '',
  director text not null default '',
  cinema_style text not null default 'Drama',
  language text not null default 'Tanglish',
  fountain_text text not null default '',
  revision_color text not null default 'White',
  version_number integer not null default 1,
  updated_at timestamptz not null default now()
);

create index if not exists idx_scripts_user_updated on public.scripts (user_id, updated_at desc);

alter table public.scripts enable row level security;

create policy "scripts_select_own"
  on public.scripts for select
  using (auth.uid() = user_id);

create policy "scripts_insert_own"
  on public.scripts for insert
  with check (auth.uid() = user_id);

create policy "scripts_update_own"
  on public.scripts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "scripts_delete_own"
  on public.scripts for delete
  using (auth.uid() = user_id);
