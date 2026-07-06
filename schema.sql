-- Sous-Chef database schema. Paste this whole file into the Supabase SQL editor and click Run.

create table if not exists settings (
  id int primary key,
  profile text not null default '',
  updated_at timestamptz default now()
);

create table if not exists pantry_items (
  id bigint generated always as identity primary key,
  name text not null,
  qty text default '',
  expires_on date,
  added_at timestamptz default now()
);

create table if not exists meals (
  id bigint generated always as identity primary key,
  name text not null,
  ingredients jsonb default '[]',
  notes text default '',
  rating numeric,
  times_made int default 0,
  last_made date,
  created_at timestamptz default now()
);

create table if not exists plans (
  id bigint generated always as identity primary key,
  week_start date not null unique,
  status text not null default 'draft',
  days jsonb not null default '{}',
  grocery jsonb not null default '[]',
  notes text default '',
  created_at timestamptz default now()
);

create table if not exists feedback (
  id bigint generated always as identity primary key,
  meal_name text not null,
  day text default '',
  verdict text not null,
  created_at timestamptz default now()
);

-- One settings row the app reads/writes.
insert into settings (id, profile) values (1, '') on conflict (id) do nothing;

-- Lock every table down. The app's backend uses the service key, which bypasses
-- row-level security; anyone else (including the public anon key) gets nothing.
alter table settings enable row level security;
alter table pantry_items enable row level security;
alter table meals enable row level security;
alter table plans enable row level security;
alter table feedback enable row level security;
