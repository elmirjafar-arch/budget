-- Where a payment happened (sent by the Apple Pay shortcut), for the money map.
alter table public.transactions add column if not exists lat double precision, add column if not exists lng double precision;
