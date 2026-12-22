create table if not exists grok_bots (
  id text primary key,
  name text not null,
  connected boolean not null default true,
  internal boolean not null default false,
  present boolean not null default true,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists grok_routines (
  id text primary key,
  bot_id text not null references grok_bots(id) on delete cascade,
  name text not null,
  state text not null,
  trigger_kind text not null,
  cron text,
  timezone text,
  schedule_json text,
  next_run_at timestamptz,
  last_run_status text,
  last_run_at timestamptz,
  run_count integer not null default 0,
  internal boolean not null default false,
  show_in_grove boolean not null default true,
  present boolean not null default true,
  desired_json text,
  pending_action_id text,
  last_synced_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists grok_routines_bot_idx on grok_routines (bot_id);

create table if not exists grok_routine_runs (
  id text primary key,
  routine_id text not null,
  bot_id text not null,
  status text not null,
  started_at timestamptz not null,
  finished_at timestamptz,
  trigger_source text,
  action_id text,
  summary text,
  unique (routine_id, started_at)
);

create table if not exists bot_action_outbox (
  id text primary key,
  action text not null,
  bot_id text,
  routine_id text,
  payload_json text not null,
  status text not null default 'pending',
  result_text text,
  error_message text,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  updated_at timestamptz not null default now(),
  retry_count integer not null default 0
);

create index if not exists bot_action_outbox_status_idx on bot_action_outbox (status, created_at);

create table if not exists bot_messages (
  id text primary key,
  bot_id text not null,
  action_id text,
  direction text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists grok_sync_state (
  id integer primary key check (id = 1),
  last_synced_at timestamptz,
  last_status text,
  last_error text
);
