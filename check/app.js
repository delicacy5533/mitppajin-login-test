// 밑빠진독 로그인 시험 화면 — 시험 서버(mitppajin-login-test) 전용. 지금 쓰는 가계부와는 이어지지 않음
//  · 바깥 라이브러리를 쓰지 않음 (로그인 정보를 다루는 화면이라). 아래 열쇠는 누구나 봐도 되는 공개용
//  · 화면은 글자로 만들어 한 번에 바꿈 → 시험(tests/login_page.test.js)이 브라우저 없이 같은 코드를 눌러 봄
'use strict';
const SERVER = 'https://emwozygrnoreisoorozt.supabase.co';
const PUBLIC_KEY = 'sb_publishable_toBQ9g3H64V0VfaGjH16DA_YnkWGucu';
const KEEP = 'mitppajin-login-test:';   // 저장소를 같은 주소의 다른 앱과 나눠 쓰지 않게

function makeApp(env) {
  const s = { me: null, families: [], fam: null, members: [], invites: [], spend: [], logins: null, live: '', busy: false, msg: null, link: null, offer: null, checks: null, open: {}, draft: { payer: '남편', seat: '아내' } };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const read = (box, k) => { try { return JSON.parse(box.getItem(KEEP + k)); } catch (e) { return null; } };
  const write = (box, k, v) => { try { if (v == null) box.removeItem(KEEP + k); else box.setItem(KEEP + k, JSON.stringify(v)); } catch (e) { /* 저장을 막은 브라우저 */ } };
  const page = () => env.href().split(/[?#]/)[0];
  const here = () => page().replace(/check\/$/, '');   // 로그인하고 돌아올 곳과 초대 링크는 진짜 앱(윗 폴더)으로. 로그인은 두 화면이 함께 씀
  const family = () => s.families.find((f) => f.family_id === s.fam) || null;
  const owner = () => family()?.role === 'owner';

  // ── 서버 ──────────────────────────────────────────────
  const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function send(path, { method = 'POST', body, headers = {}, auth = true, fam = null } = {}) {
    const h = { apikey: PUBLIC_KEY, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(fam ? { 'x-family-id': fam } : {}), ...headers };
    if (auth) h.authorization = `Bearer ${await token()}`;
    let r;
    try { r = await env.fetch(SERVER + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' }); }
    catch (e) { throw Object.assign(new Error('인터넷 연결을 확인해 주세요'), { status: 0 }); }
    const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch (e) { /* JSON이 아님 */ }
    if (!r.ok) throw Object.assign(new Error(j?.message || j?.error_description || j?.msg || `서버 오류 ${r.status}`), { status: r.status, code: j?.code || j?.error_code || '' });
    return j;
  }
  const rpc = (fn, args = {}, fam = s.fam) => send(`/rest/v1/rpc/${fn}`, { body: args, fam });

  // ── 로그인 (PKCE: 주소에는 한 번만 쓰는 코드만 보임) ──
  const keepLogin = (j) => write(env.store, 'login', { access: j.access_token, refresh: j.refresh_token, until: env.now() + j.expires_in * 1000 });
  let renewing = null;
  async function token() {
    const l = read(env.store, 'login');
    if (!l) throw Object.assign(new Error('로그인이 필요해요'), { status: 401, gone: true });
    if (l.until - env.now() > 60000) return l.access;
    renewing = renewing || env.alone(async () => {
      const again = read(env.store, 'login');   // 다른 탭이 먼저 새로 받았으면 그것
      if (again && again.until - env.now() > 60000) return again.access;
      try { const j = await send('/auth/v1/token?grant_type=refresh_token', { auth: false, body: { refresh_token: (again || l).refresh } }); keepLogin(j); room.renew(j.access_token); return j.access_token; }
      catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { forget(); e.gone = true; e.message = '로그인이 끝났어요. 다시 로그인해 주세요'; } throw e; }
    }).finally(() => { renewing = null; });
    return renewing;
  }
  function forget() { write(env.store, 'login', null); write(env.store, 'fam', null); room.close(); Object.assign(s, { me: null, families: [], fam: null, members: [], invites: [], spend: [], logins: null, link: null, offer: null, checks: null, live: '' }); }
  async function startLogin() {
    const v = b64(env.random(48));
    write(env.store, 'pkce', v);
    const q = new URLSearchParams({ provider: 'google', redirect_to: here(), code_challenge: b64(await env.sha256(v)), code_challenge_method: 's256', prompt: 'select_account' });
    env.go(`${SERVER}/auth/v1/authorize?${q}`);
  }
  async function comeBack() {
    const u = new URL(env.href()), q = u.searchParams, h = new URLSearchParams(u.hash.slice(1));
    const inv = h.get('invite') || '', tic = h.get('ticket') || '';
    if (/^inv_[0-9a-f]{64}$/.test(inv)) write(env.once, 'invite', inv);
    if (/^tic_[0-9a-f]{64}$/.test(tic)) write(env.once, 'ticket', tic);
    const code = q.get('code'), bad = q.get('error_description') || h.get('error_description') || q.get('error') || h.get('error');
    if (u.search || u.hash) env.replace(page());   // 코드와 초대는 주소와 방문 기록에 남기지 않음
    if (bad) throw new Error(`로그인하지 못했어요: ${bad}`);
    if (!code) return;
    const v = read(env.store, 'pkce'); write(env.store, 'pkce', null);
    if (!v) throw new Error('로그인을 시작한 브라우저에서 이어 주세요');
    keepLogin(await send('/auth/v1/token?grant_type=pkce', { auth: false, body: { auth_code: code, code_verifier: v } }));
  }

  // ── 실시간 방: 내용 없이 '바뀌었다'는 신호만 ──────────
  const room = { ws: null, topic: '', n: 0, beat: null, retry: null,
    open(signal) {
      const topic = signal ? `realtime:fam:${signal}` : '';
      if (topic === this.topic && this.ws) return;
      this.close(); this.topic = topic; if (topic) this.dial();
    },
    dial() {
      const topic = this.topic, ws = new env.WebSocket(`${SERVER.replace('https', 'wss')}/realtime/v1/websocket?apikey=${PUBLIC_KEY}&vsn=1.0.0`);
      this.ws = ws; s.live = '연결 중';
      const push = (event, payload, t = topic) => ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++this.n), join_ref: t === topic ? '1' : null }));
      this.push = push;
      ws.onopen = async () => {
        try { push('phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: true }, access_token: await token() }); } catch (e) { ws.close(); return; }
        this.beat = env.every(() => push('heartbeat', {}, 'phoenix'), 25000);
      };
      ws.onmessage = (m) => {
        if (this.ws !== ws) return;
        const d = JSON.parse(m.data); if (d.topic !== topic) return;
        if (d.event === 'phx_reply' && s.live !== '연결됨') { s.live = d.payload.status === 'ok' ? '연결됨' : `거절됨 (${d.payload.response?.reason || ''})`; show(); }
        if (d.event === 'broadcast' && d.payload.event === 'changed') load().then(() => { say(`다른 기기에서 바뀌어 새로 불러왔어요 (${env.clock()})`); show(); }, () => {});
      };
      ws.onclose = () => { if (this.ws !== ws) return; env.stop(this.beat); this.ws = null; if (s.live === '연결됨' || s.live === '연결 중') s.live = '끊김'; show(); this.retry = env.later(() => { if (this.topic && !this.ws) this.dial(); }, 5000); };
    },
    renew(t) { if (this.ws && s.live === '연결됨') this.push('access_token', { access_token: t }); },
    tell() { if (this.ws && s.live === '연결됨') this.push('broadcast', { type: 'broadcast', event: 'changed', payload: {} }); },
    close() { const ws = this.ws; this.ws = null; this.topic = ''; env.stop(this.beat); env.stop(this.retry); if (ws) ws.close(); s.live = ''; } };

  // ── 불러오기 ──────────────────────────────────────────
  async function load() {
    const l = read(env.store, 'login'); if (!l) { s.me = null; return; }
    s.me = s.me || await send('/auth/v1/user', { method: 'GET' });
    s.families = await rpc('my_families', {}, null);
    const want = s.fam || read(env.store, 'fam'), f = s.families.find((x) => x.family_id === want) || s.families[0];
    s.fam = f ? f.family_id : null; write(env.store, 'fam', s.fam);
    const inside = f && f.status === 'active', fam = s.fam;
    const [members, invites, spend] = inside ? await Promise.all([rpc('family_members'), f.role === 'owner' ? rpc('family_invites') : [],
      send('/rest/v1/expenses?select=id,date,store,amount,payer&deleted_at=is.null&order=date.desc,id&limit=10', { method: 'GET', fam })]) : [[], [], []];
    if (fam === s.fam) Object.assign(s, { members, invites, spend });
    room.open(inside ? f.signal_id : '');
    const inv = read(env.once, 'invite'); s.offer = inv ? { token: inv, ...await rpc('peek_invite', { p_token: inv }, null).catch((e) => ({ error: e.message })) } : null;
    const tic = read(env.once, 'ticket'); if (tic) s.draft.ticket = tic;
  }

  // ── 누르는 일 ─────────────────────────────────────────
  const say = (text) => { s.msg = { text }; };
  const pickToken = (v, kind) => (String(v || '').match(new RegExp(`${kind}_[0-9a-f]{64}`)) || [])[0] || '';
  const acts = {
    login: startLogin,
    outside: () => env.go(`kakaotalk://web/openExternal?url=${encodeURIComponent(here() + (read(env.once, 'invite') ? `#invite=${read(env.once, 'invite')}` : ''))}`),
    async logout() { await send('/auth/v1/logout?scope=local', { body: {} }).catch(() => {}); forget(); say('로그아웃했어요'); },
    async pick(id) { s.fam = id; s.link = null; s.checks = null; await load(); },
    async reload() { await load(); say('새로 불러왔어요'); },
    toggle(k) { s.open[k] = !s.open[k]; },
    async ticket() { const t = await rpc('make_ticket', {}, null); s.draft.ticket = t; s.link = { of: 'ticket', title: '개설권 링크 (7일, 한 번만)', url: `${here()}#ticket=${t}` }; say('개설권을 만들었어요. 아래 만들기 칸에도 넣어 두었어요'); },
    async create() { const t = pickToken(s.draft.ticket, 'tic'); if (!t) throw new Error('개설권을 넣어 주세요'); s.fam = await rpc('create_family', { p_ticket: t, p_name: s.draft.name || '', p_member_key: s.draft.payer }, null); write(env.once, 'ticket', null); s.link = null; s.draft.ticket = ''; s.draft.name = ''; await load(); say('가계부를 만들었어요'); },
    async paste() { const t = pickToken(s.draft.invite, 'inv'); if (!t) throw new Error('초대 링크를 넣어 주세요'); write(env.once, 'invite', t); s.draft.invite = ''; await load(); },
    async accept() { const r = await rpc('accept_invite', { p_token: s.offer.token }, null); write(env.once, 'invite', null); await load(); say(r === 'already' ? '이미 신청했거나 들어와 있는 가계부예요' : '신청했어요. 관리자가 승인하면 장부가 보여요'); },
    async ignore() { write(env.once, 'invite', null); s.offer = null; },
    async invite() { const t = await rpc('make_invite', { p_member_key: s.draft.seat, p_email: s.draft.email || null }); s.link = { of: 'invite', title: '초대 링크 (48시간, 한 사람만)', url: `${here()}#invite=${t}` }; s.draft.email = ''; await load(); say('초대를 만들었어요. 지금만 보이니 바로 보내 주세요'); },
    async uninvite(id) { await rpc('cancel_invite', { p_id: id }); s.link = null; await load(); say('초대를 취소했어요'); },
    async share() { say(await env.share(s.link.url)); },
    async approve(id) { await rpc('decide_member', { p_user: id, p_ok: true }); await load(); say('승인했어요'); },
    async refuse(id) { await rpc('decide_member', { p_user: id, p_ok: false }); await load(); say('거절했어요'); },
    async promote(id) { await rpc('update_member', { p_user: id, p_role: 'owner' }); await load(); say('관리자로 바꿨어요'); },
    async demote(id) { await rpc('update_member', { p_user: id, p_role: 'member' }); await load(); say('구성원으로 바꿨어요'); },
    async remove(id) { const me = s.members.find((m) => m.user_id === id)?.me; if (!env.confirm(me ? '이 가계부에서 나갈까요?' : '내보낼까요? 넣은 내역은 남아요')) return; await rpc('remove_member', { p_user: id }); await load(); say(me ? '나왔어요' : '내보냈어요'); },
    async withdraw(id) { await rpc('withdraw_request', { p_family: id }, null); await load(); say('신청을 거뒀어요'); },
    async add() {
      const amount = Number(String(s.draft.amount || '').replace(/[,\s원]/g, ''));
      if (!s.draft.store || !Number.isInteger(amount) || !amount || Math.abs(amount) > 2e9) throw new Error('가게와 금액을 넣어 주세요');
      await send('/rest/v1/expenses', { fam: s.fam, headers: { prefer: 'return=minimal' }, body: { id: `t_${b64(env.random(12))}`, family_code: s.fam, date: env.clock(true), store: s.draft.store, amount, category: '기타', sub_category: '미분류', payer: s.members.find((m) => m.me)?.member_key || '남편' } });
      s.draft.store = ''; s.draft.amount = ''; room.tell(); await load(); say('내역을 넣었어요');
    },
    async drop(id) { await send(`/rest/v1/expenses?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', fam: s.fam }); room.tell(); await load(); say('내역을 지웠어요'); },
    async check() { s.checks = await tryIn(); say('막혀야 하는 일을 직접 해 봤어요'); },
    async logins() { s.logins = s.logins ? null : await rpc('my_logins', {}, null); },
    async endLogin(id) { await rpc('end_login', { p_id: id }, null); s.logins = await rpc('my_logins', {}, null); say('그 기기의 로그인을 끊었어요'); },
    async dissolve() { if (!env.confirm('7일 뒤에 이 가계부를 모두 지울까요? 그 전에는 취소할 수 있어요')) return; await rpc('dissolve_family', { p_name: family().name }); await load(); say('7일 뒤에 지워져요'); },
    async keep() { await rpc('cancel_dissolve'); await load(); say('지우지 않기로 했어요'); },
    async bye() { if (!env.confirm('시험 서버에서 내 계정을 지울까요?')) return; await rpc('delete_my_account', {}, null); forget(); say('계정을 지웠어요'); },
  };
  // 폰에서 진짜 서버에 대고 막히는지 확인
  async function tryIn() {
    const out = [], other = `fam_${'0'.repeat(64)}`, list = '/rest/v1/expenses?select=id&limit=1';
    const t = async (name, run, good) => { let r; try { r = { v: await run() }; } catch (e) { r = { e }; } out.push({ name, ok: r.e?.status !== 0 && !!good(r), got: r.e ? `${r.e.status} ${r.e.code}` : `${Array.isArray(r.v) ? r.v.length : r.v}건` }); };
    const empty = (r) => Array.isArray(r.v) && r.v.length === 0, denied = (r) => r.e && r.e.code === '42501';
    await t('다른 가계부 번호로 내역 보기', () => send(list, { method: 'GET', fam: other }), empty);
    await t('가계부 번호 없이 내역 보기', () => send(list, { method: 'GET' }), empty);
    await t('로그인하지 않고 내역 보기', () => send(list, { method: 'GET', fam: s.fam, auth: false }), denied);
    await t('다른 가계부에 내역 넣기', () => send('/rest/v1/expenses', { fam: s.fam, body: { id: `t_${b64(env.random(12))}`, family_code: other, date: '2026-01-01 00:00', store: 'x', amount: 1 } }), denied);
    await t('구성원 표를 직접 보기', () => send('/rest/v1/members?select=user_id', { method: 'GET', fam: s.fam, headers: { 'accept-profile': 'app' } }), (r) => r.e && r.e.status >= 400);
    await t('기기 열쇠 없이 문자 넣기', () => send('/rest/v1/rpc/ingest_message', { auth: false, body: { p: {} } }), (r) => r.e && r.e.status === 403);
    return out;
  }

  // ── 화면 ──────────────────────────────────────────────
  const btn = (act, label, x = '', cls = '') => `<button type="button" class="${cls}" data-act="${act}" data-x="${esc(x)}"${s.busy ? ' disabled' : ''}>${esc(label)}</button>`;
  const field = (k, label, o = {}) => `<label>${esc(label)}<input data-f="${k}" value="${esc(s.draft[k])}" ${o.num ? 'inputmode="numeric"' : ''} ${o.type ? `type="${o.type}"` : ''} maxlength="${o.max || 300}" placeholder="${esc(o.hint)}" autocomplete="off"></label>`;
  const choose = (k, label, list) => `<label>${esc(label)}<select data-f="${k}">${list.map(([v, n]) => `<option value="${esc(v)}"${s.draft[k] === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  const card = (title, body, cls = '') => `<section class="card ${cls}">${title ? `<h2>${esc(title)}</h2>` : ''}${body}</section>`;
  const row = (main, sub, right = '') => `<div class="row"><div>${main}${sub ? `<p class="sub">${sub}</p>` : ''}</div><div class="acts">${right}</div></div>`;
  const linkBox = (of) => (s.link?.of === of ? `<p><b>${esc(s.link.title)}</b></p><div class="link">${esc(s.link.url)}</div>${btn('share', '이 링크 보내기', '', 'main')}` : '');   // 누른 단추 바로 아래
  const when = (t) => esc(new Date(t).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' }));
  const seats = [['남편', '남편'], ['아내', '아내'], ['', '나중에 정하기']];

  function html() {
    const top = `<h1>밑빠진독 로그인 시험</h1><p class="sub">지어낸 내용만 넣어 주세요. 지금 쓰는 가계부와 이어지지 않아요.</p>`
      + (s.msg ? card('', `<p>${esc(s.msg.text)}</p>`, s.msg.bad ? 'say err' : 'say note') : '');
    if (!s.me) {
      const inApp = /KAKAOTALK/i.test(env.ua) ? 'kakao' : /Instagram|FBAN|FBAV|\bLine\/|NAVER\(inapp/i.test(env.ua) ? 'other' : '';
      const invited = read(env.once, 'invite') ? '<p>초대를 받으셨어요. 로그인하면 어느 가계부인지 보여 드려요.</p>' : '';
      if (inApp) return top + card('다른 브라우저로 열어 주세요', `${invited}<p>이 앱 안에서는 구글이 로그인을 막아요.</p>${inApp === 'kakao' ? btn('outside', '다른 브라우저로 열기', '', 'main') : '<p>메뉴에서 "다른 브라우저로 열기"를 골라 주세요.</p>'}`);
      return top + card('로그인', `${invited}${btn('login', 'Google로 계속하기', '', 'main')}`);
    }
    const f = family(), meta = s.me.user_metadata || {};
    let out = top + card('', row(esc(meta.full_name || meta.name || '이름 없음'), esc(s.me.email), btn('logout', '로그아웃')));
    if (s.offer) out += s.offer.error ? card('초대', `<p>${esc(s.offer.error)}</p>${btn('ignore', '닫기')}`, 'err')
      : card('초대', `<p><b>${esc(s.offer.family)}</b> 가계부에서 초대했어요.</p><p class="sub">보낸 사람: ${esc(s.offer.from || '이름 없음')}, ${when(s.offer.expires_at)}까지</p>${s.offer.for_me ? btn('accept', '들어가기 신청', '', 'main') : '<p class="no">다른 구글 계정에 보낸 초대예요.</p>'}${btn('ignore', '닫기')}`, 'note');
    out += card('내 가계부', (s.families.map((x) => row(`<b>${esc(x.name)}</b> <span class="tag">${x.status === 'pending' ? '승인 기다림' : x.role === 'owner' ? '관리자' : '구성원'}</span>`, x.closing_at ? `${when(x.closing_at)}에 지워져요` : '',
      x.status === 'pending' ? btn('withdraw', '신청 거두기', x.family_id) : x.family_id === s.fam ? '<span class="tag">보는 중</span>' : btn('pick', '열기', x.family_id))).join('') || '<p class="sub">아직 없어요.</p>') + btn('reload', '새로 고침'));
    if (f && f.status === 'active') {
      out += card(`${f.name} 내역`, `<p class="sub">실시간: ${esc(s.live || '꺼짐')}</p>${s.spend.map((e) => row(esc(e.store), `${esc(e.date)}, ${esc(e.payer)}`, `<b>${esc(Number(e.amount).toLocaleString('ko-KR'))}원</b>${btn('drop', '지우기', e.id)}`)).join('') || '<p class="sub">아직 없어요.</p>'}<div class="two">${field('store', '가게', { max: 60 })}${field('amount', '금액', { num: true, max: 13 })}</div>${btn('add', '내역 넣기', '', 'main')}`);
      out += card('구성원', s.members.map((m) => row(`${esc(m.name || '이름 없음')}${m.me ? ' (나)' : ''} <span class="tag">${m.status === 'pending' ? '승인 기다림' : m.role === 'owner' ? '관리자' : '구성원'}</span>`, [m.member_key, m.email].filter(Boolean).map(esc).join(', '),
        m.status === 'pending' ? btn('approve', '승인', m.user_id) + btn('refuse', '거절', m.user_id, 'bad')
          : (owner() ? (m.role === 'owner' ? btn('demote', '구성원으로', m.user_id) : btn('promote', '관리자로', m.user_id)) : '') + (m.me || owner() ? btn('remove', m.me ? '나가기' : '내보내기', m.user_id, 'bad') : ''))).join(''));
      if (owner()) out += card('가족 초대', `${s.invites.map((i) => row(`${esc(i.member_key || '자리 미정')} 초대`, `${i.email ? `${esc(i.email)}, ` : ''}${when(i.expires_at)}까지`, btn('uninvite', '취소', i.id))).join('')}${choose('seat', '장부에서 누구인가요', seats)}${field('email', '이 구글 계정만 받게 하기 (안 적어도 돼요)', { type: 'email' })}${btn('invite', '초대 링크 만들기', '', 'main')}${linkBox('invite')}`);
      out += card('막히는지 확인', `<p class="sub">남의 가계부를 보거나 고치는 일을 이 폰에서 직접 해 봐요.</p>${(s.checks || []).map((c) => row(esc(c.name), esc(c.got), c.ok ? '<b class="ok">막힘</b>' : '<b class="no">확인 필요</b>')).join('')}${btn('check', '해 보기', '', 'main')}`);
    }
    out += card('가계부 만들기', s.open.create || !s.families.length ? `${field('ticket', '개설권 (운영자가 준 링크)', { hint: 'tic_…' })}${field('name', '가계부 이름', { max: 30 })}${choose('payer', '나는 장부에서', seats.slice(0, 2))}${btn('create', '만들기', '', 'main')}${btn('ticket', '운영자: 개설권 만들기')}${linkBox('ticket')}` : btn('toggle', '펼치기', 'create'));
    out += card('초대 링크 넣기', s.open.paste ? `${field('invite', '받은 링크')}${btn('paste', '확인', '', 'main')}` : btn('toggle', '펼치기', 'paste'));
    out += card('내 계정', `${(s.logins || []).map((l) => row(`${esc(['iPhone', 'iPad', 'Android', 'Windows', 'Macintosh', 'Linux'].find((x) => l.device.includes(x)) || '알 수 없는 기기')}${l.here ? ' (지금 이 기기)' : ''}`, `마지막 사용 ${when(l.last_seen)}`, l.here ? '' : btn('endLogin', '끊기', l.id, 'bad'))).join('')}${btn('logins', s.logins ? '로그인한 기기 접기' : '로그인한 기기 보기')} ${f && owner() ? (f.closing_at ? btn('keep', '가계부 지우기 취소') : btn('dissolve', '가계부 지우기', '', 'bad')) : ''} ${btn('bye', '내 계정 지우기', '', 'bad')}`);
    return out;
  }
  const show = () => env.show(html());
  async function run(work) {
    if (s.busy) return; s.busy = true; s.msg = null; show();
    try { await work(); } catch (e) { s.msg = { text: e.message, bad: true }; if (e.gone) forget(); }
    s.busy = false; show();
  }
  return { state: s, html, room,
    start: () => run(async () => { let bad; try { await comeBack(); } catch (e) { bad = e; } await load(); if (bad) throw bad; }),
    press: (act, x) => run(() => { if (!Object.hasOwn(acts, act)) throw new Error('모르는 단추예요'); return acts[act](x); }),
    type: (k, v) => { s.draft[k] = v; }, wake: () => run(load) };
}

if (typeof module === 'object' && module.exports) module.exports = { makeApp, SERVER, PUBLIC_KEY, KEEP };
else {
  const box = document.getElementById('app');
  const clock = (full) => { const t = new Date(Date.now() + 9 * 36e5).toISOString().replace('T', ' '); return full ? t.slice(0, 16) : t.slice(11, 19); };   // 한국 시간
  const app = makeApp({
    fetch: (...a) => fetch(...a), store: localStorage, once: sessionStorage, href: () => location.href, go: (u) => location.assign(u), replace: (u) => history.replaceState(null, '', u),
    random: (n) => crypto.getRandomValues(new Uint8Array(n)), sha256: async (t) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))),
    WebSocket, now: () => Date.now(), clock, every: (f, ms) => setInterval(f, ms), later: (f, ms) => setTimeout(f, ms), stop: (id) => { clearInterval(id); clearTimeout(id); },
    alone: (f) => (navigator.locks ? navigator.locks.request('mitppajin-login-test', f) : f()), ua: navigator.userAgent, confirm: (m) => window.confirm(m),
    share: async (url) => {
      try { if (navigator.share) { await navigator.share({ url }); return '보내기 창을 열었어요'; } } catch (e) { if (e.name === 'AbortError') return '보내지 않았어요'; }
      try { await navigator.clipboard.writeText(url); return '링크를 복사했어요. 붙여 넣어 보내 주세요'; } catch (e) { return '링크를 길게 눌러 복사해 주세요'; }
    },
    show: (h) => {
      const a = document.activeElement, k = a?.dataset?.f, pos = k && a.tagName === 'INPUT' && a.type !== 'email' ? a.selectionStart : null;
      box.innerHTML = h;
      const b = k && box.querySelector(`[data-f="${k}"]`); if (b) { b.focus({ preventScroll: true }); if (pos != null) b.setSelectionRange(pos, pos); }
    },
  });
  box.addEventListener('input', (e) => { const k = e.target.dataset.f; if (k) app.type(k, e.target.value); });
  box.addEventListener('click', (e) => { const b = e.target.closest('button[data-act]'); if (b) app.press(b.dataset.act, b.dataset.x); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && app.state.me) app.wake(); });
  app.start();
}
