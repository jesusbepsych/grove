create table if not exists calendar_owner (
  user_id text primary key,
  claimed_at timestamptz not null default now()
);

alter table if exists mail_accounts add column if not exists user_id text not null default '';
alter table if exists mail_messages add column if not exists user_id text not null default '';
alter table if exists mail_actions add column if not exists user_id text not null default '';
alter table if exists bot_dispatches add column if not exists user_id text not null default '';

create index if not exists mail_accounts_user_idx on mail_accounts (user_id);
create index if not exists mail_messages_user_idx on mail_messages (user_id);
create index if not exists mail_actions_user_idx on mail_actions (user_id, status);
create index if not exists bot_dispatches_user_idx on bot_dispatches (user_id);
