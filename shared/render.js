// 브라우저 전용: 컨테이너에 캐릭터 SVG 를 그리고, 트레이 아이콘용 PNG 를 만든다.
(function (root) {
  'use strict';
  const A = root.PetAppearance;
  const Art = root.PetArt;

  // 펫 크기 설정(2·3·4) → 화면 픽셀
  const SIZES = { 2: 80, 3: 104, 4: 136 };
  const sizeFor = (scale) => SIZES[scale] || SIZES[3];

  // 매 프레임 불리므로 외형 검사·문자열 만들기는 외형 객체마다 한 번만 한다 (상태가 오면 새 객체가 된다)
  const clean = new WeakMap();
  function sanitized(appearance) {
    if (!appearance || typeof appearance !== 'object') { const a = A.sanitize(appearance); return { a, json: JSON.stringify(a) }; }
    let c = clean.get(appearance);
    if (!c) { const a = A.sanitize(appearance); c = { a, json: JSON.stringify(a) }; clean.set(appearance, c); }
    return c;
  }

  // 이미 그려 둔 SVG 를 새 SVG 와 같아지게 고친다. 통째로 갈아 끼우면 상점 아이템의 SMIL 애니메이션이
  // 새로 시작하면서 한 프레임 동안 멈춘 모습이 보인다 (프레임이 바뀔 때마다 끊겨 보임). 그래서 바뀐 속성만 고치고
  // 그대로인 <animate> 는 손대지 않아 계속 돌게 둔다. 자식은 순서대로 맞추고, 종류가 다르면 그 자리만 바꾼다
  function morph(a, b) {
    for (const at of b.attributes) {
      if (a.getAttributeNS(at.namespaceURI, at.localName) !== at.value) a.setAttributeNS(at.namespaceURI, at.name, at.value);
    }
    for (const at of [...a.attributes]) {
      if (!b.hasAttributeNS(at.namespaceURI, at.localName)) a.removeAttributeNS(at.namespaceURI, at.localName);
    }
    // 자세가 바뀌면(점프의 발 접기, 팔 올리기) 중간에 요소가 늘거나 준다. 순서대로만 맞추면 그 뒤의 요소가
    // 모두 한 칸씩 밀려 엉뚱한 요소끼리 고쳐지고, 뒤쪽 효과(하트·음표 등)의 <animate> 가 바뀌어 다시 시작한다.
    // 그래서 앞에서부터, 뒤에서부터 같은 종류끼리 먼저 맞추고 가운데만 넣고 뺀다
    const prev = [...a.childNodes];
    const next = [...b.childNodes];
    const same = (x, y) => x.nodeType === y.nodeType && x.nodeName === y.nodeName;
    let head = 0;
    while (head < prev.length && head < next.length && same(prev[head], next[head])) head++;
    let tail = 0;
    while (tail < prev.length - head && tail < next.length - head && same(prev[prev.length - 1 - tail], next[next.length - 1 - tail])) tail++;
    const pairs = [];
    for (let i = 0; i < head; i++) pairs.push([prev[i], next[i]]);
    for (let i = 1; i <= tail; i++) pairs.push([prev[prev.length - i], next[next.length - i]]);
    // 가운데: 같은 자리끼리 맞추고, 종류가 다르거나 남으면 바꾸거나 넣거나 뺀다
    const pm = prev.slice(head, prev.length - tail);
    const nm = next.slice(head, next.length - tail);
    const anchor = tail ? prev[prev.length - tail] : null;
    for (let i = 0; i < nm.length; i++) {
      const x = pm[i];
      const y = nm[i];
      if (x && same(x, y)) pairs.push([x, y]);
      else if (x) a.replaceChild(y, x);
      else a.insertBefore(y, anchor);
    }
    for (let i = nm.length; i < pm.length; i++) a.removeChild(pm[i]);
    for (const [x, y] of pairs) {
      if (x.nodeType === 1) morph(x, y);
      else if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue;
    }
  }
  const tpl = document.createElement('template');

  // 같은 프레임·표정·시선이면 다시 그리지 않는다
  // opts: { face: 표정 이름, look: { x, y } (-1~1) }
  function mount(container, appearance, anim, index, facing, px, opts) {
    const { a, json } = sanitized(appearance);
    const frames = A.data.ANIMATIONS[anim] ? A.data.ANIMATIONS[anim].frames.length : 1;
    const look = opts && opts.look ? Math.round(opts.look.x * 4) + ',' + Math.round(opts.look.y * 4) : '';
    const key = json + '|' + anim + '|' + (index % frames) + '|' + facing + '|' + px + '|' + (opts && opts.face || '') + '|' + look;
    if (container._petKey === key) return;
    container._petKey = key;
    // svg() 는 허용 목록 id 와 고정 색만으로 만든 문자열이라 innerHTML 로 넣어도 안전하다
    const o = opts && opts.look ? { face: opts.face, look: { x: Math.round(opts.look.x * 4) / 4, y: Math.round(opts.look.y * 4) / 4 } } : Object.assign({}, opts);
    // 상점 아이템의 반짝임·흔들림 위상 (그리기 열쇠에는 넣지 않는다). 고쳐 그릴 때는 처음 그린 시각을 그대로 써서
    // <animate> 의 begin 이 바뀌지 않게 한다 (SVG 의 시계는 처음 넣은 때부터 가므로 새로 생긴 애니메이션도 위상이 맞는다)
    const old = container.childNodes.length === 1 && container._petT0 ? container.firstChild : null;
    o.clock = old ? container._petT0 : Date.now();
    const html = Art.svg(a, anim, index, facing, o).replace('width="100" height="100"', `width="${px}" height="${px}"`);
    if (old && old.nodeName === 'svg') {
      tpl.innerHTML = html;
      const fresh = tpl.content.firstChild;
      if (fresh && fresh.nodeName === 'svg') { morph(old, fresh); return; }
    }
    container.innerHTML = html;
    container._petT0 = o.clock;
  }

  // 머리 꼭대기 (0~1 비율, 이름표·말풍선 배치용)
  function headTop(appearance) {
    return Art.anchors(appearance).headTop / 100;
  }

  // 캐릭터 전체가 들어오게 잘라 PNG data URL 로 (트레이 아이콘). 동물마다 키가 달라 자르는 범위도 다르다
  function iconDataUrl(appearance, size) {
    size = size || 32;
    const a = A.sanitize(appearance);
    const top = Art.anchors(a).headTop;
    const box = Math.max(62, 98 - top);
    const vb = `${50 - box / 2} ${97 - box} ${box} ${box}`;
    const svg = Art.svg(a, 'idle', 0, 0)
      .replace('viewBox="0 0 100 100" width="100" height="100"', `viewBox="${vb}" width="${size}" height="${size}"`);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        c.getContext('2d').drawImage(img, 0, 0, size, size);
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }

  // 모임 대화를 꺼 둔 표시: 말풍선 + 빨간 금지 표시 (이름표 왼쪽·친구 목록에 같이 쓴다. 고정 문자열)
  const MUTE_ICON =
    '<svg viewBox="0 0 20 20" width="100%" height="100%" aria-hidden="true">' +
    '<circle cx="10" cy="10" r="9" fill="#fff"/>' +
    '<path d="M6.3 5.3 H13.7 A2.2 2.2 0 0 1 15.9 7.5 V11.1 A2.2 2.2 0 0 1 13.7 13.3 H9.6 L6.9 15.4 V13.3 H6.3 A2.2 2.2 0 0 1 4.1 11.1 V7.5 A2.2 2.2 0 0 1 6.3 5.3 Z" fill="#fffdf7" stroke="#3a2a25" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<circle cx="7.4" cy="9.3" r=".95" fill="#3a2a25"/><circle cx="10" cy="9.3" r=".95" fill="#3a2a25"/><circle cx="12.6" cy="9.3" r=".95" fill="#3a2a25"/>' +
    '<circle cx="10" cy="10" r="8.2" fill="none" stroke="#e5484d" stroke-width="2"/>' +
    '<path d="M4.2 4.2 L15.8 15.8" stroke="#e5484d" stroke-width="2" stroke-linecap="round"/></svg>';

  root.PetRender = { mount, headTop, sizeFor, iconDataUrl, MUTE_ICON };
})(self);
