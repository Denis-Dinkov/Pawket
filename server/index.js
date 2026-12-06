// Pawket's web version: serves the PWA (../dist) and an inbox for Apple Pay payments.
//
// The iPhone Shortcuts automation POSTs each payment to /api/pay/<key>, even while the phone is locked; the
// PWA reads its payments with GET when it's opened and deletes them with DELETE once they're saved.
// <key> is a random 128-bit secret made by each install of the app (src/pendingPayments.js), so one
// person's payments can only be read by the phone holding that key. KV stores them under a hash of the key.

const KEY = /^[a-f0-9]{32}$/;
const KEEP = 30 * 24 * 3600; // unread payments expire after 30 days
const MAX = 200;

export default { fetch: handle };

async function handle(request, env) {
  const url = new URL(request.url);
  const m = url.pathname.match(/^\/api\/pay\/([^/]+)$/);
  if (!m) return env.ASSETS.fetch(request);
  if (!KEY.test(m[1])) return json({ error: 'bad key' }, 404);
  const slot = `inbox:${await sha256(m[1])}`;
  // shortcut: read-modify-write on one KV value can drop a payment if two arrive in the same second; upgrade
  // to a Durable Object if that ever shows up
  const list = JSON.parse((await env.INBOX.get(slot)) || '[]');

  if (request.method === 'POST') {
    const body = await readBody(request);
    const amount = String(body.amount ?? url.searchParams.get('amount') ?? '').slice(0, 40);
    if (!/\d/.test(amount)) return json({ error: 'no amount' }, 400);
    const merchant = String(body.merchant ?? url.searchParams.get('merchant') ?? '').slice(0, 120);
    const payment = { id: crypto.randomUUID(), amount, merchant, date: new Date().toISOString() };
    await env.INBOX.put(slot, JSON.stringify([...list, payment].slice(-MAX)), { expirationTtl: KEEP });
    return json({ ok: true });
  }
  if (request.method === 'GET') return json({ payments: list });
  if (request.method === 'DELETE') {
    const ids = new Set((url.searchParams.get('ids') || '').split(','));
    const rest = list.filter((p) => !ids.has(p.id));
    if (rest.length) await env.INBOX.put(slot, JSON.stringify(rest), { expirationTtl: KEEP });
    else await env.INBOX.delete(slot);
    return json({ ok: true });
  }
  return json({ error: 'method' }, 405);
}

// Shortcuts sends JSON or a form; anything unreadable counts as empty (the query string may carry the values)
async function readBody(request) {
  try {
    const type = request.headers.get('content-type') || '';
    if (type.includes('json')) return (await request.json()) || {};
    if (type.includes('form')) return Object.fromEntries(await request.formData());
  } catch {}
  return {};
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
