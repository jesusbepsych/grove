alter table calendars add column if not exists user_id text not null default '';
alter table calendar_events add column if not exists user_id text not null default '';
alter table calendar_outbox add column if not exists user_id text not null default '';
alter table calendar_sync_state add column if not exists user_id text not null default '';

create index if not exists calendars_user_idx on calendars (user_id);
create index if not exists calendar_events_user_idx on calendar_events (user_id);
create index if not exists calendar_outbox_user_idx on calendar_outbox (user_id, status);

create table if not exists calendar_owner (
  user_id text primary key,
  claimed_at timestamptz not null default now()
);
