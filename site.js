/*
 * 뽈뽈 소개 페이지. 캐릭터는 앱과 같은 코드(shared/art.js, render.js)로 그린다.
 * render.js 의 mount 는 바뀐 부분만 고쳐서, 효과 애니메이션이 프레임마다 다시 시작하지 않는다.
 * 릴리스 정보는 올릴 때 넣어 둔 releases.js 를 먼저 쓰고, GitHub API 로 최신을 받으면 바꾼다
 * (회사처럼 여럿이 IP 하나를 쓰면 API 횟수 제한(1시간 60번)에 걸릴 수 있어서 둘 다 둔다).
 * 원격에서 온 글(릴리스 설명)은 textContent 로만 넣는다.
 */
(function () {
  'use strict';
  const D = window.PetData;
  const A = window.PetAppearance;
  const Art = window.PetArt;
  const R = window.PetRender;
  const SITE = window.PPOL_SITE || {};
  const REPO = SITE.repo || '2tvnyb864r-boop/deskpet-releases';
  const GH = `https://github.com/${REPO}`;
  const MAC_CMD = `curl -fsSL ${GH}/releases/latest/download/install-mac.sh | bash`;
  const REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // ---------- 알림·복사 ----------
  let toastTimer = 0;
  function toast(text) {
    const t = $('#toast');
    t.textContent = text;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래로 */ }
    const ta = el('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
  async function copyMac() {
    toast((await copy(MAC_CMD)) ? '복사했어요. 터미널에 붙여 넣고 Enter 를 누르세요' : '복사하지 못했어요. 명령을 직접 선택해 복사해 주세요');
  }

  // ---------- 운영체제와 받기 단추 ----------
  function detectOS() {
    const p = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '').toLowerCase();
    const ua = navigator.userAgent.toLowerCase();
    // iPad 사파리는 맥이라고 알려 오므로 터치 화면이면 모바일로 본다
    if (/iphone|ipad|android/.test(ua) || (/mac/.test(p) && navigator.maxTouchPoints > 1)) return 'mobile';
    if (p.includes('win') || ua.includes('windows')) return 'win';
    if (p.includes('mac') || ua.includes('mac os')) return 'mac';
    return 'other';
  }
  const OS = detectOS();
  function showOS(os) {
    for (const b of $$('.os-tabs button')) { b.classList.toggle('on', b.dataset.os === os); b.setAttribute('aria-pressed', String(b.dataset.os === os)); }
    for (const p of $$('.install')) p.hidden = p.dataset.pane !== os;
  }
  for (const b of $$('.os-tabs button')) b.addEventListener('click', () => showOS(b.dataset.os));

  // ---------- 접은 섹션 ----------
  // 메뉴·단추로 #설치 같은 곳에 가면 그 섹션이 접혀 있어도 펼친다 (스크롤보다 먼저 펼쳐야 자리가 맞는다)
  function reveal(hash) {
    let t = null;
    try { t = hash && hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null; } catch { t = null; }
    if (!t) return;
    for (let d = t.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
    const own = t.querySelector(':scope > details.fold');
    if (own) own.open = true;
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a) reveal(a.getAttribute('href'));
  });
  window.addEventListener('hashchange', () => reveal(location.hash));
  reveal(location.hash);
  showOS(OS === 'mac' ? 'mac' : 'win');

  $('#mac-cmd').textContent = MAC_CMD;
  $('#copy-cmd').addEventListener('click', copyMac);
  $('#all-releases').href = `${GH}/releases`;

  function wireDownloads(latest) {
    const exe = latest && latest.assets.find((x) => /^DeskPet-Setup-.*\.exe$/i.test(x.name));
    const winUrl = exe ? exe.url : `${GH}/releases/latest`;
    const ver = latest ? latest.tag.replace(/^v/, '') : '';
    $('#dl-win').href = winUrl;

    const main = $('#dl-main');
    const other = $('#dl-other');
    main.onclick = null;
    main.textContent = '';
    if (OS === 'win') {
      main.href = winUrl;
      main.append('윈도우용 받기');
      if (ver) main.appendChild(el('small', '', `v${ver}`));
      other.textContent = 'macOS 에서 설치하기';
      other.href = '#install';
      other.onclick = () => showOS('mac');
    } else if (OS === 'mac') {
      main.href = '#install';
      main.append('macOS 에 설치하기');
      if (ver) main.appendChild(el('small', '', `v${ver}`));
      main.onclick = () => { copyMac(); showOS('mac'); };
      other.textContent = '윈도우용 받기';
      other.href = winUrl;
    } else {
      main.href = '#install';
      main.append('설치 방법 보기');
      other.hidden = true;
    }
    if (ver) $('#dl-note').textContent = `v${ver} · 윈도우 10·11, macOS 12 이상 · 무료 · 사내 시험판`;
  }

  // ---------- 업데이트 기록 ----------
  function noteLines(body) {
    return String(body || '').split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^[-*•]\s+/.test(l))
      .map((l) => l.replace(/^[-*•]\s+/, '').replace(/\*\*|`/g, ''));
  }
  function fmtDate(iso) {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
  }
  function renderReleases(list) {
    const box = $('#timeline');
    box.textContent = '';
    if (!list.length) { box.appendChild(el('p', 'sub', '아직 올라온 버전이 없어요.')); return; }
    list.forEach((r, i) => {
      // 최신 버전만 펼쳐 두고 지난 버전은 접어 둔다 (제목을 누르면 펼쳐진다)
      const item = el('details', 'rel');
      item.open = i === 0;
      const h = el('h3', '', r.tag);
      h.appendChild(el('span', '', fmtDate(r.date)));
      const sum = el('summary');
      sum.appendChild(h);
      item.appendChild(sum);
      const lines = noteLines(r.body);
      if (lines.length) {
        const ul = el('ul');
        for (const l of lines) ul.appendChild(el('li', '', l));
        item.appendChild(ul);
      } else {
        item.appendChild(el('p', '', i === list.length - 1 ? '처음 공개한 버전이에요.' : '바뀐 점 안내가 없는 버전이에요.'));
      }
      box.appendChild(item);
    });
  }
  function useReleases(list) {
    const clean = (list || []).filter((r) => r && r.tag && !r.draft && !r.prerelease);
    renderReleases(clean.slice(0, 8));
    wireDownloads(clean[0] || null);
  }
  useReleases(window.PPOL_RELEASES || []);

  (async () => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 6000);
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=20`, { headers: { Accept: 'application/vnd.github+json' }, signal: ctl.signal });
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data) || !data.length) return;
      useReleases(data.map((r) => ({
        tag: String(r.tag_name || ''), date: r.published_at || r.created_at || '', body: r.body || '', draft: !!r.draft, prerelease: !!r.prerelease,
        assets: (r.assets || []).map((x) => ({ name: String(x.name || ''), url: String(x.browser_download_url || ''), size: Number(x.size) || 0 }))
          .filter((x) => x.url.startsWith(`${GH}/releases/download/`)),
      })));
    } catch { /* 넣어 둔 정보로 충분 */ } finally { clearTimeout(timer); }
  })();

  const frameOf = (anim, t0, now) => Math.floor(((now - t0) / 1000) * D.ANIMATIONS[anim].fps);

  // ---------- 첫 화면: 작업표시줄 위의 펫들 ----------
  const SAYINGS = ['점심 뭐 먹지', '커피 내기 할 사람', '그림 퀴즈 하자', '회의 다녀올게요', '퇴근까지 세 시간', '안녕', '졸려', '방금 그거 봤어?'];
  const CAST = [
    { name: '나', a: { species: 'bear', hat: 'cap', hatColor: 'blue' } },
    { name: '말랑', a: { species: 'rabbit', acc: 'flower', accColor: 'pink' } },
    { name: '두부', a: { species: 'coffee' } },
    { name: '콩이', a: { species: 'chick', hat: 'sprout', hatColor: 'green' } },
    { name: '몽글', a: { species: 'ghost', fx: 'hearts' } },
    { name: '돌돌', a: { species: 'rock' } },
  ];

  // 작업표시줄 오른쪽 시계 (지금 시각)
  function clock() {
    const d = new Date();
    const h = d.getHours();
    $('#clock').textContent = `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  clock();
  setInterval(clock, 10000);

  const desk = $('#desk');
  const stage = $('#stage');
  const pets = CAST.map((c, i) => {
    const node = el('div', 'pet');
    const art = el('div', 'art');
    const bubble = el('div', 'bubble');
    node.append(bubble, art, el('span', 'tag', c.name));
    // 이름표·말풍선은 머리 바로 위에 (캐릭터마다 키가 다르다)
    node.style.setProperty('--head', `${((1 - R.headTop(c.a)) * 100 + 3).toFixed(1)}%`);
    stage.appendChild(node);
    const p = { a: A.sanitize(c.a), node, art, bubble, x: 0, dir: i % 2 ? -1 : 1, state: 'idle', until: 0, t0: 0, sayUntil: 0, speed: rand(0.5, 0.75), placed: false };
    node.addEventListener('click', () => setState(p, 'jump', performance.now()));
    return p;
  });

  let W = 0;
  let S = 84;
  function layout() {
    W = stage.clientWidth;
    S = Math.round(Math.max(56, Math.min(96, desk.clientWidth * 0.13)));
    const shown = W < 520 ? 3 : pets.length;
    pets.forEach((p, i) => {
      p.node.hidden = i >= shown;
      p.node.style.setProperty('--s', S + 'px');
      if (!p.placed) { p.x = (W - S) * (0.04 + i * 0.18); p.placed = true; }
      p.x = Math.max(0, Math.min(W - S, p.x));
    });
  }
  new ResizeObserver(layout).observe(desk);
  layout();

  function setState(p, state, now) {
    p.state = state; p.t0 = now;
    const an = D.ANIMATIONS[state];
    if (state === 'walk') { p.until = now + rand(2200, 5200); if (Math.random() < 0.4) p.dir = -p.dir; }
    else if (state === 'idle') p.until = now + rand(1500, 4000);
    else p.until = now + (an.frames.length / an.fps) * 1000;
  }
  function say(p, text) {
    p.bubble.textContent = text;
    p.bubble.classList.add('on');
    p.sayUntil = performance.now() + 2600;
  }

  // 화면 밖에 있으면 프레임 루프를 아예 멈추고, 다시 보이면 이어 돌린다
  function loop(step) {
    let raf = 0;
    let on = false;
    const frame = (now) => { if (!on) return; step(now); raf = requestAnimationFrame(frame); };
    return (want) => {
      if (want === on) return;
      on = want;
      if (on) raf = requestAnimationFrame(frame);
      else cancelAnimationFrame(raf);
    };
  }

  let nextSay = performance.now() + 2000;
  let last = 0;
  function tick(now) {
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    const live = pets.filter((p) => !p.node.hidden);
    if (!REDUCED && now > nextSay) { say(pick(live), pick(SAYINGS)); nextSay = now + rand(3500, 6500); }
    for (const p of live) {
      if (now > p.until) {
        if (REDUCED) setState(p, 'idle', now);
        else if (p.state === 'walk') setState(p, Math.random() < 0.15 ? pick(['jump', 'wave']) : 'idle', now);
        else setState(p, Math.random() < 0.65 ? 'walk' : 'idle', now);
      }
      if (p.state === 'walk') {
        p.x += p.dir * p.speed * dt * 0.06;
        if (p.x <= 0) { p.x = 0; p.dir = 1; }
        if (p.x >= W - S) { p.x = W - S; p.dir = -1; }
      }
      if (p.sayUntil && now > p.sayUntil) { p.bubble.classList.remove('on'); p.sayUntil = 0; }
      // 서 있을 때는 같은 값을 다시 쓰지 않는다
      const tx = `translateX(${p.x.toFixed(1)}px)`;
      if (p.tx !== tx) { p.tx = tx; p.node.style.transform = tx; }
      const blink = p.state === 'idle' && (now % 4200) < 160;
      const anim = blink ? 'blink' : p.state;
      R.mount(p.art, p.a, anim, blink ? 0 : frameOf(anim, p.t0, now), p.state === 'walk' ? p.dir : 0, S, {});
    }
  }
  const runDesk = loop(tick);
  new IntersectionObserver((es) => { last = 0; runDesk(es[es.length - 1].isIntersecting); }).observe(desk);

  // ---------- 캐릭터 입혀 보기 ----------
  const ALL_SHOP = A.shopItems().map((x) => x.key);
  const DICTS = { species: D.SPECIES, hat: D.HATS, outfit: D.OUTFITS, acc: D.ACCESSORIES, fx: D.EFFECTS };
  const COLOR_OF = { hat: 'hatColor', outfit: 'outfitColor', acc: 'accColor' };
  let me = A.sanitize({ species: 'rabbit', hat: 'beanie', hatColor: 'yellow', acc: 'flower', accColor: 'pink' });
  let slot = 'species';
  let pv = { anim: 'idle', t0: performance.now(), loopUntil: 0 };

  function play(anim) {
    const now = performance.now();
    pv = { anim, t0: now, loopUntil: anim === 'walk' ? now + 3200 : anim === 'sleep' ? now + 4500 : 0 };
  }
  for (const b of $$('.acts [data-anim]')) b.addEventListener('click', () => play(b.dataset.anim));
  $('#preview').addEventListener('click', () => play('jump'));
  $('#dice').addEventListener('click', () => { me = A.randomAppearance(Math.random, ALL_SHOP); play('jump'); renderAll(); });

  function previewLoop(now) {
    const an = D.ANIMATIONS[pv.anim];
    let idx = frameOf(pv.anim, pv.t0, now);
    if (an.loop) { if (pv.loopUntil && now > pv.loopUntil) play('idle'); }
    else if (idx >= an.frames.length) { play('idle'); idx = 0; }
    const blink = pv.anim === 'idle' && (now % 3600) < 150;
    R.mount(previewBox, me, blink ? 'blink' : pv.anim, blink ? 0 : idx, pv.anim === 'walk' ? 1 : 0, 200, {});
  }

  function renderName() {
    const sp = D.SPECIES[me.species];
    $('#preview-name').textContent = sp.name;
    $('#preview-desc').textContent = sp.price ? `${sp.desc} · 사탕 ${sp.price}` : '';
  }

  function renderGrid() {
    const grid = $('#pick-grid');
    grid.textContent = '';
    const dict = DICTS[slot];
    const ids = slot === 'species' ? D.SPECIES_ORDER : Object.keys(dict);
    for (const id of ids) {
      const it = dict[id];
      const cell = el('button', 'cell' + (me[slot] === id ? ' on' : '') + (id === 'none' ? ' none' : ''));
      cell.type = 'button';
      cell.title = it.desc || it.name;
      const th = el('div', 'thumb');
      if (id === 'none') th.textContent = '없음';
      else {
        const extra = COLOR_OF[slot] && me[slot] !== id ? { [COLOR_OF[slot]]: it.defaultColor || me[COLOR_OF[slot]] } : {};
        th.innerHTML = Art.svg(A.sanitize(Object.assign({}, me, { [slot]: id }, extra)), 'idle', 0, 0, {});
      }
      cell.appendChild(th);
      if (id !== 'none') cell.appendChild(el('span', 'nm', it.name));
      if (it.price) cell.appendChild(el('span', 'pr', `사탕 ${it.price}`));
      cell.addEventListener('click', () => {
        me = Object.assign({}, me, { [slot]: id });
        if (COLOR_OF[slot] && it.defaultColor) me[COLOR_OF[slot]] = it.defaultColor;
        me = A.sanitize(me);
        play(slot === 'species' ? 'jump' : 'wave');
        renderAll();
      });
      grid.appendChild(cell);
    }
  }

  function renderColors() {
    const box = $('#colors');
    const key = COLOR_OF[slot];
    const item = DICTS[slot] && DICTS[slot][me[slot]];
    box.textContent = '';
    if (!key || !item || me[slot] === 'none' || item.noColor) { box.hidden = true; return; }
    box.hidden = false;
    for (const [id, c] of Object.entries(D.CLOTH_COLORS)) {
      const b = el('button', me[key] === id ? 'on' : '');
      b.type = 'button';
      b.title = c.name;
      b.setAttribute('aria-label', c.name);
      b.style.background = c.ramp[1];
      b.addEventListener('click', () => { me = A.sanitize(Object.assign({}, me, { [key]: id })); renderAll(); });
      box.appendChild(b);
    }
  }

  function renderAll() { renderName(); renderGrid(); renderColors(); }
  for (const b of $$('.tabs button')) {
    b.addEventListener('click', () => {
      slot = b.dataset.slot;
      for (const x of $$('.tabs button')) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }
      renderGrid(); renderColors();
    });
  }
  renderAll();

  // 미리보기도 화면에 보이고 캐릭터 섹션이 펼쳐져 있을 때만 돌린다
  const previewBox = $('#preview');
  const previewFold = previewBox.closest('details');
  const runPreview = loop(previewLoop);
  let previewSeen = false;
  const syncPreview = () => runPreview(previewSeen && (!previewFold || previewFold.open));
  new IntersectionObserver((es) => { previewSeen = es[es.length - 1].isIntersecting; syncPreview(); }).observe(previewBox);
  if (previewFold) previewFold.addEventListener('toggle', syncPreview);
  // 처음 한 번은 바로 그려 둔다 (화면 밖이어도 빈칸이 되지 않게)
  previewLoop(performance.now());
})();
