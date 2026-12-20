// The app's own clean-up of text read from a receipt picture (copied from cleanOcr in v2/app/src/App.html · keep the two the same).
// Files starting with _ are not served as functions.
function cleanOcr(t) {
  return String(t || '').split('\n').map(l => {
    let x = l.replace(/[“”„«»]/g, ' ').replace(/\s+/g, ' ').trim();
    const v = x.match(/^[^\p{L}\d]?\s*[YVyFf¥*×xX]?\s*([AƏEaəƏ])\s?DV\b(.*)$/u);   // the * before ƏDV is often read as Y, V, F or x
    if (v) {
      let rest = v[2].replace(/^\s*[:;.,]?\s*/, '');
      if (/^-?\s*d[əea]n\s*azad/i.test(rest)) x = '*ƏDV-dən azad' + rest.replace(/^-?\s*d[əea]n\s*azad/i, '');
      else { rest = rest.replace(/^(\d{1,2})\s*(%|\d{2,3}(?=\s|$)|9o|o\/o|°\/o)/, '$1%').replace(/^(\d{1,2}%)\s+[^\d=—-]{1,3}$/, '$1'); x = (/=|\d+[.,]\d{2}\s*$/.test(rest) ? '*ƏDV ' : '*ƏDV: ') + rest; }
    }
    return x;
  }).join('\n');
}
export { cleanOcr };
