// 밑빠진독 로그인판 — 서비스 워커 (지금 쓰는 앱의 public/sw.js와 별개. 저장 이름도 다름)
//  · 앱 화면: 인터넷이 1.5초 안에 답하면 최신본, 늦거나 끊기면 저장본
//  · 이름에 판 번호가 붙은 파일(app.js?v=…): 저장본 먼저. 새 화면을 받으면 거기에 안 적힌 옛 파일은 지움
//  · 서버(supabase) 요청과 이 폴더 밖의 화면(check/ 등)은 건드리지 않음
const MINE = 'mitppajin-login-', CACHE = `${MINE}1`;   // 판(시험 · 시범 · 출시)마다 다른 이름. 다른 판의 저장본은 지우지 않음
const HOME = new URL('./', self.location).href;
const isHome = (u) => u.origin + u.pathname === HOME || u.origin + u.pathname === `${HOME}index.html`;
const inside = (u) => /^(app\.js|boot\.js|styles\.css|manifest\.webmanifest|lib\/[\w-]+\.js|icons\/[\w-]+\.png)$/.test((u.origin + u.pathname).replace(HOME, ''));

async function keepHome(res) {
  const c = await caches.open(CACHE), html = await res.clone().text();
  const want = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => new URL(m[1], HOME).href);
  await Promise.all(want.map(async (u) => { if (!(await c.match(u))) { const r = await fetch(u, { cache: 'no-cache' }); if (r.ok) await c.put(u, r); } }));
  await c.put(HOME, res);   // 필요한 파일을 다 받은 뒤에만 화면을 바꿈
  for (const k of await c.keys()) if (k.url !== HOME && !want.includes(k.url)) await c.delete(k);
}
self.addEventListener('install', (e) => { e.waitUntil(fetch(HOME, { cache: 'no-cache' }).then((r) => (r.ok ? keepHome(r) : null)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(MINE) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  if (isHome(u)) {
    const net = fetch(HOME, { cache: 'no-cache' });
    e.waitUntil(net.then((r) => (r.ok ? keepHome(r.clone()) : null)).catch(() => {}));
    const saved = () => caches.match(HOME);
    e.respondWith(Promise.race([net, new Promise((ok) => { setTimeout(ok, 1500); })]).catch(() => null).then(async (r) => r || (await saved()) || net));
    return;
  }
  if (inside(u)) e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
