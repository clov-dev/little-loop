/* =========================================================
   hospital.js — 병원 2단계: 신뢰도 · 병원 등급 · 응급 환자
   - 응급 환자가 가끔 들어와요. 시간 안에 치료하면 신뢰도와 돈을 받아요
   - 신뢰도가 쌓이면 병원 등급이 올라 병원 수익이 늘고, 다음 병동을 열 수 있어요
   - 무거운 환자는 진료 장비·의사 수가 모자라면 치료할 수 없어요 (다른 병원으로 보내기)
   등급 표와 병동 조건은 economy.js의 CONFIG.HOSPITAL에 있어요 (수익 계산에도 쓰여서)
   화면(DOM)은 건드리지 않고 상태만 바꿉니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  const E = LL.Economy;
  const H = E.CONFIG.HOSPITAL;

  // ---------- 수정하기 쉬운 수치 ----------
  const CFG = {
    EMERG_MIN: 6,      // 응급 환자는 6~10주(약 50초~80초)마다
    EMERG_MAX: 10,
    EMERG_LIFE: 6,     // 6주(약 50초) 안에 치료하지 않으면 다른 병원으로 가 버림
    TRANSFER_TRUST: 1  // 치료할 수 없을 때 "다른 병원으로 보내기" 신뢰도
  };

  // 환자 무게: 경증 · 중증 · 위급
  //   trust: 신뢰도, money: 병원 한 번의 수익 × 이 값, equip·doctors: 치료에 필요한 장비 레벨·의사 수
  const LEVELS = [
    { name: '경증', trust: 3,  money: 4,  equip: 0, doctors: 1, chance: 0.6 },
    { name: '중증', trust: 8,  money: 8,  equip: 2, doctors: 1, chance: 0.3 },
    { name: '위급', trust: 20, money: 15, equip: 3, doctors: 3, chance: 0.1 }
  ];
  const CASES = [
    { id: 'cold',    name: '감기 환자',      level: 0 },
    { id: 'ankle',   name: '발목을 삔 환자',  level: 0 },
    { id: 'stomach', name: '배탈 난 환자',    level: 0 },
    { id: 'fever',   name: '고열 어린이',     level: 1 },
    { id: 'car',     name: '교통사고 환자',   level: 1 },
    { id: 'bone',    name: '골절 환자',       level: 1 },
    { id: 'heart',   name: '심장마비 환자',   level: 2 },
    { id: 'surgery', name: '응급 수술',       level: 2 }
  ];
  function findCase(id) { return CASES.find(function (c) { return c.id === id; }) || null; }

  function trust(s) { return (s.hospital && s.hospital.trust) || 0; }
  function rankIndex(s) { return E.getHospitalRankIndex(s); }

  // 치료할 수 있는지 (장비 레벨·의사 수)
  function canTreat(s, c) {
    const lv = LEVELS[c.level], h = s.hospital;
    return !!h && h.equip >= lv.equip && h.doctors >= lv.doctors;
  }
  // 모자란 조건 설명 ("진료 장비 Lv.2 · 의사 3명 필요")
  function needText(s, c) {
    const lv = LEVELS[c.level], h = s.hospital, need = [];
    if (h.equip < lv.equip) need.push('진료 장비 Lv.' + lv.equip);
    if (h.doctors < lv.doctors) need.push('의사 ' + lv.doctors + '명');
    return need.join(' · ') + ' 필요';
  }
  function moneyFor(s, c) {
    return Math.round(E.hospitalIncome(s) * LEVELS[c.level].money / 10) * 10;
  }

  // 무게를 확률로 고르고, 그 무게의 환자 중 하나
  function pickCase() {
    let r = Math.random(), level = 0;
    for (let i = 0; i < LEVELS.length; i++) { r -= LEVELS[i].chance; if (r < 0) { level = i; break; } }
    const list = CASES.filter(function (c) { return c.level === level; });
    return list[Math.floor(Math.random() * list.length)];
  }

  // 매주(수익 주기 1번마다) 호출. 반환: 이벤트 목록
  function tick(s, weeks) {
    const h = s.hospital;
    const events = [];
    if (!h) return events;
    const n = Math.min(weeks, 200);
    for (let w = 0; w < n; w++) {
      if (h.emerg) {
        h.emerg.left -= 1;
        if (h.emerg.left <= 0) { events.push({ type: 'emergMiss', name: findCase(h.emerg.id).name }); h.emerg = null; }
        continue;
      }
      h.nextEmergIn -= 1;
      if (h.nextEmergIn <= 0) {
        h.nextEmergIn = CFG.EMERG_MIN + Math.floor(Math.random() * (CFG.EMERG_MAX - CFG.EMERG_MIN + 1));
        const c = pickCase();
        h.emerg = { id: c.id, left: CFG.EMERG_LIFE };
        events.push({ type: 'emergency', name: c.name, level: c.level });
      }
    }
    return events;
  }

  // 신뢰도를 더하고 등급이 오르면 알려 줌
  function addTrust(s, amount) {
    const before = rankIndex(s);
    s.hospital.trust += amount;
    const after = rankIndex(s);
    return after > before ? after : -1;
  }

  // 치료하기. 반환: { ok, message, money, trust, rankUp(새 등급 번호 또는 -1) }
  function treat(s) {
    const h = s.hospital;
    const c = h && h.emerg && findCase(h.emerg.id);
    if (!c) return { ok: false, message: '이미 떠난 환자예요' };
    if (!canTreat(s, c)) return { ok: false, message: needText(s, c) };
    const lv = LEVELS[c.level];
    const money = moneyFor(s, c);
    h.emerg = null;
    h.treated = (h.treated || 0) + 1;
    LL.Company.earn(s, money);
    const rankUp = addTrust(s, lv.trust);
    return { ok: true, message: c.name + ' 치료 완료! 신뢰도 +' + lv.trust, money: money, trust: lv.trust, rankUp: rankUp };
  }
  // 다른 병원으로 보내기 (치료할 수 없을 때)
  function transfer(s) {
    const h = s.hospital;
    const c = h && h.emerg && findCase(h.emerg.id);
    if (!c) return { ok: false, message: '이미 떠난 환자예요' };
    h.emerg = null;
    const rankUp = addTrust(s, CFG.TRANSFER_TRUST);
    return { ok: true, message: c.name + '를 큰 병원으로 보냈어요. 신뢰도 +' + CFG.TRANSFER_TRUST, rankUp: rankUp };
  }

  LL.Hospital = {
    CFG: CFG, LEVELS: LEVELS, CASES: CASES, findCase: findCase,
    trust: trust, rankIndex: rankIndex, canTreat: canTreat, needText: needText, moneyFor: moneyFor,
    tick: tick, treat: treat, transfer: transfer
  };
})(window.LL);
