/* =========================================================
   hospital.js — 병원 2단계: 신뢰도 · 병원 등급 · 응급 환자
   - 응급 환자가 가끔 들어와요. 최대 3명까지 줄을 서고, 치료하면 신뢰도와 돈을 받아요
   - 외래 진료: 간호사가 있으면 가만히 있어도 매주 신뢰도가 조금씩 쌓여요
   - 응급팀 업그레이드가 있으면 가벼운 환자는 오자마자 자동으로 치료해요 (보상 70%)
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
    QUEUE_MAX: 3,      // 응급 환자는 최대 3명까지 줄을 섬 (꽉 차면 새 환자가 안 옴)
    TRANSFER_TRUST: 1, // 치료할 수 없을 때 "다른 병원으로 보내기" 신뢰도
    TRANSFER_MONEY: 1, // 보낼 때 받는 이송 지원금 = 병원 한 번의 수익 × 1 (경증 치료는 × 4)
    OUT_TRUST: 0.01,   // 외래 진료: 간호사 1명이 매주 주는 신뢰도
    OUT_CARE: 0.4,     // 간호 교육 레벨마다 외래 진료 +40%
    OUT_OFFLINE_HOURS: 8, // 꺼 둔 동안의 외래 진료는 최대 8시간까지 (오프라인 보상 비율만큼)
    AUTO_RATE: 0.7     // 응급팀 자동 치료 보상 = 직접 치료의 70%
  };
  // 응급팀 업그레이드: Lv.N이면 N번째 무게까지 자동 치료 (1 경증, 2 중증, 3 위급)
  const TEAM_COSTS = { 1: 800000, 2: 4000000, 3: 15000000 };
  const TEAM_MAX = 3;

  // 환자 무게: 경증 · 중증 · 위급
  //   trust: 신뢰도, money: 병원 한 번의 수익 × 이 값, equip·doctors: 치료에 필요한 장비 레벨·의사 수
  const LEVELS = [
    { name: LL.t('경증'), trust: 3,  money: 4,  equip: 0, doctors: 1, chance: 0.6 },
    { name: LL.t('중증'), trust: 8,  money: 8,  equip: 2, doctors: 1, chance: 0.3 },
    { name: LL.t('위급'), trust: 20, money: 15, equip: 3, doctors: 3, chance: 0.1 }
  ];
  const CASES = [
    { id: 'cold',    name: LL.t('감기 환자'),      level: 0 },
    { id: 'ankle',   name: LL.t('발목을 삔 환자'),  level: 0 },
    { id: 'stomach', name: LL.t('배탈 난 환자'),    level: 0 },
    { id: 'fever',   name: LL.t('고열 어린이'),     level: 1 },
    { id: 'car',     name: LL.t('교통사고 환자'),   level: 1 },
    { id: 'bone',    name: LL.t('골절 환자'),       level: 1 },
    { id: 'heart',   name: LL.t('심장마비 환자'),   level: 2 },
    { id: 'surgery', name: LL.t('응급 수술'),       level: 2 }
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
    if (h.equip < lv.equip) need.push(LL.t('진료 장비 Lv.{0}', [lv.equip]));
    if (h.doctors < lv.doctors) need.push(LL.t('의사 {0}명', [lv.doctors]));
    return LL.t('{0} 필요', [need.join(' · ')]);
  }
  function moneyFor(s, c) {
    const policy = 1 + (LL.CityHall ? LL.CityHall.bonus(s, 'emerg') : 0); // 시청 정책 "의료 지원"
    return Math.round(E.hospitalIncome(s) * LEVELS[c.level].money * policy / 10) * 10;
  }

  // 무게를 확률로 고르고, 그 무게의 환자 중 하나
  function pickCase() {
    let r = Math.random(), level = 0;
    for (let i = 0; i < LEVELS.length; i++) { r -= LEVELS[i].chance; if (r < 0) { level = i; break; } }
    const list = CASES.filter(function (c) { return c.level === level; });
    return list[Math.floor(Math.random() * list.length)];
  }

  // 신뢰도를 보기 좋게 (소수 첫째 자리까지)
  function fmtTrust(v) { return String(Math.round(v * 10) / 10); }

  // 외래 진료: 한 주에 쌓이는 신뢰도
  function outpatientPerWeek(s) {
    const h = s.hospital;
    if (!h) return 0;
    return h.nurses * CFG.OUT_TRUST * (1 + CFG.OUT_CARE * h.care) * (LL.Cafe ? LL.Cafe.outpatientFactor(s) : 1);
  }
  // 꺼 둔 동안의 외래 진료 신뢰도 (오프라인 보상 비율만큼, 최대 8시간)
  function offlineTrust(s, elapsedMs) {
    if (!s.hospital || !(elapsedMs > 0)) return 0;
    const ms = Math.min(elapsedMs, CFG.OUT_OFFLINE_HOURS * 3600 * 1000);
    const weeks = Math.floor(ms / (E.getCycleSeconds(s) * 1000));
    return Math.round(weeks * outpatientPerWeek(s) * E.getOfflineRate(s) * 10) / 10;
  }

  // 응급팀이 이 환자를 자동으로 치료할 수 있는지
  function autoTreats(s, c) {
    return (s.hospital.team || 0) > c.level && canTreat(s, c);
  }
  function queue(s) { return (s.hospital && s.hospital.queue) || []; }
  function firstCase(s) { const q = queue(s); return q.length ? findCase(q[0].id) : null; }

  // 신뢰도를 더하고 등급이 오르면 알려 줌
  function addTrust(s, amount) {
    const before = rankIndex(s);
    s.hospital.trust = Math.round((s.hospital.trust + amount) * 100) / 100;
    const after = rankIndex(s);
    return after > before ? after : -1;
  }

  // 매주(수익 주기 1번마다) 호출. 반환: 이벤트 목록
  //   emergency(줄 섬) · autoTreat(응급팀이 치료) · hospRank(외래 진료로 등급 상승)
  function tick(s, weeks) {
    const h = s.hospital;
    const events = [];
    if (!h) return events;
    const n = Math.min(weeks, 200);
    // 외래 진료: 몇 주든 한 번에 더함
    const out = outpatientPerWeek(s) * n;
    if (out > 0) {
      const up = addTrust(s, out);
      if (up >= 0) events.push({ type: 'hospRank', rank: up });
    }
    for (let w = 0; w < n; w++) {
      h.nextEmergIn -= 1;
      if (h.nextEmergIn > 0) continue;
      h.nextEmergIn = CFG.EMERG_MIN + Math.floor(Math.random() * (CFG.EMERG_MAX - CFG.EMERG_MIN + 1));
      const c = pickCase();
      // 응급팀이 맡을 수 있는 환자는 줄이 꽉 차 있어도 바로 치료 (못 고치는 환자가 줄을 막아도 응급팀은 계속 일함)
      // 그 밖의 환자는 줄에 자리가 있을 때만 옴 (꽉 차면 그냥 안 옴: 손해 없음)
      if (!autoTreats(s, c) && h.queue.length >= CFG.QUEUE_MAX) continue;
      if (autoTreats(s, c)) {
        const lv = LEVELS[c.level];
        const money = Math.round(moneyFor(s, c) * CFG.AUTO_RATE / 10) * 10;
        const t = Math.round(lv.trust * CFG.AUTO_RATE * 10) / 10;
        h.treated = (h.treated || 0) + 1;
        LL.Company.earn(s, money);
        events.push({ type: 'autoTreat', name: c.name, money: money, trust: t, rankUp: addTrust(s, t) });
      } else {
        h.queue.push({ id: c.id });
        events.push({ type: 'emergency', name: c.name, level: c.level });
      }
    }
    return events;
  }

  // 치료하기 (줄 맨 앞 환자). 반환: { ok, message, money, trust, rankUp(새 등급 번호 또는 -1) }
  function treat(s) {
    const h = s.hospital;
    const c = firstCase(s);
    if (!c) return { ok: false, message: LL.t('기다리는 환자가 없어요') };
    if (!canTreat(s, c)) return { ok: false, message: needText(s, c) };
    const lv = LEVELS[c.level];
    const money = moneyFor(s, c);
    h.queue.shift();
    h.treated = (h.treated || 0) + 1;
    LL.Company.earn(s, money);
    const rankUp = addTrust(s, lv.trust);
    return { ok: true, message: LL.t('{0} 치료 완료! 신뢰도 +{1}', [c.name, lv.trust]), money: money, trust: lv.trust, rankUp: rankUp };
  }
  // 보낼 때 받는 이송 지원금
  function transferMoney(s) {
    return Math.round(E.hospitalIncome(s) * CFG.TRANSFER_MONEY / 10) * 10;
  }
  // 다른 병원으로 보내기 (치료할 수 없을 때)
  function transfer(s) {
    const h = s.hospital;
    const c = firstCase(s);
    if (!c) return { ok: false, message: LL.t('기다리는 환자가 없어요') };
    h.queue.shift();
    const rankUp = addTrust(s, CFG.TRANSFER_TRUST);
    const money = transferMoney(s);
    LL.Company.earn(s, money);
    return { ok: true, message: LL.t('{0}를 큰 병원으로 보냈어요. 신뢰도 +{1}', [c.name, CFG.TRANSFER_TRUST]), money: money, rankUp: rankUp };
  }

  // 응급팀 업그레이드 카드 정보
  function teamText(lv) {
    return lv <= 0 ? LL.t('자동 치료 없음') : LL.t('{0} 자동 치료', [LEVELS[lv - 1].name + (lv > 1 ? LL.t('까지') : '')]);
  }
  function teamCost(s) {
    const lv = (s.hospital && s.hospital.team) || 0;
    return lv >= TEAM_MAX ? null : TEAM_COSTS[lv + 1];
  }

  LL.Hospital = {
    CFG: CFG, LEVELS: LEVELS, CASES: CASES, findCase: findCase,
    trust: trust, rankIndex: rankIndex, canTreat: canTreat, needText: needText, moneyFor: moneyFor,
    tick: tick, treat: treat, transfer: transfer, transferMoney: transferMoney,
    queue: queue, firstCase: firstCase, fmtTrust: fmtTrust,
    outpatientPerWeek: outpatientPerWeek, offlineTrust: offlineTrust, addTrust: addTrust,
    TEAM_COSTS: TEAM_COSTS, TEAM_MAX: TEAM_MAX, teamText: teamText, teamCost: teamCost
  };
})(window.LL);
