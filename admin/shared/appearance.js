/*
 * 외형 검증·랜덤·선택지 목록. 네트워크로 받은 외형도 반드시 sanitize 를 거친다.
 * 눈·입은 외형이 아니라 표정(상황에 따라 바뀜)이라 여기 없다.
 */
(function (root, factory) {
  const D = typeof module !== 'undefined' && module.exports ? require('./data.js') : root.PetData;
  const api = factory(D);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PetAppearance = api;
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';

  const has = (dict, v) => typeof v === 'string' && Object.prototype.hasOwnProperty.call(dict, v);
  const pick = (dict, v, fallback) => (has(dict, v) ? v : fallback);

  function sanitize(a) {
    const d = D.DEFAULT_APPEARANCE;
    a = a && typeof a === 'object' ? a : {};
    return {
      v: 3,
      species: pick(D.SPECIES, a.species, d.species),
      cheeks: typeof a.cheeks === 'boolean' ? a.cheeks : d.cheeks,
      outfit: pick(D.OUTFITS, a.outfit, d.outfit),
      outfitColor: pick(D.CLOTH_COLORS, a.outfitColor, d.outfitColor),
      outfitAccent: pick(D.CLOTH_COLORS, a.outfitAccent, d.outfitAccent),
      hat: pick(D.HATS, a.hat, d.hat),
      hatColor: pick(D.CLOTH_COLORS, a.hatColor, d.hatColor),
      acc: pick(D.ACCESSORIES, a.acc, d.acc),
      accColor: pick(D.CLOTH_COLORS, a.accColor, d.accColor),
      fx: pick(D.EFFECTS, a.fx, d.fx),
      bat: pick(D.BATS, a.bat, d.bat),
    };
  }

  // ---------- 상점 아이템 ----------
  // 꾸미기 칸 → 아이템 사전. 상점 아이템의 이름은 "칸:id" (예: hat:halo)
  const SLOT_DICT = { species: D.SPECIES, outfit: D.OUTFITS, hat: D.HATS, acc: D.ACCESSORIES, fx: D.EFFECTS, bat: D.BATS };
  const SLOT_ORDER = ['species', 'hat', 'outfit', 'acc', 'fx', 'bat'];
  const itemKey = (slot, id) => slot + ':' + id;
  const isPremium = (slot, id) => !!(SLOT_DICT[slot] && has(SLOT_DICT[slot], id) && SLOT_DICT[slot][id].price);

  function shopItems() {
    const out = [];
    for (const slot of SLOT_ORDER) {
      const dict = SLOT_DICT[slot];
      for (const id of slot === 'species' ? D.SPECIES_ORDER : Object.keys(dict)) {
        const it = dict[id];
        if (!it.price) continue;
        out.push({ key: itemKey(slot, id), slot, id, name: it.name, price: it.price, desc: it.desc || '', fx: !!it.fx, noColor: !!it.noColor, defaultColor: it.defaultColor || null });
      }
    }
    return out;
  }
  const SHOP_KEYS = new Set(shopItems().map((x) => x.key));
  const isShopKey = (k) => typeof k === 'string' && SHOP_KEYS.has(k);

  // 가지지 않은 상점 아이템은 벗긴다 (owned: Set 또는 배열, "칸:id"). 방망이는 나무 배트, 캐릭터는 기본 동물로 돌아간다
  function wearable(a, owned) {
    const set = owned instanceof Set ? owned : new Set(Array.isArray(owned) ? owned : []);
    const out = sanitize(a);
    for (const slot of SLOT_ORDER) {
      if (isPremium(slot, out[slot]) && !set.has(itemKey(slot, out[slot]))) out[slot] = D.DEFAULT_APPEARANCE[slot];
    }
    return out;
  }

  // 랜덤 꾸미기: 기본 아이템과 내가 가진 상점 아이템 중에서만 고른다
  function randomAppearance(rng, owned) {
    rng = rng || Math.random;
    const set = new Set(Array.isArray(owned) ? owned : owned instanceof Set ? [...owned] : []);
    const any = (o) => { const k = Object.keys(o); return k[Math.floor(rng() * k.length)]; };
    const usable = (slot) => Object.keys(SLOT_DICT[slot]).filter((id) => !isPremium(slot, id) || set.has(itemKey(slot, id)));
    const sometimes = (slot, p) => { const k = usable(slot).filter((id) => id !== 'none'); return k.length && rng() < p ? k[Math.floor(rng() * k.length)] : 'none'; };
    const species = usable('species');
    return sanitize({
      species: species[Math.floor(rng() * species.length)], cheeks: rng() < 0.7,
      outfit: sometimes('outfit', 0.5), outfitColor: any(D.CLOTH_COLORS), outfitAccent: any(D.CLOTH_COLORS),
      hat: sometimes('hat', 0.5), hatColor: any(D.CLOTH_COLORS), acc: sometimes('acc', 0.4), accColor: any(D.CLOTH_COLORS),
      fx: sometimes('fx', 0.3),
      bat: rng() < 0.5 ? 'wood' : sometimes('bat', 1),
    });
  }

  function getFrame(anim, index) {
    const A = D.ANIMATIONS[anim] || D.ANIMATIONS.idle;
    const n = A.frames.length;
    return A.frames[(((index || 0) % n) + n) % n];
  }

  // UI 선택지
  function catalog() {
    const list = (o) => Object.keys(o).map((id) => ({ id, name: o[id].name, price: o[id].price || 0, noColor: !!o[id].noColor }));
    const defaults = (o) => Object.fromEntries(Object.keys(o).map((k) => [k, o[k].defaultColor || null]));
    return {
      species: D.SPECIES_ORDER.map((id) => ({ id, name: D.SPECIES[id].name, price: D.SPECIES[id].price || 0 })),
      outfit: list(D.OUTFITS),
      hat: list(D.HATS),
      acc: list(D.ACCESSORIES),
      fx: list(D.EFFECTS),
      bat: list(D.BATS),
      cloth: Object.keys(D.CLOTH_COLORS).map((id) => ({ id, name: D.CLOTH_COLORS[id].name, swatch: D.CLOTH_COLORS[id].ramp[1] })),
      defaults: { outfit: defaults(D.OUTFITS), hat: defaults(D.HATS), acc: defaults(D.ACCESSORIES) },
    };
  }

  return { data: D, sanitize, randomAppearance, getFrame, catalog, shopItems, isShopKey, isPremium, itemKey, wearable, SLOT_ORDER };
});
