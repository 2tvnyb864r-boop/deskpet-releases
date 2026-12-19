// 뽈뽈 관리 페이지. 사용자 글은 모두 textContent 로만 넣는다
//   * 이 PC: tools/admin/server.js 가 보내 준다 (npm run admin). 모든 탭
//   * 서버: GitHub Pages 에 올린 페이지 (npm run admin:publish). config.js 의 window.DESKPET_ADMIN 이 있으면 이 방식.
//     운영자 계정으로 로그인하고, DB 현황·선물·쿠폰 탭만 있다. 일은 Edge Function admin 이 운영자 명단을 확인한 뒤에 한다
(function () {
  'use strict';
  const A = window.PetAppearance;
  const Art = window.PetArt;
  const HOSTED = window.DESKPET_ADMIN && window.DESKPET_ADMIN.url ? window.DESKPET_ADMIN : null;
  // 서버 페이지는 다른 사이트 안(iframe)에서 열리지 않게 한다 (Pages 는 X-Frame-Options 헤더를 못 준다)
  if (HOSTED && window.top !== window.self) { document.body.textContent = '관리 페이지는 주소창에 직접 열어 주세요.'; return; }

  // ---------- 비밀 값 (이 PC): 주소의 ?t= 를 이 탭에만 두고 주소창에서는 지운다 ----------
  const q = new URLSearchParams(location.search);
  if (!HOSTED && q.get('t')) { sessionStorage.setItem('deskpet-admin', q.get('t')); history.replaceState(null, '', location.pathname); }
  const TOKEN = HOSTED ? '' : sessionStorage.getItem('deskpet-admin') || '';

  // ---------- 운영자 로그인 (서버) ----------
  // Supabase Auth 의 메일·비밀번호 로그인. 토큰은 이 브라우저(localStorage)에 두고, 로그아웃하면 지운다
  const SESSION_KEY = 'deskpet-admin-session';
  let session = null;
  try { session = HOSTED ? JSON.parse(localStorage.getItem(SESSION_KEY) || 'null') : null; } catch { session = null; }
  function saveSession(s) {
    session = s && s.access_token ? { access: s.access_token, refresh: s.refresh_token, exp: (s.expires_at || 0) * 1000, email: (s.user && s.user.email) || (session && session.email) || '' } : null;
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session)); else localStorage.removeItem(SESSION_KEY);
  }
  async function authCall(path, body, bearer) {
    const res = await fetch(`${HOSTED.url}/auth/v1/${path}`, {
      method: 'POST',
      headers: { apikey: HOSTED.key, 'Content-Type': 'application/json', ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}) },
      body: JSON.stringify(body || {}),
    });
    let out = {};
    try { out = await res.json(); } catch { out = {}; }
    if (!res.ok) {
      const code = out.error_code || out.code || out.error || '';
      throw new Error(code === 'invalid_credentials' || code === 'invalid_grant' ? '메일이나 비밀번호가 맞지 않아요'
        : res.status === 429 ? '너무 자주 시도했어요. 잠시 뒤에 다시 해 주세요' : out.msg || out.error_description || '로그인하지 못했어요');
    }
    return out;
  }
  async function login(email, password) { saveSession(await authCall('token?grant_type=password', { email, password })); }
  async function freshToken(force) {
    if (!session) return '';
    if (force || session.exp - 60000 < Date.now()) {
      try { saveSession(await authCall('token?grant_type=refresh_token', { refresh_token: session.refresh })); } catch { saveSession(null); }
    }
    return session ? session.access : '';
  }
  async function logout() {
    const t = session && session.access;
    saveSession(null);
    if (t) { try { await authCall('logout', {}, t); } catch { /* 이미 끝난 로그인 */ } }
    showLogin();
  }

  // 서버 방식: 이 PC 의 /api 주소 이름을 그대로 Edge Function admin 에 넘긴다
  const appShop = () => A.shopItems().map((x) => ({ key: x.key, name: x.name, price: Math.floor(x.price) }));
  async function hostedCall(method, url, body) {
    if (url === '/api/catalog') return { ok: true, catalog: A.catalog(), shop: A.shopItems() };
    let route = `${method} ${url}`;
    let param = null;
    const m = /^\/api\/coupons\/([A-Za-z0-9_-]{1,40})\/([a-z-]+)$/.exec(url);
    if (m && m[2] === 'expire') { route = `${method} /api/coupons/:key/expire`; param = m[1]; }
    // 가격 비교·맞추기는 이 페이지에 묶인 앱 상점 목록(appearance.js)을 보낸다
    if (route === 'GET /api/coupons' || route === 'POST /api/coupons/sync-prices') body = { ...(body || {}), shop: appShop() };
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await freshToken(attempt > 0);
      if (!token) { showLogin(); throw new Error('로그인해 주세요'); }
      const res = await fetch(`${HOSTED.url}/functions/v1/admin`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, apikey: HOSTED.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ route, param, body: body === undefined ? null : body }),
      });
      let out;
      try { out = await res.json(); } catch { out = { ok: false, error: '응답을 읽지 못했어요' }; }
      if (res.status === 401 && attempt === 0) continue; // 토큰이 막 끝났으면 한 번 새로 받아 다시
      if (res.status === 401 || res.status === 403) { if (res.status === 401) saveSession(null); showLogin(out.error); throw new Error(out.error || '로그인해 주세요'); }
      if (!out.ok) throw new Error(out.error || '하지 못했어요');
      return out;
    }
    throw new Error('하지 못했어요');
  }

  // 날짜 칸(2027-01-31) → 이 사람 시간대의 그날 끝 (서버는 시간대를 모른다)
  const endOfDay = (v) => (v ? new Date(v + 'T23:59:59').toISOString() : undefined);

  async function call(method, url, body) {
    if (HOSTED) return hostedCall(method, url, body);
    const res = await fetch(url, {
      method,
      headers: { 'X-Admin-Token': TOKEN, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let out;
    try { out = await res.json(); } catch { out = { ok: false, error: '응답을 읽지 못했어요' }; }
    if (!out.ok) throw new Error(out.error || '하지 못했어요');
    return out;
  }
  const get = (u) => call('GET', u);
  const post = (u, b) => call('POST', u, b === undefined ? {} : b);
  const del = (u) => call('DELETE', u);

  // ---------- 작은 도우미 ----------
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else if (k === 'checked') e.checked = !!v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
    return e;
  }
  function pet(appearance, size) {
    const d = h('div', { class: 'pet' + (size ? ' ' + size : '') });
    d.innerHTML = Art.svg(A.sanitize(appearance || {}), 'idle', 0, 0); // 허용 목록 id·고정 색만으로 만든 SVG
    return d;
  }
  let toastTimer = null;
  function toast(text, bad) {
    const t = document.getElementById('toast');
    t.textContent = text;
    t.className = 'toast' + (bad ? ' bad' : '');
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, bad ? 5000 : 2600);
  }
  // 단추를 누르면 잠깐 막고, 끝나면 알린다
  function action(fn, done) {
    return async (e) => {
      const b = e && e.currentTarget;
      if (b) b.disabled = true;
      try { await fn(); if (done) toast(done); refresh(true); } catch (err) { toast(err.message, true); } finally { if (b) b.disabled = false; }
    };
  }
  const when = (t) => (t ? new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-');
  const ago = (t) => {
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    return s < 60 ? `${s}초` : s < 3600 ? `${Math.floor(s / 60)}분` : `${Math.floor(s / 3600)}시간 ${Math.floor((s % 3600) / 60)}분`;
  };
  const STATUS = { online: '온라인', focus: '집중 중', away: '자리비움', off: '퇴근' };
  function copyBtn(text, label) {
    return h('button', { class: 'btn small ghost', title: '복사', onclick: async () => { await navigator.clipboard.writeText(text); toast('복사했어요'); } }, label || '📋');
  }

  let catalog = null;
  async function loadCatalog() { if (!catalog) catalog = await get('/api/catalog'); return catalog; }

  // ---------- 탭 ----------
  let tab = 'overview';
  const views = { overview: renderOverview, rooms: renderRooms, friends: renderFriends, stats: renderStats, coupons: renderCoupons };
  document.getElementById('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    tab = b.dataset.tab;
    for (const x of document.querySelectorAll('#tabs button')) x.classList.toggle('on', x === b);
    for (const s of document.querySelectorAll('.tab')) s.hidden = s.id !== 'tab-' + tab;
    refresh(true);
  });

  // 열려 있는 탭만 3초마다 새로 고친다 (입력 중이거나 창이 떠 있으면 미룬다)
  let busy = false;
  async function refresh(force) {
    if (busy) return;
    if (HOSTED && !session) return; // 서버 페이지: 로그인 전에는 새로 고칠 것이 없다 (로그인 칸을 다시 그리면 적던 글이 지워진다)
    const el = document.getElementById('tab-' + tab);
    if (!force && (document.querySelector('.modal-bg') || (el.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)))) return;
    busy = true;
    const live = document.getElementById('live');
    live.classList.add('on');
    try {
      const keep = window.scrollY;
      const node = await views[tab]();
      el.replaceChildren(node);
      window.scrollTo(0, keep);
    } catch (err) {
      el.replaceChildren(h('div', { class: 'notice' }, err.message));
    } finally {
      busy = false;
      setTimeout(() => live.classList.remove('on'), 250);
    }
  }
  // DB 현황·선물·쿠폰은 서버에 묻는 탭이라 저절로 새로 고치지 않는다 (서버 호출 비용)
  setInterval(() => { if (tab !== 'coupons' && tab !== 'stats' && !document.hidden) refresh(); }, 3000);

  // ---------- 개요 ----------
  async function renderOverview() {
    const o = await get('/api/overview');
    const r = o.relay;
    const c = o.coupons;
    const me = o.me;
    const relayLine = r.mode === 'supabase'
      ? h('span', { class: 'pill ok' }, 'Supabase')
      : r.up ? h('span', { class: 'pill ok' }, h('span', { class: 'dot' }), '켜져 있음', r.managed ? ' (관리 페이지가 켬)' : '')
        : h('span', { class: 'pill bad' }, h('span', { class: 'dot' }), '꺼져 있음');
    return h('div', null,
      h('div', { class: 'grid' },
        h('div', { class: 'card' },
          h('h2', null, '🐾 내 앱 ', h('small', null, '이 PC 의 뽈뽈')),
          me.found ? h('dl', { class: 'kv' },
            h('dt', null, '이름'), h('dd', null, me.name || '(아직 안 정함)'),
            h('dt', null, '내 ID'), h('dd', null, h('span', { class: 'mono' }, me.id), copyBtn(me.id)),
            h('dt', null, '지금 모임'), h('dd', null, me.code ? `${(me.groups.find((g) => g.code === me.code) || {}).name || ''} (${me.code})` : '혼자 있기'),
            h('dt', null, '들어간 모임'), h('dd', null, me.groups.length ? me.groups.map((g) => `${g.name} ${g.code}`).join(' · ') : '없음'),
            o.cloud ? null : h('dt', null, '사탕'), o.cloud ? null : h('dd', null, `🍬 ${me.balance.toLocaleString()}개 · 상점 아이템 ${me.owned}개`),
          ) : h('p', { class: 'hint' }, '이 PC 에서 뽈뽈을 한 번도 켜지 않았어요 (설정 파일이 없어요)'),
          h('p', { class: 'hint' }, o.cloud ? '사탕·아이템은 서버 계정에 있어요 (선물·쿠폰 탭의 계정 목록).' : '선물을 나에게만 보낼 때 내 ID 를 써요.'),
        ),
        h('div', { class: 'card' },
          h('h2', null, '🔌 연결 서버'),
          h('dl', { class: 'kv' },
            h('dt', null, '방식'), h('dd', null, r.mode === 'supabase' ? 'Supabase' : '릴레이'),
            h('dt', null, '주소'), h('dd', null, h('span', { class: 'mono' }, r.url || '-')),
            h('dt', null, '상태'), h('dd', null, relayLine),
          ),
          r.mode === 'relay' && !r.up && r.local ? h('div', { class: 'row', style: 'margin-top:10px' },
            h('button', { class: 'btn primary', onclick: action(() => post('/api/relay/start'), '릴레이를 켰어요') }, '릴레이 켜기'),
            h('span', { class: 'hint' }, '관리 페이지를 끄면 같이 꺼져요. 계속 켜 두려면 npm run relay')) : null,
          r.old ? h('p', { class: 'hint' }, '예전 버전 릴레이라 방 현황을 못 봐요. 릴레이를 껐다 다시 켜면 보여요.') : null,
          h('p', { class: 'hint' }, '내 앱 설정(설정 탭 → 서버)에 적힌 서버예요. 테스트 친구도 이 서버로 들어가요.'),
        ),
        h('div', { class: 'card' },
          h('h2', null, '📦 배포 설정 ', h('small', null, 'server.json')),
          o.serverJson ? h('dl', { class: 'kv' },
            h('dt', null, '앱 버전'), h('dd', null, 'v' + o.app.version),
            h('dt', null, '연결'), h('dd', null, o.serverJson.mode === 'supabase' ? 'Supabase' : o.serverJson.relayUrl || '-'),
            h('dt', null, '업데이트'), h('dd', null, o.serverJson.update || h('span', { class: 'pill warn' }, '저장소 없음')),
            h('dt', null, '선물·쿠폰'), h('dd', null, o.cloud ? '서버 지갑 (Supabase)' : o.serverJson.shopRepo || h('span', { class: 'pill warn' }, '저장소 없음')),
          ) : h('div', null,
            h('dl', { class: 'kv' }, h('dt', null, '앱 버전'), h('dd', null, 'v' + o.app.version)),
            h('p', { class: 'notice', style: 'margin-top:10px' }, 'server.json 이 없어요. 지금 개발 앱은 로컬 릴레이로 붙고, 쿠폰·업데이트는 꺼져 있어요. server.example.json 을 복사해서 만들어요.')),
          h('p', { class: 'hint' }, '배포: npm version patch → npm run deploy'),
        ),
        o.cloud ? h('div', { class: 'card' },
          h('h2', null, '☁️ 서버 지갑 ', h('small', null, 'Supabase')),
          o.cloud.error ? h('p', { class: 'notice' }, `서버에 붙지 못했어요: ${o.cloud.error}`) : h('dl', { class: 'kv' },
            h('dt', null, '계정'), h('dd', null, `${o.cloud.users.toLocaleString()}명`),
            h('dt', null, '진행 중'), h('dd', null, `선물 ${o.cloud.gifts}개 · 쿠폰 ${o.cloud.coupons}개`),
            h('dt', null, '상점 가격'), h('dd', null, o.cloud.priceDiff.length ? h('span', { class: 'pill warn' }, `앱과 ${o.cloud.priceDiff.length}개 달라요`) : h('span', { class: 'pill ok' }, '앱과 같아요')),
          ),
          h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn', onclick: () => document.querySelector('[data-tab=coupons]').click() }, '선물·쿠폰 관리하러 가기')),
        ) : h('div', { class: 'card' },
          h('h2', null, '🎁 선물·쿠폰'),
          h('dl', { class: 'kv' },
            h('dt', null, '서명 키'), h('dd', null, c.hasKey ? h('span', { class: 'pill ok' }, '있음') : h('span', { class: 'pill warn' }, '없음')),
            h('dt', null, '앱과 맞나'), h('dd', null, !c.hasKey ? '-' : c.keyMatches ? h('span', { class: 'pill ok' }, '맞음') : h('span', { class: 'pill bad' }, c.serverKey ? 'server.json 공개 키가 달라요' : 'server.json 에 공개 키 없음')),
            h('dt', null, '장부'), h('dd', null, `선물 ${c.gifts}개 · 쿠폰 ${c.codes}개`),
            h('dt', null, '올리기'), h('dd', null, !c.signedAt ? '-' : c.publishedAt >= c.signedAt ? h('span', { class: 'pill ok' }, `올림 ${when(c.publishedAt)}`) : h('span', { class: 'pill warn' }, '안 올린 변경 있음')),
          ),
        ),
        h('div', { class: 'card' },
          h('h2', null, '🧸 테스트 친구'),
          h('div', { class: 'big' }, `${o.friends.online} / ${o.friends.total}`),
          h('p', { class: 'hint' }, '접속 중 / 만든 친구'),
          h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn', onclick: () => document.querySelector('[data-tab=friends]').click() }, '친구 관리하러 가기')),
        ),
      ),
    );
  }

  // ---------- DB 현황 (서버 Supabase 의 숫자) ----------
  const TX_KIND = { buy: '아이템 구매', purchase: '사탕 결제', gift: '선물 받기', coupon: '쿠폰 쓰기', admin: '운영자 지급', refund: '환불' };
  const num = (n) => Number(n || 0).toLocaleString('ko-KR');
  const bytes = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  const DB_LIMIT = 500 * 1048576; // Supabase 무료 요금제 DB 한도
  async function renderStats() {
    const { stats: s } = await get('/api/stats');
    const u = s.users, g = s.groups, c = s.candy, it = s.items, gf = s.gifts;
    const names = new Map(A.shopItems().map((x) => [x.key, x.name]));
    const max = Math.max(1, ...s.daily.map((d) => d.n));
    const kinds = Object.entries(c.tx30 || {}).sort((a, b) => b[1].n - a[1].n);
    const pct = Math.min(100, (s.db.bytes / DB_LIMIT) * 100);
    const providers = Object.entries(u.providers || {}).map(([p, n]) => `${p === 'google' ? 'Google' : p === 'email' ? '메일' : p || '기타'} ${num(n)}`).join(' · ') || '-';
    return h('div', null,
      h('div', { class: 'row', style: 'margin-bottom:12px' },
        h('span', { class: 'hint', style: 'margin:0' }, `${when(Date.parse(s.at))} 기준 · 계정 수에서는 시험 계정(@example.com) ${num(u.dev)}개를 뺐어요`),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn small', onclick: () => refresh(true) }, '새로 고침')),
      h('div', { class: 'grid' },
        h('div', { class: 'card' },
          h('h2', null, '👤 계정'),
          h('div', { class: 'big' }, `${num(u.total)}명`),
          h('dl', { class: 'kv' },
            h('dt', null, '새로 가입'), h('dd', null, `오늘 ${num(u.newToday)} · 7일 ${num(u.new7)} · 30일 ${num(u.new30)}`),
            h('dt', null, '로그인'), h('dd', null, `오늘 ${num(u.loginToday)} · 7일 ${num(u.login7)} · 30일 ${num(u.login30)}`),
            h('dt', null, '로그인 방식'), h('dd', null, providers),
            h('dt', null, '운영자'), h('dd', null, `${num(u.admins)}명`)),
          h('p', { class: 'hint' }, '로그인은 마지막으로 로그인한 때 기준이에요. 켜 둔 앱이 로그인을 이어 가기만 하면 세지 않을 수 있어요.')),
        h('div', { class: 'card' },
          h('h2', null, '📈 최근 14일 가입'),
          h('div', { class: 'bars' }, s.daily.map((d) => h('div', { class: 'bar', title: `${d.d} · ${d.n}명` },
            h('b', null, d.n ? String(d.n) : ''),
            h('i', { style: `height:calc((100% - 28px) * ${(d.n / max).toFixed(3)})` }),
            h('small', null, d.d.slice(8))))),
          h('p', { class: 'hint' }, '한국 시간 기준 날짜예요.')),
        h('div', { class: 'card' },
          h('h2', null, '👥 모임'),
          h('div', { class: 'big' }, `${num(g.total)}개`),
          h('dl', { class: 'kv' },
            h('dt', null, '친구와 함께'), h('dd', null, `${num(g.withFriends)}개 (2명 이상)`),
            h('dt', null, '모임에 든 사람'), h('dd', null, `${num(g.usersInGroup)}명`),
            h('dt', null, '가장 큰 모임'), h('dd', null, `${num(g.biggest)}명`),
            h('dt', null, '새 모임'), h('dd', null, `7일 ${num(g.new7)}개`))),
        h('div', { class: 'card' },
          h('h2', null, '🍬 사탕'),
          h('div', { class: 'big' }, `${num(c.paid + c.free)}개`),
          h('p', { class: 'hint', style: 'margin-top:0' }, `지금 모두가 가진 사탕 (결제 ${num(c.paid)} · 무료 ${num(c.free)}) · 가진 사람 ${num(c.holders)}명`),
          kinds.length ? h('table', null,
            h('tr', null, h('th', null, '최근 30일'), h('th', null, '건수'), h('th', null, '사탕')),
            kinds.map(([k, v]) => { const d = (v.paid || 0) + (v.free || 0); return h('tr', null, h('td', null, TX_KIND[k] || k), h('td', null, num(v.n)), h('td', null, (d > 0 ? '+' : '') + num(d))); }),
          ) : h('p', { class: 'hint' }, '최근 30일 거래가 없어요.'),
          h('p', { class: 'hint' }, `30일 동안 상점에서 산 사람 ${num(c.buyers30)}명 · 사탕을 결제한 사람 ${num(c.payers30)}명`)),
        h('div', { class: 'card' },
          h('h2', null, '🎁 아이템·선물'),
          h('dl', { class: 'kv' },
            h('dt', null, '가진 아이템'), h('dd', null, `${num(it.owned)}개 (30일 동안 산 것 ${num(it.bought30)})`),
            h('dt', null, '상점에 파는 것'), h('dd', null, `${num(it.active)}개`),
            h('dt', null, '선물 받기'), h('dd', null, `${num(gf.claims)}번 (7일 ${num(gf.claims7)})`),
            h('dt', null, '쿠폰 쓰기'), h('dd', null, `${num(gf.redeems)}번 (7일 ${num(gf.redeems7)})`)),
          it.top.length ? h('table', { style: 'margin-top:8px' },
            h('tr', null, h('th', null, '많이 가진 아이템'), h('th', null, '사람')),
            it.top.map((x) => h('tr', null, h('td', null, names.get(x.key) || x.key), h('td', null, num(x.n))))) : null),
        h('div', { class: 'card' },
          h('h2', null, '💾 DB 용량'),
          h('div', { class: 'big' }, bytes(s.db.bytes)),
          h('div', { class: 'meter' }, h('i', { style: `width:${Math.max(1, pct).toFixed(1)}%` })),
          h('p', { class: 'hint', style: 'margin-top:4px' }, `무료 요금제 한도 500 MB 의 ${pct < 0.1 ? '0.1% 미만' : pct.toFixed(1) + '%'}`),
          h('table', { style: 'margin-top:8px' },
            h('tr', null, h('th', null, '큰 표'), h('th', null, '줄'), h('th', null, '크기')),
            s.db.tables.map((t) => h('tr', null, h('td', null, h('span', { class: 'mono' }, t.name)), h('td', null, num(t.rows)), h('td', null, bytes(t.bytes))))),
          h('p', { class: 'hint' }, '줄 수는 DB 가 어림잡은 값이에요. 요청 수·트래픽 같은 사용량은 Supabase 대시보드에서 봐요.')),
      ),
    );
  }

  // ---------- 방 현황 ----------
  async function renderRooms() {
    const o = await get('/api/rooms');
    const r = o.relay;
    const wrap = h('div', null, h('h2', null, '🏠 방 현황 ', h('small', null, r.mode === 'relay' ? r.url : '')));
    if (r.mode === 'supabase') return wrap.appendChild(h('p', { class: 'notice' }, 'Supabase 방식은 서버가 방 목록을 알려 주지 않아서 여기서 볼 수 없어요. 테스트 친구 탭에서 친구가 들어간 방의 접속자는 보여요.')), wrap;
    if (!r.up) {
      wrap.append(h('p', { class: 'notice' }, '릴레이 서버가 꺼져 있어요.'));
      if (r.local) wrap.append(h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn primary', onclick: action(() => post('/api/relay/start'), '릴레이를 켰어요') }, '릴레이 켜기')));
      return wrap;
    }
    if (!r.rooms) return wrap.appendChild(h('p', { class: 'notice' }, '이 릴레이는 방 현황을 알려 주지 않아요 (예전 버전이거나 다른 PC 의 릴레이). 이 PC 에서 릴레이를 껐다가 npm run relay 로 다시 켜면 보여요.')), wrap;
    const bots = new Set(o.friendIds);
    const total = r.rooms.reduce((n, x) => n + x.members.length, 0);
    wrap.append(h('p', { class: 'hint', style: 'margin:-6px 0 14px' }, `방 ${r.rooms.length}개 · 접속 ${total}명 · 릴레이 켠 지 ${r.startedAt ? ago(r.startedAt) : '-'} · `,
      r.auth ? h('span', { class: 'pill ok' }, '계정 확인 켬') : h('span', { class: 'pill warn', title: '앱이 적은 id 를 그대로 믿어요. 상용 배포에서는 켜야 해요' }, '계정 확인 꺼짐')));
    // 관리자(이 PC 의 뽈뽈)가 들어가 있는 방을 맨 위로. 아무도 없어서 릴레이에 방이 없어도 자리는 보여 준다
    const rooms = r.rooms.slice();
    const my = o.myRoom;
    if (my) {
      const i = rooms.findIndex((x) => x.code === my.code);
      if (i > 0) rooms.unshift(rooms.splice(i, 1)[0]);
      if (i < 0) rooms.unshift({ code: my.code, members: [] });
    }
    if (!rooms.length) wrap.append(h('div', { class: 'card empty' }, '지금 열린 방이 없어요'));
    const giftTo = (id) => h('button', { class: 'btn small ghost', title: '이 사람에게 선물', onclick: () => { pendingGift = [id]; document.querySelector('[data-tab=coupons]').click(); } }, '🎁');
    for (const room of rooms) {
      const isMine = !!(my && room.code === my.code);
      const meIn = room.members.some((m) => m.id === o.me);
      wrap.append(h('div', { class: 'card room' + (isMine ? ' mine' : '') },
        isMine ? h('div', { class: 'mine-badge' }, '📍 관리자가 있는 방', meIn ? null : h('small', null, ' · 내 앱은 지금 접속 안 됨')) : null,
        h('h3', null, isMine && my.name ? h('span', null, my.name) : null, h('span', { class: 'mono' }, room.code), h('span', { class: 'pill' }, `${room.members.length}명`)),
        room.members.length ? null : h('p', { class: 'hint', style: 'margin:0' }, '지금 아무도 없어요'),
        h('div', { class: 'members' }, room.members.map((m) => h('div', { class: 'member' + (m.id === o.me ? ' me' : '') },
          pet(m.appearance, 's'),
          h('div', { class: 'who' },
            h('b', null, m.name || '(익명)', m.tag ? h('span', { class: 'tagno' }, '#' + m.tag) : null, m.id === o.me ? h('span', { class: 'tag' }, '나') : null, bots.has(m.id) ? h('span', { class: 'tag bot' }, '테스트') : null, r.auth && m.acct ? h('span', { class: 'tag acct', title: '로그인한 계정으로 확인됨' }, '계정') : null, r.auth && !m.acct ? h('span', { class: 'tag guest', title: '계정 없이 이 PC 에서 들어옴 (개발용)' }, '손님') : null),
            h('small', { class: 'st-' + m.status }, `${STATUS[m.status] || m.status || '-'} · ${m.since ? ago(m.since) + '째' : ''}`)),
          !o.cloud || m.acct ? giftTo(m.id) : null, // 서버 지갑: 계정이 확인된 사람에게만 (손님·예전 id 는 계정이 아니다)
        ))),
      ));
    }
    return wrap;
  }

  // ---------- 테스트 친구 ----------
  let room = '';
  const sayMode = {}; // 친구별로 고른 "말하기/쪽지/공지/추천곡"
  async function renderFriends() {
    const o = await get('/api/friends');
    const groups = o.me.groups || [];
    if (!room) room = o.me.code || (groups[0] && groups[0].code) || '';
    const roomSel = h('select', { onchange: (e) => { room = e.target.value === '*' ? '' : e.target.value; if (e.target.value === '*') askRoom(); } },
      groups.map((g) => h('option', { value: g.code, selected: g.code === room }, `${g.name} (${g.code})${g.code === o.me.code ? ' · 지금 내 방' : ''}`)),
      room && !groups.some((g) => g.code === room) ? h('option', { value: room, selected: true }, room) : null,
      h('option', { value: '*' }, '코드 직접 적기…'));
    const online = o.friends.filter((f) => f.online).length;

    const head = h('div', { class: 'card' },
      h('h2', null, '🧸 테스트 친구 ', h('small', null, `${o.server} · 접속 ${online}/${o.friends.length}명`)),
      h('div', { class: 'row' },
        h('b', null, '들어갈 방'), roomSel,
        h('button', { class: 'btn primary', onclick: action(() => post('/api/friends/connect-all', { code: room }), '모두 들여보냈어요') }, '모두 들여보내기'),
        h('button', { class: 'btn', onclick: action(() => post('/api/friends/disconnect-all'), '모두 내보냈어요') }, '모두 내보내기'),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn', onclick: () => editFriend(null) }, '＋ 친구 만들기'),
      ),
      h('p', { class: 'hint' }, '친구는 진짜 모임 참가자처럼 들어와요: 내 화면에 펫이 나타나고, 추천곡이 LP 에 올라가고, 쪽지에 답장하고, 내기 초대에 참가해요. ',
        h('b', null, '자동'), '을 켜 두면 가끔 혼자 말하고 상태를 바꿔요. 관리 페이지를 끄면 모두 나가요.'),
    );

    const cards = h('div', { class: 'friends' }, o.friends.map((f) => friendCard(f, o)));
    const log = h('div', { class: 'card' }, h('h3', null, '📜 친구들 기록'),
      h('div', { class: 'log' }, o.logs.length ? o.logs.slice().reverse().map((l) => h('div', null, h('time', null, new Date(l.ts).toTimeString().slice(0, 8)), h('b', null, l.who), l.text)) : h('div', { class: 'empty' }, '아직 없어요')));
    return h('div', null, head, cards, log);
  }

  function askRoom() {
    const input = h('input', { type: 'text', placeholder: '예: K7P2QX', maxlength: 16 });
    modal('모임 코드 적기', h('div', { class: 'row' }, input), () => {
      const v = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!/^[A-Z0-9]{4,16}$/.test(v)) throw new Error('모임 코드는 영문·숫자 4~16자예요');
      room = v;
    });
    input.focus();
  }

  function friendCard(f, o) {
    const id = f.key;
    const conn = !f.online ? h('span', { class: 'pill off' }, '나가 있음')
      : f.conn === 'online' ? h('span', { class: 'pill ok' }, h('span', { class: 'dot' }), `접속 · ${f.code}`)
        : f.conn === 'error' ? h('span', { class: 'pill bad', title: f.connDetail }, '연결 안 됨')
          : h('span', { class: 'pill warn' }, '연결 중…');
    const act = (action2, arg, done) => action(() => post(`/api/friends/${id}/act`, { action: action2, arg }), done);
    const mode = sayMode[id] || 'say';
    const input = h('input', { type: 'text', maxlength: mode === 'note' || mode === 'notice' ? 200 : 60, placeholder: { say: '말풍선으로 할 말', note: '나에게 보낼 쪽지', notice: '모임 공지 (비우면 내리기)', song: '곡 제목 - 가수 (비우면 내리기)' }[mode] });
    const sendText = action(async () => {
      const v = input.value.trim();
      if (mode === 'song') {
        const [title, artist] = v.split(/\s+-\s+/);
        await post(`/api/friends/${id}/act`, { action: 'song', arg: v ? { title, artist: artist || '' } : null });
      } else {
        if (!v && mode === 'say') throw new Error('할 말을 적어 주세요');
        await post(`/api/friends/${id}/act`, { action: mode, arg: v });
      }
      input.value = '';
    }, '했어요');
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) sendText(); });
    const statusSel = h('select', { onchange: (e) => act('status', e.target.value, '상태를 바꿨어요')() },
      Object.entries(STATUS).map(([k, v]) => h('option', { value: k, selected: f.status === k }, v)));

    return h('div', { class: 'card friend' + (f.online ? '' : ' offline') },
      h('div', { class: 'head' },
        pet(f.look),
        h('div', { style: 'flex:1;min-width:0' },
          h('div', { class: 'row' }, h('span', { class: 'name' }, f.name), conn),
          h('div', { class: 'msg' }, f.msg ? `“${f.msg}”` : '한마디 없음', f.song ? ` · 🎵 ${f.song.title}${f.song.artist ? ' - ' + f.song.artist : ''}` : ''),
        ),
        f.online
          ? h('button', { class: 'btn', onclick: action(() => post(`/api/friends/${id}/disconnect`), `${f.name}이(가) 나갔어요`) }, '나가기')
          : h('button', { class: 'btn primary', onclick: action(() => post(`/api/friends/${id}/connect`, { code: room }), `${f.name}이(가) 들어갔어요`) }, '들어가기'),
      ),
      h('div', { class: 'ctl online-only' },
        statusSel,
        h('button', { class: 'btn small', title: '나에게 손 흔들기', onclick: act('wave', null, '👋') }, '👋 인사'),
        h('button', { class: 'btn small', title: '내 펫을 배트로 날리기 (내가 온라인이고 날리기를 허용했을 때)', onclick: act('bonk', null, '⚾ 딱!') }, '⚾ 나 치기'),
        h('button', { class: 'btn small', title: '커피 내기 걸기 (사다리)', onclick: act('bet', 'ladder', '내기를 걸었어요') }, '🪜 사다리 내기'),
        h('button', { class: 'btn small', title: '커피 내기 걸기 (10초 맞추기)', onclick: act('bet', 'timer', '내기를 걸었어요') }, '⏱️ 10초 내기'),
      ),
      h('div', { class: 'say online-only' },
        h('select', { onchange: (e) => { sayMode[id] = e.target.value; refresh(true); } },
          [['say', '💬 말하기'], ['note', '✉️ 쪽지'], ['notice', '📌 공지'], ['song', '🎵 추천곡']].map(([k, v]) => h('option', { value: k, selected: mode === k }, v))),
        input,
        h('button', { class: 'btn small primary', onclick: sendText }, '보내기'),
      ),
      h('div', { class: 'row' },
        h('label', { class: 'check', title: '가끔 혼자 말하고 상태를 바꿔요' },
          h('input', { type: 'checkbox', checked: f.auto, onchange: action(() => post(`/api/friends/${id}`, { auto: !f.auto })) }), '자동'),
        f.online && f.peers.length ? h('span', { class: 'hint', style: 'margin:0' }, `같이 있는 사람: ${f.peers.map((p) => p.name).join(', ')}`) : null,
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn small ghost', onclick: () => editFriend(f) }, '✏️ 고치기'),
        h('button', { class: 'btn small ghost danger', onclick: () => confirmBox(`${f.name}을(를) 지울까요?`, () => del(`/api/friends/${id}`), '지웠어요') }, '🗑'),
      ),
    );
  }

  // 친구 만들기·고치기: 외형을 고르면 바로 그림이 바뀐다
  async function editFriend(f) {
    const cat = (await loadCatalog()).catalog;
    const look = A.sanitize(f ? f.look : { species: 'rabbit' });
    const allItems = (await loadCatalog()).shop.map((x) => x.key);
    const preview = h('div', { class: 'preview' });
    const name = h('input', { type: 'text', maxlength: 8, value: f ? f.name : '', placeholder: '8자까지' });
    const msg = h('input', { type: 'text', maxlength: 40, value: f ? f.msg : '', placeholder: '오늘 한마디' });
    const song = h('input', { type: 'text', maxlength: 100, value: f && f.song ? f.song.title + (f.song.artist ? ' - ' + f.song.artist : '') : '', placeholder: '곡 제목 - 가수 (없어도 돼요)' });
    const auto = h('input', { type: 'checkbox', checked: f ? f.auto : true });
    const draw = () => preview.replaceChildren(pet(look, 'l'), h('button', { class: 'btn small', onclick: () => { Object.assign(look, A.randomAppearance(Math.random, allItems)); rebuild(); } }, '🎲 아무렇게나'));
    const slots = h('div', { class: 'form' });

    function colorPick(key) {
      return h('span', { class: 'colors' }, cat.cloth.map((c) => h('button', {
        type: 'button', title: c.name, class: look[key] === c.id ? 'on' : '', style: `background:${c.swatch}`,
        onclick: () => { look[key] = c.id; rebuild(); },
      })));
    }
    function select(key, list) {
      return h('select', { onchange: (e) => { look[key] = e.target.value; rebuild(); } },
        list.map((x) => h('option', { value: x.id, selected: look[key] === x.id }, x.name + (x.price ? ' 💎' : ''))));
    }
    function rebuild() {
      Object.assign(look, A.sanitize(look));
      const noColor = (slot) => { const it = cat[slot].find((x) => x.id === look[slot]); return !it || it.noColor || look[slot] === 'none'; };
      slots.replaceChildren(
        h('label', null, '동물'), select('species', cat.species),
        h('label', null, '옷'), h('div', { class: 'slot' }, select('outfit', cat.outfit), noColor('outfit') ? null : colorPick('outfitColor')),
        h('label', null, '모자'), h('div', { class: 'slot' }, select('hat', cat.hat), noColor('hat') ? null : colorPick('hatColor')),
        h('label', null, '소품'), h('div', { class: 'slot' }, select('acc', cat.acc), noColor('acc') ? null : colorPick('accColor')),
        h('label', null, '효과'), select('fx', cat.fx),
        h('label', null, '방망이'), select('bat', cat.bat),
      );
      draw();
    }
    rebuild();
    const body = h('div', { class: 'editor' }, preview, h('div', null,
      h('div', { class: 'form' }, h('label', null, '이름'), name, h('label', null, '한마디'), msg, h('label', null, '추천곡'), song,
        h('label', null, '자동 행동'), h('label', { class: 'check' }, auto, '가끔 혼자 말하고 상태를 바꿔요')),
      h('hr', { style: 'border:0;border-top:1.5px dashed rgba(58,42,37,.2);margin:14px 0' }),
      slots,
      h('p', { class: 'hint' }, '💎 는 상점 아이템이에요. 테스트 친구는 다 쓸 수 있어요.'),
    ));
    modal(f ? `${f.name} 고치기` : '테스트 친구 만들기', body, async () => {
      const [title, artist] = song.value.trim().split(/\s+-\s+/);
      const v = { name: name.value.trim(), look, msg: msg.value.trim(), song: song.value.trim() ? { title, artist: artist || '' } : null, auto: auto.checked };
      if (!v.name) throw new Error('이름을 적어 주세요');
      if (f) await post(`/api/friends/${f.key}`, v); else await post('/api/friends', v);
      toast(f ? '고쳤어요' : `${v.name}을(를) 만들었어요. [들어가기]를 누르면 방에 들어가요`);
    });
    name.focus();
  }

  // ---------- 선물·쿠폰 ----------
  let pendingGift = null; // 방 현황에서 🎁 를 누르면 그 사람을 골라 둔 채로 연다

  // 사람 고르기: 찾기 + 목록(그림·이름#꼬리표·어디서 봤는지). 목록에 없는 사람은 ID 를 붙여 넣어 더한다
  function peoplePicker(people, selected, emptyText) {
    const chosen = new Set(selected || []);
    const extra = new Map(); // 직접 넣은 ID
    const known = new Map(people.map((p) => [p.id, p]));
    const search = h('input', { type: 'text', placeholder: '이름·꼬리표·모임으로 찾기' });
    const list = h('div', { class: 'people' });
    const summary = h('div', { class: 'chosen' });
    const idInput = h('input', { type: 'text', placeholder: '목록에 없는 사람: 사용자 ID 붙여 넣기', class: 'mono' });
    const label = (p) => `${p.name || '(이름 없음)'}#${p.tag}`;
    function draw() {
      const qv = search.value.trim().toLowerCase();
      const rows = people.filter((p) => !qv || [p.name, p.tag, ...p.where].join(' ').toLowerCase().includes(qv));
      list.replaceChildren(...(rows.length ? rows.map((p) => h('label', { class: 'person' + (chosen.has(p.id) ? ' on' : '') },
        h('input', { type: 'checkbox', checked: chosen.has(p.id), onchange: (e) => { if (e.target.checked) chosen.add(p.id); else chosen.delete(p.id); draw(); } }),
        pet(p.appearance, 's'),
        h('span', { class: 'who' },
          h('b', null, p.name || '(이름 없음)', h('span', { class: 'tagno' }, '#' + p.tag), p.me ? h('span', { class: 'tag' }, '나') : null, p.test ? h('span', { class: 'tag bot' }, '테스트') : null),
          h('small', null, p.online ? h('span', { class: 'st-online' }, '● 접속 중 ') : null, p.where.join(' · ') || (p.me ? '이 PC' : ''))),
      )) : [h('div', { class: 'empty' }, qv ? '찾는 사람이 없어요' : emptyText || '아직 본 사람이 없어요')]));
      const all = [...chosen].map((id) => known.get(id) || extra.get(id) || { id, name: '', tag: id.slice(0, 6) });
      summary.replaceChildren(all.length
        ? h('span', null, h('b', null, `${all.length}명: `), all.map((p) => h('span', { class: 'pill', style: 'margin:0 4px 4px 0' }, label(p),
          h('button', { class: 'x', title: '빼기', onclick: () => { chosen.delete(p.id); draw(); } }, '✕'))))
        : h('span', { class: 'hint', style: 'margin:0' }, '아직 아무도 안 골랐어요'));
    }
    search.addEventListener('input', draw);
    const addId = h('button', { class: 'btn small', onclick: () => {
      const id = idInput.value.trim();
      if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) return toast('사용자 ID 가 아니에요 (앱 설정 파일의 profile.id)', true);
      if (!known.has(id)) extra.set(id, { id, name: '(ID 직접)', tag: id.slice(0, 6) });
      chosen.add(id);
      idInput.value = '';
      draw();
    } }, '더하기');
    draw();
    const box = h('div', { class: 'picker' }, search, list, summary, h('div', { class: 'row' }, idInput, addId));
    box.values = () => [...chosen];
    return box;
  }

  // 아이템 고르기 (칸별)
  const SLOT_NAMES = { species: '캐릭터', outfit: '옷', hat: '모자', acc: '소품', fx: '효과', bat: '방망이' };
  function itemPicker(cat) {
    const box = h('div', { class: 'items' });
    let last = '';
    for (const it of cat.shop) {
      if (it.slot !== last) { last = it.slot; box.append(h('div', { class: 'slotname' }, SLOT_NAMES[it.slot] || it.slot)); }
      box.append(h('label', null, h('input', { type: 'checkbox', value: it.key }), it.name));
    }
    box.values = () => [...box.querySelectorAll('input:checked')].map((x) => x.value);
    return box;
  }

  async function renderCoupons() {
    const [o, cat] = await Promise.all([get('/api/coupons'), loadCatalog()]);
    if (o.mode === 'cloud') return renderCloud(o, cat);
    const people = (await get('/api/people')).people;
    const byId = new Map(people.map((p) => [p.id, p]));
    const nameOf = (id) => { const p = byId.get(id); return p ? `${p.name || '(이름 없음)'}#${p.tag}${p.me ? ' (나)' : ''}` : id.slice(0, 8) + '…'; };
    const c = o.check;
    const wrap = h('div', null);

    // 상태
    const status = h('div', { class: 'card' }, h('h2', null, '🔑 서명 키와 올리기'));
    if (!c.hasKey) {
      status.append(h('p', null, '선물·쿠폰을 만들려면 먼저 서명 키가 있어야 해요. 키는 coupons/ 폴더에만 있고 git·배포본에는 들어가지 않아요.'),
        h('button', { class: 'btn primary', onclick: action(() => post('/api/coupons/init'), '서명 키를 만들었어요') }, '서명 키 만들기'));
    } else {
      const snippet = JSON.stringify({ shop: { key: c.publicKey, github: c.repo || '계정/저장소' } }, null, 2);
      status.append(
        h('dl', { class: 'kv' },
          h('dt', null, '공개 키'), h('dd', null, h('span', { class: 'mono' }, c.publicKey.slice(0, 28) + '…'), copyBtn(c.publicKey)),
          h('dt', null, '앱과 맞나'), h('dd', null, c.keyMatches ? h('span', { class: 'pill ok' }, 'server.json 의 shop.key 와 같아요') : h('span', { class: 'pill bad' }, c.serverKey ? 'server.json 의 공개 키가 달라요' : 'server.json 에 공개 키가 없어요')),
          h('dt', null, '올릴 곳'), h('dd', null, c.repo ? h('span', { class: 'mono' }, c.repo) : h('span', { class: 'pill warn' }, '저장소 없음')),
          h('dt', null, '마지막 올림'), h('dd', null, c.publishedAt ? when(c.publishedAt) : '아직 없음', c.signedAt > c.publishedAt ? h('span', { class: 'pill warn', style: 'margin-left:6px' }, '안 올린 변경 있음') : null),
        ),
        c.keyMatches ? null : h('div', null, h('p', { class: 'hint' }, '앱은 server.json 의 공개 키로 서명을 확인한 목록만 믿어요. 아래를 server.json 에 넣고 앱을 다시 묶어 나눠 줘요.'), h('pre', { class: 'snippet' }, snippet), copyBtn(snippet, '📋 복사')),
        h('div', { class: 'row', style: 'margin-top:12px' },
          h('button', { class: 'btn primary', disabled: !c.repo, onclick: () => confirmBox(`${c.repo} 에 coupons.json 을 올릴까요? 앱들이 20분 안에 받아 가요.`, () => post('/api/coupons/publish'), 'GitHub 에 올렸어요') }, '⬆ GitHub 에 올리기'),
          h('span', { class: 'hint' }, '선물·쿠폰을 만들거나 내린 뒤에 올려야 앱에 반영돼요 (gh 로그인 필요).')),
      );
    }
    wrap.append(status);
    if (!c.hasKey) return wrap;

    // 선물 보내기
    const preset = pendingGift || (o.me.id ? [o.me.id] : []);
    const fromRoom = !!pendingGift;
    pendingGift = null;
    const gPick = peoplePicker(people, preset);
    const gTo = h('select', null, h('option', { value: 'pick' }, '골라서'), h('option', { value: 'all' }, '모두에게'));
    gTo.addEventListener('change', () => { gPick.hidden = gTo.value !== 'pick'; });
    const gAmount = h('input', { type: 'number', min: 0, max: 1000000, value: 300 });
    const gItems = itemPicker(cat);
    const gTitle = h('input', { type: 'text', maxlength: 40, placeholder: '출석 보상' });
    const gMsg = h('input', { type: 'text', maxlength: 200, placeholder: '받을 때 보이는 메시지 (없어도 돼요)' });
    const gFrom = h('input', { type: 'text', maxlength: 20, value: '운영자' });
    const gUntil = h('input', { type: 'date' });
    const giftCard = h('div', { class: 'card' }, h('h2', null, '🎁 선물 보내기 ', h('small', null, '쿠폰함에 바로 들어가요')),
      h('div', { class: 'form' },
        h('label', null, '받는 사람'), h('div', null, h('div', { class: 'row', style: 'margin-bottom:8px' }, gTo), gPick),
        h('label', null, '사탕'), h('div', { class: 'row' }, gAmount, '🍬'),
        h('label', null, '아이템'), gItems,
        h('label', null, '제목'), gTitle,
        h('label', null, '메시지'), gMsg,
        h('label', null, '보내는 이'), gFrom,
        h('label', null, '받을 기한'), h('div', { class: 'row' }, gUntil, h('span', { class: 'hint', style: 'margin:0' }, '비우면 기한 없음')),
      ),
      h('div', { class: 'row end', style: 'margin-top:12px' }, h('button', { class: 'btn primary', onclick: action(async () => {
        const to = gTo.value === 'all' ? '*' : gPick.values();
        if (to !== '*' && !to.length) throw new Error('받는 사람을 골라 주세요');
        await post('/api/coupons/gift', { to, amount: Number(gAmount.value) || 0, items: gItems.values(), title: gTitle.value, msg: gMsg.value, from: gFrom.value, until: endOfDay(gUntil.value) });
      }, '선물을 만들었어요. GitHub 에 올리면 앱에 도착해요') }, '선물 만들기')),
    );
    wrap.append(giftCard);
    if (fromRoom) setTimeout(() => giftCard.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);

    // 쿠폰 코드
    const cCode = h('input', { type: 'text', maxlength: 32, placeholder: '비우면 무작위 12자리 (추천). 직접 정하면 10자 이상' });
    const cAmount = h('input', { type: 'number', min: 0, max: 1000000, value: 500 });
    const cItems = itemPicker(cat);
    const cTitle = h('input', { type: 'text', maxlength: 40, placeholder: '쿠폰' });
    const cUntil = h('input', { type: 'date' });
    const cTo = peoplePicker(people, [], '아직 본 사람이 없어요');
    wrap.append(h('div', { class: 'card' }, h('h2', null, '🎟️ 쿠폰 코드 만들기 ', h('small', null, '앱의 쿠폰함에서 코드를 넣으면 받아요')),
      h('div', { class: 'form' },
        h('label', null, '코드'), cCode,
        h('label', null, '사탕'), h('div', { class: 'row' }, cAmount, '🍬'),
        h('label', null, '아이템'), cItems,
        h('label', null, '제목'), cTitle,
        h('label', null, '쓸 수 있는 기한'), h('div', { class: 'row' }, cUntil, h('span', { class: 'hint', style: 'margin:0' }, '비우면 기한 없음')),
        h('label', null, '이 사람만'), h('div', null, h('p', { class: 'hint', style: 'margin:0 0 6px' }, '아무도 안 고르면 누구나 쓸 수 있어요 (한 사람당 한 번)'), cTo),
      ),
      h('div', { class: 'row end', style: 'margin-top:12px' }, h('button', { class: 'btn primary', onclick: action(async () => {
        const r = await post('/api/coupons/code', { code: cCode.value, amount: Number(cAmount.value) || 0, items: cItems.values(), title: cTitle.value, until: endOfDay(cUntil.value), to: cTo.values() });
        if (r.code.warning) toast(`쿠폰 코드 ${r.code.code} 를 만들었지만 맞히기 쉬워 보여요: ${r.code.warning}. 비워 두고 무작위 코드를 쓰는 게 안전해요`, true);
        else toast(`쿠폰 코드 ${r.code.code} 를 만들었어요. GitHub 에 올려야 쓸 수 있어요`);
      }) }, '쿠폰 만들기')),
    ));

    // 목록
    const l = o.ledger;
    const itemNames = new Map(cat.shop.map((x) => [x.key, x.name]));
    const what = (x) => [x.amount ? `🍬 ${x.amount.toLocaleString()}` : '', ...x.items.map((k) => itemNames.get(k) || k)].filter(Boolean).join(' + ');
    const removeBtn = (x) => h('button', { class: 'btn small danger', onclick: () => confirmBox(`"${x.title}" 을(를) 내릴까요? 이미 받은 사람 것은 그대로예요.`, () => del(`/api/coupons/${x.id}`), '내렸어요. GitHub 에 올리면 앱에서도 사라져요') }, '내리기');
    wrap.append(h('div', { class: 'card' }, h('h2', null, `📋 선물 ${l.gifts.length}개`),
      l.gifts.length ? h('table', null, h('tr', null, h('th', null, '제목'), h('th', null, '받는 사람'), h('th', null, '내용'), h('th', null, '만든 때'), h('th', null, '기한'), h('th', null, '')),
        l.gifts.slice().reverse().map((g) => h('tr', null, h('td', null, h('b', null, g.title), g.msg ? h('div', { class: 'hint' }, g.msg) : null),
          h('td', null, g.to === '*' ? '모두' : g.to.map(nameOf).join(', ')),
          h('td', null, what(g)), h('td', null, when(g.ts)), h('td', null, g.until ? when(g.until) : '-'), h('td', null, removeBtn(g)))))
        : h('div', { class: 'empty' }, '아직 없어요')));
    wrap.append(h('div', { class: 'card' }, h('h2', null, `🎟️ 쿠폰 ${l.codes.length}개`),
      l.codes.length ? h('table', null, h('tr', null, h('th', null, '코드'), h('th', null, '제목'), h('th', null, '내용'), h('th', null, '기한'), h('th', null, '전용'), h('th', null, '')),
        l.codes.slice().reverse().map((x) => h('tr', null, h('td', null, h('span', { class: 'code' }, x.code), copyBtn(x.code), x.kdf ? null : h('div', { class: 'hint bad' }, '예전 방식이라 앱에서 안 받아요. 내리고 다시 만들어 주세요')), h('td', null, x.title), h('td', null, what(x)),
          h('td', null, x.until ? when(x.until) : '-'), h('td', null, x.to ? x.to.map(nameOf).join(', ') : '누구나'), h('td', null, removeBtn(x)))))
        : h('div', { class: 'empty' }, '아직 없어요')));
    return wrap;
  }

  // ---------- 서버 지갑 (Supabase) ----------
  // 사탕·아이템·선물·쿠폰이 서버 계정에 있다. 앱은 로그인한 계정의 지갑을 쓴다
  const acctLabel = (a) => `${a.name || '(이름 없음)'}#${a.tag}`;
  const acctIcon = (a) => h('span', { class: 'acct-ico' + (a.dev ? ' dev' : '') }, a.dev ? '🧪' : a.provider === 'google' ? 'G' : '👤');
  const acctLogin = (a) => (a.dev ? '개발용 테스트 계정' : [a.provider === 'google' ? 'Google' : a.provider || '-', a.email].filter(Boolean).join(' · '));

  // 계정 고르기 (single 이면 한 명만)
  function accountPicker(accounts, single) {
    const chosen = new Set();
    const known = new Map(accounts.map((a) => [a.id, a]));
    const search = h('input', { type: 'text', placeholder: '이름이나 #꼬리표로 찾기' });
    const list = h('div', { class: 'people' });
    const summary = h('div', { class: 'chosen' });
    function draw() {
      const qv = search.value.trim().toLowerCase().replace(/^#/, '');
      const rows = accounts.filter((a) => !qv || `${a.name} ${a.tag}`.toLowerCase().includes(qv));
      list.replaceChildren(...(rows.length ? rows.map((a) => h('label', { class: 'person' + (chosen.has(a.id) ? ' on' : '') },
        h('input', { type: single ? 'radio' : 'checkbox', checked: chosen.has(a.id), onchange: (e) => { if (single) chosen.clear(); if (e.target.checked) chosen.add(a.id); else chosen.delete(a.id); draw(); } }),
        acctIcon(a),
        h('span', { class: 'who' },
          h('b', null, a.name || '(이름 없음)', h('span', { class: 'tagno' }, '#' + a.tag), a.dev ? h('span', { class: 'tag bot' }, '개발') : null),
          h('small', null, `🍬 ${(a.paid + a.free).toLocaleString()} · ${a.lastSignIn ? '최근 접속 ' + when(a.lastSignIn) : '접속 기록 없음'}`)),
      )) : [h('div', { class: 'empty' }, qv ? '찾는 계정이 없어요' : '아직 가입한 계정이 없어요')]));
      const all = [...chosen].map((id) => known.get(id)).filter(Boolean);
      summary.replaceChildren(all.length
        ? h('span', null, single ? null : h('b', null, `${all.length}명: `), all.map((a) => h('span', { class: 'pill', style: 'margin:0 4px 4px 0' }, acctLabel(a),
          h('button', { class: 'x', title: '빼기', onclick: () => { chosen.delete(a.id); draw(); } }, '✕'))))
        : h('span', { class: 'hint', style: 'margin:0' }, '아직 아무도 안 골랐어요'));
    }
    search.addEventListener('input', draw);
    draw();
    const box = h('div', { class: 'picker' }, search, list, summary);
    box.values = () => [...chosen];
    box.pick = (ids) => { if (single) chosen.clear(); for (const id of ids) if (known.has(id)) chosen.add(id); draw(); };
    return box;
  }

  let acctQuery = ''; // 계정 목록 찾기 (서버에서 찾는다)
  async function renderCloud(o, cat) {
    const all = (await post('/api/coupons/accounts', { q: '' })).accounts;
    const shown = acctQuery ? (await post('/api/coupons/accounts', { q: acctQuery })).accounts : all;
    const byId = new Map([...all, ...shown].map((a) => [a.id, a]));
    const nameOf = (id) => { const a = byId.get(id); return a ? acctLabel(a) : id.slice(0, 8) + '…'; };
    const itemNames = new Map(cat.shop.map((x) => [x.key, x.name]));
    const what = (x) => [x.amount ? `🍬 ${x.amount.toLocaleString()}` : '', ...x.items.map((k) => itemNames.get(k) || k)].filter(Boolean).join(' + ');
    const live = (x) => !x.until || x.until > Date.now();
    const s = o.summary;
    const wrap = h('div', null);

    // 상태
    const diff = s.priceDiff || [];
    wrap.append(h('div', { class: 'card' }, h('h2', null, '☁️ 서버 지갑 ', h('small', null, 'Supabase')),
      h('dl', { class: 'kv' },
        h('dt', null, '서버'), h('dd', null, h('span', { class: 'mono' }, s.url)),
        h('dt', null, '계정'), h('dd', null, `${s.users.toLocaleString()}명`),
        h('dt', null, '진행 중'), h('dd', null, `선물 ${s.gifts}개 · 쿠폰 ${s.coupons}개`),
        h('dt', null, '상점 가격'), h('dd', null, diff.length ? h('span', { class: 'pill warn' }, `앱과 ${diff.length}개 달라요`) : h('span', { class: 'pill ok' }, '앱과 같아요')),
      ),
      diff.length ? h('div', { style: 'margin-top:10px' },
        h('table', null, h('tr', null, h('th', null, '아이템'), h('th', null, '앱'), h('th', null, '서버')),
          diff.slice(0, 12).map((d) => h('tr', null, h('td', null, d.name), h('td', null, d.app == null ? '없음' : `🍬 ${d.app}`), h('td', null, d.server == null ? '없음' : typeof d.server === 'number' ? `🍬 ${d.server}` : d.server)))),
        diff.length > 12 ? h('p', { class: 'hint' }, `…외 ${diff.length - 12}개`) : null,
        h('div', { class: 'row', style: 'margin-top:10px' },
          h('button', { class: 'btn primary', onclick: () => confirmBox(`서버의 상점 가격을 ${HOSTED ? '이 페이지를 올릴 때의 ' : '지금 '}앱(appearance.js)에 맞출까요? 앱에서 빠진 아이템은 판매만 멈추고, 이미 가진 사람 것은 그대로예요.`, () => post('/api/coupons/sync-prices'), '서버 가격을 앱에 맞췄어요') }, '서버 가격을 앱에 맞추기'),
          h('span', { class: 'hint', style: 'margin:0' }, '물건 값은 서버가 정해요. 앱만 고치면 앱에 보이는 값과 실제로 빠지는 값이 달라져요.'))) : null,
      h('p', { class: 'hint' }, '선물·쿠폰·지급은 만들자마자 서버에 들어가요 (GitHub 에 올릴 필요 없어요). 앱은 상점을 열거나 20분마다 받아 가요.'),
      HOSTED && HOSTED.version ? h('p', { class: 'hint' }, `가격 비교는 이 페이지에 묶인 앱 v${HOSTED.version} 기준이에요. 앱 가격을 바꿨으면 npm run admin:publish 로 페이지도 다시 올려요.`) : null,
    ));

    // 선물 보내기
    const gPick = accountPicker(all);
    const fromRoom = pendingGift;
    pendingGift = null;
    if (fromRoom) gPick.pick(fromRoom);
    const gTo = h('select', null, h('option', { value: 'pick' }, '골라서'), h('option', { value: 'all' }, '모두에게'));
    gTo.addEventListener('change', () => { gPick.hidden = gTo.value !== 'pick'; });
    const gAmount = h('input', { type: 'number', min: 0, max: 1000000, value: 300 });
    const gItems = itemPicker(cat);
    const gTitle = h('input', { type: 'text', maxlength: 40, placeholder: '출석 보상' });
    const gMsg = h('input', { type: 'text', maxlength: 200, placeholder: '받을 때 보이는 메시지 (없어도 돼요)' });
    const gFrom = h('input', { type: 'text', maxlength: 20, value: '운영자' });
    const gUntil = h('input', { type: 'date' });
    const giftCard = h('div', { class: 'card' }, h('h2', null, '🎁 선물 보내기 ', h('small', null, '받는 사람의 쿠폰함에 들어가요')),
      h('div', { class: 'form' },
        h('label', null, '받는 사람'), h('div', null, h('div', { class: 'row', style: 'margin-bottom:8px' }, gTo, h('span', { class: 'hint', style: 'margin:0' }, '모두에게: 지금 있는 계정과 기한 안에 새로 가입한 계정 모두')), gPick),
        h('label', null, '사탕'), h('div', { class: 'row' }, gAmount, '🍬', h('span', { class: 'hint', style: 'margin:0' }, '무료 사탕으로 들어가요')),
        h('label', null, '아이템'), gItems,
        h('label', null, '제목'), gTitle,
        h('label', null, '메시지'), gMsg,
        h('label', null, '보내는 이'), gFrom,
        h('label', null, '받을 기한'), h('div', { class: 'row' }, gUntil, h('span', { class: 'hint', style: 'margin:0' }, '비우면 기한 없음')),
      ),
      h('div', { class: 'row end', style: 'margin-top:12px' }, h('button', { class: 'btn primary', onclick: action(async () => {
        const to = gTo.value === 'all' ? '*' : gPick.values();
        if (to !== '*' && !to.length) throw new Error('받는 사람을 골라 주세요');
        await post('/api/coupons/gift', { to, amount: Number(gAmount.value) || 0, items: gItems.values(), title: gTitle.value, msg: gMsg.value, from: gFrom.value, until: endOfDay(gUntil.value) });
      }, '선물을 보냈어요') }, '선물 보내기')),
    );

    // 사탕 넣어 주기 (선물함을 거치지 않고 바로)
    function grantBox(a) {
      const amount = h('input', { type: 'number', min: 0, max: 1000000, value: 100 });
      const items = itemPicker(cat);
      const memo = h('input', { type: 'text', maxlength: 60, placeholder: '운영자 지급 (거래 기록에 남아요)' });
      modal(`🍬 ${acctLabel(a)} 에게 바로 넣기`, h('div', { class: 'form' },
        h('label', null, '사탕'), h('div', { class: 'row' }, amount, '🍬', h('span', { class: 'hint', style: 'margin:0' }, '무료 사탕으로 들어가요')),
        h('label', null, '아이템'), items,
        h('label', null, '메모'), memo,
      ), async () => {
        await post('/api/coupons/grant', { userId: a.id, amount: Number(amount.value) || 0, items: items.values(), memo: memo.value });
        toast(`${acctLabel(a)} 에게 넣었어요`);
      });
    }

    // 계정 목록
    const qInput = h('input', { type: 'text', value: acctQuery, placeholder: '이름이나 #꼬리표(4자리)', onkeydown: (e) => { if (e.key === 'Enter') { acctQuery = qInput.value.trim(); refresh(true); } } });
    wrap.append(h('div', { class: 'card' }, h('h2', null, `👤 계정 ${acctQuery ? `"${acctQuery}" ${shown.length}명` : `${s.users.toLocaleString()}명`}`, h('small', null, '최근 가입 200명까지')),
      h('div', { class: 'row', style: 'margin-bottom:10px' }, qInput,
        h('button', { class: 'btn', onclick: () => { acctQuery = qInput.value.trim(); refresh(true); } }, '찾기'),
        acctQuery ? h('button', { class: 'btn ghost', onclick: () => { acctQuery = ''; refresh(true); } }, '전체 보기') : null),
      shown.length ? h('table', null, h('tr', null, h('th', null, '계정'), h('th', null, '로그인'), h('th', null, '사탕'), h('th', null, '가입'), h('th', null, '최근 접속'), h('th', null, '')),
        shown.map((a) => h('tr', null,
          h('td', null, h('div', { class: 'acct' }, acctIcon(a), h('b', null, a.name || '(이름 없음)', h('span', { class: 'tagno' }, '#' + a.tag)), a.dev ? h('span', { class: 'tag bot' }, '개발') : null, a.admin ? h('span', { class: 'tag' }, '운영자') : null)),
          h('td', null, acctLogin(a)),
          h('td', null, h('b', null, `🍬 ${(a.paid + a.free).toLocaleString()}`), h('div', { class: 'hint', style: 'margin:0' }, `유료 ${a.paid.toLocaleString()} · 무료 ${a.free.toLocaleString()}`)),
          h('td', null, when(a.createdAt)), h('td', null, a.lastSignIn ? when(a.lastSignIn) : '-'),
          h('td', { class: 'nowrap' },
            h('button', { class: 'btn small', onclick: () => grantBox(a) }, '🍬 넣기'),
            h('button', { class: 'btn small ghost', title: '이 사람에게 선물', onclick: () => { gTo.value = 'pick'; gPick.hidden = false; gPick.pick([a.id]); giftCard.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, '🎁')))))
        : h('div', { class: 'empty' }, acctQuery ? '찾는 계정이 없어요' : '아직 가입한 계정이 없어요'),
    ));
    wrap.append(giftCard);
    if (fromRoom) setTimeout(() => giftCard.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);

    // 쿠폰 코드
    const cCode = h('input', { type: 'text', maxlength: 32, placeholder: '비우면 무작위 12자리 (추천). 직접 정하면 10자 이상' });
    const cAmount = h('input', { type: 'number', min: 0, max: 1000000, value: 500 });
    const cItems = itemPicker(cat);
    const cTitle = h('input', { type: 'text', maxlength: 40, placeholder: '쿠폰' });
    const cUntil = h('input', { type: 'date' });
    const cMax = h('input', { type: 'number', min: 1, max: 1000000, placeholder: '비우면 제한 없음' });
    const cTo = accountPicker(all);
    wrap.append(h('div', { class: 'card' }, h('h2', null, '🎟️ 쿠폰 코드 만들기 ', h('small', null, '앱의 쿠폰함에서 코드를 넣으면 받아요')),
      h('div', { class: 'form' },
        h('label', null, '코드'), cCode,
        h('label', null, '사탕'), h('div', { class: 'row' }, cAmount, '🍬'),
        h('label', null, '아이템'), cItems,
        h('label', null, '제목'), cTitle,
        h('label', null, '쓸 수 있는 기한'), h('div', { class: 'row' }, cUntil, h('span', { class: 'hint', style: 'margin:0' }, '비우면 기한 없음')),
        h('label', null, '선착순'), h('div', { class: 'row' }, cMax, '명', h('span', { class: 'hint', style: 'margin:0' }, '한 사람은 한 번만 받아요')),
        h('label', null, '이 사람만'), h('div', null, h('p', { class: 'hint', style: 'margin:0 0 6px' }, '아무도 안 고르면 누구나 쓸 수 있어요'), cTo),
      ),
      h('div', { class: 'row end', style: 'margin-top:12px' }, h('button', { class: 'btn primary', onclick: action(async () => {
        const r = await post('/api/coupons/code', { code: cCode.value, amount: Number(cAmount.value) || 0, items: cItems.values(), title: cTitle.value, until: endOfDay(cUntil.value), maxUses: cMax.value || null, to: cTo.values() });
        if (r.code.warning) toast(`쿠폰 코드 ${r.code.code} 를 만들었지만 맞히기 쉬워 보여요: ${r.code.warning}. 비워 두고 무작위 코드를 쓰는 게 안전해요`, true);
        else toast(`쿠폰 코드 ${r.code.code} 를 만들었어요. 바로 쓸 수 있어요`);
      }) }, '쿠폰 만들기')),
    ));

    // 목록 (내리기 = 기한을 지금으로. 이미 받은 사람 것은 그대로)
    const state = (x) => (live(x) ? h('span', { class: 'pill ok' }, '진행 중') : h('span', { class: 'pill off' }, '끝남'));
    const expireBtn = (kind, x) => (live(x) ? h('button', { class: 'btn small danger', onclick: () => confirmBox(`"${x.title}" 을(를) 내릴까요? 이미 받은 사람 것은 그대로예요.`, () => post(`/api/coupons/${x.id}/expire`, { kind }), '내렸어요') }, '내리기') : null);
    const g = o.gifts;
    wrap.append(h('div', { class: 'card' }, h('h2', null, `📋 선물 ${g.length}개 `, h('small', null, `진행 중 ${g.filter(live).length}개`)),
      g.length ? h('table', null, h('tr', null, h('th', null, '제목'), h('th', null, '받는 사람'), h('th', null, '내용'), h('th', null, '받음'), h('th', null, '만든 때'), h('th', null, '기한'), h('th', null, ''), h('th', null, '')),
        g.map((x) => h('tr', { class: live(x) ? '' : 'dim' }, h('td', null, h('b', null, x.title), x.msg ? h('div', { class: 'hint', style: 'margin:0' }, x.msg) : null),
          h('td', null, x.toAll ? '모두' : x.to.map(nameOf).join(', ')),
          h('td', null, what(x)), h('td', null, x.toAll ? `${x.claims}명` : `${x.claims} / ${x.to.length}명`), h('td', null, when(x.ts)), h('td', null, x.until ? when(x.until) : '-'),
          h('td', null, state(x)), h('td', null, expireBtn('gift', x)))))
        : h('div', { class: 'empty' }, '아직 없어요')));
    const c = o.coupons;
    wrap.append(h('div', { class: 'card' }, h('h2', null, `🎟️ 쿠폰 ${c.length}개 `, h('small', null, `진행 중 ${c.filter(live).length}개`)),
      c.length ? h('table', null, h('tr', null, h('th', null, '코드'), h('th', null, '제목'), h('th', null, '내용'), h('th', null, '쓴 사람'), h('th', null, '기한'), h('th', null, '전용'), h('th', null, ''), h('th', null, '')),
        c.map((x) => h('tr', { class: live(x) ? '' : 'dim' },
          h('td', { class: 'nowrap' }, x.code ? [h('span', { class: 'code' }, x.code), copyBtn(x.code)] : h('span', { class: 'hint', style: 'margin:0' }, '(코드 기록 없음)')),
          h('td', null, x.title), h('td', null, what(x)), h('td', null, x.maxUses ? `${x.uses} / ${x.maxUses}명` : `${x.uses}명`),
          h('td', null, x.until ? when(x.until) : '-'), h('td', null, x.to.length ? x.to.map(nameOf).join(', ') : '누구나'),
          h('td', null, state(x)), h('td', null, expireBtn('coupon', x)))))
        : h('div', { class: 'empty' }, '아직 없어요')));
    return wrap;
  }

  // ---------- 창 ----------
  function modal(title, body, onOk) {
    const close = () => bg.remove();
    const ok = h('button', { class: 'btn primary' }, '저장');
    ok.addEventListener('click', async () => {
      ok.disabled = true;
      try { await onOk(); close(); refresh(true); } catch (err) { toast(err.message, true); } finally { ok.disabled = false; }
    });
    const bg = h('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } },
      h('div', { class: 'card modal' }, h('h2', null, title), body,
        h('div', { class: 'row end', style: 'margin-top:16px' }, h('button', { class: 'btn', onclick: close }, '닫기'), ok)));
    document.body.append(bg);
    bg.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  }
  function confirmBox(text, fn, done) {
    const bg = h('div', { class: 'modal-bg' });
    const close = () => bg.remove();
    const yes = h('button', { class: 'btn primary', onclick: async () => {
      yes.disabled = true;
      try { await fn(); close(); if (done) toast(done); refresh(true); } catch (err) { close(); toast(err.message, true); }
    } }, '네');
    bg.append(h('div', { class: 'card modal', style: 'width:min(440px,100%)' }, h('p', { style: 'margin:0 0 14px;font-weight:700' }, text),
      h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: close }, '아니요'), yes)));
    document.body.append(bg);
    yes.focus();
  }

  // ---------- 서버 방식: 로그인 화면·탭 ----------
  function showLogin(msg) {
    if (!HOSTED) return;
    tab = 'coupons'; // 로그인 칸은 선물·쿠폰 탭 자리에 그린다 (3초 자동 새로 고침도 안 한다)
    document.getElementById('tabs').hidden = true;
    document.getElementById('who').replaceChildren();
    for (const b of document.querySelectorAll('.modal-bg')) b.remove();
    const email = h('input', { type: 'email', autocomplete: 'username', placeholder: 'operator@example.com', value: (session && session.email) || '' });
    const pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: '비밀번호' });
    const go = h('button', { class: 'btn primary', type: 'submit' }, '로그인');
    const form = h('form', { class: 'card login', onsubmit: async (e) => {
      e.preventDefault();
      go.disabled = true;
      try { await login(email.value.trim(), pw.value); startHosted(); } catch (err) { toast(err.message, true); } finally { go.disabled = false; }
    } },
    h('h2', null, '🔐 운영자 로그인'),
    msg ? h('p', { class: 'notice' }, msg) : null,
    h('div', { class: 'form' }, h('label', null, '메일'), email, h('label', null, '비밀번호'), pw),
    h('div', { class: 'row end', style: 'margin-top:12px' }, go),
    h('p', { class: 'hint' }, '운영자 명단에 있는 계정만 들어올 수 있어요. 계정 추가: 이 PC 에서 npm run admin:user -- add 메일'));
    for (const s of document.querySelectorAll('.tab')) s.hidden = s.id !== 'tab-coupons';
    document.getElementById('tab-coupons').replaceChildren(form);
    (email.value ? pw : email).focus();
  }
  function startHosted() {
    // 이 PC 에 묶인 탭(개요·방 현황·테스트 친구)은 서버 페이지에 없다
    for (const b of document.querySelectorAll('#tabs button')) { b.hidden = b.dataset.tab !== 'coupons' && b.dataset.tab !== 'stats'; b.classList.toggle('on', b.dataset.tab === 'stats'); }
    document.getElementById('tabs').hidden = false;
    document.getElementById('who').replaceChildren(h('span', { class: 'hint', style: 'margin:0' }, session.email),
      h('button', { class: 'btn small ghost', onclick: logout }, '로그아웃'));
    tab = 'stats';
    for (const s of document.querySelectorAll('.tab')) s.hidden = s.id !== 'tab-stats';
    refresh(true);
  }

  if (HOSTED) {
    if (session) startHosted(); else showLogin();
  } else if (!TOKEN) {
    document.getElementById('tab-overview').replaceChildren(h('div', { class: 'notice' }, '관리 페이지는 npm run admin 이 알려 준 주소로 열어 주세요.'));
  } else {
    refresh(true);
  }
})();
