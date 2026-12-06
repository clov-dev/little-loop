/* =========================================================
   station.js — 센트럴 역 (6번째 구역)
   - 병원이 4병동이 되면 지을 수 있어요 (아파트 다음, 후반)
   - 기차가 정해진 주(수익 주기)마다 들어오고, 들어오면 "러시아워":
       잠깐 동안 수익 × 2
   - 러시아워는 게임을 켜 둔 동안만 생겨요 (꺼 둔 동안에는 기차가 안 옴)
     → 오프라인 보상(최대 90%)보다 켜 두는 쪽이 더 좋게 만드는 장치
   - 기차가 올 때마다 관광객이 가끔 💎을 줘요 (펫 뽑기용)
   - 업그레이드 3개 (각 Lv.1~5): 노선(기차 간격) · 플랫폼(러시아워 길이) · 관광 안내소(💎 확률)
   - 비용은 "한 번의 수익 × N"이라 언제 지어도 회수 기간이 비슷해요
   화면(DOM)은 건드리지 않고 상태와 계산만 다룹니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  // ---------- 수정하기 쉬운 수치 ----------
  const CFG = {
    UNLOCK_WARDS: 4,            // 짓기에 필요한 병원 병동 수
    OPEN: { cycles: 40, min: 5000000 },   // 역 짓기 = max(최소, 한 번의 수익 × 40)
    RUSH_MULT: 2,               // 러시아워 수익 배율
    TRAIN_EVERY: 30,            // 기차 간격 (주). 노선 레벨마다 -1 → 최대 25주
    RUSH_WEEKS: 5,              // 러시아워 길이 (주). 플랫폼 Lv.2·4·5에서 +1 → 최대 8주
    GEM_BASE: 0.05,             // 기차 한 번에 💎 1개 받을 확률. 관광 안내소 레벨마다 +5%p → 최대 30%
    GEM_PER_LV: 0.05,
    MAX_LEVEL: 5,
    // 업그레이드 비용 = max(최소, 한 번의 수익 × 이 값)
    COST_CYCLES: { 1: 25, 2: 50, 3: 100, 4: 200, 5: 400 },
    COST_MIN: { 1: 1000000, 2: 2000000, 3: 4000000, 4: 8000000, 5: 16000000 }
  };
  // 업그레이드 3개
  const UPGRADES = [
    { key: 'lines',    id: 'stLines',    name: LL.t('노선 확장'),   icon: 'station' },
    { key: 'platform', id: 'stPlatform', name: LL.t('플랫폼 증설'), icon: 'station' },
    { key: 'tour',     id: 'stTour',     name: LL.t('관광 안내소'), icon: 'gem' }
  ];
  const BUY_IDS = { stOpen: 'open', stLines: 'lines', stPlatform: 'platform', stTour: 'tour' };

  function E() { return LL.Economy; }
  function unlocked(s) { return !!s.hospital && s.hospital.wards >= CFG.UNLOCK_WARDS; }
  function isOpen(s) { return !!s.station; }
  function level(s, key) { return (s.station && s.station[key]) || 0; }
  function newStation() { return { lines: 0, platform: 0, tour: 0, nextTrainIn: 3, rushLeft: 0 }; }

  // ---------- 효과 ----------
  function trainEvery(s) { return CFG.TRAIN_EVERY - level(s, 'lines'); }
  // 러시아워 길이 = 기본 + 플랫폼 + 시청 정책 "관광 진흥"
  function rushWeeks(s) { return CFG.RUSH_WEEKS + [0, 0, 1, 1, 2, 3][level(s, 'platform')] + (LL.CityHall ? LL.CityHall.bonus(s, 'rush') : 0); }
  function gemChance(s) { return CFG.GEM_BASE + CFG.GEM_PER_LV * level(s, 'tour'); }
  function rushActive(s) { return !!s.station && s.station.rushLeft > 0; }
  // 평균으로 수익이 몇 % 늘어나는지 (켜 둔 동안, 추천·설명용)
  function avgBoost(s) { return s.station ? (CFG.RUSH_MULT - 1) * rushWeeks(s) / trainEvery(s) : 0; }

  function pct(v) { return Math.round(v * 100) + '%'; }
  function upgradeText(key, lv) {
    if (key === 'lines') return LL.t('기차 {0}주마다', [CFG.TRAIN_EVERY - lv]);
    if (key === 'platform') return LL.t('러시아워 {0}주', [CFG.RUSH_WEEKS + [0, 0, 1, 1, 2, 3][lv]]);
    return LL.t('💎 확률 {0}', [pct(CFG.GEM_BASE + CFG.GEM_PER_LV * lv)]);
  }

  // ---------- 비용 ----------
  function scaled(s, cycles, min) {
    const raw = E().getIncomePerCycle(s) * cycles;
    return Math.max(min, Math.round(raw / 1000) * 1000);
  }
  function openCost(s) { return scaled(s, CFG.OPEN.cycles, CFG.OPEN.min); }
  function upgradeCost(s, key) {
    const lv = level(s, key);
    if (lv >= CFG.MAX_LEVEL) return null;
    return scaled(s, CFG.COST_CYCLES[lv + 1], CFG.COST_MIN[lv + 1]);
  }

  // 구매했다고 가정한 상태에 적용 (economy.js의 afterBuy가 씀)
  function applyBuy(copy, buyId) {
    const what = BUY_IDS[buyId];
    if (!what) return false;
    if (what === 'open') { copy.station = newStation(); return true; }
    if (copy.station) { const st = Object.assign({}, copy.station); st[what] += 1; copy.station = st; }
    return true;
  }

  // ---------- 수익이 들어올 때 (game.js processIncome, 켜 둔 동안만) ----------
  //   cycles 주가 지나는 동안 러시아워였던 주 수를 세고, 기차 도착을 처리
  //   반환: { rush: 러시아워였던 주 수, trains: 도착한 기차 수, gems: 받은 💎 }
  function payCycles(s, cycles) {
    const st = s.station;
    const res = { rush: 0, trains: 0, gems: 0 };
    if (!st) return res;
    const n = Math.min(cycles, 3000);
    for (let i = 0; i < n; i++) {
      if (st.rushLeft > 0) { res.rush += 1; st.rushLeft -= 1; }
      st.nextTrainIn -= 1;
      if (st.nextTrainIn <= 0) {
        st.nextTrainIn = trainEvery(s);
        st.rushLeft = rushWeeks(s);
        res.trains += 1;
        if (Math.random() < gemChance(s)) res.gems += 1;
      }
    }
    if (res.gems) s.gems = (s.gems || 0) + res.gems;
    return res;
  }

  LL.Station = {
    CFG: CFG, UPGRADES: UPGRADES, BUY_IDS: BUY_IDS,
    unlocked: unlocked, isOpen: isOpen, level: level, newStation: newStation,
    trainEvery: trainEvery, rushWeeks: rushWeeks, gemChance: gemChance, rushActive: rushActive, avgBoost: avgBoost,
    upgradeText: upgradeText, openCost: openCost, upgradeCost: upgradeCost, applyBuy: applyBuy, payCycles: payCycles
  };
})(window.LL);
