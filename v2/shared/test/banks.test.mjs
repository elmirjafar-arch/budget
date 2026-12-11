// Bank messages from banks and countries we don't have real samples for yet: amount, currency, direction and shop must come out right.
import * as R from '../readers.js';
const B = R.buildTx_ || R.default.buildTx_;
const cases = [
  ['Ödəniş uğurla həyata keçirildi\n12.50 AZN\nBRAVO SUPERMARKET\nKart: *1234\nBalans: 245.30 AZN', 'expense', 12.5, 'AZN', 'Bravo Supermarket'],
  ['-8.40 ₼ · Wolt\nLeobank *5521', 'expense', 8.4, 'AZN', 'Wolt'],
  ['Kart ****4411: Alış 25.00 AZN, ARAZ MARKET BAKU. Mövcud balans 310.12 AZN', 'expense', 25, 'AZN', 'Araz Market Baku'],
  ['Purchase 45.90 AZN at KONTAKT HOME, card *7788. Available: 1,204.55 AZN', 'expense', 45.9, 'AZN', 'Kontakt Home'],
  ['Yelo kart *9090 ilə 3.20 AZN məbləğində ödəniş edildi: BAKU METRO', 'expense', 3.2, 'AZN', 'Baku Metro'],
  ['Покупка 15.00 AZN, BOLT.EU, карта *3322. Доступно 88.10 AZN', 'expense', 15, 'AZN', 'Bolt'],
  ['Mədaxil +500.00 AZN\nKart: ****1234\nBalans: 745.30 AZN', 'income', 500, 'AZN', ''],
  ['Refund 19.99 USD from SPOTIFY, card *1234', 'income', 19.99, 'USD', 'Spotify'],
  ['Kartınızla 250,00 TL tutarında MIGROS işlemi yapılmıştır. Kart no: ****4455', 'expense', 250, 'TRY', 'Migros'],
  ['Kartenzahlung 23,40 EUR bei REWE Markt GmbH, Karte *8812', 'expense', 23.4, 'EUR', 'REWE Markt GmbH'],
  ['Chase: You made a $42.17 transaction with STARBUCKS on card ending 1234', 'expense', 42.17, 'USD', 'Starbucks'],
];
let bad = 0;
for (const [t, type, amt, cur, shop] of cases) {
  const r = B({ source: 'push', text: t }, []);
  const got = r ? [r.type, r.amount, r.currency || 'AZN', r.merchant || ''] : null;
  const ok = r && r.type === type && Math.abs((r.orig_amount || r.amount) - amt) < 0.001 && (r.currency || 'AZN') === cur && (r.merchant || '') === shop;
  if (!ok) { bad++; console.error('✗', JSON.stringify(t), '→', JSON.stringify(r)); }
}
if (bad) process.exit(1);
console.log('BANKS: ok —', cases.length, 'formats from other banks and countries');
