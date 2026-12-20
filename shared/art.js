/*
 * 동물 캐릭터 그리기: 외형 + 애니메이션 프레임 -> SVG 문자열 (좌표 100x100, 발바닥 y≈94)
 *
 * 스타일: 단순한 마스코트형.
 *  - 머리·몸이 하나로 이어진 젤리 모양 몸 하나 + 살짝 나온 귀·손·발·꼬리
 *  - 얇은 진갈색 외곽선, 채도 낮은 단색, 그림자·광택 없음
 *  - 얼굴은 작은 점 눈과 작은 입, 동물 특징은 귀와 무늬 한두 개만
 *
 * 그리는 순서: 오라 → 꼬리·귀·망토·손·발(몸 뒤) → 몸 → 무늬 → 옷(몸 모양으로 자름) → 몸 외곽선 → 얼굴 → 목도리 → 소품 → 모자 → 효과
 * 출력에는 사용자 문자열이 들어가지 않는다 (sanitize 된 id 와 고정 색만 사용).
 *
 * 상점 아이템의 움직임(반짝임·흔들림)은 SVG 애니메이션(SMIL)으로 그린다. 펫은 프레임마다 다시 그려지므로
 * opts.clock(ms) 으로 시작 위치를 맞춰 다시 그려도 움직임이 끊기지 않게 한다.
 */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.PetData;
  const A = isNode ? require('./appearance.js') : root.PetAppearance;
  const api = factory(D, A);
  if (isNode) module.exports = api;
  else root.PetArt = api;
})(typeof self !== 'undefined' ? self : this, function (D, A) {
  'use strict';

  const OUT = '#3b1e17';
  const SW = 1.8;
  const WHITE = '#ffffff';
  const BLUSH = '#f6a5a5';
  const MOUTH_IN = '#f27073';
  const TONGUE = '#ffb4b4';
  const NOSE_PINK = '#e98c8c';
  const BOTTOM = 92;

  // 동물마다 체형이 다르다
  //  top 머리 꼭대기 y, w 위쪽 반폭, w2 아래쪽 반폭, face 머리 꼭대기에서 눈까지, dx 눈 사이 반거리
  const BODY_BY = {
    rabbit:  { top: 45, w: 19,   w2: 21,   face: 18, dx: 7.5 }, // 작고 동그란 몸 + 긴 귀
    giraffe: { top: 27, w: 16.5, w2: 21,   face: 17, dx: 7 },   // 키 크고 갸름
    bear:    { top: 31, w: 25.5, w2: 26.5, face: 21, dx: 9.6 }, // 크고 듬직, 머리가 큼직
    cat:     { top: 41, w: 22,   w2: 24.5, face: 18.5, dx: 8.8 }, // 낮고 통통한 식빵 자세
    puppy:   { top: 38, w: 21,   w2: 23,   face: 19.5, dx: 8.2 },
    fox:     { top: 35, w: 18.5, w2: 22,   face: 20, dx: 7.8 }, // 날씬
    chick:    { top: 48, w: 21,   w2: 22.5, face: 18, dx: 7.5 },  // 작고 동그람
    owl:      { top: 34, w: 21.5, w2: 24,   face: 18, dx: 8.5 },
    panda:    { top: 35, w: 22,   w2: 27.5, face: 19.5, dx: 8.8 }, // 아래가 통통한 서양배 모양
    koala:    { top: 38, w: 22,   w2: 24.5, face: 17, dx: 9.5, my: 9.5 },
    // 상점 캐릭터
    tiger:      { top: 33, w: 23,   w2: 25.5, face: 21.5, dx: 9 },  // 듬직한 아기 호랑이
    moonrabbit: { top: 44, w: 19.5, w2: 21.5, face: 18, dx: 7.5 },
    unicorn:    { top: 35, w: 20.5, w2: 23,   face: 21, dx: 8 },
    dragon:     { top: 37, w: 22.5, w2: 26,   face: 20, dx: 8.5 },  // 배가 볼록
    gumiho:     { top: 36, w: 18,   w2: 21.5, face: 20, dx: 7.6 },
    meerkat:    { top: 27, w: 15.5, w2: 20,   face: 16, dx: 6.8 },  // 길쭉하게 선 모습
    rock:       { top: 52, w: 26,   w2: 28,   face: 16, dx: 9.5 },  // 낮고 넓적한 돌
    buffbunny:  { top: 40, w: 25.5, w2: 25,   face: 15, dx: 7.8 },  // 어깨가 떡 벌어진 토끼
    // 몸 모양이 젤리형이 아닌 캐릭터는 shape 로 직접 그린다 (top 은 뚜껑·머리 장식 꼭대기, 모자·이름표가 여기에 맞춰진다)
    coffee:     { top: 21, w: 25.5, w2: 21, face: 32, dx: 8.5,  // 위가 넓은 종이컵 (뚜껑은 earsFront)
      shape: 'M27 33 L73 33 Q76 33 75.6 36 L70.6 89 Q70.3 92 67 92 L33 92 Q29.7 92 29.4 89 L24.4 36 Q24 33 27 33 Z' },
    ghost:      { top: 30, w: 26, w2: 27, face: 23, dx: 8.5,  // 둥근 머리 + 물결 모양 아랫단
      shape: 'M50 30 C70 30 77 44 77 60 L77 85 Q73 93 68.5 86 Q64 79 59.5 86 Q55 93 50 86 Q45 79 40.5 86 Q36 93 31.5 86 Q27 79 23 85 L23 60 C23 44 30 30 50 30 Z' },
  };
  const bodyOf = (s) => {
    const B = Object.assign({}, BODY_BY[s] || BODY_BY.bear);
    B.h = BOTTOM - B.top;
    B.k = B.w / 22; // 귀 등 머리 장식 배율
    return B;
  };

  // 이름표 위치용: 귀·모자가 머리 위로 올라가는 정도
  const EAR_TOP = { rabbit: -21, fox: -8, cat: -10, giraffe: -10, bear: -6, puppy: 0, chick: -8, owl: -7, panda: -6, koala: -2, tiger: -3, moonrabbit: -21, unicorn: -12, dragon: -7, gumiho: -8, meerkat: 0, rock: -2, buffbunny: -21, coffee: -2, ghost: -9 };
  const HAT_TOP = { beanie: -12, cap: -9, crown: -10, sprout: -10, ribbon: -3, party: -19, halo: -16, wizard: -27, flowercrown: -6, frog: -14, strawberry: -14, jokduri: -12, gat: -19 };

  let uid = 0;
  const f = (n) => Math.round(n * 100) / 100;
  const attrs = (o) => Object.keys(o).filter((k) => o[k] != null).map((k) => `${k}="${o[k]}"`).join(' ');
  const el = (tag, o, inner) => (inner == null ? `<${tag} ${attrs(o)}/>` : `<${tag} ${attrs(o)}>${inner}</${tag}>`);
  const ell = (cx, cy, rx, ry, o) => el('ellipse', Object.assign({ cx: f(cx), cy: f(cy), rx: f(rx), ry: f(ry) }, o));
  const circ = (cx, cy, r, o) => el('circle', Object.assign({ cx: f(cx), cy: f(cy), r: f(r) }, o));
  const path = (d, o) => el('path', Object.assign({ d }, o));
  const fillO = (fill, w) => ({ fill, stroke: OUT, 'stroke-width': w || SW, 'stroke-linejoin': 'round' });
  const line = (w, color) => ({ fill: 'none', stroke: color || OUT, 'stroke-width': w || SW, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const rot = (deg, cx, cy, inner) => `<g transform="rotate(${f(deg)} ${f(cx)} ${f(cy)})">${inner}</g>`;

  // 젤리 모양 몸 (위는 둥글고 아래는 조금 넓고 평평)
  function bodyPath(B) {
    if (B.shape) return B.shape;
    const T = B.top, w = B.w, w2 = B.w2, b = BOTTOM;
    const c = Math.min(15, B.h * 0.26); // 머리 둥글기
    const s = Math.min(16, B.h * 0.28); // 엉덩이 둥글기
    return `M50 ${T} C${f(50 + w * 0.85)} ${T} ${f(50 + w2)} ${f(T + c)} ${f(50 + w2)} ${f(b - s)} ` +
      `C${f(50 + w2)} ${f(b - 4)} ${f(50 + w2 - 9)} ${b} 50 ${b} ` +
      `C${f(50 - w2 + 9)} ${b} ${f(50 - w2)} ${f(b - 4)} ${f(50 - w2)} ${f(b - s)} ` +
      `C${f(50 - w2)} ${f(T + c)} ${f(50 - w * 0.85)} ${T} 50 ${T} Z`;
  }

  // ---------- 몸 뒤에 그리는 것들 ----------
  // K: 움직임 시각 (상점 캐릭터의 반짝임·날갯짓)
  function earsBack(a, B, sp, K) {
    const T = B.top;
    let s = '';
    for (const side of [-1, 1]) {
      const x = (v) => 50 + side * v * B.k;
      switch (a.species) {
        case 'bear':
          s += circ(x(15.5), T + 3.5, 7.2, fillO(sp.base)) + circ(x(15.5), T + 4.2, 4, { fill: sp.inner });
          break;
        case 'rabbit':
        case 'moonrabbit':
        case 'buffbunny':
          s += rot(side * 8, x(8.5), T + 3,
            el('rect', Object.assign({ x: f(x(8.5) - 4.5), y: f(T - 21), width: 9, height: 27, rx: 4.5 }, fillO(sp.base))) +
            el('rect', { x: f(x(8.5) - 2), y: f(T - 16.5), width: 4, height: 17, rx: 2, fill: sp.inner }));
          break;
        case 'cat':
          // 크고 쫑긋한 세모 귀 (안쪽 분홍 + 흰 귀털)
          s += path(`M${f(x(20.5))} ${f(T + 10)} Q${f(x(20))} ${f(T - 8)} ${f(x(18))} ${f(T - 10)} Q${f(x(12))} ${f(T - 4)} ${f(x(6))} ${f(T + 2.5)} Z`, fillO(sp.base));
          s += path(`M${f(x(17.4))} ${f(T + 4)} Q${f(x(17.4))} ${f(T - 4.5)} ${f(x(16.6))} ${f(T - 5.4)} L${f(x(11))} ${f(T + 2)} Z`, { fill: sp.inner });
          s += path(`M${f(x(15.5))} ${f(T + 3)} L${f(x(14.6))} ${f(T - 1.6)} M${f(x(14))} ${f(T + 3)} L${f(x(13.6))} ${f(T - 0.2)}`, line(0.8, sp.light));
          break;
        case 'fox':
        case 'gumiho':
          s += path(`M${f(x(20))} ${f(T + 10)} Q${f(x(19))} ${f(T - 8)} ${f(x(17))} ${f(T - 8.5)} Q${f(x(12))} ${f(T - 3)} ${f(x(6))} ${f(T + 2)} Z`, fillO(sp.base));
          s += path(`M${f(x(17))} ${f(T + 3)} Q${f(x(17))} ${f(T - 4)} ${f(x(16.3))} ${f(T - 4.3)} L${f(x(11))} ${f(T + 2)} Z`, { fill: a.species === 'gumiho' ? sp.inner : sp.dark });
          break;
        case 'meerkat':
          // 머리 옆에 낮게 붙은 작은 귀
          s += circ(50 + side * (B.w + 0.3), T + 10, 3.3, fillO(sp.dark, 1.5));
          break;
        case 'tiger':
          // 둥근 귀, 안쪽은 밝게
          s += circ(x(15.5), T + 4.5, 5.8, fillO(sp.base)) + circ(x(15.5), T + 5, 2.9, { fill: sp.light });
          break;
        case 'unicorn':
          // 작고 뾰족한 귀 (안쪽 분홍)
          s += rot(side * 22, x(13.5), T + 2, ell(x(13.5), T + 0.5, 3.4, 6.4, fillO(sp.base)) + ell(x(13.5), T + 1.4, 1.6, 3.8, { fill: sp.inner }));
          break;
        case 'dragon': {
          // 크림색 뿔 + 옆으로 난 지느러미 귀 + 어깨 뒤 작고 동그란 날개
          const hx = x(8.5);
          s += rot(side * 16, hx, T + 2, path(`M${f(hx - 2.8)} ${f(T + 4)} Q${f(hx - 1.8)} ${f(T - 4)} ${f(hx)} ${f(T - 7)} Q${f(hx + 1.8)} ${f(T - 4)} ${f(hx + 2.8)} ${f(T + 4)} Z`, fillO(sp.light, 1.5)));
          const ex = 50 + side * (B.w + 0.5);
          s += path(`M${f(ex - side * 2)} ${f(T + 5)} L${f(ex + side * 7)} ${f(T + 4.5)} L${f(ex + side * 4)} ${f(T + 8.5)} L${f(ex + side * 7.5)} ${f(T + 12.5)} L${f(ex - side * 2)} ${f(T + 13)} Z`, fillO(sp.base, 1.5));
          const px = 50 + side * (B.w - 4), py = T + B.h * 0.4;
          s += path(`M${f(px)} ${f(py + 2)} Q${f(px + side * 4)} ${f(py - 10)} ${f(px + side * 11)} ${f(py - 10)} Q${f(px + side * 14.5)} ${f(py - 9)} ${f(px + side * 13)} ${f(py - 5.5)} Q${f(px + side * 14.5)} ${f(py - 2)} ${f(px + side * 11)} ${f(py - 0.5)} Q${f(px + side * 10)} ${f(py + 3)} ${f(px + side * 6)} ${f(py + 2.5)} Z`, fillO('#bfe8cd', 1.5)) +
            ell(px + side * 8.5, py - 6, 2.2, 1.4, { fill: WHITE, opacity: 0.5 });
          break;
        }
        case 'chick':
          // 머리 위 삐죽한 깃털 두 가닥
          s += rot(side * 28, 50 + side * 1.6, T - 3, ell(50 + side * 1.6, T - 3, 2, 4.4, fillO(sp.base, 1.6)));
          break;
        case 'owl':
          // 뾰족한 귀깃
          s += path(`M${f(x(19))} ${f(T + 9)} Q${f(x(20))} ${f(T - 5)} ${f(x(18.5))} ${f(T - 6.5)} Q${f(x(13))} ${f(T - 2)} ${f(x(7))} ${f(T + 2)} Z`, fillO(sp.base));
          s += path(`M${f(x(17))} ${f(T + 3)} Q${f(x(17.6))} ${f(T - 2)} ${f(x(17))} ${f(T - 3)} L${f(x(12))} ${f(T + 1.5)} Z`, { fill: sp.inner });
          break;
        case 'panda':
          s += circ(x(14.5), T + 2.5, 6.8, fillO(sp.dark)) + circ(x(14.5), T + 3, 3, { fill: '#4d4652' });
          break;
        case 'koala':
          // 크고 복슬복슬한 귀
          s += circ(x(19), T + 5, 9.5, fillO(sp.base)) + circ(x(19.6), T + 5.6, 5.8, { fill: sp.light });
          break;
        case 'giraffe': {
          // 짧고 통통한 뿔 + 둥근 끝, 옆으로 살짝 처진 잎 모양 귀
          // 뿔: 아래가 넓고 위로 갈수록 좁아지는 짧은 뿔 + 둥근 끝
          const ox = 50 + side * 6;
          s += path(`M${f(ox - 3.2)} ${f(T + 5)} L${f(ox - 1.8)} ${f(T - 4)} L${f(ox + 1.8)} ${f(T - 4)} L${f(ox + 3.2)} ${f(T + 5)} Z`, fillO(sp.base));
          s += circ(ox, T - 4.8, 3.1, fillO(sp.dark));
          const ex = 50 + side * (B.w + 1.5);
          s += rot(side * 28, ex, T + 9, ell(ex, T + 9, 5.6, 2.9, fillO(sp.base)) + ell(ex + side * 0.6, T + 9, 3.2, 1.3, { fill: sp.inner }));
          break;
        }
      }
    }
    if (a.species === 'moonrabbit') {
      // 귀 끝 둘레에서 작은 별이 번갈아 반짝
      s += `<g opacity="0">${anim(K, 'opacity', '0;1;0;0', 2.4, 0)}${path(twinkleD(36, T - 18, 2.6), { fill: GOLD_L })}</g>` +
        `<g opacity="0">${anim(K, 'opacity', '0;0;1;0', 2.4, 0)}${path(twinkleD(64.5, T - 12, 2.1), { fill: WHITE })}</g>` +
        `<g opacity="0">${anim(K, 'opacity', '1;0;0;1', 2.4, 0)}${path(twinkleD(61, T - 24, 1.6), { fill: GOLD_L })}</g>`;
    }
    return s;
  }

  // 손: 몸 옆에 살짝 나온 둥근 손 (pose 별 위치)
  // 손 높이는 몸 높이에 대한 비율 (작은 동물은 손도 몸 안쪽에 맞게 내려온다)
  const HAND = {
    down: [{ r: 0.68, deg: 18 }, { r: 0.68, deg: 18 }],
    swingL: [{ r: 0.64, deg: 2 }, { r: 0.7, deg: 34 }],
    swingR: [{ r: 0.7, deg: 34 }, { r: 0.64, deg: 2 }],
    up: [{ r: 0.36, deg: 150 }, { r: 0.36, deg: 150 }],
    waveA: [{ r: 0.68, deg: 18 }, { r: 0.36, deg: 165 }],
    waveB: [{ r: 0.68, deg: 18 }, { r: 0.39, deg: 130 }],
  };
  const handColor = (a, sp) => (sp.hand === 'light' ? sp.light : sp.hand === 'dark' || a.species === 'bear' ? sp.dark : sp.base);

  function hands(a, B, sp, pose) {
    if (pose === 'grip') return ''; // 배트를 쥔 손은 bat() 에서 그린다
    if (sp.buff) return buffArms(B, sp, pose);
    const p = HAND[pose] || HAND.down;
    const color = handColor(a, sp);
    const hs = Math.min(1, 0.75 + B.h / 240); // 작은 동물은 손도 조금 작게
    let s = '';
    [-1, 1].forEach((side, i) => {
      const hp = p[i];
      const y = B.top + B.h * hp.r;
      // 그 높이의 몸 가장자리에서 바깥쪽으로 살짝
      const edge = B.w + (B.w2 - B.w) * Math.min(1, hp.r * 1.3) - 1;
      const cx = 50 + side * (edge + 1.5);
      if (sp.wing) {
        // 날개: 어깨에서 내려오는 작은 날개 (어깨를 축으로 돌린다)
        const k = 0.75;
        const sy = y - 8 * k, px = cx - side * 2.5;
        s += rot(-side * Math.min(hp.deg * 0.9 + 4, 112), px, sy,
          path(`M${f(px)} ${f(sy - 1)} Q${f(px + side * 8.5 * k)} ${f(sy + 1)} ${f(px + side * 6 * k)} ${f(sy + 16 * k)} Q${f(px + side * 2 * k)} ${f(sy + 11 * k)} ${f(px - side * 1)} ${f(sy + 5 * k)} Z`, fillO(sp.base)));
        return;
      }
      s += rot(side * hp.deg, cx, y, ell(cx, y, 4.2 * hs, 6 * hs, fillO(color)));
    });
    return s;
  }

  // 근육 팔: 어깨에서 내려오는 굵은 팔 + 알통 + 주먹. 점프(두 팔 위)는 두 팔 알통 자랑 자세
  // 겹친 도형의 외곽선이 안쪽에 생기지 않게, 굵은 외곽선을 먼저 모두 그리고 그 위에 색을 칠한다
  function blob(shapes, fill) {
    const out = shapes.map((sh) => sh(Object.assign({ fill: OUT, stroke: OUT, 'stroke-width': SW * 2, 'stroke-linejoin': 'round' }))).join('');
    return out + shapes.map((sh) => sh({ fill })).join('');
  }
  function buffArms(B, sp, pose) {
    const p = HAND[pose] || HAND.down;
    const sy = B.top + B.h * 0.36;
    let s = '';
    [-1, 1].forEach((side, i) => {
      const sx = 50 + side * (B.w - 2.5);
      const crease = (d) => path(d, line(1.2, sp.dark));
      if (pose === 'up') {
        // 알통 자랑: 위팔은 옆으로, 아래팔은 위로 접어 주먹이 머리 옆에
        const ex = sx + side * 14, ey = sy - 1;
        s += blob([
          (o) => ell(sx + side * 6.5, sy + 0.5, 8.6, 5.8, o),
          (o) => circ(sx + side * 7.5, sy - 3.4, 5.6, o), // 알통
          (o) => rot(side * 10, ex, ey - 7, ell(ex, ey - 7, 4.6, 7.4, o)),
          (o) => circ(ex - side * 0.8, ey - 14.5, 4.9, o),
        ], sp.base);
        s += crease(`M${f(sx + side * 3.5)} ${f(sy - 4.5)} Q${f(sx + side * 7.5)} ${f(sy - 8.6)} ${f(sx + side * 11.5)} ${f(sy - 4.5)}`);
        s += crease(`M${f(ex - side * 3.6)} ${f(ey - 15)} L${f(ex - side * 1.2)} ${f(ey - 15.4)}`);
        return;
      }
      const deg = -side * p[i].deg;
      s += rot(deg, sx, sy, blob([
        (o) => ell(sx, sy + 7, 6.8, 9.6, o), // 굵은 위팔 (알통)
        (o) => ell(sx + side * 0.4, sy + 15, 5, 5.6, o),
        (o) => circ(sx + side * 0.6, sy + 20, 4.9, o), // 주먹
      ], sp.base) +
        crease(`M${f(sx + side * 2.8)} ${f(sy + 3.5)} Q${f(sx + side * 5.4)} ${f(sy + 8)} ${f(sx + side * 2.4)} ${f(sy + 12)}`) +
        crease(`M${f(sx - 2.4)} ${f(sy + 19.2)} L${f(sx + 2.6)} ${f(sy + 19.2)}`));
    });
    return s;
  }

  function feetBack(a, B, sp, mode, dy) {
    const color = sp.feet === 'light' ? sp.light : sp.feet === 'dark' || a.species === 'bear' ? sp.dark : sp.base;
    const y = (side) => (mode === 'tuck' ? BOTTOM - 1 + dy * 0.4 : BOTTOM + 1 - (mode === side ? 3 : 0));
    const gap = B.w2 * 0.42;
    const rx = Math.min(6.4, 4.6 + B.w2 * 0.06);
    return ell(50 - gap, y('L'), rx, 3.8, fillO(color)) + ell(50 + gap, y('R'), rx, 3.8, fillO(color));
  }

  function tail(a, B, sp, facing, wag, K) {
    const s = facing > 0 ? -1 : 1;
    const x = (v) => 50 + s * (v + B.w2 - 25);
    const y = BOTTOM - 14;
    let t = '';
    switch (a.species) {
      case 'puppy': {
        // 위로 쫑긋 선 꼬리, 끝만 갈색
        const d = `M${f(x(21))} ${f(y + 7)} Q${f(x(29))} ${f(y + 6)} ${f(x(30))} ${f(y - 4)}`;
        const tip = `M${f(x(29.6))} ${f(y - 0.5)} Q${f(x(30.2))} ${f(y - 2.5)} ${f(x(30))} ${f(y - 4)}`;
        t = path(d, line(4 + SW * 2)) + path(d, line(4, sp.base)) + path(tip, line(4, sp.dark));
        break;
      }
      case 'cat': {
        // 길고 굵은 꼬리가 물음표처럼 위로 말린다
        const d = `M${f(x(21))} ${f(y + 9)} Q${f(x(35))} ${f(y + 8)} ${f(x(33))} ${f(y - 8)} Q${f(x(31.5))} ${f(y - 17)} ${f(x(26.5))} ${f(y - 15)}`;
        t = path(d, line(5.2 + SW * 2)) + path(d, line(5.2, sp.base));
        break;
      }
      case 'rabbit':
      case 'buffbunny':
        t = circ(x(25), y + 7, 5, fillO(sp.base));
        break;
      case 'fox':
        t = rot(s * 40, x(29), y, ell(x(29), y, 6.5, 11, fillO(sp.base)) +
          path(`M${f(x(24.6))} ${f(y - 6)} Q${f(x(29))} ${f(y - 13)} ${f(x(33.4))} ${f(y - 6)} Q${f(x(29))} ${f(y - 8)} ${f(x(24.6))} ${f(y - 6)} Z`, { fill: sp.light }));
        break;
      case 'giraffe':
        t = path(`M${f(x(23))} ${f(y + 6)} L${f(x(31))} ${f(y + 12)}`, line(1.8)) + ell(x(32), y + 13.5, 2.2, 3, fillO(sp.dark, 1.4));
        break;
      case 'tiger': {
        // 고양이처럼 말린 꼬리에 진한 줄무늬
        const d = `M${f(x(22))} ${f(y + 8)} Q${f(x(34))} ${f(y + 6)} ${f(x(32))} ${f(y - 7)} Q${f(x(31))} ${f(y - 11)} ${f(x(28))} ${f(y - 10)}`;
        t = path(d, line(5 + SW * 2)) + path(d, line(5, sp.base)) + path(d, { fill: 'none', stroke: sp.dark, 'stroke-width': 5, 'stroke-dasharray': '2.2 3.4', 'stroke-dashoffset': -4 });
        break;
      }
      case 'moonrabbit':
        t = circ(x(25), y + 7, 5, fillO(sp.base));
        break;
      case 'meerkat': {
        // 가늘고 긴 꼬리, 끝은 진하게
        const d = `M${f(x(21))} ${f(y + 10)} Q${f(x(31))} ${f(y + 9)} ${f(x(32))} ${f(y - 4)}`;
        const tip = `M${f(x(32.2))} ${f(y - 0.5)} L${f(x(32))} ${f(y - 4)}`;
        t = path(d, line(3.4 + SW * 2)) + path(d, line(3.4, sp.base)) + path(tip, line(3.4, sp.dark));
        break;
      }
      case 'unicorn':
        // 파스텔 갈기 꼬리
        t = rot(s * 62, x(28), y + 4, ell(x(28), y - 2, 3.4, 9, fillO('#c9e8ff', 1.5))) +
          rot(s * 40, x(27), y + 4, ell(x(27), y - 3, 3.6, 9.5, fillO('#e2ccff', 1.5))) +
          rot(s * 18, x(25.5), y + 4, ell(x(25.5), y - 3, 3.4, 9, fillO('#ffc4d6', 1.5)));
        break;
      case 'dragon': {
        // 굵게 뻗은 꼬리 + 세모 끝. 꼬리가 살랑살랑 흔들린다 (뿌리를 축으로)
        const d = `M${f(x(21))} ${f(y + 9)} Q${f(x(32))} ${f(y + 9)} ${f(x(33))} ${f(y - 1)}`;
        const bx = f(x(22)), by = f(y + 9);
        t = `<g>${animT(K, 'rotate', `0 ${bx} ${by};${s * -14} ${bx} ${by};0 ${bx} ${by}`, 1.8, 0, SMOOTH)}` +
          path(d, line(6 + SW * 2)) + path(d, line(6, sp.base)) +
          path(`M${f(x(33))} ${f(y - 9)} L${f(x(29.6))} ${f(y - 1)} L${f(x(36.4))} ${f(y - 1)} Z`, fillO(sp.dark, 1.5)) + '</g>';
        break;
      }
      case 'gumiho': {
        // 아홉 꼬리를 부채처럼 펼친다 (가운데 것은 몸에 가려진다) + 꼬리 둘레를 떠다니는 여우불
        const py = BOTTOM - 14;
        let fan = '';
        // 바깥 꼬리부터 그려 안쪽 꼬리가 위로 겹친다
        for (const deg of [-112, 112, -84, 84, -56, 56, -28, 28, 0]) {
          fan += rot(deg, 50, py, ell(50, py - 25, 6.4, 16, fillO(sp.base)) +
            path(`M44.4 ${f(py - 35)} Q50 ${f(py - 45.5)} 55.6 ${f(py - 35)} Q50 ${f(py - 38.5)} 44.4 ${f(py - 35)} Z`, { fill: sp.dark }));
        }
        const fire = (cx, cy, off) => `<g>${animT(K, 'translate', '0 0;0 -3;0 0', 2, off, SMOOTH)}${anim(K, 'opacity', '1;0.55;1', 1.1, off)}` +
          path(`M${f(cx)} ${f(cy - 5.5)} Q${f(cx + 4)} ${f(cy - 1)} ${f(cx + 2.6)} ${f(cy + 2)} Q${f(cx)} ${f(cy + 4)} ${f(cx - 2.6)} ${f(cy + 2)} Q${f(cx - 4)} ${f(cy - 1)} ${f(cx)} ${f(cy - 5.5)} Z`, { fill: '#9cc2ff', stroke: '#5b7fd6', 'stroke-width': 1 }) +
          ell(cx, cy + 0.6, 1.3, 2, { fill: WHITE }) + '</g>';
        return rot((wag || 0) * 0.3, 50, py, fan) + fire(12, BOTTOM - 50, 0) + fire(88, BOTTOM - 56, 1);
      }
    }
    return wag && t ? rot(wag * s, x(22), y + 6, t) : t;
  }

  // ---------- 몸 위 무늬 (몸 모양으로 자름) ----------
  function marks(a, B, sp, face, K) {
    const T = B.top;
    switch (a.species) {
      case 'fox':
        return path(`M20 ${f(face.y + 2)} Q38 ${f(face.y + 2)} 50 ${f(face.y + 9)} Q62 ${f(face.y + 2)} 80 ${f(face.y + 2)} L80 100 L20 100 Z`, { fill: sp.light });
      case 'bear':
        // 큰 주둥이 + 밝은 배
        return ell(face.cx, face.y + 5.6, 7.6, 5.6, { fill: sp.light }) +
          ell(50, BOTTOM - 12, B.w2 * 0.5, 11, { fill: sp.light });
      case 'giraffe': {
        // 얼굴은 깨끗하게 두고 목 아래 몸통에만 부드러운 얼룩, 주둥이는 밝게
        const patch = (cx, cy, w, h, deg) => rot(deg, cx, cy, el('rect', { x: f(cx - w / 2), y: f(cy - h / 2), width: f(w), height: f(h), rx: f(Math.min(w, h) * 0.42), fill: sp.spot }));
        const y0 = face.y + 16;
        return patch(37, y0 + 3, 10, 8, 14) + patch(62, y0 + 1, 9.5, 8, -12) +
          patch(50, y0 + 14, 10, 7.5, 4) + patch(33, y0 + 21, 9, 8, -10) + patch(67, y0 + 19, 9, 8, 16) +
          ell(face.cx, face.y + 5.4, 7.4, 5, { fill: sp.light });
      }
      case 'owl': {
        // 눈 둘레 밝은 얼굴판 + 배
        const r = B.dx + 1.8;
        return circ(face.cx - B.dx, face.y, r, { fill: sp.light }) + circ(face.cx + B.dx, face.y, r, { fill: sp.light }) +
          ell(50, BOTTOM - 13, B.w2 * 0.6, 14, { fill: sp.light });
      }
      case 'chick':
        return ell(50, BOTTOM - 9, B.w2 * 0.55, 9.5, { fill: sp.light });
      case 'panda': {
        // 어깨를 두른 검은 띠 + 바깥 아래로 살짝 처진 눈 무늬 (눈동자가 보이게 무늬는 조금 밝게)
        const y0 = face.y + 11.5;
        const band = `M14 ${f(y0 - 4)} Q50 ${f(y0 + 11)} 86 ${f(y0 - 4)} L86 ${f(y0 + 22)} Q${f(50 + B.w2 - 8)} ${f(y0 + 11)} 50 ${f(y0 + 10.5)} Q${f(50 - B.w2 + 8)} ${f(y0 + 11)} 14 ${f(y0 + 22)} Z`;
        return path(band, { fill: sp.dark }) +
          rot(30, face.cx - B.dx, face.y + 0.8, ell(face.cx - B.dx, face.y + 0.8, 4, 5, { fill: PANDA_PATCH })) +
          rot(-30, face.cx + B.dx, face.y + 0.8, ell(face.cx + B.dx, face.y + 0.8, 4, 5, { fill: PANDA_PATCH }));
      }
      case 'koala':
        return ell(50, BOTTOM - 10, B.w2 * 0.55, 11, { fill: sp.light });
      case 'cat': {
        // 턱시도: 미간에서 내려와 입 둘레로 퍼지는 흰 얼굴 + 가슴 턱받이 + 흰 수염
        const cx = face.cx, y = face.y;
        const mask = `M${f(cx)} ${f(y - 6.5)} Q${f(cx - 2.4)} ${f(y - 0.5)} ${f(cx - 9.5)} ${f(y + 4.5)} Q${f(cx - 10.5)} ${f(y + 10)} ${f(cx)} ${f(y + 10.5)} ` +
          `Q${f(cx + 10.5)} ${f(y + 10)} ${f(cx + 9.5)} ${f(y + 4.5)} Q${f(cx + 2.4)} ${f(y - 0.5)} ${f(cx)} ${f(y - 6.5)} Z`;
        const bib = `M${f(50 - 7)} ${f(y + 9)} Q50 ${f(y + 12)} ${f(50 + 7)} ${f(y + 9)} Q${f(50 + B.w2 * 0.62)} ${f(BOTTOM - 14)} ${f(50 + B.w2 * 0.5)} ${BOTTOM} L${f(50 - B.w2 * 0.5)} ${BOTTOM} Q${f(50 - B.w2 * 0.62)} ${f(BOTTOM - 14)} ${f(50 - 7)} ${f(y + 9)} Z`;
        let wh = '';
        for (const side of [-1, 1]) {
          for (const [dy, tilt] of [[3.6, -1.4], [5.4, 0.2], [7.2, 1.8]]) {
            wh += path(`M${f(cx + side * 7.5)} ${f(y + dy)} L${f(cx + side * 15)} ${f(y + dy + tilt)}`, { stroke: sp.light, 'stroke-width': 0.7, 'stroke-linecap': 'round', opacity: 0.9 });
          }
        }
        return path(bib, { fill: sp.light }) + path(mask, { fill: sp.light }) + wh;
      }
      case 'puppy': {
        // 한쪽 눈 갈색 반점 + 빨간 목걸이와 금색 이름표
        const cy = face.y + 12.5;
        return rot(-12, face.cx + B.dx + 0.4, face.y - 0.6, ell(face.cx + B.dx + 0.4, face.y - 0.6, 5, 4.6, { fill: sp.dark })) +
          path(`M14 ${f(cy - 1.2)} Q50 ${f(cy + 3)} 86 ${f(cy - 1.2)} L86 ${f(cy + 2)} Q50 ${f(cy + 6.2)} 14 ${f(cy + 2)} Z`, fillO('#e0485c', 1.2)) +
          circ(50, cy + 6.6, 2.3, fillO(GOLD, 1.1)) + circ(49.4, cy + 6, 0.7, { fill: GOLD_L });
      }
      case 'tiger': {
        // 이마 줄무늬 셋 + 몸 양옆 줄무늬 + 밝은 주둥이·배
        let st = path(`M45.6 ${f(T + 1)} Q46.8 ${f(T + 4)} 46.2 ${f(T + 6.5)} M50 ${f(T + 0.5)} L50 ${f(T + 6)} M54.4 ${f(T + 1)} Q53.2 ${f(T + 4)} 53.8 ${f(T + 6.5)}`, line(2.2, sp.dark));
        for (const r of [0.42, 0.58, 0.74]) {
          const yy = T + B.h * r;
          const e = B.w + (B.w2 - B.w) * Math.min(1, r * 1.3);
          for (const side of [-1, 1]) {
            const ox = 50 + side * (e + 2), ix = 50 + side * (e - 6.5);
            st += path(`M${f(ox)} ${f(yy - 2)} Q${f(ix + side * 2)} ${f(yy - 0.6)} ${f(ix)} ${f(yy + 0.6)} Q${f(ix + side * 2)} ${f(yy + 1.6)} ${f(ox)} ${f(yy + 2.2)} Z`, { fill: sp.dark });
          }
        }
        return ell(50, BOTTOM - 10, B.w2 * 0.55, 11, { fill: sp.light }) + st + ell(face.cx, face.y + 5.5, 6.8, 4.6, { fill: sp.light });
      }
      case 'moonrabbit': {
        // 이마의 금빛 초승달 (은은하게 빛남) + 밝은 배
        const mx = face.cx, my = T + 5.2;
        return ell(50, BOTTOM - 9, B.w2 * 0.55, 10, { fill: sp.light }) +
          `<g>${anim(K, 'opacity', '0.15;0.6;0.15', 2.6, 0, SMOOTH)}${circ(mx, my, 5.2, { fill: GOLD_L })}</g>` +
          path(`M${f(mx + 0.8)} ${f(my - 3.3)} A3.3 3.3 0 1 0 ${f(mx + 0.8)} ${f(my + 3.3)} A2.6 2.6 0 1 1 ${f(mx + 0.8)} ${f(my - 3.3)} Z`, { fill: GOLD, stroke: GOLD_D, 'stroke-width': 0.6 });
      }
      case 'unicorn':
        return ell(50, BOTTOM - 10, B.w2 * 0.55, 10.5, { fill: sp.light });
      case 'meerkat':
        // 눈 바깥 아래로 흘러내리는 옅은 무늬 + 밝은 주둥이·배.
        // 눈을 둘러싸면 퀭해 보여 무섭다. 눈은 무늬 위쪽 끝에 살짝 걸치게만 한다
        return ell(50, BOTTOM - 13, B.w2 * 0.55, 16, { fill: sp.light }) +
          rot(28, face.cx - B.dx - 1.3, face.y + 2.6, ell(face.cx - B.dx - 1.3, face.y + 2.6, 2.3, 3.4, { fill: sp.spot })) +
          rot(-28, face.cx + B.dx + 1.3, face.y + 2.6, ell(face.cx + B.dx + 1.3, face.y + 2.6, 2.3, 3.4, { fill: sp.spot })) +
          ell(face.cx, face.y + 4.6, 5.4, 4, { fill: sp.light });
      case 'coffee':
        // 갈색 컵 홀더 + 하트
        return path('M10 63 L90 63 L90 81 L10 81 Z', { fill: sp.dark }) + path('M10 63 L90 63 M10 81 L90 81', line(1.2)) +
          path('M50 76.5 C44 72 45.5 67.6 48.4 68.4 C49.4 68.7 50 69.6 50 69.6 C50 69.6 50.6 68.7 51.6 68.4 C54.5 67.6 56 72 50 76.5 Z', { fill: sp.base });
      case 'ghost':
        // 머리 위 반질반질한 빛
        return ell(38, 40, 7, 4, { fill: WHITE, opacity: 0.9 });
      case 'buffbunny': {
        // 짙은 눈썹(결의에 찬 얼굴) + 가슴 근육 + 식스팩
        const bx = B.dx, by = face.y - 4.6;
        const brows = path(`M${f(face.cx - bx - 3.4)} ${f(by - 1.2)} L${f(face.cx - bx + 2.8)} ${f(by + 0.6)}`, line(2.4)) +
          path(`M${f(face.cx + bx + 3.4)} ${f(by - 1.2)} L${f(face.cx + bx - 2.8)} ${f(by + 0.6)}`, line(2.4));
        const py = face.y + 12;
        const pec = (side) =>
          path(`M${f(50 + side * 1)} ${f(py + 1)} Q${f(50 + side * 2)} ${f(py + 7)} ${f(50 + side * 8)} ${f(py + 6.6)} Q${f(50 + side * 13.5)} ${f(py + 6)} ${f(50 + side * 16)} ${f(py + 1.5)}`, line(1.5, sp.dark));
        let abs = '';
        for (let r = 0; r < 3; r++) {
          for (const side of [-1, 1]) abs += el('rect', { x: f(side < 0 ? 50 - 7.4 : 50 + 1), y: f(py + 10 + r * 5.6), width: 6.4, height: 4.6, rx: 2, fill: sp.light, stroke: sp.dark, 'stroke-width': 1 });
        }
        return pec(-1) + pec(1) + abs + brows;
      }
      case 'rock': {
        // 왼쪽 위가 밝은 돌 + 작은 점박이 + 실금
        const dot = (x, y, r) => circ(x, y, r, { fill: sp.dark, opacity: 0.55 });
        return ell(39, T + 9, 11, 6, { fill: sp.light, opacity: 0.8 }) +
          dot(33, T + 22, 1.1) + dot(66, T + 16, 0.9) + dot(70, T + 27, 1.3) + dot(42, BOTTOM - 8, 0.9) + dot(60, BOTTOM - 6, 1.1) + dot(28, BOTTOM - 14, 0.8) +
          path(`M72 ${f(T + 6)} L67.5 ${f(T + 10)} L69 ${f(T + 13)} L65.5 ${f(T + 16.5)}`, line(0.9, sp.dark));
      }
      case 'dragon': {
        // 크림색 배 + 가로 줄
        const by = BOTTOM - 11;
        const bw = B.w2 * 0.6;
        return ell(50, by, bw, 12.5, { fill: sp.light }) +
          path(`M${f(50 - bw * 0.8)} ${f(by - 6)} Q50 ${f(by - 4.6)} ${f(50 + bw * 0.8)} ${f(by - 6)} M${f(50 - bw * 0.95)} ${f(by)} Q50 ${f(by + 1.4)} ${f(50 + bw * 0.95)} ${f(by)} M${f(50 - bw * 0.8)} ${f(by + 6)} Q50 ${f(by + 7.4)} ${f(50 + bw * 0.8)} ${f(by + 6)}`, line(1, '#dcc78a'));
      }
      case 'gumiho':
        // 이마의 분홍 불꽃 무늬 + 볼의 붉은 줄
        return path(`M${f(face.cx)} ${f(T + 2)} Q${f(face.cx + 2.6)} ${f(T + 5.6)} ${f(face.cx)} ${f(T + 8)} Q${f(face.cx - 2.6)} ${f(T + 5.6)} ${f(face.cx)} ${f(T + 2)} Z`, { fill: sp.dark }) +
          path(`M${f(face.cx - B.dx - 6.5)} ${f(face.y + 1)} L${f(face.cx - B.dx - 3)} ${f(face.y + 2)} M${f(face.cx - B.dx - 6.5)} ${f(face.y + 3.6)} L${f(face.cx - B.dx - 3.4)} ${f(face.y + 3.8)} M${f(face.cx + B.dx + 6.5)} ${f(face.y + 1)} L${f(face.cx + B.dx + 3)} ${f(face.y + 2)} M${f(face.cx + B.dx + 6.5)} ${f(face.y + 3.6)} L${f(face.cx + B.dx + 3.4)} ${f(face.y + 3.8)}`, line(1.3, sp.dark));
    }
    return '';
  }

  function earsFront(a, B, sp, K) {
    const T = B.top;
    if (a.species === 'unicorn') {
      // 금빛 나선 뿔 (끝이 반짝) + 파스텔 앞머리 갈기
      return path(`M46.8 ${f(T + 2)} L50 ${f(T - 12)} L53.2 ${f(T + 2)} Z`, fillO(GOLD, 1.4)) +
        path(`M47.5 ${f(T - 1.5)} L52.5 ${f(T - 3.4)} M48.3 ${f(T - 5.2)} L51.7 ${f(T - 6.6)} M49.1 ${f(T - 8.8)} L50.9 ${f(T - 9.6)}`, line(0.9, GOLD_D)) +
        circ(45.4, T + 3.4, 3.4, fillO('#ffc4d6', 1.3)) + circ(54.6, T + 3.4, 3.4, fillO('#c9e8ff', 1.3)) + circ(50, T + 2.6, 3.6, fillO('#e2ccff', 1.3)) +
        `<g opacity="0">${anim(K, 'opacity', '0;1;0;0', 2, 0)}${path(twinkleD(53.6, T - 11, 2.8), { fill: WHITE, stroke: GOLD_L, 'stroke-width': 0.5 })}</g>`;
    }
    if (a.species === 'coffee') {
      // 뚜껑 + 마시는 구멍 + 모락모락 피어오르는 김
      const steam = (x, y, off) => `<g opacity="0">${animT(K, 'translate', '0 3;0 -3;0 3', 2.6, off, SMOOTH)}${anim(K, 'opacity', '0;0.85;0', 2.6, off, SMOOTH)}` +
        path(`M${x} ${y} Q${x - 3} ${y - 4} ${x} ${y - 7.5} Q${x + 3} ${y - 11} ${x} ${y - 15}`, line(1.8, '#b9aea2')) + '</g>';
      return steam(40, 15, 0) + steam(48, 13, 1.3) +
        el('rect', Object.assign({ x: 22, y: 27, width: 56, height: 8, rx: 3.5 }, fillO('#6b4a3a'))) +
        path('M30 27.5 Q31 21 38 21 L62 21 Q69 21 70 27.5 Z', fillO('#7d5a48')) +
        el('rect', Object.assign({ x: 54, y: 18.6, width: 7, height: 3, rx: 1.3 }, fillO('#7d5a48', 1.4)));
    }
    if (a.species === 'rock') {
      // 머리 위 이끼 한 줌
      return path(`M40 ${f(T + 2.6)} Q40.5 ${f(T - 2.2)} 44 ${f(T - 1.4)} Q45.5 ${f(T - 4.4)} 49 ${f(T - 2.4)} Q51.5 ${f(T - 4.2)} 53.6 ${f(T - 1.2)} Q57 ${f(T - 0.8)} 56.4 ${f(T + 2.6)} Q48 ${f(T + 4.4)} 40 ${f(T + 2.6)} Z`, fillO('#7fb069', 1.4)) +
        circ(45, T + 0.4, 0.9, { fill: '#a8d08d' }) + circ(51, T - 0.6, 0.8, { fill: '#a8d08d' });
    }
    if (a.species !== 'puppy') return '';
    // 머리 옆으로 길게 늘어진 갈색 귀. 점프하면 위로 펄럭
    const up = K && K.anim === 'jump';
    let s = '';
    for (const side of [-1, 1]) {
      const X = (v) => f(50 + side * v * B.k);
      const ax = 50 + side * 14 * B.k, ay = T + 2;
      const ear = `M${X(13)} ${f(T + 1)} C${X(21)} ${f(T - 1)} ${X(26.5)} ${f(T + 4)} ${X(25.5)} ${f(T + 13)} ` +
        `C${X(25)} ${f(T + 20)} ${X(21.5)} ${f(T + 23)} ${X(19)} ${f(T + 21)} C${X(16.5)} ${f(T + 19)} ${X(17.5)} ${f(T + 12)} ${X(13.5)} ${f(T + 6)} Z`;
      s += rot(side * (up ? -38 : 0), ax, ay, path(ear, fillO(sp.dark)));
    }
    return s;
  }

  // ---------- 얼굴 ----------
  // c: 눈 색 (판다처럼 검은 무늬 위의 눈은 흰색), lx·ly: 눈동자가 보는 쪽으로 살짝
  function eye(kind, x, y, c, lx, ly) {
    c = c || OUT;
    const px = x + (lx || 0), py = y + (ly || 0);
    switch (kind) {
      case 'closed':
        return path(`M${f(x - 2.6)} ${f(y)} Q${f(x)} ${f(y + 2.2)} ${f(x + 2.6)} ${f(y)}`, line(1.8, c));
      case 'happy':
        return path(`M${f(x - 2.6)} ${f(y + 1)} Q${f(x)} ${f(y - 2.2)} ${f(x + 2.6)} ${f(y + 1)}`, line(1.8, c));
      case 'dot':
        return ell(px, py, 1.9, 2.2, { fill: c });
      case 'shiny':
        return ell(px, py, 2.4, 2.7, { fill: c }) + circ(px - 0.8, py - 0.9, 0.85, { fill: c === OUT ? WHITE : OUT });
      case 'sleepy':
        return path(`M${f(x - 2.4)} ${f(y - 0.2)} A2.4 2.4 0 0 0 ${f(x + 2.4)} ${f(y - 0.2)} Z`, { fill: c });
      case 'squintL': // >
        return path(`M${f(x - 2.2)} ${f(y - 2)} L${f(x + 1.8)} ${f(y)} L${f(x - 2.2)} ${f(y + 2)}`, line(1.8, c));
      case 'squintR': // <
        return path(`M${f(x + 2.2)} ${f(y - 2)} L${f(x - 1.8)} ${f(y)} L${f(x + 2.2)} ${f(y + 2)}`, line(1.8, c));
      case 'star': {
        const pts = [];
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 1.2 : 3;
          const ang = -Math.PI / 2 + (i * Math.PI) / 5;
          pts.push(f(x + r * Math.cos(ang)) + ',' + f(y + r * Math.sin(ang)));
        }
        return el('polygon', { points: pts.join(' '), fill: c, stroke: c, 'stroke-width': 0.6, 'stroke-linejoin': 'round' });
      }
    }
    return '';
  }

  // 검은 무늬 위의 눈(판다): 흰자 없이 까만 눈동자에 반짝임 둘 (흰자가 보이면 노려보는 눈처럼 무섭다).
  // 무늬보다 조금 더 진한 동그라미라 눈 모양이 은은하게 보이고, 반짝임이 시선을 따라간다
  const PANDA_PATCH = '#57505c';
  function patchEye(kind, x, y, look) {
    const r = kind === 'shiny' ? 2.6 : 2.2;
    const px = x + look.x * 0.5, py = y + look.y * 0.4;
    return circ(px, py + 0.2, r, { fill: '#0d0a0c' }) +
      circ(px - r * 0.3, py - r * 0.28, r * 0.5, { fill: WHITE }) + circ(px + r * 0.4, py + r * 0.45, r * 0.22, { fill: WHITE });
  }

  // 고양이 눈 (검은 털 위): 노란 눈에 세로로 긴 동공, 반짝임. 놀란 눈(shiny)은 동공이 동그래진다
  function catEye(kind, x, y, look) {
    const px = x + look.x * 0.6, py = y + look.y * 0.4;
    const pw = kind === 'shiny' ? 1.5 : 0.75;
    return ell(x, y, 3.2, 3.4, { fill: '#f2d45c', stroke: '#1a1418', 'stroke-width': 0.6 }) +
      ell(px, py, pw, 2.6, { fill: '#1a1418' }) + circ(px - 0.9, py - 1.2, 0.65, { fill: WHITE });
  }

  function nose(kind, x, y, sp) {
    switch (kind) {
      case 'dark':
        return ell(x, y, 1.7, 1.2, { fill: OUT });
      case 'pink':
        return ell(x, y, 1.4, 1, { fill: NOSE_PINK });
      case 'button': // 동그랗고 반짝이는 큰 코
        return ell(x, y + 0.2, 2.3, 1.7, { fill: OUT }) + ell(x - 0.7, y - 0.4, 0.7, 0.45, { fill: WHITE, opacity: 0.8 });
      case 'tri': // 곰: 둥근 세모 코
        return path(`M${f(x - 2.8)} ${f(y - 1.3)} Q${f(x)} ${f(y - 2.1)} ${f(x + 2.8)} ${f(y - 1.3)} Q${f(x + 1)} ${f(y + 2)} ${f(x)} ${f(y + 2)} Q${f(x - 1)} ${f(y + 2)} ${f(x - 2.8)} ${f(y - 1.3)} Z`, { fill: OUT }) +
          ell(x - 0.8, y - 0.8, 0.8, 0.45, { fill: WHITE, opacity: 0.7 });
      case 'big': // 코알라: 크고 동그란 코
        return path(`M${f(x - 3.4)} ${f(y - 1)} Q${f(x)} ${f(y - 2.6)} ${f(x + 3.4)} ${f(y - 1)} Q${f(x + 3.4)} ${f(y + 4.6)} ${f(x)} ${f(y + 4.8)} Q${f(x - 3.4)} ${f(y + 4.6)} ${f(x - 3.4)} ${f(y - 1)} Z`, fillO(sp.dark, 1.4)) +
          ell(x - 1.2, y - 0.2, 0.9, 0.6, { fill: WHITE, opacity: 0.5 });
      case 'dots': // 아기 용: 콧구멍 둘
        return circ(x - 1.5, y + 0.4, 0.7, { fill: OUT }) + circ(x + 1.5, y + 0.4, 0.7, { fill: OUT });
      case 'beak':
        return path(`M${f(x - 3)} ${f(y - 0.6)} Q${f(x)} ${f(y - 2)} ${f(x + 3)} ${f(y - 0.6)} Q${f(x + 0.8)} ${f(y + 2.4)} ${f(x)} ${f(y + 2.5)} Q${f(x - 0.8)} ${f(y + 2.4)} ${f(x - 3)} ${f(y - 0.6)} Z`, fillO(sp.dark, 1.3));
    }
    return '';
  }

  function mouth(kind, x, y) {
    const l = (d) => path(d, line(1.6));
    switch (kind) {
      case 'open':
        return path(`M${f(x - 3)} ${f(y)} L${f(x + 3)} ${f(y)} Q${f(x + 3)} ${f(y + 4.4)} ${f(x)} ${f(y + 4.4)} Q${f(x - 3)} ${f(y + 4.4)} ${f(x - 3)} ${f(y)} Z`, fillO(MOUTH_IN, 1.5)) +
          ell(x, y + 3.1, 1.8, 1.1, { fill: TONGUE });
      case 'smile':
        return l(`M${f(x - 2.4)} ${f(y)} Q${f(x)} ${f(y + 2.6)} ${f(x + 2.4)} ${f(y)}`);
      case 'cat':
        return l(`M${f(x - 3)} ${f(y + 0.2)} Q${f(x - 1.5)} ${f(y + 2.4)} ${f(x)} ${f(y + 0.2)} Q${f(x + 1.5)} ${f(y + 2.4)} ${f(x + 3)} ${f(y + 0.2)}`);
      case 'o':
        return ell(x, y + 1.6, 1.6, 1.9, fillO(MOUTH_IN, 1.4));
      case 'blep':
        return ell(x + 1, y + 2.3, 1.3, 1.6, fillO(TONGUE, 1.1)) +
          l(`M${f(x - 3)} ${f(y + 0.2)} Q${f(x - 1.5)} ${f(y + 2.4)} ${f(x)} ${f(y + 0.2)} Q${f(x + 1.5)} ${f(y + 2.4)} ${f(x + 3)} ${f(y + 0.2)}`);
      case 'flat':
        return l(`M${f(x - 1.8)} ${f(y + 0.8)} L${f(x + 1.8)} ${f(y + 0.8)}`);
    }
    return '';
  }

  // 지금 표정: 프레임이 정한 표정(점프·잠 등) > 오버레이가 고른 표정(마우스·클릭 등) > 평소
  function expressionOf(frame, opts) {
    const name = (frame.face && D.EXPRESSIONS[frame.face] && frame.face) ||
      (opts && typeof opts.face === 'string' && Object.prototype.hasOwnProperty.call(D.EXPRESSIONS, opts.face) && opts.face) || 'normal';
    const e = D.EXPRESSIONS[name];
    return { eyes: frame.eyes === 'closed' ? 'closed' : e.eyes, mouth: e.mouth };
  }

  // 얼굴 위치: 걷는 방향·시선 쪽으로 살짝 돌아가 입체감을 낸다
  function face(a, B, sp, frame, fc, look, opts) {
    const cx = fc.cx, y = fc.y;
    const dx = B.dx;
    const lx = cx - dx, rx = cx + dx;
    const ex = expressionOf(frame, opts);
    const ec = sp.eye || OUT;
    let s = '';
    if (a.cheeks) s += ell(lx - 3.5, y + 4.5, 3, 1.8, { fill: BLUSH, opacity: 0.55 }) + ell(rx + 3.5, y + 4.5, 3, 1.8, { fill: BLUSH, opacity: 0.55 });
    let le = ex.eyes, re = ex.eyes;
    if (ex.eyes === 'wink') { le = 'dot'; re = 'happy'; }
    if (ex.eyes === 'squint') { le = 'squintL'; re = 'squintR'; }
    const ey = (k, x) => (sp.patchEyes && (k === 'dot' || k === 'shiny') ? patchEye(k, x, y, look)
      : sp.catEyes && (k === 'dot' || k === 'shiny') ? catEye(k, x, y, look)
      : eye(k, x, y, ec, look.x * 0.9, look.y * 0.7));
    s += ey(le, lx) + ey(re, rx);
    const hasNose = sp.nose && sp.nose !== 'none';
    const ny = y + 3;
    const my = B.my != null ? y + B.my : hasNose ? y + 4.6 : y + 3.4;
    if (sp.nose === 'beak') s += mouth(ex.mouth, cx, my + 1.2) + nose('beak', cx, ny, sp);
    else s += mouth(ex.mouth, cx, my) + (hasNose ? nose(sp.nose, cx, ny, sp) : '');
    return { svg: s, cx, lx, rx, y };
  }
  // ---------- 옷 ----------
  function outfitBody(a, B, clipId, fc, T) {
    if (a.outfit === 'none' || a.outfit === 'scarf' || a.outfit === 'bowtie' || a.outfit === 'necktie' || a.outfit === 'cape') return '';
    if (a.outfit === 'hanbok' || a.outfit === 'galaxy') return premiumOutfit(a, B, clipId, fc, T);
    const r = D.CLOTH_COLORS[a.outfitColor].ramp;
    const acc = D.CLOTH_COLORS[a.outfitAccent].ramp;
    const top = fc.y + 13; // 옷 시작선 (얼굴 아래)
    const rect = (y, h, fill) => el('rect', { x: 15, y: f(y), width: 70, height: f(h), fill });
    let s = '';
    if (a.outfit === 'tshirt') s = rect(top, 100 - top, r[1]);
    if (a.outfit === 'stripe') {
      s = rect(top, 100 - top, r[1]);
      for (let y = top + 4; y < 100; y += 6) s += rect(y, 3, acc[1]);
    }
    if (a.outfit === 'overalls') {
      s = rect(top + 9, 100 - top, r[1]) +
        el('rect', { x: 38, y: f(top), width: 3.6, height: 10, fill: r[1] }) +
        el('rect', { x: 58.4, y: f(top), width: 3.6, height: 10, fill: r[1] });
    }
    s = `<g clip-path="url(#${clipId})">${s}${path(`M15 ${f(top)} L85 ${f(top)}`, line(SW))}</g>`;
    if (a.outfit === 'overalls') s = s.replace(path(`M15 ${f(top)} L85 ${f(top)}`, line(SW)), path(`M15 ${f(top + 9)} L85 ${f(top + 9)}`, line(SW))) +
      circ(39.8, top + 9, 1.5, fillO(acc[1], 1)) + circ(60.2, top + 9, 1.5, fillO(acc[1], 1));
    return s;
  }

  function outfitNeck(a, B, fc) {
    if (a.outfit === 'cape' || a.outfit === 'hanbok') return premiumNeck(a, B, fc);
    if (a.outfit !== 'scarf' && a.outfit !== 'bowtie' && a.outfit !== 'necktie') return '';
    const r = D.CLOTH_COLORS[a.outfitColor].ramp;
    const acc = D.CLOTH_COLORS[a.outfitAccent].ramp;
    const y = fc.y + 13.5;
    if (a.outfit === 'necktie') {
      // 흰 셔츠 깃 + 매듭 + 사선 줄무늬 넥타이 (작은 동물은 넥타이도 짧게)
      const nx = fc.cx * 0.4 + 30, ny = y - 2.5;
      const len = Math.max(9, Math.min(20, BOTTOM - ny - 7));
      const collar = path(`M${f(nx - 8.5)} ${f(ny - 1)} L${f(nx - 1)} ${f(ny + 1)} L${f(nx - 4.6)} ${f(ny + 5.6)} Z`, fillO(WHITE, 1.2)) +
        path(`M${f(nx + 8.5)} ${f(ny - 1)} L${f(nx + 1)} ${f(ny + 1)} L${f(nx + 4.6)} ${f(ny + 5.6)} Z`, fillO(WHITE, 1.2));
      const tip = ny + 4.4 + len;
      let stripes = '';
      for (let k = ny + 9; k < tip - 3; k += 5.2) stripes += `M${f(nx - 2.7)} ${f(k + 1.1)} L${f(nx + 2.7)} ${f(k - 1.1)} `;
      return collar +
        path(`M${f(nx - 2.5)} ${f(ny + 4.4)} L${f(nx + 2.5)} ${f(ny + 4.4)} L${f(nx + 4)} ${f(tip - 4)} L${f(nx)} ${f(tip)} L${f(nx - 4)} ${f(tip - 4)} Z`, fillO(r[1], 1.2)) +
        (stripes ? path(stripes, line(1.2, acc[1])) : '') +
        path(`M${f(nx - 2.7)} ${f(ny + 0.3)} L${f(nx + 2.7)} ${f(ny + 0.3)} L${f(nx + 1.9)} ${f(ny + 4.8)} L${f(nx - 1.9)} ${f(ny + 4.8)} Z`, fillO(r[1], 1.2));
    }
    if (a.outfit === 'scarf') {
      const w = B.w + 1.5;
      return el('rect', Object.assign({ x: 55, y: f(y + 2), width: 6, height: 11, rx: 1.8 }, fillO(r[1]))) +
        el('rect', { x: 56, y: f(y + 10.5), width: 4, height: 1.6, fill: acc[1] }) +
        el('rect', Object.assign({ x: f(50 - w), y: f(y - 2.5), width: f(w * 2), height: 6, rx: 3 }, fillO(r[1]))) +
        el('rect', { x: 40, y: f(y - 1.3), width: 2.2, height: 3.6, fill: acc[1] }) +
        el('rect', { x: 46, y: f(y - 1.3), width: 2.2, height: 3.6, fill: acc[1] });
    }
    return path(`M50 ${f(y + 1.5)} L44.5 ${f(y - 1.5)} L44.5 ${f(y + 4.5)} Z M50 ${f(y + 1.5)} L55.5 ${f(y - 1.5)} L55.5 ${f(y + 4.5)} Z`, fillO(r[1], 1.5)) +
      circ(50, y + 1.5, 1.6, fillO(r[0], 1.2));
  }

  // ---------- 소품 ----------
  function accessory(a, B, fc, frame, T) {
    if (a.acc === 'none') return '';
    const r = D.CLOTH_COLORS[a.accColor].ramp;
    const y = fc.y;
    switch (a.acc) {
      case 'heartglasses': case 'monocle': case 'headphones': case 'balloon': case 'bokjumeoni': case 'norigae':
        return premiumAcc(a, B, fc, frame, T);
      case 'glasses':
        return circ(fc.lx, y, 4.4, { fill: WHITE, 'fill-opacity': 0.25, stroke: r[0], 'stroke-width': 1.4 }) +
          circ(fc.rx, y, 4.4, { fill: WHITE, 'fill-opacity': 0.25, stroke: r[0], 'stroke-width': 1.4 }) +
          path(`M${f(fc.lx + 4.4)} ${f(y - 0.6)} Q${f(fc.cx)} ${f(y - 2)} ${f(fc.rx - 4.4)} ${f(y - 0.6)}`, line(1.4, r[0]));
      case 'sunglasses': {
        const lens = (x) => el('rect', Object.assign({ x: f(x - 4.6), y: f(y - 3), width: 9.2, height: 6, rx: 2.4 }, fillO(r[1], 1.4)));
        return lens(fc.lx) + lens(fc.rx) + path(`M${f(fc.lx + 4.6)} ${f(y - 1.2)} L${f(fc.rx - 4.6)} ${f(y - 1.2)}`, line(1.4));
      }
      case 'bandaid': {
        const cx = fc.rx + 4.5, cy = y + 5.5;
        return rot(-20, cx, cy,
          el('rect', Object.assign({ x: f(cx - 4), y: f(cy - 1.5), width: 8, height: 3, rx: 1.5 }, fillO(r[2], 1))) +
          el('rect', { x: f(cx - 1.3), y: f(cy - 1.5), width: 2.6, height: 3, fill: r[1] }));
      }
      case 'idbadge': {
        // 가슴에 클립으로 단 사원증: 색 띠 + 증명사진 + 이름 줄
        const cx = 50 + B.w * 0.52, cy = Math.min(y + 17, BOTTOM - 14);
        return path(`M${f(cx)} ${f(cy - 3.4)} L${f(cx)} ${f(cy)}`, line(1.3, '#9aa3ad')) +
          el('rect', { x: f(cx - 4.2), y: f(cy - 0.5), width: 8.4, height: 10.5, rx: 1.4, fill: WHITE, stroke: OUT, 'stroke-width': 1.1 }) +
          el('rect', { x: f(cx - 3.1), y: f(cy + 0.7), width: 6.2, height: 2, fill: r[1] }) +
          circ(cx, cy + 5, 1.6, { fill: '#c9b8a6' }) + path(`M${f(cx - 2.4)} ${f(cy + 8.3)} L${f(cx + 2.4)} ${f(cy + 8.3)}`, line(0.8, '#9aa3ad'));
      }
      case 'flower': return ''; // 머리에 꽂는 꽃은 모자에 가려지지 않게 모자 다음에 그린다 (hairFlower)
    }
    return '';
  }

  // 머리에 꽂는 꽃: 모자를 써도 보이게 모자 위에 그린다 (모자 띠에 꽂은 모양)
  function hairFlower(a, B) {
    if (a.acc !== 'flower') return '';
    const r = D.CLOTH_COLORS[a.accColor].ramp;
    const cx = 50 - B.w * 0.62, cy = B.top + 6;
    let s = '';
    for (let i = 0; i < 5; i++) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      s += circ(cx + 2.2 * Math.cos(ang), cy + 2.2 * Math.sin(ang), 2.1, fillO(r[1], 1));
    }
    return s + circ(cx, cy, 1.6, fillO('#ffd54a', 1));
  }

  // ---------- 모자 (머리 꼭대기 가운데 = (0,0), 몸 반폭 23 기준) ----------
  function hat(a, B, facing, T) {
    if (a.hat === 'none') return '';
    if (PREMIUM_HAT[a.hat]) {
      const k = Math.max(0.78, B.w / 23);
      const flip = facing < 0 && a.hat === 'wizard';
      return `<g transform="translate(50 ${f(B.top)}) scale(${flip ? -f(k) : f(k)} ${f(k)})">${PREMIUM_HAT[a.hat](D.CLOTH_COLORS[a.hatColor].ramp, T || { clock: 0 })}</g>`;
    }
    const r = D.CLOTH_COLORS[a.hatColor].ramp;
    const w = D.CLOTH_COLORS.white.ramp;
    const y = D.CLOTH_COLORS.yellow.ramp;
    let s = '';
    let flip = false;
    switch (a.hat) {
      case 'beanie':
        s = path('M-14 7 Q-14 -9 0 -9 Q14 -9 14 7 Z', fillO(r[1])) +
          el('rect', Object.assign({ x: -15.5, y: 3, width: 31, height: 6, rx: 3 }, fillO(w[1]))) +
          circ(0, -9.5, 3.2, fillO(w[1]));
        break;
      case 'cap':
        s = path('M-13 6 Q-13 -9 0 -9 Q13 -9 13 6 Z', fillO(r[1])) +
          path('M5 3 Q21 1 23 5.5 Q16 7.5 5 6.5 Z', fillO(r[1]));
        flip = facing < 0;
        break;
      case 'crown':
        s = el('polygon', Object.assign({ points: '-10,4 -10,-7 -5,-2 0,-10 5,-2 10,-7 10,4' }, fillO(r[1])));
        break;
      case 'sprout':
        s = path('M0 3 Q-0.4 -2 0.8 -6', line(1.8, '#4f8a4a')) +
          rot(-30, -3.6, -7, ell(-3.6, -7, 4.2, 2.3, fillO(r[1], 1.5))) +
          rot(25, 4.6, -8, ell(4.6, -8, 4.6, 2.5, fillO(r[1], 1.5)));
        break;
      case 'ribbon':
        s = rot(-15, 11, 3,
          path('M11 3 Q3 -4 4 3 Q4 9 11 3 Z', fillO(r[1], 1.5)) +
          path('M11 3 Q19 -4 18 3 Q18 9 11 3 Z', fillO(r[1], 1.5)) + circ(11, 3, 1.8, fillO(r[1], 1.3)));
        flip = facing < 0;
        break;
      case 'party':
        s = path('M-7 3 L0 -17 L7 3 Z', fillO(r[1])) +
          path('M-4.6 -4 L4.6 -4 M-2.3 -10.5 L2.3 -10.5', line(2, y[1])) +
          circ(0, -18, 2.4, fillO(y[1], 1.4));
        break;
    }
    const k = Math.max(0.78, B.w / 23);
    return `<g transform="translate(50 ${f(B.top)}) scale(${flip ? -f(k) : f(k)} ${f(k)})">${s}</g>`;
  }

  // ---------- 야구 배트 (방망이) ----------
  // deg: 0 = 위로 세움, + = 앞(바라보는 쪽)으로. 뒤로 젖힌 동안(deg < 0)에는 배트가 몸 뒤로 간다
  // 방망이 그림은 손잡이 끝이 (0,0), 위로(-y) 약 30 길이. 손은 (0,-1.5)·(0,-6.5) 을 잡는다
  const WOOD = '#d9a066', TAPE = '#7a5038';
  const BAT_D = 'M-1.5 1 L-1.4 -9 Q-3.4 -18 -3.3 -29 A3.3 3.3 0 0 1 3.3 -29 Q3.4 -18 1.4 -9 L1.5 1 Z';
  const woodBat = (body, tape) => path(BAT_D, fillO(body, 1.5)) +
    el('rect', { x: -1.5, y: -7, width: 3, height: 7.5, fill: tape }) +
    ell(0, 1.6, 2.5, 1.4, fillO(tape, 1.3));
  function bat(a, B, sp, frame, facing, T) {
    const s = facing < 0 ? -1 : 1;
    const deg = frame.bat;
    // 손은 늘 몸 가장자리를 잡는다: 준비 자세(deg < 0)는 등 쪽, 휘두를 때는 앞쪽.
    // 몸 안쪽을 잡으면 휘두르는 도중 배트가 얼굴·몸을 뚫고 지나가는 것처럼 보인다
    const r = deg < 0 ? 0.66 : 0.6;
    const gy = B.top + B.h * r;
    const edge = B.w + (B.w2 - B.w) * Math.min(1, r * 1.3) - 1; // 그 높이의 몸 반폭 (손 위치와 같은 식)
    const gx = 50 + s * (deg < 0 ? -1 : 1) * (edge + 1);
    const place = (inner) => `<g transform="translate(${f(gx)} ${f(gy)}) scale(${s} 1) rotate(${f(deg)})">${inner}</g>`;
    const art = PREMIUM_BAT[a.bat];
    const wood = art ? art(T, frame) : woodBat(WOOD, TAPE);
    // 휘두르는 순간의 바람 자국
    const swoosh = frame.swoosh
      ? `<g transform="translate(${f(gx)} ${f(gy)}) scale(${s} 1)">${path('M-9 -27 A28 28 0 0 1 26 -10', { fill: 'none', stroke: OUT, 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: 0.25 })}${path('M-3 -21 A21 21 0 0 1 19 -6', { fill: 'none', stroke: OUT, 'stroke-width': 1.2, 'stroke-linecap': 'round', opacity: 0.2 })}</g>`
      : '';
    const c = handColor(a, sp);
    const grip = place(circ(0, -1.5, 3.4, fillO(c)) + circ(0, -6.5, 3.4, fillO(c)));
    return { behind: deg < 0, bat: swoosh + place(wood), grip };
  }


  // =====================================================================
  // 상점 아이템
  // =====================================================================

  // SMIL 애니메이션. 시작을 clock 만큼 앞당겨, 다시 그려도 이어서 움직이게 한다 (off 는 초 단위 엇갈림)
  const begin = (T, dur, off) => `${f(-((((T.clock || 0) / 1000) + (off || 0)) % dur))}s`;
  const anim = (T, attr, values, dur, off, extra) =>
    `<animate attributeName="${attr}" values="${values}" dur="${dur}s" begin="${begin(T, dur, off)}" repeatCount="indefinite"${extra || ''}/>`;
  const animT = (T, type, values, dur, off, extra) =>
    `<animateTransform attributeName="transform" type="${type}" values="${values}" dur="${dur}s" begin="${begin(T, dur, off)}" repeatCount="indefinite"${extra || ''}/>`;
  const SMOOTH = ' calcMode="spline" keySplines="0.45 0 0.55 1;0.45 0 0.55 1"'; // 3단계 값(오가기)용 부드러운 곡선
  const smil = anim; // svg() 안에서는 anim 이 동작 이름이라 이 이름으로 쓴다

  const GOLD = '#f7cd3c', GOLD_D = '#b8860b', GOLD_L = '#fff3a0';
  const RAINBOW = ['#ff7d8c', '#ffb27a', '#ffe68a', '#9ddc8c', '#9cc2ff', '#c7aaff'];

  // 하트 (가운데 cx,cy, s 배율: 1 이면 폭 약 9)
  const heartD = (cx, cy, s) => {
    const p = (x, y) => `${f(cx + x * s)} ${f(cy + y * s)}`;
    return `M${p(0, 3.6)} C${p(-6, -0.6)} ${p(-3.6, -5.4)} ${p(0, -2.2)} C${p(3.6, -5.4)} ${p(6, -0.6)} ${p(0, 3.6)} Z`;
  };
  // 반짝이는 네 갈래 별
  const twinkleD = (x, y, r) => `M${f(x)} ${f(y - r)} Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)} Q${f(x)} ${f(y)} ${f(x)} ${f(y + r)} Q${f(x)} ${f(y)} ${f(x - r)} ${f(y)} Q${f(x)} ${f(y)} ${f(x)} ${f(y - r)} Z`;
  // 다섯 갈래 별
  const starPts = (x, y, R, r) => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r : R;
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(f(x + rr * Math.cos(ang)) + ',' + f(y + rr * Math.sin(ang)));
    }
    return pts.join(' ');
  };
  // 다섯 꽃잎 꽃
  const flower = (x, y, rr, petal, center) => {
    let s = '';
    for (let i = 0; i < 5; i++) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      s += circ(x + rr * Math.cos(ang), y + rr * Math.sin(ang), rr * 0.95, fillO(petal, 1));
    }
    return s + circ(x, y, rr * 0.7, fillO(center, 0.9));
  };

  // ---------- 상점 모자 (머리 꼭대기 가운데 = (0,0)) ----------
  const PREMIUM_HAT = {
    // 천사 링: 머리 위에 떠서 위아래로 둥실, 옆에서 별빛이 반짝
    halo: (r, T) => {
      const ring = ell(0, -11, 10.5, 3.4, { fill: 'none', stroke: GOLD_L, 'stroke-width': 6, opacity: 0.45 }) +
        ell(0, -11, 10.5, 3.4, { fill: 'none', stroke: OUT, 'stroke-width': 4.4 }) +
        ell(0, -11, 10.5, 3.4, { fill: 'none', stroke: GOLD, 'stroke-width': 2.4 }) +
        path('M-7 -13.4 Q0 -15.2 6 -13.8', line(0.9, '#fffbe0'));
      const glint = `<g opacity="0">${anim(T, 'opacity', '0;1;0', 1.8, 0.4)}${path(twinkleD(11.5, -15, 2.6), { fill: '#fffbe0', stroke: GOLD_D, 'stroke-width': 0.5 })}</g>`;
      return `<g>${animT(T, 'translate', '0 0;0 -2;0 0', 2.4, 0, SMOOTH)}${ring}${glint}</g>`;
    },
    // 마법사 모자: 끝이 구부러진 고깔 + 넓은 챙 + 노란 띠와 별·달
    wizard: (r) => {
      const y = D.CLOTH_COLORS.yellow.ramp;
      return path('M-10.5 1 Q-8 -12 -1.5 -21 Q3.5 -28 10.5 -25.5 Q5 -22.5 3.6 -17 Q4.5 -7 10.5 1 Z', fillO(r[1])) +
        path('M-10 -3 Q0 -5.6 10 -3 L10.5 1 Q0 -1.6 -10.5 1 Z', fillO(y[1], 1.4)) +
        el('polygon', { points: starPts(-2.5, -10, 2.6, 1.1), fill: y[2], stroke: OUT, 'stroke-width': 0.8, 'stroke-linejoin': 'round' }) +
        path('M3.6 -16.4 A2.6 2.6 0 1 0 4.2 -11.6 A2 2 0 1 1 3.6 -16.4 Z', { fill: y[2], stroke: OUT, 'stroke-width': 0.8 }) +
        circ(-3, -17, 0.8, { fill: y[2] }) + circ(1.5, -6.5, 0.7, { fill: y[2] }) +
        el('polygon', { points: starPts(10.8, -25.6, 2.8, 1.2), fill: y[1], stroke: OUT, 'stroke-width': 1, 'stroke-linejoin': 'round' }) +
        path('M-19 3.5 Q0 -3.2 19 3.5 Q0 9 -19 3.5 Z', fillO(r[1])) +
        path('M-15 3.6 Q0 -0.6 15 3.6', line(0.9, r[0]));
    },
    // 꽃 화관: 여러 색 꽃과 잎을 머리 둘레에
    flowercrown: () => {
      const spots = [[-14.5, 5.5, '#ff9fb8'], [-9.5, 0.6, '#ffe68a'], [-3.4, -1.8, '#9cc2ff'], [3.4, -1.8, '#ffffff'], [9.5, 0.6, '#c7aaff'], [14.5, 5.5, '#ffb27a']];
      let leaves = '';
      for (let i = 0; i < spots.length - 1; i++) {
        const [x1, y1] = spots[i], [x2, y2] = spots[i + 1];
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - 1.6;
        leaves += rot((i - 2.5) * 16, mx, my, ell(mx, my, 2.8, 1.4, fillO('#7cc46b', 1)));
      }
      return leaves + spots.map(([x, y, c], i) => flower(x, y, i % 2 ? 1.9 : 2.2, c, i % 2 ? '#f5893f' : '#f7cd3c')).join('');
    },
    // 개구리 벙거지: 튀어나온 눈, 볼, 웃는 입
    frog: (r) => {
      const eye = (x) => circ(x, -9, 4.3, fillO(r[1])) + circ(x, -9.2, 2.8, { fill: WHITE }) + circ(x + 0.4, -8.8, 1.4, { fill: OUT }) + circ(x - 0.3, -9.6, 0.5, { fill: WHITE });
      return eye(-6.4) + eye(6.4) +
        path('M-12.5 3.5 Q-12.5 -8 0 -8 Q12.5 -8 12.5 3.5 Z', fillO(r[1])) +
        ell(-8, -1.4, 2, 1.2, { fill: BLUSH, opacity: 0.8 }) + ell(8, -1.4, 2, 1.2, { fill: BLUSH, opacity: 0.8 }) +
        path('M-3.2 -2.4 Q0 0.4 3.2 -2.4', line(1.3)) +
        path('M-18 4.6 Q0 -0.8 18 4.6 Q18 8 0 8 Q-18 8 -18 4.6 Z', fillO(r[2])) +
        path('M-13 3.4 Q0 0 13 3.4', line(0.9, r[0]));
    },
    // 딸기 모자: 씨앗과 꼭지
    strawberry: () => {
      const red = D.CLOTH_COLORS.red.ramp;
      let seeds = '';
      for (const [x, y] of [[-8, -1], [-3, -4.4], [3, -4.4], [8, -1], [-10.5, 3.8], [-4.5, 1.2], [1, 2], [6, 1.2], [11, 3.8]]) seeds += ell(x, y, 0.65, 1, { fill: '#ffe68a' });
      let calyx = '';
      for (let i = 0; i < 5; i++) calyx += rot(-80 + i * 40, 0, -8.6, ell(0, -12.4, 1.7, 4, fillO('#57b25e', 1.2)));
      return path('M-14.5 6.5 Q-15.5 -5 0 -9.2 Q15.5 -5 14.5 6.5 Q7 4 0 6 Q-7 4 -14.5 6.5 Z', fillO(red[1])) +
        path('M-10 -3.6 Q-6 -7 -1 -7.6', line(1.1, red[2])) + seeds + calyx +
        path('M0 -9.4 Q0.4 -13 2.4 -15', line(1.8, '#2c6a3a'));
    },
    // 족두리: 정수리에 얹은 작은 검은 관. 앞에 금꽃, 꼭대기에 구슬, 양옆에 늘어진 구슬 장식
    jokduri: () => {
      const ink = '#2c2c36';
      const bead = (x, y, r, c) => circ(x, y, r, { fill: c, stroke: OUT, 'stroke-width': 0.6 });
      let dangle = '';
      for (const sx of [-1, 1]) {
        dangle += path(`M${f(sx * 7.6)} 2.6 Q${f(sx * 9.6)} 5 ${f(sx * 9.4)} 8.4`, line(0.7, GOLD_D)) +
          bead(sx * 9.4, 5.4, 0.9, '#e0485c') + bead(sx * 9.4, 9, 1.2, GOLD);
      }
      return dangle +
        path('M-8.5 3.2 L-6.2 -6.4 Q0 -8.8 6.2 -6.4 L8.5 3.2 Q0 5 -8.5 3.2 Z', fillO(ink)) +
        path('M-2.6 -7.6 L-3 4 M2.6 -7.6 L3 4', line(0.7, '#55556a')) +
        ell(0, -7, 6.2, 1.7, fillO('#3a3a4a', 1.2)) +
        path('M-8.5 3.2 Q0 5 8.5 3.2', line(1.3, GOLD)) +
        path('M-5.2 -7.6 L-5.2 -9.6 M0 -8.6 L0 -11.2 M5.2 -7.6 L5.2 -9.6', line(0.8, GOLD_D)) +
        bead(-5.2, -10, 1.3, '#e0485c') + bead(5.2, -10, 1.3, '#e0485c') +
        bead(0, -11.8, 1.6, '#5cc9b0') + circ(-0.5, -12.4, 0.5, { fill: WHITE, opacity: 0.8 }) +
        flower(0, -1.2, 1.5, GOLD, '#e0485c');
    },
    // 갓: 비치는 넓은 챙 + 높은 대우 + 구슬 갓끈
    gat: () => {
      const ink = '#22222c';
      let beads = '';
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const t = i / 7;
          const x = sx * (16 + t * 1.2), y = 1.6 + t * 19;
          beads += circ(x, y, i % 2 ? 1 : 1.3, { fill: i % 2 ? '#3a2a24' : '#e8a040', stroke: OUT, 'stroke-width': 0.45 });
        }
      }
      return beads +
        path('M-6.8 -1.5 L-6 -16.5 Q-6 -18.6 0 -18.6 Q6 -18.6 6 -16.5 L6.8 -1.5 Z', fillO(ink)) +
        path('M-5.6 -16.2 L5.6 -16.2', line(0.7, '#55556a')) +
        el('rect', { x: -6.6, y: -5, width: 13.2, height: 2.4, fill: '#3a3a4a' }) +
        ell(0, -1.2, 20, 3.8, { fill: ink, 'fill-opacity': 0.5, stroke: OUT, 'stroke-width': 1.6 }) +
        ell(0, -1.2, 15.5, 2.4, { fill: 'none', stroke: '#55556a', 'stroke-width': 0.6, opacity: 0.8 }) +
        path('M-17 -2.4 Q-9 -4.4 -2 -4.4', line(0.7, WHITE)).replace('/>', ' opacity="0.35"/>');
    },
  };

  // ---------- 상점 방망이 (손잡이 끝 = (0,0), 위로 -y) ----------
  const PREMIUM_BAT = {
    // 황금 배트: 금빛 + 빛줄기, 끝에서 별이 반짝
    gold: (T) => woodBat(GOLD, '#c8323c') +
      path('M-1.9 -11 Q-2.7 -19 -2.4 -28', line(1, GOLD_L)) +
      path('M1.2 -12 Q1.9 -19 1.8 -27', line(0.7, GOLD_D)) +
      `<g opacity="0">${anim(T, 'opacity', '0;1;0;0', 1.8, 0)}${path(twinkleD(2.2, -27.5, 3.6), { fill: WHITE })}</g>` +
      `<g opacity="0">${anim(T, 'opacity', '0;0;1;0', 1.8, 0)}${path(twinkleD(-1.8, -17, 2.4), { fill: GOLD_L })}</g>`,
    // 사탕 배트: 흰 바탕에 빨간 사선 줄무늬
    candy: (T) => {
      const cid = T.id + 'bt';
      let stripes = '';
      for (let y = -36; y < 2; y += 5) stripes += path(`M-5 ${y + 3} L5 ${y - 1} L5 ${y + 1.6} L-5 ${y + 5.6} Z`, { fill: '#ef4f6a' });
      return `<defs><clipPath id="${cid}">${path(BAT_D, {})}</clipPath></defs>` +
        path(BAT_D, { fill: '#fffafa' }) + `<g clip-path="url(#${cid})">${stripes}</g>` +
        path('M-2 -12 Q-2.7 -20 -2.3 -28', line(0.9, WHITE)) +
        path(BAT_D, { fill: 'none', stroke: OUT, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }) +
        ell(0, 1.6, 2.5, 1.4, fillO('#ef4f6a', 1.3));
    },
    // 별빛 배트: 밤하늘 색 배트에 작은 별이 번갈아 반짝
    starry: (T) => {
      let st = '';
      [[-1.2, -26, 1.5, 0], [1.4, -21, 1.2, 0.6], [-0.8, -15, 1.1, 1.2], [1.6, -28.5, 0.9, 0.9]].forEach(([x, y, r, off]) => {
        st += `<g>${anim(T, 'opacity', '1;0.2;1', 1.6, off)}${path(twinkleD(x, y, r * 1.5), { fill: '#fff6c4' })}</g>`;
      });
      return woodBat('#34407a', '#c7aaff') + path('M-2 -12 Q-2.7 -20 -2.3 -28', line(0.8, '#6b7bc0')) + st;
    },
    // 뿅망치: 노란 손잡이 + 주름진 빨간 머리
    hammer: () => {
      let pleats = '';
      for (const x of [-4.5, -1.5, 1.5, 4.5]) pleats += path(`M${x} -29 L${x} -21`, line(0.8, '#b52a2a'));
      return el('rect', Object.assign({ x: -1.5, y: -21, width: 3, height: 22.5, rx: 1.2 }, fillO('#ffd23f', 1.3))) +
        el('rect', Object.assign({ x: -8, y: -30, width: 16, height: 10, rx: 1.5 }, fillO('#e8423f', 1.4))) + pleats +
        el('rect', Object.assign({ x: -10.5, y: -31.5, width: 3.6, height: 13, rx: 1.6 }, fillO('#ffd23f', 1.3))) +
        el('rect', Object.assign({ x: 6.9, y: -31.5, width: 3.6, height: 13, rx: 1.6 }, fillO('#ffd23f', 1.3)));
    },
    // 대파: 흰 줄기 + 연두 → 초록 잎, 아래에 뿌리
    leek: () => path('M-1.4 2.5 L-2.4 5 M0 2.8 L0 5.6 M1.4 2.5 L2.4 5', line(0.8, '#b9a77a')) +
      path('M-1.8 -19 Q-6.5 -27 -6 -36 Q-2.6 -28 0 -19 Z', fillO('#4a9e4f', 1.2)) +
      path('M1.6 -19 Q6.2 -25 7.4 -33 Q3 -27 -0.2 -19 Z', fillO('#4a9e4f', 1.2)) +
      path('M-1.4 -19 Q-0.6 -31 0.8 -39 Q2.6 -30 1.6 -19 Z', fillO('#57b25e', 1.2)) +
      el('rect', Object.assign({ x: -2.3, y: -21, width: 4.6, height: 24, rx: 2.2 }, fillO('#f6f7ec', 1.3))) +
      el('rect', { x: -1.6, y: -20.3, width: 3.2, height: 6, rx: 1.4, fill: '#cfe8a0' }) +
      path('M-0.8 -13 L-0.8 0', line(0.6, '#e0e3cf')),
    // 고등어: 꼬리를 잡는다. 등은 푸른 무늬, 배는 은빛
    fish: () => path('M0 -5 L-4.4 3.4 L0 0.6 L4.4 3.4 Z', fillO('#5d84ad', 1.2)) +
      path('M0 -4 Q5.2 -12 4.8 -22 Q4.2 -31 0 -35 Q-4.2 -31 -4.8 -22 Q-5.2 -12 0 -4 Z', fillO('#7fa6c9', 1.4)) +
      path('M0 -4.6 Q-4.6 -12 -4.2 -22 Q-3.8 -30 0 -34 Z', { fill: '#dfe9f2' }) +
      path('M0.8 -10 q1.6 -1.6 3.2 0 M0.6 -15 q1.8 -1.8 3.6 0 M0.6 -20 q1.8 -1.8 3.6 0 M0.8 -25 q1.6 -1.6 3 0', line(0.8, '#3c5f86')) +
      path('M0 -4 Q5.2 -12 4.8 -22 Q4.2 -31 0 -35 Q-4.2 -31 -4.8 -22 Q-5.2 -12 0 -4 Z', { fill: 'none', stroke: OUT, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }) +
      path('M-3.2 -26 Q0 -24 3.2 -26', line(0.8)) +
      circ(-1.6, -29.5, 1.5, fillO(WHITE, 0.6)) + circ(-1.6, -29.5, 0.7, { fill: OUT }),
    // 베개: 아래 귀퉁이를 잡는다. 휘두르는 순간 깃털이 날린다
    pillow: (T, frame) => {
      const PD = 'M-8.5 -9 Q-10 -20 -8.5 -31 Q0 -33.5 8.5 -31 Q10 -20 8.5 -9 Q0 -6.8 -8.5 -9 Z';
      const feathers = frame && frame.swoosh
        ? rot(-30, 11, -30, ell(11, -30, 1.4, 3.2, fillO(WHITE, 0.7))) + rot(40, 14, -22, ell(14, -22, 1.2, 2.8, fillO(WHITE, 0.7))) + rot(10, 6, -37, ell(6, -37, 1.1, 2.6, fillO(WHITE, 0.7)))
        : '';
      return path('M-2.2 -8 L-1.3 1 L1.3 1 L2.2 -8 Z', fillO('#fbf8ff', 1.2)) +
        path(PD, fillO('#fbf8ff', 1.4)) +
        path('M-6.5 -14 Q0 -12.6 6.5 -14 M-6.8 -26 Q0 -27.6 6.8 -26', line(0.9, '#c7d7ff')) +
        path(heartD(0, -20, 0.62), { fill: '#ffb3c4' }) + feathers;
    },
    // 바게트: 노릇한 빵 + 칼집
    baguette: () => path('M-2.8 1.5 Q-4.2 -16 -3.6 -32 Q0 -36.5 3.6 -32 Q4.2 -16 2.8 1.5 Q0 3.2 -2.8 1.5 Z', fillO('#d9954a', 1.4)) +
      path('M-1.8 -11 L2 -14.5 M-2 -18 L2.2 -21.5 M-2 -25 L2 -28.5', line(1.3, '#f3d29b')) +
      path('M-2.2 -6 Q-2.8 -16 -2.4 -30', line(0.7, '#e8b06a')),
    // 요술봉: 분홍 막대 + 노란 별, 별 둘레가 반짝
    wand: (T, frame) => {
      const trail = frame && frame.swoosh
        ? path(twinkleD(-7, -22, 2.4), { fill: GOLD_L }) + path(twinkleD(-4, -36, 1.8), { fill: '#ffb3c4' }) + path(twinkleD(-10, -30, 1.5), { fill: WHITE })
        : '';
      return el('rect', Object.assign({ x: -1.2, y: -22, width: 2.4, height: 23.5, rx: 1.1 }, fillO('#f7a1c4', 1.2))) +
        path('M-1.2 -6 L1.2 -8 M-1.2 -12 L1.2 -14 M-1.2 -18 L1.2 -20', line(0.8, WHITE)) +
        path('M0 -21.5 L-4 -23.8 L-4 -19.2 Z M0 -21.5 L4 -23.8 L4 -19.2 Z', fillO('#9cc2ff', 0.9)) + circ(0, -21.5, 1.2, fillO('#9cc2ff', 0.8)) +
        `<g>${animT(T, 'rotate', '-8 0 -28;8 0 -28;-8 0 -28', 2.4, 0, SMOOTH)}` +
        el('polygon', Object.assign({ points: starPts(0, -28, 7.2, 3.4) }, fillO(GOLD, 1.4))) +
        path(heartD(0, -27.6, 0.38), { fill: '#ff7d8c' }) + '</g>' +
        `<g opacity="0">${anim(T, 'opacity', '0;1;0', 1.4, 0)}${path(twinkleD(6.5, -34, 2.2), { fill: WHITE })}</g>` +
        `<g opacity="0">${anim(T, 'opacity', '0;1;0', 1.4, 0.7)}${path(twinkleD(-6.8, -31, 1.8), { fill: GOLD_L })}</g>` + trail;
    },
  };

  // ---------- 상점 옷 ----------
  function premiumOutfit(a, B, clipId, fc, T) {
    const top = fc.y + 13;
    const rect = (y, h, fill, x, w) => el('rect', { x: x == null ? 15 : f(x), y: f(y), width: w == null ? 70 : f(w), height: f(h), fill });
    let s = '';
    let edge = top; // 옷 윗선
    if (a.outfit === 'hanbok') {
      // 저고리(크림) + 양옆 색동 띠 + 분홍 치마
      const jy = top + 10.5;
      s = rect(top, jy - top, '#fff6dc');
      const bands = ['#e0485c', '#f7cd3c', '#57b25e', '#4f86e6', '#f27ab3'];
      const bh = (jy - top) / bands.length;
      const sw = 5.5; // 몸 가장자리에서 안쪽으로 색동 띠 폭
      bands.forEach((c, i) => { s += rect(top + i * bh, bh + 0.05, c, 15, 50 - B.w2 + sw - 15) + rect(top + i * bh, bh + 0.05, c, 50 + B.w2 - sw, 35 - B.w2 + sw); });
      s += rect(jy, 100 - jy, '#f27ab3') + rect(jy, 2.4, '#e05a9b');
      s += path(`M15 ${f(jy)} L85 ${f(jy)}`, line(1.4));
      s += path(`M41 ${f(top)} L50 ${f(top + 7.5)} L59 ${f(top)}`, { fill: 'none', stroke: OUT, 'stroke-width': 4, 'stroke-linejoin': 'round' }) +
        path(`M41 ${f(top)} L50 ${f(top + 7.5)} L59 ${f(top)}`, { fill: 'none', stroke: WHITE, 'stroke-width': 2.2, 'stroke-linejoin': 'round' });
    } else if (a.outfit === 'galaxy') {
      // 보라빛 밤하늘 + 은하수 띠 + 반짝이는 별
      const gid = clipId + 'g';
      s = `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#2d3d72"/><stop offset="0.6" stop-color="#4a3a86"/><stop offset="1" stop-color="#6b4aa0"/></linearGradient></defs>` +
        el('rect', { x: 15, y: f(top), width: 70, height: f(100 - top), fill: `url(#${gid})` }) +
        rot(-24, 50, top + 14, ell(50, top + 14, 30, 4.5, { fill: WHITE, opacity: 0.13 })) +
        rot(-24, 50, top + 14, ell(50, top + 14, 22, 1.6, { fill: WHITE, opacity: 0.16 }));
      const stars = [[38, 5, 1.8, 0], [58, 3, 1.3, 0.7], [64, 11, 2.2, 1.3], [44, 15, 1.2, 0.3], [33, 20, 1.5, 1.8], [55, 21, 1.9, 1], [69, 24, 1.1, 0.5], [47, 27, 1.3, 1.5]];
      for (const [x, dy, rr, off] of stars) {
        const y = top + dy;
        if (y > BOTTOM - 1) continue;
        s += rr > 1.4
          ? `<g>${anim(T, 'opacity', '1;0.25;1', 2.2, off)}${path(twinkleD(x, y, rr * 1.4), { fill: '#fff6c4' })}</g>`
          : circ(x, y, rr * 0.55, { fill: '#e8e4ff' });
      }
      s += rect(top, 2.4, '#1e2a52'); // 목 고무단
    }
    return `<g clip-path="url(#${clipId})">${s}${path(`M15 ${f(edge)} L85 ${f(edge)}`, line(SW))}</g>`;
  }

  // 옷의 목 부분 (몸 외곽선 위): 망토 걸쇠, 한복 고름
  function premiumNeck(a, B, fc) {
    const r = D.CLOTH_COLORS[a.outfitColor].ramp;
    const y = fc.y + 13.5;
    if (a.outfit === 'cape') {
      const w = B.w * 0.92;
      return el('rect', Object.assign({ x: f(50 - w), y: f(y - 1.8), width: f(w * 2), height: 3.6, rx: 1.8 }, fillO(r[1], 1.4))) +
        circ(50, y, 2.6, fillO(GOLD, 1.3)) + circ(49.3, y - 0.7, 0.8, { fill: GOLD_L });
    }
    if (a.outfit === 'hanbok') {
      // 고름: 긴 끈과 짧은 고리 (짙은 자주)
      const gx = 52, gy = y + 7;
      const c = '#a8234a';
      return rot(14, gx, gy, el('rect', Object.assign({ x: f(gx - 1.3), y: f(gy), width: 2.6, height: 10.5, rx: 1.1 }, fillO(c, 1.1)))) +
        rot(-24, gx, gy, el('rect', Object.assign({ x: f(gx - 1.2), y: f(gy), width: 2.4, height: 7.5, rx: 1.1 }, fillO(c, 1.1)))) +
        path(`M${f(gx)} ${f(gy)} q-3.6 -1.4 -4.6 1.6 q3 1.4 4.6 -1.6 Z`, fillO(c, 1.1)) +
        circ(gx, gy, 1.3, fillO('#d8456e', 1));
    }
    return '';
  }

  // 망토: 몸 뒤. 바람에 끝자락이 계속 펄럭이고, 걸을 때는 뒤로 날린다
  function capeBack(a, B, fc, T) {
    if (a.outfit !== 'cape') return '';
    const r = D.CLOTH_COLORS[a.outfitColor].ramp;
    // 어깨부터 몸보다 조금 넓게 내려와 양옆으로 보인다 (키 작은 동물도 보이게)
    const ny = fc.y + 7, by = BOTTOM - 1.5;
    const wt = B.w + 0.5, wb = B.w2 + 8;
    const walking = T.anim === 'walk' || T.anim === 'held';
    const sx = walking ? -(T.facing || 1) * 7 : 0;
    const d = (amp) => `M${f(50 - wt)} ${f(ny)} C${f(50 - wt - 3)} ${f(ny + 14)} ${f(50 - wb + sx)} ${f(by - 12)} ${f(50 - wb + sx)} ${f(by)} ` +
      `Q${f(50 - wb / 2 + sx)} ${f(by + amp)} ${f(50 + sx)} ${f(by)} Q${f(50 + wb / 2 + sx)} ${f(by - amp)} ${f(50 + wb + sx)} ${f(by)} ` +
      `C${f(50 + wb + sx)} ${f(by - 12)} ${f(50 + wt + 3)} ${f(ny + 14)} ${f(50 + wt)} ${f(ny)} Z`;
    const dur = walking ? 0.6 : 1.6;
    return `<path d="${d(3)}" fill="${r[1]}" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round">${anim(T, 'd', `${d(3)};${d(-3)};${d(3)}`, dur, 0, SMOOTH)}</path>` +
      path(`M${f(50 - wt + 1)} ${f(ny + 3)} Q${f(50 - wb + 3 + sx)} ${f(by - 14)} ${f(50 - wb + 4 + sx)} ${f(by - 3)}`, line(1, r[0]));
  }

  // ---------- 상점 소품 ----------
  function premiumAcc(a, B, fc, frame, T) {
    const r = D.CLOTH_COLORS[a.accColor].ramp;
    const y = fc.y;
    switch (a.acc) {
      case 'heartglasses': {
        const lens = (x) => path(heartD(x, y + 0.4, 0.95), { fill: r[1], 'fill-opacity': 0.88, stroke: OUT, 'stroke-width': 1.3, 'stroke-linejoin': 'round' }) +
          ell(x - 1.8, y - 1.3, 1.1, 0.7, { fill: WHITE, opacity: 0.85 });
        return lens(fc.lx) + lens(fc.rx) + path(`M${f(fc.lx + 3.4)} ${f(y - 1.4)} Q${f(fc.cx)} ${f(y - 2.6)} ${f(fc.rx - 3.4)} ${f(y - 1.4)}`, line(1.3));
      }
      case 'monocle': {
        const x = fc.rx, rr = 4.6;
        return circ(x, y, rr, { fill: WHITE, 'fill-opacity': 0.3, stroke: OUT, 'stroke-width': 3 }) +
          circ(x, y, rr, { fill: 'none', stroke: r[1], 'stroke-width': 1.5 }) +
          path(`M${f(x - 2.6)} ${f(y - 2)} Q${f(x - 1)} ${f(y - 3.3)} ${f(x + 0.8)} ${f(y - 3)}`, line(0.9, WHITE)) +
          path(`M${f(x + 1.5)} ${f(y + rr)} Q${f(x + 3)} ${f(y + 12)} ${f(50 + B.w - 3)} ${f(y + 15)}`, { fill: 'none', stroke: r[0], 'stroke-width': 0.9, 'stroke-dasharray': '1.2 0.9', 'stroke-linecap': 'round' });
      }
      case 'headphones': {
        const hy = fc.y - 2.5, ty = B.top - 3.5;
        const xl = 50 - B.w - 1.2, xr = 50 + B.w + 1.2;
        const band = `M${f(xl + 1)} ${f(hy)} Q${f(xl)} ${f(ty)} 50 ${f(ty)} Q${f(xr)} ${f(ty)} ${f(xr - 1)} ${f(hy)}`;
        const cup = (x) => el('rect', Object.assign({ x: f(x - 3.4), y: f(hy - 5), width: 6.8, height: 10.5, rx: 3.2 }, fillO(r[1], 1.5))) +
          el('rect', { x: f(x - 1.6), y: f(hy - 3.4), width: 3.2, height: 7.2, rx: 1.6, fill: r[0] });
        return path(band, line(5)) + path(band, line(2.8, r[1])) + path(band, { fill: 'none', stroke: WHITE, 'stroke-width': 0.8, 'stroke-linecap': 'round', opacity: 0.5, 'stroke-dasharray': '6 40' }) +
          cup(xl) + cup(xr);
      }
      case 'balloon': {
        // 뒤쪽 손에 쥔 하트 풍선. 손을 축으로 살랑살랑 흔들린다
        const side = T.facing > 0 ? -1 : 1;
        const pose = frame.arms === 'grip' ? 'down' : frame.arms || 'down';
        const hp = (HAND[pose] || HAND.down)[side < 0 ? 0 : 1];
        const hx = 50 + side * (B.w + (B.w2 - B.w) * Math.min(1, hp.r * 1.3) + 0.5);
        const hy = B.top + B.h * hp.r;
        const bx = 50 + side * (B.w2 + 9), byy = Math.min(B.top - 2, hy - 30);
        const str = path(`M${f(hx)} ${f(hy)} Q${f(hx + side * 6)} ${f((hy + byy) / 2 + 4)} ${f(bx)} ${f(byy + 6.2)}`, line(0.9, '#8a7a72'));
        const ball = path(heartD(bx, byy, 1.45), fillO(r[1], 1.6)) +
          path(`M${f(bx - 0.9)} ${f(byy + 5.3)} L${f(bx + 0.9)} ${f(byy + 5.3)} L${f(bx)} ${f(byy + 6.6)} Z`, fillO(r[1], 1)) +
          ell(bx - 2.8 * 1.45 * 0.6, byy - 2.2, 1.3, 0.9, { fill: WHITE, opacity: 0.75 });
        return `<g>${animT(T, 'rotate', `-5 ${f(hx)} ${f(hy)};5 ${f(hx)} ${f(hy)};-5 ${f(hx)} ${f(hy)}`, 3, 0, SMOOTH)}${str}${ball}</g>`;
      }
      case 'bokjumeoni': {
        // 앞쪽 손에 매단 복주머니: 끈을 축으로 달랑달랑
        const side = T.facing < 0 ? -1 : 1;
        const pose = frame.arms === 'grip' ? 'down' : frame.arms || 'down';
        const hp = (HAND[pose] || HAND.down)[side < 0 ? 0 : 1];
        const hx = 50 + side * (B.w + (B.w2 - B.w) * Math.min(1, hp.r * 1.3) + 1.5);
        const hy = B.top + B.h * hp.r;
        const k = 0.85, top = hy + 3.2;
        const P = (x, yy) => `${f(hx + x * k)} ${f(top + yy * k)}`;
        const bag = `M${P(-3, 0)} Q${P(-7.5, 2.5)} ${P(-7, 7.5)} Q${P(-6.5, 12)} ${P(0, 12)} Q${P(6.5, 12)} ${P(7, 7.5)} Q${P(7.5, 2.5)} ${P(3, 0)} Z`;
        const frill = `M${P(-3, 0.4)} L${P(-4.6, -2.6)} L${P(-1.6, -1.2)} L${P(0, -3.2)} L${P(1.6, -1.2)} L${P(4.6, -2.6)} L${P(3, 0.4)} Z`;
        const art = path(`M${f(hx)} ${f(hy)} L${f(hx)} ${f(top - 1.5)}`, line(1, '#b8860b')) +
          path(frill, fillO(r[1], 1.1)) + path(bag, fillO(r[1], 1.3)) +
          path(`M${P(-3.4, 0.6)} L${P(3.4, 0.6)}`, line(1.3, GOLD)) +
          circ(hx, top + 6.8 * k, 2.4 * k, { fill: 'none', stroke: GOLD, 'stroke-width': 0.9 }) +
          path(`M${P(-1.3, 6.8)} L${P(1.3, 6.8)} M${P(0, 5.5)} L${P(0, 8.1)}`, line(0.7, GOLD)) +
          path(`M${P(-5.2, 3.2)} Q${P(-5.8, 6)} ${P(-4.8, 8.6)}`, line(0.8, r[2]));
        return `<g>${animT(T, 'rotate', `-7 ${f(hx)} ${f(hy)};7 ${f(hx)} ${f(hy)};-7 ${f(hx)} ${f(hy)}`, 1.8, 0, SMOOTH)}${art}</g>`;
      }
      case 'norigae': {
        // 가슴께에 늘어뜨린 노리개: 고리 → 매듭 → 옥 → 술
        const cx = 50 + B.w * 0.42, cy = fc.y + 16;
        const len = Math.max(5, Math.min(11, BOTTOM - 3 - (cy + 9.5)));
        let tassel = '';
        for (let i = -2; i <= 2; i++) tassel += path(`M${f(cx + i * 0.45)} ${f(cy + 9.6)} L${f(cx + i * 0.9)} ${f(cy + 9.6 + len)}`, line(1, i % 2 ? r[0] : r[1]));
        return path(`M${f(cx)} ${f(cy - 3)} L${f(cx)} ${f(cy)}`, line(0.9, r[0])) +
          el('polygon', Object.assign({ points: `${f(cx)},${f(cy - 1)} ${f(cx + 2.3)},${f(cy + 1.4)} ${f(cx)},${f(cy + 3.8)} ${f(cx - 2.3)},${f(cy + 1.4)}` }, fillO(r[1], 0.9))) +
          ell(cx, cy + 6.6, 2.2, 2.8, fillO('#5cc9b0', 1)) + ell(cx - 0.7, cy + 5.6, 0.6, 0.9, { fill: WHITE, opacity: 0.75 }) +
          el('rect', Object.assign({ x: f(cx - 1.6), y: f(cy + 9), width: 3.2, height: 1.4, rx: 0.6 }, fillO(GOLD, 0.7))) + tassel;
      }
    }
    return '';
  }

  // ---------- 효과 ----------
  // 몸 뒤: 무지개 오라
  function fxBehind(a, B, T) {
    if (a.fx !== 'rainbow') return '';
    const cx = 50, rx0 = B.w2 + 8, ry0 = BOTTOM - B.top + 9;
    let s = '';
    RAINBOW.forEach((c, i) => {
      const rx = rx0 + (RAINBOW.length - 1 - i) * 2.3, ry = ry0 + (RAINBOW.length - 1 - i) * 2.3;
      s += path(`M${f(cx - rx)} ${BOTTOM} A${f(rx)} ${f(ry)} 0 0 1 ${f(cx + rx)} ${BOTTOM}`, { fill: 'none', stroke: c, 'stroke-width': 2.4, 'stroke-linecap': 'round' });
    });
    return `<g opacity="0.6">${anim(T, 'opacity', '0.35;0.75;0.35', 3, 0, SMOOTH)}${s}</g>`;
  }

  // 몸 앞: 반짝이·하트·음표·먹구름
  function fxFront(a, B, T) {
    const top = B.top;
    const L = 50 - B.w2, R = 50 + B.w2;
    switch (a.fx) {
      case 'sparkle': {
        const spots = [[L - 6, top + 6, 3.2, 0], [R + 5, top + 1, 2.6, 0.55], [R + 8, top + 26, 3.4, 1.1], [L - 8, top + 32, 2.4, 0.8], [L - 2, BOTTOM - 10, 2, 1.4], [R + 3, BOTTOM - 6, 2.2, 0.3]];
        return spots.map(([x, y, rr, off]) =>
          `<g transform="translate(${f(x)} ${f(y)})"><g transform="scale(0)">${animT(T, 'scale', '0;1;0', 1.6, off, SMOOTH)}${path(twinkleD(0, 0, rr), { fill: GOLD_L, stroke: GOLD_D, 'stroke-width': 0.6, 'stroke-linejoin': 'round' })}</g></g>`).join('');
      }
      case 'hearts': {
        const list = [[L - 3, 0, '#ff7d8c', 1], [R + 3, 0.8, '#f27ab3', 0.8], [50 + B.w * 0.6, 1.6, '#ff9fb8', 0.9]];
        return list.map(([x, off, c, k]) => {
          const y0 = top + 14;
          return `<g opacity="0">${anim(T, 'opacity', '0;1;1;0', 2.4, off)}${animT(T, 'translate', `0 0;${f((x > 50 ? 2 : -2))} -9;0 -18`, 2.4, off)}${path(heartD(x, y0, 0.7 * k), fillO(c, 1))}</g>`;
        }).join('');
      }
      case 'notes': {
        const note = (x, y, c, two) => two
          ? path(`M${f(x)} ${f(y)} L${f(x)} ${f(y - 7)} L${f(x + 5)} ${f(y - 8.4)} L${f(x + 5)} ${f(y - 1.4)}`, line(1.2, OUT)) +
            rot(-20, x - 1.3, y, ell(x - 1.3, y, 1.8, 1.3, { fill: c, stroke: OUT, 'stroke-width': 0.8 })) +
            rot(-20, x + 3.7, y - 1.4, ell(x + 3.7, y - 1.4, 1.8, 1.3, { fill: c, stroke: OUT, 'stroke-width': 0.8 }))
          : path(`M${f(x)} ${f(y)} L${f(x)} ${f(y - 7.5)} Q${f(x + 1.5)} ${f(y - 5)} ${f(x + 3.8)} ${f(y - 4.4)}`, line(1.2, OUT)) +
            rot(-20, x - 1.3, y, ell(x - 1.3, y, 2, 1.4, { fill: c, stroke: OUT, 'stroke-width': 0.8 }));
        const list = [[R + 2, top + 12, '#9066d6', false, 0], [L - 4, top + 8, '#4f86e6', true, 1], [R + 6, top + 4, '#f27ab3', false, 2]];
        return list.map(([x, y, c, two, off]) =>
          `<g opacity="0">${anim(T, 'opacity', '0;1;1;0', 3, off)}${animT(T, 'translate', `0 0;${x > 50 ? 3 : -3} -7;${x > 50 ? -1 : 1} -14`, 3, off)}${note(x, y, c, two)}</g>`).join('');
      }
      case 'rain': {
        // 머리(모자) 위 먹구름에서 머리 위로만 비가 내린다
        const cy = top + headLift(a, B) - 8;
        const blob = [[-6, 0.5, 4.2], [0, -2.2, 5.4], [6.2, 0.4, 4.4], [2.5, 2.2, 4]];
        const cloud = blob.map(([x, y, rr]) => circ(50 + x, cy + y, rr, { fill: OUT, stroke: OUT, 'stroke-width': SW * 2 })).join('') +
          blob.map(([x, y, rr]) => circ(50 + x, cy + y, rr, { fill: '#b9c3d8' })).join('') +
          path(`M${f(44)} ${f(cy - 1.6)} Q${f(47)} ${f(cy - 4.8)} ${f(50.5)} ${f(cy - 4)}`, line(1, '#dfe5f1'));
        let drops = '';
        [[-5, 0], [-1, 0.45], [3, 0.2], [6.5, 0.65]].forEach(([x, off]) => {
          drops += `<g opacity="0">${anim(T, 'opacity', '0;1;0', 0.9, off)}${animT(T, 'translate', '0 0;0 9', 0.9, off)}${path(`M${f(50 + x)} ${f(cy + 5)} l-0.8 2.6`, line(1.4, '#4f86e6'))}</g>`;
        });
        return `<g>${animT(T, 'translate', '0 0;0 -1;0 0', 2.6, 0, SMOOTH)}${drops}${cloud}</g>`;
      }
    }
    return '';
  }

  // ---------- 합성 ----------
  // opts.face 표정 이름 (EXPRESSIONS), opts.look 시선 {x, y} (-1~1, 마우스 쪽)
  function svg(appearance, anim, index, facing, opts) {
    const a = A.sanitize(appearance);
    const frame = A.getFrame(anim || 'idle', index || 0);
    const sp = D.SPECIES[a.species];
    const B = bodyOf(a.species);
    const clamp = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
    const look = { x: clamp(opts && opts.look && opts.look.x), y: clamp(opts && opts.look && opts.look.y) };
    // 얼굴은 걷는 방향과 시선 쪽으로 조금 돌아간다 (몸통은 그대로라 고개를 돌리는 느낌)
    const fx = (facing > 0 ? 2.5 : facing < 0 ? -2.5 : 0) + look.x * 1.8;
    const fy = look.y * 1.1;
    const dy = frame.dy || 0;
    const id = 'pa' + (++uid).toString(36);
    const wag = anim === 'walk' || anim === 'jump' || anim === 'wave' ? ((index || 0) % 2 ? 10 : -10) : 0;
    const fc0 = { y: B.top + B.face + fy, cx: 50 + fx };

    // 몸과 그 위의 모든 것은 한 그룹: 위아래 이동 + 숨쉬기(살짝 눌림)
    let g = '';
    const clock = opts && Number.isFinite(opts.clock) ? opts.clock : 0;
    const T = { clock, id, facing: facing || 0, index: index || 0, anim: anim || 'idle' };
    g += fxBehind(a, B, T);
    g += tail(a, B, sp, facing || 0, wag, T);
    g += earsBack(a, B, sp, T);
    g += capeBack(a, B, fc0, T);
    const bt = frame.bat != null ? bat(a, B, sp, frame, facing || 0, T) : null;
    if (bt && bt.behind) g += bt.bat;
    g += hands(a, B, sp, frame.arms || 'down');
    g += `<defs><clipPath id="${id}">${path(bodyPath(B), {})}</clipPath></defs>`;
    g += path(bodyPath(B), { fill: sp.base });
    g += `<g clip-path="url(#${id})">${marks(a, B, sp, fc0, T)}</g>`;
    g += outfitBody(a, B, id, fc0, T);
    g += path(bodyPath(B), { fill: 'none', stroke: OUT, 'stroke-width': SW, 'stroke-linejoin': 'round' });
    g += earsFront(a, B, sp, T);
    const fc = face(a, B, sp, frame, fc0, look, opts);
    g += fc.svg;
    g += outfitNeck(a, B, fc);
    g += accessory(a, B, fc, frame, T);
    g += hat(a, B, facing || 0, T);
    g += hairFlower(a, B);
    if (bt) g += (bt.behind ? '' : bt.bat) + bt.grip;
    g += fxFront(a, B, T);

    const squash = frame.squash ? `translate(50 ${BOTTOM}) scale(1.025 0.97) translate(-50 ${-BOTTOM})` : '';
    let body = `<g transform="translate(0 ${f(dy)}) ${squash}">${g}</g>`;
    let feet = feetBack(a, B, sp, frame.feet || 'both', dy);
    if (sp.float) {
      // 발 없이 바닥에서 떠서 둥실둥실 (바닥에는 그림자만)
      body = `<g transform="translate(0 ${-FLOAT})"><g>${animT(T, 'translate', '0 0;0 -3;0 0', 2.6, 0, SMOOTH)}${body}</g></g>`;
      feet = `<ellipse cx="50" cy="${BOTTOM + 2}" rx="18" ry="2.4" fill="${OUT}" opacity="0.13">${smil(T, 'rx', '18;15;18', 2.6, 0, SMOOTH)}</ellipse>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100" overflow="visible">${feet}${body}</svg>`;
  }

  const FLOAT = 6; // 떠다니는 캐릭터가 바닥에서 뜬 높이

  // 귀·모자가 머리 위로 올라간 정도 (음수)
  function headLift(a, B) {
    let lift = Math.min(0, EAR_TOP[a.species] || 0);
    if (HAT_TOP[a.hat] != null) lift = Math.min(lift, HAT_TOP[a.hat] * Math.max(0.78, B.w / 23));
    return lift;
  }

  function anchors(appearance) {
    const a = A.sanitize(appearance);
    const B = bodyOf(a.species);
    let lift = headLift(a, B);
    if (a.fx === 'rain') lift -= 17; // 머리 위 먹구름
    return { headTop: B.top + lift };
  }

  return { svg, anchors };
});