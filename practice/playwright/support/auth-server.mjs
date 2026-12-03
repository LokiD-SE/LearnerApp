// A tiny fictional "SandPay merchant portal" for the authentication lesson - no dependencies.
//
//   node support/auth-server.mjs [port]      (default 4321, or AUTH_PORT)
//
// It binds to 127.0.0.1 only. Everything here is made up: five demo accounts, three shops and a few
// orders. It exists so the lesson can show real logins, a protected page, a cookie, localStorage,
// sessionStorage, expiry and refunds without touching any real service.
//
// Pages:   GET /login.html (public), GET /account.html (needs a session, else 302 to /login.html)
// API:     POST /api/login, POST /api/logout, GET /api/me, GET /api/orders,
//          POST /api/orders/:id/refund   (merchant-admin only)
// Helpers for tests (local only): GET /healthz, GET /__test/stats, POST /__test/expire, POST /__test/reset
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

/** @typedef {{ name: string, password: string, role: 'customer' | 'merchant-admin', shop?: string }} Account */

/** Demo accounts. The passwords are made-up strings that only work on this fixture server. */
/** @type {Record<string, Account>} */
export const ACCOUNTS = {
  mira: { name: 'mira', password: 'demo-mira-pass', role: 'customer' },
  noor: { name: 'noor', password: 'demo-noor-pass', role: 'customer' },
  lena: { name: 'lena', password: 'demo-lena-pass', role: 'merchant-admin', shop: 'harbour' },
  ravi: { name: 'ravi', password: 'demo-ravi-pass', role: 'merchant-admin', shop: 'dune' },
  sofia: { name: 'sofia', password: 'demo-sofia-pass', role: 'merchant-admin', shop: 'meadow' },
};

/** The cookie that carries the session. */
export const SESSION_COOKIE = 'sp_session';

/** @typedef {{ id: string, shop: string, customer: string, amountMinor: number, refundedMinor: number }} Order */

/** @returns {Order[]} */
function seedOrders() {
  return [
    { id: 'H-1001', shop: 'harbour', customer: 'mira', amountMinor: 4500, refundedMinor: 0 },
    { id: 'H-1002', shop: 'harbour', customer: 'mira', amountMinor: 1299, refundedMinor: 0 },
    { id: 'D-2001', shop: 'dune', customer: 'noor', amountMinor: 2000, refundedMinor: 0 },
    { id: 'M-3001', shop: 'meadow', customer: 'noor', amountMinor: 8000, refundedMinor: 0 },
  ];
}

/** @param {Order} order */
const publicOrder = (order) => ({
  id: order.id,
  shop: order.shop,
  amountMinor: order.amountMinor,
  refundedMinor: order.refundedMinor,
  status:
    order.refundedMinor === 0
      ? 'PAID'
      : order.refundedMinor >= order.amountMinor
        ? 'REFUNDED'
        : 'PART_REFUNDED',
});

