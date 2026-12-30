create table if not exists project_tracker_bots (
  id text primary key,
  name text not null,
  previous_names jsonb not null default '[]',
  transcript_readable boolean not null default true,
  note text,
  updated_at timestamptz not null default now()
);

create table if not exists project_tracker_projects (
  id text primary key,
  name text not null,
  owner_bot_id text not null,
  collaborator_bot_ids jsonb not null default '[]',
  type text not null,
  project_stages jsonb not null,
  project_stage text not null,
  status text not null,
  blocked boolean not null default false,
  blockers jsonb not null default '[]',
  next_step text,
  evidence text,
  confidence text not null,
  last_activity_at timestamptz,
  last_checked_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists project_tracker_accounts (
  id text primary key,
  type text not null,
  service text not null,
  handle_or_url text,
  linked_project_ids jsonb not null default '[]',
  status text not null,
  cost jsonb,
  trial_ends_at date,
  renewal_at date,
  acquired_at date,
  auto_renew boolean,
  notes text,
  updated_at timestamptz not null default now()
);

create table if not exists project_tracker_history (
  id text primary key,
  at timestamptz not null,
  kind text not null,
  project_id text,
  account_id text,
  bot_id text,
  summary text not null,
  notified boolean not null default false,
  baseline boolean not null default false
);

create table if not exists project_tracker_sync_state (
  id integer primary key check (id = 1),
  synced_at timestamptz,
  last_sweep_at timestamptz,
  writer_bot_id text
);

create index if not exists project_tracker_projects_owner_idx on project_tracker_projects (owner_bot_id);
create index if not exists project_tracker_history_at_idx on project_tracker_history (at desc);
