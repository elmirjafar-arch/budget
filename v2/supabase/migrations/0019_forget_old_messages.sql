-- Keep less: 90 days after a payment, the original bank / Apple Pay message text is deleted (it can hold balances
-- and card digits, and after 90 days nobody re-reads it). The payment itself stays: amount, shop, card's last 4,
-- category, notes. A foreign-currency note "[12 USD × 1.7000 CBAR]" is kept. Ignored messages (skipped) and crash
-- reports older than 90 days are deleted too. Runs every night.
create or replace function private.forget_old_messages() returns void
language sql security definer set search_path = public as $$
  update transactions
     set raw = substring(raw from '\[[^]]*CBAR\]')
   where raw is not null and ts < now() - interval '90 days'
     and raw is distinct from substring(raw from '\[[^]]*CBAR\]');
  delete from skipped where ts < now() - interval '90 days';
  delete from feedback where kind = 'crash' and created_at < now() - interval '90 days';
$$;
revoke all on function private.forget_old_messages() from public, anon, authenticated;
select cron.schedule('forget-old-messages', '10 23 * * *', $$select private.forget_old_messages()$$);
