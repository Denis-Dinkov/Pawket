// Deep link for quick entry: pawket://add?source=applepay&amount=12,50&merchant=Lidl
// No RN imports — tested directly.
import { t } from './i18n';

/**
 * Amount from Apple Pay / Shortcuts in any format: "€12.50", "12,50 €", "1 234,56", "1,234.56".
 * Payments have at most 2 decimal places — 3 digits after a separator mean thousands.
 */
export function parseAmount(raw) {
  if (raw == null) return NaN;
  // Digits and separators only; "лв." and similar leave a trailing dot, which we strip
  let s = String(raw).replace(/[^0-9.,]/g, '').replace(/^[.,]+|[.,]+$/g, '');
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma !== -1 && lastDot !== -1) {
    // Both separators: the last one is the decimal separator
    const dec = lastComma > lastDot ? ',' : '.';
    const thousands = dec === ',' ? '.' : ',';
    s = s.split(thousands).join('').replace(dec, '.');
  } else {
    const sep = lastComma !== -1 ? ',' : lastDot !== -1 ? '.' : null;
    if (sep) {
      const parts = s.split(sep);
      const tail = parts[parts.length - 1];
      const isThousands = parts.length > 2 || tail.length === 3;
      s = isThousands ? parts.join('') : `${parts.slice(0, -1).join('')}.${tail}`;
    }
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? Math.round(Math.abs(n) * 100) / 100 : NaN;
}

// Leva convert exactly at Bulgaria's fixed rate. Dollars and pounds keep their number and carry `foreign`
// ({ amount, currency }): the import converts them at the day's rate (convertForeign), or, offline, leaves a note.
export const BGN_PER_EUR = 1.95583;
export function currencyOf(raw) {
  const s = String(raw ?? '').toLowerCase();
  if (/bgn|лв/.test(s)) return 'BGN';
  if (/\$|usd/.test(s)) return 'USD';
  if (/£|gbp/.test(s)) return 'GBP';
  return 'EUR';
}
export function inEuro(amount, currency) {
  if (!(amount > 0) || currency === 'EUR') return { amount };
  if (currency === 'BGN') return { amount: Math.round((amount / BGN_PER_EUR) * 100) / 100 };
  return { amount, foreign: { amount, currency } };
}
const foreignText = (f) => `${f.amount} ${f.currency}`;
export const foreignNote = (f) => t('Платено {0}. Провери сумата в евро.', { 0: foreignText(f) });

// The European Central Bank's rates of the day via Frankfurter (free, no key); null when offline
export async function fetchRates(currencies) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?from=EUR&to=${currencies.join(',')}`, { signal: ctrl.signal });
    return res.ok ? (await res.json()).rates || null : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Payments in dollars or pounds → in euro at the day's rate, with a note saying what was paid.
 * Without rates (offline) they keep the foreign number and a note asking for a check. getRates: for tests.
 */
export async function convertForeign(payments, getRates = fetchRates) {
  const need = [...new Set(payments.filter((p) => p.foreign).map((p) => p.foreign.currency))];
  const rates = need.length ? await getRates(need) : null;
  return payments.map((p) => {
    if (!p.foreign) return p;
    const rate = rates?.[p.foreign.currency];
    return rate > 0
      ? { ...p, amount: Math.round((p.foreign.amount / rate) * 100) / 100, note: t('Платено {0}, превалутирано по курса на ЕЦБ.', { 0: foreignText(p.foreign) }) }
      : { ...p, note: foreignNote(p.foreign) };
  });
}
// An amount with its currency ("12,50 лв.", "$8.99") → { amount in euro, foreign? }
export const euroAmount = (raw) => inEuro(parseAmount(raw), currencyOf(raw));

const decode = (v) => {
  try {
    return decodeURIComponent(v.replace(/\+/g, ' '));
  } catch {
    return v;
  }
};

// Path and query of a pawket:// link (also Expo Go URLs: exp://host/--/add?...)
function splitUrl(url) {
  const [base, query = ''] = String(url).split('?');
  const path = base.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^.*\/--\//, '').replace(/\/+$/, '');
  const params = {};
  for (const pair of query.split('#')[0].split('&')) {
    if (!pair) continue;
    const [k, v = ''] = pair.split('=');
    params[decode(k)] = decode(v);
  }
  return { path, params };
}

// The Live Activity's "End" button: pawket://session?action=end → 'end', anything else → null
export function parseSessionUrl(url) {
  if (!url) return null;
  const { path, params } = splitUrl(url);
  return /(^|\/)session$/.test(path) && params.action === 'end' ? 'end' : null;
}

// The "pick a category" Live Activity: pawket://review?id=<payment or expense id> → the id, anything else → null
export function parseReviewUrl(url) {
  if (!url) return null;
  const { path, params } = splitUrl(url);
  return /(^|\/)review$/.test(path) && params.id ? params.id : null;
}

/**
 * Returns the prefill for "New expense", or null if the link isn't an add link.
 * category: a category id, picked in advance (the widget's quick-add buttons).
 * Also works with Expo Go URLs (exp://host/--/add?...).
 */
export function parseAddUrl(url) {
  if (!url) return null;
  const { path, params } = splitUrl(url);
  if (!/(^|\/)add$/.test(path)) return null;
  const { amount, foreign } = euroAmount(params.amount);
  const merchant = (params.merchant || '').trim();
  return {
    amount: amount > 0 ? amount : undefined,
    merchant: merchant || undefined,
    ...(foreign && { note: foreignNote(foreign) }),
    categoryId: params.category || undefined,
    source: ['applepay', 'widget'].includes(params.source) ? params.source : amount > 0 ? 'applepay' : 'manual',
  };
}

// In Shortcuts, [Сума] and [Търговец] are replaced with the transaction variables
export const APPLE_PAY_TEMPLATE = 'pawket://add?source=applepay&amount=[Сума]&merchant=[Търговец]';