const escapeHtml = (/** @type {string} */ text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const PAGE_STYLE = `<style>body{font:16px system-ui,sans-serif;margin:2rem auto;max-width:42rem;padding:0 1rem}
td,th{padding:.25rem .75rem;text-align:left}label{display:block;margin:.5rem 0}</style>`;

const LOGIN_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Sign in - SandPay portal</title>${PAGE_STYLE}</head>
<body><h1>Sign in to the SandPay portal</h1>
<form id="login" novalidate>
<label>Username <input name="username" autocomplete="username"></label>
<label>Password <input name="password" type="password" autocomplete="current-password"></label>
<button type="submit">Sign in</button>
<p role="alert" data-testid="login-error" hidden></p>
</form>
<script>
document.getElementById('login').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  const response = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: form.get('username'), password: form.get('password') }),
  });
  const error = document.querySelector('[data-testid="login-error"]');
  if (!response.ok) {
    error.textContent = 'Wrong username or password';
    error.hidden = false;
    return;
  }
  // two things the page keeps in the browser besides the cookie
  localStorage.setItem('sandpay.prefs', JSON.stringify({ density: 'compact' }));
  sessionStorage.setItem('sandpay.tab', 'tab-' + Math.random().toString(36).slice(2, 8));
  location.href = '/account.html';
});
</script></body></html>`;

/** @param {{ name: string, role: string, shop?: string }} user */
const accountPage = (
  user,
) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Account - SandPay portal</title>${PAGE_STYLE}</head>
<body><h1>SandPay account</h1>
<p>Signed in as <strong data-testid="who">${escapeHtml(user.name)} (${escapeHtml(user.role)})</strong></p>
<p>Display density: <span data-testid="prefs">-</span></p>
<p>Tab token: <span data-testid="tab-token">-</span></p>
<table data-testid="orders"><thead><tr><th>Order</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody></tbody></table>
<p role="status" data-testid="message"></p>
<button type="button" data-testid="logout">Sign out</button>
<script>
const isMerchant = ${JSON.stringify(user.role === 'merchant-admin')};
const message = document.querySelector('[data-testid="message"]');
const prefs = localStorage.getItem('sandpay.prefs');
document.querySelector('[data-testid="prefs"]').textContent = prefs ? JSON.parse(prefs).density : 'default';
document.querySelector('[data-testid="tab-token"]').textContent = sessionStorage.getItem('sandpay.tab') ?? 'missing';
const money = (minor) => (minor / 100).toFixed(2);
async function load() {
  const response = await fetch('/api/orders');
  const orders = await response.json();
  const body = document.querySelector('tbody');
  body.replaceChildren();
  for (const order of orders) {
    const row = document.createElement('tr');
    row.dataset.testid = 'order-' + order.id;
    row.innerHTML = '<td></td><td></td><td></td><td></td>';
    row.cells[0].textContent = order.id;
    row.cells[1].textContent = money(order.amountMinor);
    row.cells[2].textContent = order.status;
    if (isMerchant) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.testid = 'refund-' + order.id;
      button.textContent = 'Refund';
      button.addEventListener('click', () => refund(order));
      row.cells[3].append(button);
    }
    body.append(row);
  }
}
async function refund(order) {
  const response = await fetch('/api/orders/' + order.id + '/refund', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amountMinor: order.amountMinor - order.refundedMinor }),
  });
  const result = await response.json();
  message.textContent = response.ok ? 'Refunded ' + order.id : 'Refund rejected: ' + result.error;
  await load();
}
document.querySelector('[data-testid="logout"]').addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  location.href = '/login.html';
});
load();
</script></body></html>`;

/** @typedef {{ url: string, stats: () => { logins: number, refunds: number, activeSessions: number }, reset: () => void, close: () => Promise<void> }} AuthServer */

/**
 * Starts the fixture server.
 * @param {{ port?: number, ttlMs?: number }} [options] port 0 picks a free port
 * @returns {Promise<AuthServer>}
 */
