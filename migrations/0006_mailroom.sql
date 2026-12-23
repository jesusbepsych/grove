create table if not exists mail_accounts (
  email text primary key,
  label text not null,
  persona text not null,
  connected boolean not null default false,
  last_synced_at timestamptz,
  unread_count integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists mail_messages (
  id text primary key,
  account_email text not null references mail_accounts(email) on delete cascade,
  external_id text not null,
  thread_id text,
  from_name text,
  from_email text,
  to_email text,
  subject text not null default '',
  snippet text not null default '',
  body_text text not null default '',
  received_at timestamptz not null default now(),
  is_unread boolean not null default true,
  is_starred boolean not null default false,
  is_archived boolean not null default false,
  updated_at timestamptz not null default now()
);

create unique index if not exists mail_messages_account_external_uidx
  on mail_messages (account_email, external_id);

create index if not exists mail_messages_account_received_idx
  on mail_messages (account_email, received_at desc);

create table if not exists mail_actions (
  id text primary key,
  account_email text not null references mail_accounts(email) on delete cascade,
  message_id text,
  external_id text,
  action_type text not null,
  payload_json text not null default '{}',
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  applied_at timestamptz
);

create index if not exists mail_actions_status_idx
  on mail_actions (status, created_at);

insert into mail_accounts (email, label, persona, connected, unread_count)
values
  ('jesusschool711@gmail.com', 'Everyday Courier', 'everyday', false, 0),
  ('jesus913@ucsb.edu', 'Campus Scholar', 'scholar', false, 0),
  ('doulakit@vigilplace.com', 'Studio Partner', 'studio', false, 0)
on conflict (email) do nothing;
