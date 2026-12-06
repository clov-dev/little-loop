/* =========================================================
   cafe.js — 카페거리 (4번째 구역)
   - 회사가 소기업이 되면 열 수 있어요 (오피스 중반)
   - 메뉴 3가지를 Lv.1~5까지 키워요
       원두 로스팅: 수익 주기 -N%  (마을 전체가 빨라짐)
       디저트:      프로젝트 중 컨디션이 덜 떨어짐
       브런치:      병원 외래 진료 신뢰도 +N% (병원을 열어야 살 수 있음)
   - 비용은 "지금 한 번의 수익 × N"과 최소 비용 중 큰 값이라서
     중반에 여는 사람도, 이미 병원까지 키운 사람도 알맞은 값을 내요
   - 효과는 모두 % 라서 언제 열어도 쓸모가 있어요
   화면(DOM)은 건드리지 않고 상태와 계산만 다룹니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  // ---------- 수정하기 쉬운 수치 ----------
  const CFG = {
    UNLOCK_RANK: 1,               // 카페를 열 수 있는 회사 등급 (1 = 소기업)
    OPEN: { cycles: 40, min: 20000 },   // 개업 비용 = max(최소, 한 번의 수익 × cycles)
    MAX_LEVEL: 5,
    // N레벨로 올리는 비용 = max(min[N], 한 번의 수익 × cycles[N])
    COST_CYCLES: { 1: 50, 2: 100, 3: 200, 4: 400, 5: 800 },
    COST_MIN: { 1: 10000, 2: 30000, 3: 80000, 4: 200000, 5: 500000 },
    ROAST_PER_LV: 0.03,           // 원두 로스팅: 레벨마다 수익 주기 -3% (최대 -15%)
    DESSERT_PER_LV: 0.1,          // 디저트: 레벨마다 프로젝트 중 컨디션 소모 -10% (최대 -50%)
    BRUNCH_PER_LV: 0.1            // 브런치: 레벨마다 외래 진료 신뢰도 +10% (최대 +50%)
  };

  // 메뉴 3가지 (id는 저장 데이터의 키)
  const MENUS = [
    { id: 'roast',   name: LL.t('원두 로스팅'), icon: 'roast' },
    { id: 'dessert', name: LL.t('디저트'),      icon: 'dessert' },
    { id: 'brunch',  name: LL.t('브런치 세트'), icon: 'brunch' }
  ];
  const MENU_IDS = MENUS.map(function (m) { return m.id; });
  // 구매 id (업그레이드 창·buy에서 씀) → 메뉴 id
  const BUY_IDS = { cafeOpen: 'open', cafeRoast: 'roast', cafeDessert: 'dessert', cafeBrunch: 'brunch' };

  function findMenu(id) { return MENUS.find(function (m) { return m.id === id; }) || null; }
  function unlocked(s) { return LL.Economy.getRankIndex(s) >= CFG.UNLOCK_RANK; }
  function isOpen(s) { return !!s.cafe; }
  function level(s, id) { return (s.cafe && s.cafe[id]) || 0; }
  function totalLevel(s) { return MENU_IDS.reduce(function (n, id) { return n + level(s, id); }, 0); }
  function newCafe() { return { roast: 0, dessert: 0, brunch: 0 }; }

  // ---------- 효과 ----------
  // 수익 주기에 곱하는 값 (1 = 그대로, 0.85 = 15% 빨라짐)
  function cycleFactor(s) { return 1 - CFG.ROAST_PER_LV * level(s, 'roast'); }
  // 프로젝트 중 컨디션 소모에 곱하는 값
  function drainFactor(s) { return 1 - CFG.DESSERT_PER_LV * level(s, 'dessert'); }
  // 외래 진료 신뢰도에 곱하는 값
  function outpatientFactor(s) { return 1 + CFG.BRUNCH_PER_LV * level(s, 'brunch'); }

  function pct(v) { return Math.round(v * 100) + '%'; }
  // 레벨 lv일 때의 효과 설명
  function effectText(id, lv) {
    if (lv <= 0) return LL.t('효과 없음');
    if (id === 'roast') return LL.t('수익 주기 {0} 단축', [pct(CFG.ROAST_PER_LV * lv)]);
    if (id === 'dessert') return LL.t('컨디션 소모 {0} 감소', [pct(CFG.DESSERT_PER_LV * lv)]);
    return LL.t('외래 신뢰도 {0} 증가', [pct(CFG.BRUNCH_PER_LV * lv)]);
  }

  // ---------- 비용 ----------
  function scaled(s, cycles, min) {
    const raw = LL.Economy.getIncomePerCycle(s) * cycles;
    return Math.max(min, Math.round(raw / 1000) * 1000);
  }
  function openCost(s) { return scaled(s, CFG.OPEN.cycles, CFG.OPEN.min); }
  // 다음 레벨 비용 (최대 레벨이면 null)
  function menuCost(s, id) {
    const lv = level(s, id);
    if (lv >= CFG.MAX_LEVEL) return null;
    return scaled(s, CFG.COST_CYCLES[lv + 1], CFG.COST_MIN[lv + 1]);
  }

  // 구매했다고 가정한 상태에 적용 (economy.js의 afterBuy가 씀)
  function applyBuy(copy, buyId) {
    const key = BUY_IDS[buyId];
    if (!key) return false;
    if (key === 'open') copy.cafe = newCafe();
    else if (copy.cafe) copy.cafe = Object.assign({}, copy.cafe, (function () { const o = {}; o[key] = copy.cafe[key] + 1; return o; })());
    return true;
  }

  LL.Cafe = {
    CFG: CFG, MENUS: MENUS, MENU_IDS: MENU_IDS, BUY_IDS: BUY_IDS, findMenu: findMenu,
    unlocked: unlocked, isOpen: isOpen, level: level, totalLevel: totalLevel, newCafe: newCafe,
    cycleFactor: cycleFactor, drainFactor: drainFactor, outpatientFactor: outpatientFactor,
    effectText: effectText, openCost: openCost, menuCost: menuCost, applyBuy: applyBuy
  };
})(window.LL);
