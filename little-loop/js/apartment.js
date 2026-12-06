/* =========================================================
   apartment.js — 아파트 (5번째 구역, 건물주 되기)
   - 병원이 2병동이 되면 지을 수 있어요 (병원 중후반의 빈 시간을 채움)
   - 층마다 4세대. 입주자를 모집해 세대를 채우고, 다 차면 층을 올려요 (최대 5층 · 20세대)
   - 월세: 4주(한 달)마다 한 번에 들어와요. 다른 건물처럼 8초마다가 아니라 "목돈"
       한 세대 월세 = 한 번의 수익 × 4% × 리모델링 배율
   - 꺼 둔 동안에도 월세가 쌓여요 (오프라인 보상 비율만큼)
   - 업그레이드: 리모델링(월세 +20%씩) · 관리사무소(오프라인 보상 +2%p씩, 전체 상한 90%)
   - 비용은 모두 "한 번의 수익 × N"이라 언제 열어도 회수 기간이 비슷해요
   화면(DOM)은 건드리지 않고 상태와 계산만 다룹니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  // ---------- 수정하기 쉬운 수치 ----------
  const CFG = {
    UNLOCK_WARDS: 2,              // 짓기에 필요한 병원 병동 수
    OPEN: { cycles: 30, min: 300000 },        // 아파트 짓기 = max(최소, 한 번의 수익 × 30)
    UNITS_PER_FLOOR: 4,
    MAX_FLOORS: 5,
    // N번째 세대 입주 비용 = max(최소, 한 번의 수익 × 1.5 × 1.1^(N-1))
    UNIT_CYCLES: 1.5, UNIT_MIN: 20000, UNIT_GROWTH: 1.1,
    FLOOR_CYCLES: { 2: 15, 3: 30, 4: 60, 5: 120 },   // N층 올리기 = 한 번의 수익 × 이 값
    FLOOR_MIN: { 2: 300000, 3: 600000, 4: 1200000, 5: 2500000 },
    RENT_RATE: 0.04,              // 한 세대 월세 = 한 번의 수익 × 4% (20세대면 한 달에 수익 0.8번분)
    WEEKS_PER_RENT: 4,            // 4주(한 달)마다 월세
    MAX_LEVEL: 5,
    REMODEL_PER_LV: 0.2,          // 리모델링: 레벨마다 월세 +20% (최대 ×2)
    REMODEL_CYCLES: { 1: 20, 2: 40, 3: 80, 4: 160, 5: 320 },
    MANAGE_PER_LV: 0.02,          // 관리사무소: 레벨마다 오프라인 보상 +2%p (최대 +10%p). 휴게 라운지 Lv.3(80%)와 합치면 상한 90%
    MANAGE_CYCLES: { 1: 15, 2: 30, 3: 60, 4: 120, 5: 240 },
    UPGRADE_MIN: 200000           // 업그레이드 최소 비용
  };
  // 구매 id → 하는 일
  const BUY_IDS = { aptOpen: 'open', aptUnit: 'unit', aptFloor: 'floor', aptRemodel: 'remodel', aptManage: 'manage' };

  function E() { return LL.Economy; }
  function unlocked(s) { return !!s.hospital && s.hospital.wards >= CFG.UNLOCK_WARDS; }
  function isOpen(s) { return !!s.apt; }
  function newApt() { return { floors: 1, units: 0, remodel: 0, manage: 0 }; }
  function units(s) { return (s.apt && s.apt.units) || 0; }
  function maxUnits(s) { return s.apt ? s.apt.floors * CFG.UNITS_PER_FLOOR : 0; }
  function hasTenants(s) { return units(s) > 0; }

  // ---------- 월세 · 효과 ----------
  function remodelFactor(s) { return 1 + CFG.REMODEL_PER_LV * ((s.apt && s.apt.remodel) || 0); }
  // 한 달 월세 (한 번에 받는 돈)
  function rent(s) {
    if (!hasTenants(s)) return 0;
    const policy = 1 + (LL.CityHall ? LL.CityHall.bonus(s, 'rent') : 0); // 시청 정책 "주거 안정"
    return Math.round(E().getIncomePerCycle(s) * CFG.RENT_RATE * remodelFactor(s) * policy * units(s) / 10) * 10;
  }
  // 1초에 평균 얼마 (추천 순위 계산용)
  function rentPerSecond(s) {
    return rent(s) / (CFG.WEEKS_PER_RENT * E().getCycleSeconds(s));
  }
  // 오프라인 보상 비율 +
  function offlineBonus(s) { return CFG.MANAGE_PER_LV * ((s.apt && s.apt.manage) || 0); }

  // ---------- 비용 ----------
  function scaled(s, cycles, min) {
    const raw = E().getIncomePerCycle(s) * cycles;
    return Math.max(min, Math.round(raw / 1000) * 1000);
  }
  function openCost(s) { return scaled(s, CFG.OPEN.cycles, CFG.OPEN.min); }
  function unitCost(s) {
    const n = units(s); // 지금까지 찬 세대 수 → 다음은 n+1번째
    const g = Math.pow(CFG.UNIT_GROWTH, n);
    return scaled(s, CFG.UNIT_CYCLES * g, Math.round(CFG.UNIT_MIN * g / 1000) * 1000);
  }
  function floorCost(s) {
    const next = (s.apt ? s.apt.floors : 0) + 1;
    if (next > CFG.MAX_FLOORS) return null;
    return scaled(s, CFG.FLOOR_CYCLES[next], CFG.FLOOR_MIN[next]);
  }
  function upgradeCost(s, key) {
    const lv = (s.apt && s.apt[key]) || 0;
    if (lv >= CFG.MAX_LEVEL) return null;
    const table = key === 'remodel' ? CFG.REMODEL_CYCLES : CFG.MANAGE_CYCLES;
    return scaled(s, table[lv + 1], CFG.UPGRADE_MIN * Math.pow(2, lv));
  }

  function pct(v) { return Math.round(v * 100) + '%'; }
  function upgradeText(key, lv) {
    if (lv <= 0) return LL.t('효과 없음');
    if (key === 'remodel') return LL.t('월세 {0} 증가', [pct(CFG.REMODEL_PER_LV * lv)]);
    return LL.t('오프라인 보상 +{0}p', [pct(CFG.MANAGE_PER_LV * lv)]);
  }

  // 구매했다고 가정한 상태에 적용 (economy.js의 afterBuy가 씀)
  function applyBuy(copy, buyId) {
    const what = BUY_IDS[buyId];
    if (!what) return false;
    if (what === 'open') { copy.apt = newApt(); return true; }
    if (!copy.apt) return true;
    const a = Object.assign({}, copy.apt);
    if (what === 'unit') a.units += 1;
    else if (what === 'floor') a.floors += 1;
    else a[what] += 1;
    copy.apt = a;
    return true;
  }

  // 매주 호출 (company.js tick): 4주마다 월세. 반환: 이번에 받은 월세 (없으면 0)
  function weekTick(s) {
    if (!hasTenants(s) || s.days % CFG.WEEKS_PER_RENT !== 0) return 0;
    const r = rent(s);
    if (r > 0) LL.Company.earn(s, r);
    return r;
  }

  LL.Apartment = {
    CFG: CFG, BUY_IDS: BUY_IDS,
    unlocked: unlocked, isOpen: isOpen, newApt: newApt, units: units, maxUnits: maxUnits, hasTenants: hasTenants,
    rent: rent, rentPerSecond: rentPerSecond, remodelFactor: remodelFactor, offlineBonus: offlineBonus,
    openCost: openCost, unitCost: unitCost, floorCost: floorCost, upgradeCost: upgradeCost,
    upgradeText: upgradeText, applyBuy: applyBuy, weekTick: weekTick
  };
})(window.LL);
