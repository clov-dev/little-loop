/* =========================================================
   tower.js — 본사 타워 (9번째 구역, 마지막 · 엔딩, v2.0)
   - 시청 주민 만족도가 100%가 되면 착공할 수 있어요
   - 공사 단계 14번: 터파기 → 기초 → 골조 1~10층 → 외벽 → 완공
       · 한 단계씩 차례로 사요 (큰 노란 버튼)
       · 골조 한 층마다 모든 수익 +2% (10층이면 +20%)
       · 완공을 사면 엔딩 (밤 · 폭죽 · 기록 카드). 엔딩 뒤에도 그대로 계속 놀 수 있어요
   - 공사비 = max(최소, 한 번의 수익 × 단계별 값)
       · 타워 보너스를 빼고 잰 수익으로 계산 → 층을 올려도 다음 공사비가 같이 뛰지 않음
       · 타워 구간 목표: 약 1시간 40분 ~ 2시간 (엔딩까지 약 10시간)
   화면(DOM)은 건드리지 않고 상태와 계산만 다룹니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  // ---------- 수정하기 쉬운 수치 ----------
  const CFG = {
    UNLOCK_HAPPY: 100,     // 착공 조건: 주민 만족도 (%)
    FLOORS: 10,            // 골조 층 수
    FLOOR_BONUS: 0.02,     // 골조 한 층 = 모든 수익 +2%
    ENDING_GEMS: 50        // 업적 "리틀 루프 타워" 💎 (company.js에 같은 값)
  };

  // ---------- 공사 단계 14개 ----------
  //   cycles: 공사비 = 한 번의 수익 × 이 값,  min: 최소 공사비
  //   kind: dig(터파기) · base(기초) · frame(골조 n층) · wall(외벽) · top(완공)
  const STEPS = [
    { kind: 'dig',  name: LL.t('터파기'),   cycles: 300, min: 30000000, text: LL.t('땅을 파고 가림막을 세워요') },
    { kind: 'base', name: LL.t('기초 공사'), cycles: 400, min: 40000000, text: LL.t('단단한 바닥과 크레인') }
  ];
  for (let f = 1; f <= CFG.FLOORS; f++) {
    STEPS.push({ kind: 'frame', floor: f, name: LL.t('골조 {0}층', [f]), cycles: 150 + f * 20, min: 15000000 + f * 2000000,
      text: LL.t('철골을 한 층 올려요 · 모든 수익 +2%') });
  }
  STEPS.push({ kind: 'wall', name: LL.t('외벽 공사'), cycles: 500, min: 50000000, text: LL.t('유리창을 끼우고 불을 켜요') });
  STEPS.push({ kind: 'top',  name: LL.t('완공'),     cycles: 800, min: 80000000, text: LL.t('꼭대기에 회사 로고를 달아요 → 엔딩!') });
  const TOTAL = STEPS.length; // 14

  const BUY_IDS = { twOpen: true, twStep: true };

  function E() { return LL.Economy; }
  function unlocked(s) { return !!s.hall && s.hall.happy >= CFG.UNLOCK_HAPPY; }
  function isOpen(s) { return !!s.tower; }
  // 끝낸 단계 수 (0 = 착공 전, 14 = 완공)
  function stepDone(s) { return s.tower ? Math.max(0, Math.min(TOTAL, s.tower.step || 0)) : 0; }
  function complete(s) { return stepDone(s) >= TOTAL; }
  // 올린 골조 층 수 (0 ~ 10)
  function floors(s) { return Math.max(0, Math.min(CFG.FLOORS, stepDone(s) - 2)); }
  // 모든 수익 보너스 (economy.js가 한 번의 수익에 곱함)
  function incomeBonus(s) { return floors(s) * CFG.FLOOR_BONUS; }
  // 다음에 살 단계 (완공했으면 null)
  function nextStep(s) { return complete(s) ? null : STEPS[stepDone(s)]; }
  // 지금 공사 중인 단계 이름 (지도 이름표 · 위 알약)
  function stageText(s) {
    if (!s.tower) return LL.t('착공 전');
    if (complete(s)) return LL.t('완공');
    const n = stepDone(s);
    if (n <= 1) return LL.t('터파기 끝');
    if (n === 2) return LL.t('기초 끝');
    if (n < 2 + CFG.FLOORS) return LL.t('{0}층', [floors(s)]);
    return LL.t('외벽 끝');
  }

  // 공사비: 타워 보너스를 뺀 한 번의 수익 기준
  function stepCost(s, step) {
    const raw = E().getIncomePerCycle(s) / (1 + incomeBonus(s)) * step.cycles;
    return Math.max(step.min, Math.round(raw / 1000) * 1000);
  }

  // 단계 하나를 끝냄 (economy.js buy가 돈을 뺀 뒤 부름)
  function advance(s) {
    if (!s.tower) s.tower = { step: 0 };
    s.tower.step = Math.min(TOTAL, stepDone(s) + 1);
    return STEPS[s.tower.step - 1];
  }

  // 구매했다고 가정한 상태 (추천 계산용, economy.js afterBuy)
  function applyBuy(copy, buyId) {
    if (!BUY_IDS[buyId]) return false;
    copy.tower = { step: Math.min(TOTAL, stepDone(copy) + 1) };
    return true;
  }

  // ---------- 엔딩 기록 ----------
  //   완공한 순간의 기록을 남겨 둠 (기록 탭 "엔딩 다시 보기"에서 같은 카드를 보여 줌)
  function makeRecord(s) {
    const Mk = LL.Market;
    return {
      at: Date.now(),
      startedAt: s.startedAt || 0,
      playSec: Math.floor((s.stats && s.stats.playSec) || 0),
      playFull: !!s.playSecFull,
      days: s.days || 0,
      earned: (s.stats && s.stats.earned) || 0,
      employees: s.employees || 0,
      pets: Object.keys(s.pets || {}).length,
      petDecos: Mk ? Mk.ownedPetDecos(s).length : 0,
      townDecos: Mk ? Mk.ownedTownDecos(s).length : 0,
      solved: s.hall ? s.hall.solved : 0,
      terms: s.hall ? s.hall.term : 0,
      // 업적 수: 완공 업적("리틀 루프 타워")은 이 기록 바로 뒤에 달성되므로 미리 셈
      ach: Object.keys(s.achievements || {}).length + (s.achievements && s.achievements.tower ? 0 : 1)
    };
  }
  // 완공 직후 부름: 처음이면 기록을 남김 (이미 본 엔딩은 기록을 덮어쓰지 않음)
  function finish(s) {
    if (!s.ending) s.ending = makeRecord(s);
    return s.ending;
  }

  LL.Tower = {
    CFG: CFG, STEPS: STEPS, TOTAL: TOTAL, BUY_IDS: BUY_IDS,
    unlocked: unlocked, isOpen: isOpen, stepDone: stepDone, complete: complete, floors: floors,
    incomeBonus: incomeBonus, nextStep: nextStep, stageText: stageText, stepCost: stepCost,
    advance: advance, applyBuy: applyBuy, makeRecord: makeRecord, finish: finish
  };
})(window.LL);