export function startAuthServer({ port = 0, ttlMs = 3_600_000 } = {}) {
  /** @type {Map<string, { username: string, expiresAt: number }>} */
  const sessions = new Map();
  let orders = seedOrders();
  let logins = 0;
  let refunds = 0;

  const reset = () => {
    sessions.clear();
    orders = seedOrders();
    logins = 0;
    refunds = 0;
  };

  /** @param {import('node:http').IncomingMessage} request */
  const sessionOf = (request) => {
    const header = request.headers.cookie ?? '';
    const match = header.split(/;\s*/).find((part) => part.startsWith(`${SESSION_COOKIE}=`));
    const session = match ? sessions.get(match.slice(SESSION_COOKIE.length + 1)) : undefined;
    if (!session || session.expiresAt <= Date.now()) return undefined;
    const account = ACCOUNTS[session.username];
    return account ? { username: session.username, account } : undefined;
  };

  /** @param {import('node:http').IncomingMessage} request */
  const readBody = async (request) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString('utf8');
    const type = request.headers['content-type'] ?? '';
    if (type.includes('application/x-www-form-urlencoded'))
      return Object.fromEntries(new URLSearchParams(text));
    try {
      return text ? JSON.parse(text) : {};
    } catch {
      return {};
    }
  };

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const path = url.pathname;
    const method = request.method ?? 'GET';
    /** @param {number} status @param {unknown} body @param {Record<string, string>} [headers] */
    const json = (status, body, headers = {}) => {
      response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...headers,
      });
      response.end(JSON.stringify(body));
    };
    /** @param {string} html */
    const html = (html) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(html);
    };

    if (method === 'GET' && path === '/healthz') return void json(200, { ok: true });
    if (method === 'GET' && (path === '/' || path === '/login.html')) return void html(LOGIN_PAGE);

    if (method === 'GET' && path === '/account.html') {
      const session = sessionOf(request);
      if (!session) {
        response.writeHead(302, { Location: '/login.html', 'Cache-Control': 'no-store' }).end();
        return;
      }
      return void html(accountPage(session.account));
    }

    if (method === 'POST' && path === '/api/login') {
      const body = await readBody(request);
      const account = ACCOUNTS[String(body.username)];
      if (!account || account.password !== body.password) return void json(401, { error: 'bad credentials' });
      const id = randomBytes(16).toString('hex');
      sessions.set(id, { username: account.name, expiresAt: Date.now() + ttlMs });
      logins += 1;
      const cookie = `${SESSION_COOKIE}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ttlMs / 1000)}`;
      return void json(200, { name: account.name, role: account.role }, { 'Set-Cookie': cookie });
    }

    if (method === 'POST' && path === '/api/logout') {
      const header = request.headers.cookie ?? '';
      const match = header.split(/;\s*/).find((part) => part.startsWith(`${SESSION_COOKIE}=`));
      if (match) sessions.delete(match.slice(SESSION_COOKIE.length + 1));
      return void json(
        200,
        { ok: true },
        { 'Set-Cookie': `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0` },
      );
    }

    if (method === 'GET' && path === '/api/me') {
      const session = sessionOf(request);
      if (!session) return void json(401, { error: 'not signed in' });
      return void json(200, {
        name: session.account.name,
        role: session.account.role,
        shop: session.account.shop ?? null,
      });
    }

    if (method === 'GET' && path === '/api/orders') {
      const session = sessionOf(request);
      if (!session) return void json(401, { error: 'not signed in' });
      const { account } = session;
      const visible = orders.filter((o) =>
        account.role === 'customer' ? o.customer === account.name : o.shop === account.shop,
      );
      return void json(200, visible.map(publicOrder));
    }

    const refundMatch = path.match(/^\/api\/orders\/([A-Z]-\d+)\/refund$/);
    if (method === 'POST' && refundMatch) {
      const session = sessionOf(request);
      if (!session) return void json(401, { error: 'not signed in' });
      if (session.account.role !== 'merchant-admin') return void json(403, { error: 'merchant-admin only' });
      const order = orders.find((o) => o.id === refundMatch[1] && o.shop === session.account.shop);
      if (!order) return void json(404, { error: 'no such order' });
      const body = await readBody(request);
      const amount = Number(body.amountMinor);
      if (!Number.isInteger(amount) || amount <= 0)
        return void json(400, { error: 'amountMinor must be a positive integer' });
      if (amount > order.amountMinor - order.refundedMinor)
        return void json(409, { error: 'more than the remaining amount' });
      order.refundedMinor += amount;
      refunds += 1;
      return void json(200, publicOrder(order));
    }

    // test helpers - this server is for local tests only
    if (method === 'GET' && path === '/__test/stats')
      return void json(200, { logins, refunds, activeSessions: sessions.size });
    if (method === 'POST' && path === '/__test/expire') {
      const body = await readBody(request);
      let expired = 0;
      for (const [id, session] of sessions) {
        if (!body.username || session.username === body.username) {
          sessions.delete(id);
          expired += 1;
        }
      }
      return void json(200, { expired });
    }
    if (method === 'POST' && path === '/__test/reset') {
      reset();
      return void json(200, { ok: true });
    }

    response.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found');
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const address = /** @type {import('node:net').AddressInfo} */ (server.address());
      const base = `http://127.0.0.1:${address.port}`;
      resolve({
        url: base,
        stats: () => ({ logins, refunds, activeSessions: sessions.size }),
        reset,
        close: () =>
          new Promise((done) => (server.closeAllConnections(), server.close(() => done(undefined)))),
      });
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] ?? process.env.AUTH_PORT ?? 4321);
  const { url } = await startAuthServer({ port });
  console.log(`SandPay auth fixture on ${url}/ (127.0.0.1 only, demo accounts)`);
}
