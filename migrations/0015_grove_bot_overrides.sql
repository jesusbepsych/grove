alter table grok_bots
  add column if not exists display_name text;

create table if not exists grove_excluded_bots (
  id text primary key,
  name text,
  match_name boolean not null default false
);

insert into grove_excluded_bots (id, name, match_name)
values
  ('0e007f9c-a22a-4303-8c14-a0089a4526b9', 'Grok Bot', false),
  ('3080200e-c9e9-4992-97c5-7783f0d7e997', 'X Growth Builder', true)
on conflict (id) do nothing;

create table if not exists project_needs_you_state (
  blocker_id text primary key,
  project_id text not null,
  bot_id text not null,
  project_name text not null,
  blocker_text text not null,
  kind text not null,
  response text,
  action_id text,
  status text not null,
  error_message text,
  requested_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists project_needs_you_state_action_idx on project_needs_you_state (action_id);
create index if not exists project_needs_you_state_kind_idx on project_needs_you_state (kind, status);

-- Drop tracked rows for bots Grove no longer follows. Routines cascade from grok_bots.
delete from grok_routine_runs
 where bot_id in (select id from grove_excluded_bots)
    or bot_id in (select id from grok_bots where lower(trim(name)) = 'x growth builder');

delete from bot_messages
 where bot_id in (select id from grove_excluded_bots)
    or bot_id in (select id from grok_bots where lower(trim(name)) = 'x growth builder');

delete from bot_action_outbox
 where bot_id in (select id from grove_excluded_bots)
    or bot_id in (select id from grok_bots where lower(trim(name)) = 'x growth builder');

delete from bot_live_status
 where bot_id in (select id from grove_excluded_bots)
    or bot_id in (select id from grok_bots where lower(trim(name)) = 'x growth builder');

delete from bot_dispatches
 where bot_id in (select id from grove_excluded_bots)
    or bot_id in (select id from grok_bots where lower(trim(name)) = 'x growth builder');

delete from grok_bots
 where id in (select id from grove_excluded_bots)
    or lower(trim(name)) = 'x growth builder';

delete from project_tracker_history
 where bot_id in (select id from grove_excluded_bots)
    or bot_id in (select id from project_tracker_bots where lower(trim(name)) = 'x growth builder')
    or project_id in (
      select id from project_tracker_projects
      where owner_bot_id in (select id from grove_excluded_bots)
         or owner_bot_id in (select id from project_tracker_bots where lower(trim(name)) = 'x growth builder')
    );

delete from project_tracker_projects
 where owner_bot_id in (select id from grove_excluded_bots)
    or owner_bot_id in (select id from project_tracker_bots where lower(trim(name)) = 'x growth builder');

delete from project_tracker_bots
 where id in (select id from grove_excluded_bots)
    or lower(trim(name)) = 'x growth builder';
