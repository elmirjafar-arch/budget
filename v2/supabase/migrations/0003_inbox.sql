-- What the inbox (shortcuts → server) needs to remember between messages.
alter table public.ingest_keys
  add column if not exists last_tx_id uuid references public.transactions(id) on delete set null,  -- the payment a follow-up note / category belongs to
  add column if not exists last_tx_at timestamptz,
  add column if not exists last_cat jsonb,                    -- category picked in the shortcut, waiting for its subcategory
  add column if not exists receipt_part jsonb;                -- receipt screenshots received so far: { text, n, ts }

-- the server looks up a key by its hash; nobody else may read keys of others (rules in 0001)
create index if not exists ingest_keys_user on public.ingest_keys(user_id);

-- receipts that were already added (so the same receipt twice is noticed)
create index if not exists receipts_ts on public.receipts(household_id, ts desc);
