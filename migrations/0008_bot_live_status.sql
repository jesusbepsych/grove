create table if not exists bot_live_status (
  bot_id text primary key,
  bot_name text not null,
  status text not null,
  routine_id text,
  routine_name text,
  started_at timestamptz,
  finished_at timestamptz,
  last_dispatch_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists bot_live_status_status_idx on bot_live_status (status);

create index if not exists bot_live_status_updated_idx on bot_live_status (updated_at desc);
