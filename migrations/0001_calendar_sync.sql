create table if not exists calendars (
  id text primary key,
  summary text not null,
  is_primary boolean not null default false,
  color text,
  selected boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists calendar_events (
  id text primary key,
  google_event_id text,
  calendar_id text not null,
  title text not null,
  description text,
  location text,
  start_at timestamptz,
  end_at timestamptz,
  all_day boolean not null default false,
  start_date text,
  end_date text,
  status text not null default 'confirmed',
  pending_mutation_id text,
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz
);

create unique index if not exists calendar_events_google_uidx
  on calendar_events (calendar_id, google_event_id)
  where google_event_id is not null;

create index if not exists calendar_events_window_idx
  on calendar_events (calendar_id, start_date, start_at);

create table if not exists calendar_outbox (
  id text primary key,
  action text not null,
  calendar_id text not null,
  google_event_id text,
  local_event_id text,
  payload_json text not null,
  status text not null default 'pending',
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists calendar_outbox_status_idx
  on calendar_outbox (status, created_at);

create table if not exists calendar_sync_state (
  id integer primary key,
  last_synced_at timestamptz,
  last_status text,
  last_error text,
  window_start timestamptz,
  window_end timestamptz,
  constraint calendar_sync_state_singleton check (id = 1)
);
