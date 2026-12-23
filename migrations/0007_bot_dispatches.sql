create table if not exists bot_dispatches (
  id text primary key,
  bot_id text not null,
  bot_name text not null,
  routine_id text,
  routine_name text,
  run_at timestamptz not null,
  body_markdown text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists bot_dispatches_bot_idx on bot_dispatches (bot_id);

create index if not exists bot_dispatches_run_at_idx on bot_dispatches (run_at desc);

create index if not exists bot_dispatches_bot_run_idx on bot_dispatches (bot_id, run_at desc);
