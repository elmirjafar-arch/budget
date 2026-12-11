// Bank adverts must never become payments; real payment notices still must.
import assert from 'node:assert/strict';
import { buildTx_, skipReason_ } from '../readers.js';
const push = (text) => buildTx_({ source: 'push', text }, []);
const ADS = [
  'DigiHesab Max ilə daha çox qazanın 💰Açıq Bankçılıq xidmətini aktivləşdirin və DigiHesab Max balansınızı minimum 200 AZN artıraraq standart gəlirdən əlavə illik 2% (maks. 20 AZN) faydalı keşbek əldə edin.\nKampaniya 04.01.2027-dək qüvvədədir.',
  'Biznesinizə platinum üstünlük 💳Visa Platinum Biznes kartını 3 illik 100 ₼-a sifariş edərək biznes ödənişlərinizi rahat idarə edin, premium səyahət və digər imkanlardan ürəyinizcə yararlanın',
  'Pul söhbətini həll edirik 💸Sizə özəl 20000 ₼-dək mikro biznes kreditini zaminə və girova ehtiyac olmadan tətbiqimizdən elə bu gün əldə etməyə tələsin 👉',
  'Hörmətli Müştəri! 💙Sizə özəl hesablanmış 2200 AZN-dək məbləği onlayn və ya ABB-nin istənilən filiallarından əldə edin!',
  'Ödənişlərə tələsməyin ⏳Biznes kredit kartının 40 günədək güzəşt müddətindən yararlanın, alış-verişlərinizi isə 24 ayadək taksitlə ödəyin. Sizə özəl 5000 ₼-dək limitli kartınızı elə indi pulsuz sifariş edin 👉',
];
for (const a of ADS) { assert.equal(push(a), null, 'advert passed: ' + a.slice(0, 40)); assert.equal(skipReason_({ text: a }), 'looks like an advert'); }
const REAL = [
  ['Ödəniş\nKart: 416973******1234\nMəbləğ: 27.5 AZN\nBRAVO SUPERMARKET\nBalans: 512.10 AZN', 27.5, 'expense'],
  ['Mədaxil\nKart: 416973******1234\nMəbləğ: 25.0 AZN\nKAPS\nBalans: 537.10 AZN', 25, 'income'],
  ['💸 Payment: -35.20₼www.ady.az\nCard: **1234\nBalance: 71.16₼', 35.2, 'expense'],
  ['Cashback: +1.20 AZN\nKart: ****1234\nBalans: 80.00 AZN', 1.2, 'income'],
];
for (const [t, amt, type] of REAL) { const r = push(t); assert.ok(r, 'real payment dropped: ' + t.slice(0, 30)); assert.equal(r.amount, amt); assert.equal(r.type, type); }
assert.equal(push(REAL[2][0]).merchant, 'ADY', 'the shop of a web payment keeps its name');
console.log('PROMO: ok —', ADS.length, 'adverts skipped,', REAL.length, 'real payments kept');

// ƏDV (VAT) refunds are neither income nor spending; paying with the ƏDV card still is
{
  const R = await import('../readers.js');
  const B = R.buildTx_ || (R.default && R.default.buildTx_);
  const vat = ['💸 Transfer: +0.08₼\nCard: EDV **4365\nBalance: 12.51₼', 'EDV\n💸 For 1 receipt (s), 0.08 AZN was refunded to your “ƏDV” card.'];
  for (const t of vat) if (B({ source: 'push', text: t }, [])) { console.error('VAT refund recorded:', t); process.exit(1); }
  const pay = B({ source: 'push', text: 'Ödəniş\nKart: EDV **4365\nMəbləğ: 5.20 AZN\nBravo\nBalans: 7.31 AZN' }, []);
  if (!pay || pay.type !== 'expense') { console.error('paying with the ƏDV card should count', pay); process.exit(1); }
  console.log('VAT: ok — 2 refunds skipped, ƏDV card payment kept');
}
