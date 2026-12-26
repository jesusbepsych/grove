create table if not exists mail_webhook_debounce (
  id text primary key,
  webhook_pending_since timestamptz,
  webhook_due_at timestamptz,
  last_webhook_sent_at timestamptz,
  last_queued_at timestamptz,
  last_payload_json text,
  flush_lock_until timestamptz
);

insert into mail_webhook_debounce (id)
values ('mailroom')
on conflict (id) do nothing;
