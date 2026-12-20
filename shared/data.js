/*
 * 캐릭터 데이터: 동물 종류(고정 색), 꾸미기 아이템, 옷 색, 애니메이션 매니페스트
 * 그리는 코드는 art.js, 검증·목록은 appearance.js
 *
 * 좌표계: 100x100. 바닥(발바닥) y≈95, 가운데 x=50.
 * 애니메이션은 "프레임 목록 + fps + loop" 매니페스트 (sprite-gen 방식).
 */
(function (root, factory) {
  const data = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.PetData = data;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 동물마다 색이 고정이다 (색 바꾸기 없음).
  // base 몸, dark 발·손끝·무늬, light 주둥이·배, inner 귀 안쪽, nose 코 종류
  // 채도를 낮춘 따뜻한 톤 (외곽선은 art.js 의 진갈색 #3b1e17)
  const SPECIES = {
    rabbit:  { name: '토끼',   base: '#fef1d0', dark: '#eedcb5', light: '#fffaf0', inner: '#f3c3b5', nose: 'pink' },
    giraffe: { name: '기린',   base: '#f1cb66', dark: '#9c6b4a', light: '#fbecc6', inner: '#e0a95a', spot: '#e3a868', nose: 'none' },
    // 꿀색 테디베어: 큰 귀(안쪽 밝게), 큰 주둥이, 밝은 배
    bear:    { name: '곰',     base: '#cf9257', dark: '#8a5531', light: '#f4dfbd', inner: '#f4dfbd', nose: 'tri' },
    // 턱시도 고양이: 검은 털에 흰 얼굴·턱받이·발, 노란 고양이 눈(catEyes). 검은 털 위 선 눈은 eye 색으로
    cat:     { name: '고양이', base: '#3d3842', dark: '#2a262e', light: '#fbf7f2', inner: '#f2b3b0', nose: 'pink', eye: '#fbf7f2', catEyes: true, hand: 'light', feet: 'light' },
    // 흰 강아지: 길게 늘어진 갈색 귀, 한쪽 눈 갈색 반점, 빨간 목걸이와 금색 이름표
    puppy:   { name: '강아지', base: '#fdf9f3', dark: '#a8714a', light: '#ffffff', inner: '#a8714a', nose: 'button' },
    fox:     { name: '여우',   base: '#e9944f', dark: '#5e3d2e', light: '#fff8ef', inner: '#fff8ef', nose: 'dark' },
    // 새 친구들 (같은 화풍으로 직접 그림)
    chick:    { name: '병아리',   base: '#fbe07e', dark: '#ef9f4c', light: '#fdf0bf', inner: '#ef9f4c', nose: 'beak', feet: 'dark', wing: true },
    owl:      { name: '부엉이',   base: '#a98564', dark: '#ef9f4c', light: '#f4e4c8', inner: '#7d5d44', nose: 'beak', feet: 'dark', wing: true },
    // 판다: 아래가 통통한 몸, 큰 검은 귀·눈 무늬, 어깨를 두른 검은 띠
    panda:    { name: '판다',     base: '#f8f5ef', dark: '#35303a', light: '#ffffff', inner: '#35303a', nose: 'button', feet: 'dark', hand: 'dark', eye: '#ffffff', patchEyes: true },
    koala:    { name: '코알라',   base: '#aeabb3', dark: '#4b4347', light: '#ebe8ee', inner: '#f3dde3', nose: 'big' },
    // 상점 캐릭터 (price 가 있으면 상점에서 사야 고를 수 있다. fx 는 움직이는 부분이 있다는 표시)
    tiger:      { name: '아기 호랑이', base: '#f2a65a', dark: '#4b3127', light: '#fff3e2', inner: '#fff3e2', nose: 'pink', price: 800, desc: '줄무늬가 멋진 아기 호랑이' },
    moonrabbit: { name: '달토끼', base: '#e6e0f7', dark: '#b9a9e3', light: '#f8f6ff', inner: '#f5c1d6', nose: 'pink', price: 900, fx: true, desc: '이마의 초승달이 은은하게 빛나요' },
    unicorn:    { name: '유니콘', base: '#fdf7f2', dark: '#c8a8e6', light: '#ffffff', inner: '#f7c6d4', nose: 'pink', feet: 'dark', price: 1000, fx: true, desc: '금빛 뿔과 파스텔 갈기' },
    dragon:     { name: '아기 용', base: '#8fcfa6', dark: '#4e9673', light: '#f7e8b6', inner: '#f7e8b6', nose: 'dots', feet: 'dark', price: 1100, fx: true, desc: '꼬리를 살랑살랑 흔드는 아기 용' },
    meerkat:    { name: '미어캣', base: '#dcbb8e', dark: '#5a4535', light: '#f4e5cb', inner: '#5a4535', spot: '#c49b70', nose: 'dark', price: 750, desc: '길쭉하게 서서 두리번두리번' },
    rock:       { name: '돌멩이', base: '#a7a49c', dark: '#7d7a73', light: '#c6c3bb', inner: '#7d7a73', nose: 'none', feet: 'dark', price: 500, desc: '말없이 곁을 지켜 주는 듬직한 돌멩이' },
    buffbunny:  { name: '근육 토끼', base: '#fbeedd', dark: '#d2ad8a', light: '#fffaf2', inner: '#f3b9ab', nose: 'pink', buff: true, price: 850, desc: '말보다 근육이 먼저! 점프하면 알통 자랑' },
    // 동물이 아닌 캐릭터. float 는 발 없이 떠다닌다
    coffee:     { name: '테이크아웃 커피', base: '#fffaf2', dark: '#c99a6b', light: '#ffffff', inner: '#fffaf2', nose: 'none', price: 650, fx: true, desc: '뚜껑에서 김이 모락모락. 출근길 필수템' },
    ghost:      { name: '꼬마 유령', base: '#f6f3ff', dark: '#d8d0f0', light: '#ffffff', inner: '#f6f3ff', nose: 'none', float: true, price: 800, fx: true, desc: '발 없이 둥실둥실 떠다녀요. 놀래키는 게 취미' },
    gumiho:     { name: '구미호', base: '#fdf6f3', dark: '#e889a8', light: '#ffffff', inner: '#f6b6cb', nose: 'pink', price: 1200, fx: true, desc: '아홉 꼬리와 푸른 여우불' },
  };
  const SPECIES_ORDER = ['bear', 'rabbit', 'giraffe', 'cat', 'puppy', 'fox', 'chick', 'owl', 'panda', 'koala', 'tiger', 'meerkat', 'rock', 'buffbunny', 'coffee', 'ghost', 'moonrabbit', 'unicorn', 'dragon', 'gumiho'];

  // 눈·입은 꾸미기 항목이 아니다. 캐릭터가 상황에 맞게 스스로 표정을 바꾼다.
  // 표정 = 눈 + 입. 오버레이가 상황(마우스·클릭·쪽지·상태)에 따라 고른다
  const EXPRESSIONS = {
    normal:    { eyes: 'dot',    mouth: 'smile' },  // 평소
    curious:   { eyes: 'shiny',  mouth: 'cat' },    // 마우스를 올렸을 때
    happy:     { eyes: 'happy',  mouth: 'open' },   // 클릭·인사·점프
    playful:   { eyes: 'wink',   mouth: 'blep' },   // 가끔 클릭했을 때
    surprised: { eyes: 'shiny',  mouth: 'o' },      // 들어 올렸을 때
    dizzy:     { eyes: 'squint', mouth: 'o' },      // 던져져 떨어졌을 때
    excited:   { eyes: 'star',   mouth: 'open' },   // 쪽지가 왔을 때
    focus:     { eyes: 'dot',    mouth: 'flat' },   // 집중 상태
    sleepy:    { eyes: 'sleepy', mouth: 'flat' },   // 졸릴 때
    asleep:    { eyes: 'closed', mouth: 'o' },      // 잘 때
  };

  // 옷·모자·소품은 색을 고를 수 있다. defaultColor 는 처음 골랐을 때 색.
  // 상점 아이템: price(사탕) 가 있으면 상점에서 사야 입을 수 있다. noColor 는 정해진 색으로만 그린다(색 고르기 없음),
  // fx 는 반짝임·흔들림 같은 움직임이 있다는 표시, desc 는 상점에 보이는 한 줄 설명
  const CLOTH_COLORS = {
    red:    { name: '빨강', ramp: ['#9b2b3a', '#e0485c', '#ff7d8c'] },
    orange: { name: '주황', ramp: ['#9a4a1c', '#f5893f', '#ffb27a'] },
    yellow: { name: '노랑', ramp: ['#9a7414', '#f7cd3c', '#ffe68a'] },
    green:  { name: '초록', ramp: ['#2c6a3a', '#57b25e', '#9ddc8c'] },
    mint:   { name: '민트', ramp: ['#2a7466', '#5cc9b0', '#a8ecd9'] },
    blue:   { name: '파랑', ramp: ['#23458e', '#4f86e6', '#9cc2ff'] },
    navy:   { name: '남색', ramp: ['#141c3e', '#2d3d72', '#5468a3'] },
    purple: { name: '보라', ramp: ['#4a2a7e', '#9066d6', '#c7aaff'] },
    pink:   { name: '분홍', ramp: ['#963564', '#f27ab3', '#ffb9da'] },
    white:  { name: '흰색', ramp: ['#7a7a8c', '#f7f7fb', '#ffffff'] },
    black:  { name: '검정', ramp: ['#0c0c12', '#2c2c36', '#55556a'] },
    brown:  { name: '갈색', ramp: ['#4a2c18', '#8c5a38', '#c08c64'] },
  };

  const OUTFITS = {
    none:     { name: '없음' },
    tshirt:   { name: '티셔츠', defaultColor: 'blue' },
    stripe:   { name: '줄무늬', defaultColor: 'navy', accent: true },
    overalls: { name: '멜빵', defaultColor: 'blue', accent: true },
    scarf:    { name: '목도리', defaultColor: 'red', accent: true },
    bowtie:   { name: '나비넥타이', defaultColor: 'red' },
    necktie:  { name: '넥타이', defaultColor: 'navy', accent: true },
    // 상점
    hanbok:   { name: '색동 한복', defaultColor: 'pink', price: 600, noColor: true, desc: '색동 띠와 고름을 단 설빔' },
    cape:     { name: '히어로 망토', defaultColor: 'red', price: 500, fx: true, desc: '걸으면 뒤로 펄럭이는 망토' },
    galaxy:   { name: '은하수 니트', defaultColor: 'navy', price: 700, noColor: true, fx: true, desc: '별이 반짝이는 밤하늘 니트' },
  };

  const HATS = {
    none:   { name: '없음' },
    beanie: { name: '비니', defaultColor: 'red' },
    cap:    { name: '야구모자', defaultColor: 'blue' },
    crown:  { name: '왕관', defaultColor: 'yellow' },
    sprout: { name: '새싹', defaultColor: 'green' },
    ribbon: { name: '리본', defaultColor: 'pink' },
    party:  { name: '파티모자', defaultColor: 'purple' },
    // 상점
    halo:        { name: '천사 링', defaultColor: 'yellow', price: 500, noColor: true, fx: true, desc: '머리 위에 둥실 떠서 빛나요' },
    wizard:      { name: '마법사 모자', defaultColor: 'purple', price: 550, desc: '달과 별이 박힌 고깔모자' },
    flowercrown: { name: '꽃 화관', defaultColor: 'pink', price: 450, noColor: true, desc: '여러 색 꽃을 엮은 화관' },
    frog:        { name: '개구리 모자', defaultColor: 'green', price: 400, desc: '눈이 툭 튀어나온 벙거지' },
    strawberry:  { name: '딸기 모자', defaultColor: 'red', price: 350, noColor: true, desc: '씨앗까지 콕콕 박힌 딸기' },
    jokduri:     { name: '족두리', defaultColor: 'black', price: 450, noColor: true, desc: '금꽃과 구슬로 꾸민 작은 관' },
    gat:         { name: '갓', defaultColor: 'black', price: 500, noColor: true, desc: '비치는 챙에 구슬 갓끈을 단 선비 모자' },
  };

  const ACCESSORIES = {
    none:       { name: '없음' },
    glasses:    { name: '동그란 안경', defaultColor: 'black' },
    sunglasses: { name: '선글라스', defaultColor: 'black' },
    bandaid:    { name: '반창고', defaultColor: 'orange' },
    flower:     { name: '꽃', defaultColor: 'pink' },
    idbadge:    { name: '사원증', defaultColor: 'red' },
    // 상점
    heartglasses: { name: '하트 안경', defaultColor: 'pink', price: 300, desc: '하트 모양 렌즈에 반짝 하이라이트' },
    monocle:      { name: '외알 안경', defaultColor: 'yellow', price: 300, desc: '금테에 줄이 늘어진 신사 안경' },
    headphones:   { name: '헤드폰', defaultColor: 'mint', price: 400, desc: '집중 모드에 딱 맞는 큼직한 헤드폰' },
    balloon:      { name: '하트 풍선', defaultColor: 'red', price: 450, fx: true, desc: '손에 쥐고 다니는 둥실 풍선' },
    bokjumeoni:   { name: '복주머니', defaultColor: 'red', price: 350, fx: true, desc: '손에 달랑달랑 매단 금박 복주머니' },
    norigae:      { name: '노리개', defaultColor: 'pink', price: 350, desc: '매듭과 옥 장식에 술을 늘어뜨린 노리개' },
  };

  // 효과: 캐릭터 둘레에서 움직이는 장식. 전부 상점 아이템이고 색은 정해져 있다
  const EFFECTS = {
    none:    { name: '없음' },
    sparkle: { name: '반짝반짝', price: 600, noColor: true, fx: true, desc: '별빛이 번갈아 반짝여요' },
    hearts:  { name: '하트 뿅뿅', price: 650, noColor: true, fx: true, desc: '하트가 몽글몽글 떠올라요' },
    notes:   { name: '흥얼흥얼', price: 600, noColor: true, fx: true, desc: '음표가 흔들리며 날아가요' },
    rain:    { name: '먹구름', price: 500, noColor: true, fx: true, desc: '머리 위에만 비가 내려요' },
    rainbow: { name: '무지개 오라', price: 800, noColor: true, fx: true, desc: '몸 뒤로 무지개가 은은하게 빛나요' },
  };

  // 방망이: 친구 펫을 칠 때 휘두르는 것. 기본은 나무 배트, 나머지는 상점에서 산다
  // hit 은 치는 순간 내 펫이 외치는 소리, ball 이 있으면 세게 친 때 "홈런!"
  const BATS = {
    wood:     { name: '나무 배트', hit: '딱! ⚾', ball: true },
    gold:     { name: '황금 배트', price: 700, noColor: true, fx: true, ball: true, hit: '따아악! ✨', desc: '번쩍번쩍 빛나는 황금 배트' },
    candy:    { name: '사탕 배트', price: 450, noColor: true, ball: true, hit: '와작! 🍭', desc: '빨간 줄무늬 사탕 배트' },
    starry:   { name: '별빛 배트', price: 600, noColor: true, fx: true, ball: true, hit: '쾅! 🌟', desc: '밤하늘 배트에 별이 반짝여요' },
    hammer:   { name: '뿅망치', price: 400, noColor: true, hit: '뿅! 🔨', desc: '맞아도 안 아픈 장난감 망치' },
    leek:     { name: '대파', price: 350, noColor: true, hit: '파악! 🥬', desc: '싱싱한 대파 한 단' },
    fish:     { name: '고등어', price: 400, noColor: true, hit: '철썩! 🐟', desc: '꼬리를 잡고 휘두르는 고등어' },
    pillow:   { name: '베개', price: 450, noColor: true, hit: '퐁! ☁️', desc: '휘두르면 깃털이 날려요' },
    baguette: { name: '바게트', price: 350, noColor: true, hit: '바삭! 🥖', desc: '갓 구운 딱딱한 바게트' },
    wand:     { name: '요술봉', price: 650, noColor: true, fx: true, hit: '뾰로롱! ✨', desc: '별이 반짝이는 요술봉' },
  };

  /*
   * 프레임 속성
   *   dy      몸 전체 세로 이동 (음수 = 위)
   *   squash  1 이면 숨쉬기로 살짝 눌림
   *   feet    'both' | 'L' | 'R' | 'tuck'
   *   arms    'down' | 'swingL' | 'swingR' | 'up' | 'waveA' | 'waveB'
   *   face    이 프레임의 표정 (EXPRESSIONS). 없으면 오버레이가 고른 표정
   *   eyes    눈만 덮어쓰기 (깜빡임)
   */
  const ANIMATIONS = {
    idle: {
      fps: 3, loop: true,
      frames: [{}, {}, { squash: 1 }, { squash: 1 }],
    },
    blink: { fps: 8, loop: false, frames: [{ eyes: 'closed' }, { eyes: 'closed' }] },
    walk: {
      fps: 8, loop: true,
      frames: [
        { dy: -2, feet: 'L', arms: 'swingR' },
        { arms: 'down' },
        { dy: -2, feet: 'R', arms: 'swingL' },
        { arms: 'down' },
      ],
    },
    sleep: {
      fps: 1.5, loop: true,
      frames: [
        { squash: 1, face: 'asleep' },
        { face: 'asleep' },
      ],
    },
    jump: {
      fps: 10, loop: false,
      frames: [
        { squash: 1 },
        { dy: -8, feet: 'tuck', arms: 'up', face: 'happy' },
        { dy: -14, feet: 'tuck', arms: 'up', face: 'happy' },
        { dy: -8, feet: 'tuck', arms: 'up', face: 'happy' },
        { squash: 1 },
      ],
    },
    wave: {
      fps: 5, loop: false,
      frames: [
        { arms: 'waveA', face: 'happy' },
        { arms: 'waveB', face: 'happy' },
        { arms: 'waveA', face: 'happy' },
        { arms: 'waveB', face: 'happy' },
        { arms: 'waveA', face: 'happy' },
      ],
    },
    // 야구 배트 휘두르기. bat 은 배트 각도(0 = 위, + = 앞쪽), impact 는 공을 맞히는 프레임
    swing: {
      fps: 10, loop: false, impact: 3,
      frames: [
        { arms: 'grip', bat: -35, face: 'focus' },
        { arms: 'grip', bat: -80, squash: 1, face: 'focus' },
        { arms: 'grip', bat: 15, dy: -1, face: 'happy', swoosh: 1 },
        { arms: 'grip', bat: 88, face: 'happy', swoosh: 1 },
        { arms: 'grip', bat: 128, face: 'happy' },
        { arms: 'grip', bat: 128, face: 'happy' },
        { arms: 'grip', bat: 128, face: 'happy' },
      ],
    },
    // 방망이를 든 채 서 있기 (상점·꾸미기 미리보기용)
    hold: {
      fps: 1, loop: true,
      frames: [{ arms: 'grip', bat: 52, face: 'happy' }],
    },
    held: {
      fps: 4, loop: true,
      frames: [
        { dy: -4, feet: 'L', arms: 'up', face: 'surprised' },
        { dy: -4, feet: 'R', arms: 'up', face: 'surprised' },
      ],
    },
  };

  const DEFAULT_APPEARANCE = {
    v: 3,
    species: 'bear',
    cheeks: true,
    outfit: 'none',
    outfitColor: 'blue',
    outfitAccent: 'white',
    hat: 'none',
    hatColor: 'red',
    acc: 'none',
    accColor: 'black',
    fx: 'none',
    bat: 'wood',
  };

  return { SPECIES, SPECIES_ORDER, EXPRESSIONS, CLOTH_COLORS, OUTFITS, HATS, ACCESSORIES, EFFECTS, BATS, ANIMATIONS, DEFAULT_APPEARANCE };
});