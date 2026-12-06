/* =========================================================
   cityhall.js — 시청 (8번째 구역, v1.5)
   - 전통시장 "가판대 확장"을 Lv.2까지 올리면 지을 수 있어요
   - 임기와 정책
       · 임기 = 192주 (게임 안 4년). 임기마다 정책 카드 8장 중 무작위 2장이 나오고, 하나를 골라요
       · 고른 정책은 그 임기 동안만 효과가 있어요 (이벤트 카드는 바로 결과, 정책은 임기 내내)
       · 바로 앞 임기에 고른 카드는 다음 임기에 나오지 않아요
       · 임기는 게임을 켜 둔 동안만 흘러요 (장날과 같음)
   - 주민 민원 (짧은 목표 카드)
       · 게시판에 민원이 3장. 목표를 채우고 [해결]을 누르면 💎·돈과 주민 만족도 +5%
       · 해결하면 그 자리에 새 민원이 붙어요. 여러 구역을 오가게 하는 목표들
       · 민원은 "붙은 뒤부터" 센 횟수로 판정해요 (예: 붙은 뒤에 기차 3번)
   - 주민 만족도 0~100%. 100%가 되면 본사 타워를 지을 수 있어요 (v2.0 예정)
   - 업그레이드 3개: 민원 창구(게시판 장수) · 홍보과(정책 효과) · 시의회(정책 카드 3장)
   화면(DOM)은 건드리지 않고 상태와 계산만 다룹니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  // ---------- 수정하기 쉬운 수치 ----------
  const CFG = {
    UNLOCK_STALLS: 2,                        // 짓기에 필요한 시장 "가판대 확장" 레벨
    OPEN: { cycles: 80, min: 40000000 },     // 시청 짓기 = max(최소, 한 번의 수익 × 80)
    TERM_WEEKS: 192,                         // 임기 길이 (주) = 4년
    OFFER: [2, 3],                           // 고를 수 있는 정책 카드 수. 시의회 Lv.0 · 1
    BOARD: [3, 4, 5],                        // 게시판 민원 수. 민원 창구 Lv.0 · 1 · 2
    PR: [0, 0.25, 0.5],                      // 정책 효과 보너스. 홍보과 Lv.0 · 1 · 2
    HAPPY_PER: 5,                            // 민원 하나 해결 = 만족도 +5%p (20개면 100%)
    REWARD_GEMS: 5,                          // 민원 보상 💎
    REWARD_CYCLES: 20,                       // 민원 보상 돈 = 한 번의 수익 × 20
    MAX: { window: 2, pr: 2, council: 1 },   // 업그레이드 최대 레벨
    // 업그레이드 비용 = max(최소, 한 번의 수익 × 이 값). [Lv.1, Lv.2]
    //   시청 구간 목표는 약 2시간 (7~9시간). 짓기 + 업그레이드 5번 합계 약 2.4억
    COST_CYCLES: { window: [100, 200], pr: [120, 240], council: [300] },
    COST_MIN: { window: [20000000, 40000000], pr: [30000000, 50000000], council: [60000000] }
  };

  const UPGRADES = [
    { key: 'window',  id: 'hlWindow',  name: LL.t('민원 창구'), icon: 'hall' },
    { key: 'pr',      id: 'hlPr',      name: LL.t('홍보과'),   icon: 'hall' },
    { key: 'council', id: 'hlCouncil', name: LL.t('시의회'),   icon: 'hall' }
  ];
  const BUY_IDS = { hlOpen: 'open', hlWindow: 'window', hlPr: 'pr', hlCouncil: 'council' };

  // ---------- 정책 카드 8장 ----------
  //   key: 효과 종류 (다른 파일이 LL.CityHall.bonus(s, key)로 읽어 감)
  //   base: 기본 효과 값. 홍보과가 이 값을 키움
  //   int: 정수로만 쓰는 효과 (주 수 · 묶음 수 · 💎 수)
  //   need: 그 구역이 있어야 뽑힘 (안전장치. 시청 때는 다 지어져 있음)
  const POLICIES = [
    { id: 'tour',    name: LL.t('관광 진흥'),   key: 'rush',    base: 1,    int: true, need: 'station' },
    { id: 'medical', name: LL.t('의료 지원'),   key: 'emerg',   base: 0.3,  need: 'hospital' },
    { id: 'shops',   name: LL.t('상권 활성화'), key: 'exPack',  base: 1,    int: true, need: 'market' },
    { id: 'housing', name: LL.t('주거 안정'),   key: 'rent',    base: 0.15, need: 'apt' },
    { id: 'startup', name: LL.t('청년 창업'),   key: 'project', base: 0.2 },
    { id: 'culture', name: LL.t('문화 행사'),   key: 'settle',  base: 2,    int: true },
    { id: 'commute', name: LL.t('출퇴근 지원'), key: 'cycle',   base: 0.05 },
    { id: 'green',   name: LL.t('녹지 조성'),   key: 'offline', base: 0.05 }
  ];

  // ---------- 민원 종류 ----------
  //   count(s): 지금까지 센 횟수 (민원이 붙을 때 값을 적어 두고, 그 뒤로 늘어난 만큼이 진행)
  //   need: 채워야 하는 수 (earn은 붙을 때 수익에 맞춰 정함)
  //   ok(s): 이 민원을 붙여도 되는지 (못 깨는 민원 금지)
  const PETITIONS = [
    { id: 'project', who: LL.t('회사 앞 학생'),   text: LL.t('회사 프로젝트를 끝내 주세요'), unit: LL.t('개'), need: 4,
      count: function (s) { return s.completedProjects || 0; }, ok: function () { return true; } },
    { id: 'emerg',   who: LL.t('동네 할머니'),    text: LL.t('응급 환자를 치료해 주세요'), unit: LL.t('명'), need: 8,
      count: function (s) { return (s.hospital && s.hospital.treated) || 0; }, ok: function (s) { return !!s.hospital; } },
    { id: 'train',   who: LL.t('여행 온 가족'),   text: LL.t('기차를 맞이해 주세요 (러시아워)'), unit: LL.t('번'), need: 6,
      count: function (s) { return s.stats.trains || 0; }, ok: function (s) { return !!s.station; } },
    { id: 'shop',    who: LL.t('시장 상인'),      text: LL.t('장날에 가판대에서 사 주세요'), unit: LL.t('번'), need: 4,
      count: function (s) { return (s.market && s.market.bought) || 0; }, ok: function (s) { return !!s.market; } },
    { id: 'event',   who: LL.t('마을 이장'),      text: LL.t('이벤트 카드에 답해 주세요'), unit: LL.t('번'), need: 3,
      count: function (s) { return s.stats.events || 0; }, ok: function () { return true; } },
    { id: 'pet',     who: LL.t('꼬마 손님'),      text: LL.t('동물원에서 펫을 뽑아 주세요'), unit: LL.t('번'), need: 3,
      count: function (s) { return s.zooPulls || 0; }, ok: function (s) { return !!LL.Zoo && LL.Zoo.unlocked(s); } },
    { id: 'rent',    who: LL.t('아파트 운영자'),  text: LL.t('월세를 받아 주세요'), unit: LL.t('번'), need: 25,
      count: function (s) { return s.stats.rents || 0; }, ok: function (s) { return !!s.apt && s.apt.units > 0; } },
    { id: 'crit',    who: LL.t('신문 기자'),      text: LL.t('대박 소식을 들려주세요'), unit: LL.t('번'), need: 50,
      count: function (s) { return s.stats.crits || 0; }, ok: function () { return true; } },
    { id: 'buy',     who: LL.t('상가 번영회'),    text: LL.t('업그레이드를 사 주세요'), unit: LL.t('번'), need: 4,
      count: function (s) { return s.stats.buys || 0; },
      ok: function (s) { return buyLeft(s) > 0; } },
    { id: 'earn',    who: LL.t('마을 은행'),      text: LL.t('마을 살림을 키워 주세요 (돈 벌기)'), unit: '', need: 0,
      count: function (s) { return s.stats.earned || 0; }, ok: function () { return true; } }
  ];
  const EARN_CYCLES = 200; // "돈 벌기" 민원 = 붙을 때 한 번의 수익 × 200 (약 15분)

  function E() { return LL.Economy; }
  // 아직 살 수 있는 업그레이드 개수 (다 산 것·잠긴 것 제외)
  //   "업그레이드를 사 주세요" 민원은 이 수만큼만 요구함 → 다 사고 나면 이 민원은 안 붙음
  //   (다음 구역 = 본사 타워가 생기면 그 업그레이드가 여기 잡혀서 다시 붙음)
  function buyLeft(s) {
    return E().getUpgrades(s).filter(function (it) { return !it.done && !it.locked; }).length;
  }
  function unlocked(s) { return !!s.market && (s.market.stalls || 0) >= CFG.UNLOCK_STALLS; }
  function isOpen(s) { return !!s.hall; }
  function level(s, key) { return (s.hall && s.hall[key]) || 0; }
  function findPolicy(id) { return POLICIES.find(function (p) { return p.id === id; }) || null; }
  function findPetition(id) { return PETITIONS.find(function (p) { return p.id === id; }) || null; }
  function newHall() {
    return { window: 0, pr: 0, council: 0, term: 0, termLeft: 0, policy: '', lastPolicy: '', offer: [],
      petitions: [], happy: 0, solved: 0 };
  }

  // ---------- 효과 ----------
  function boardSize(s) { return CFG.BOARD[level(s, 'window')]; }
  function offerSize(s) { return CFG.OFFER[level(s, 'council')]; }
  function prBonus(s) { return CFG.PR[level(s, 'pr')]; }
  // 정책 카드 하나의 효과 값 (홍보과 반영). 정수 효과는 반올림 (1 → 1 · 1 · 2, 2 → 2 · 3 · 3)
  function policyValue(s, p) {
    const v = p.base * (1 + prBonus(s));
    return p.int ? Math.round(v) : Math.round(v * 1000) / 1000;
  }
  // 지금 고른 정책의 효과 (key가 다르면 0). 다른 파일에서 씀
  function bonus(s, key) {
    if (!s || !s.hall || !s.hall.policy) return 0;
    const p = findPolicy(s.hall.policy);
    return p && p.key === key ? policyValue(s, p) : 0;
  }
  function pct(v) { return Math.round(v * 100) + '%'; }
  // 정책 효과 설명
  function policyText(s, p) {
    const v = policyValue(s, p);
    switch (p.key) {
      case 'rush': return LL.t('러시아워 +{0}주', [v]);
      case 'emerg': return LL.t('응급 환자 보상 +{0}', [pct(v)]);
      case 'exPack': return LL.t('장날 💎 묶음 +{0}개', [v]);
      case 'rent': return LL.t('월세 +{0}', [pct(v)]);
      case 'project': return LL.t('프로젝트 보상 +{0}', [pct(v)]);
      case 'settle': return LL.t('결산 💎 +{0}개', [v]);
      case 'cycle': return LL.t('수익 주기 {0} 단축', [pct(v)]);
      case 'offline': return LL.t('오프라인 보상 +{0}p (최대 95%)', [pct(v)]);
    }
    return '';
  }
  function upgradeText(key, lv) {
    if (key === 'window') return LL.t('민원 {0}장', [CFG.BOARD[lv]]);
    if (key === 'pr') return lv > 0 ? LL.t('정책 효과 +{0}', [pct(CFG.PR[lv])]) : LL.t('정책 효과 그대로');
    return LL.t('정책 카드 {0}장 중 고르기', [CFG.OFFER[lv]]);
  }

  // ---------- 비용 ----------
  function scaled(s, cycles, min) {
    const raw = E().getIncomePerCycle(s) * cycles;
    return Math.max(min, Math.round(raw / 1000) * 1000);
  }
  function openCost(s) { return scaled(s, CFG.OPEN.cycles, CFG.OPEN.min); }
  function upgradeCost(s, key) {
    const lv = level(s, key);
    if (lv >= CFG.MAX[key]) return null;
    return scaled(s, CFG.COST_CYCLES[key][lv], CFG.COST_MIN[key][lv]);
  }
  function rewardMoney(s) { return Math.round(E().getIncomePerCycle(s) * CFG.REWARD_CYCLES / 10) * 10; }

  // ---------- 임기 · 정책 ----------
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  // 정책 카드 뽑기: 바로 앞 임기에 고른 카드와, 아직 없는 구역 카드는 빼고 무작위
  function drawOffer(s) {
    const h = s.hall;
    const pool = POLICIES.filter(function (p) { return p.id !== h.lastPolicy && (!p.need || !!s[p.need]); })
      .map(function (p) { return p.id; });
    return shuffle(pool).slice(0, offerSize(s));
  }
  // 새 임기 시작: 지난 정책은 끝나고, 새 카드가 나옴 (고르기 전까지는 정책 효과 없음)
  function startTerm(s) {
    const h = s.hall;
    h.term += 1;
    h.termLeft = CFG.TERM_WEEKS;
    if (h.policy) h.lastPolicy = h.policy;
    h.policy = '';
    h.offer = drawOffer(s);
  }
  function choosePolicy(s, id) {
    const h = s.hall;
    if (!h || h.offer.indexOf(id) < 0) return { ok: false, message: LL.t('지금 고를 수 없는 정책이에요') };
    const p = findPolicy(id);
    h.policy = id;
    h.offer = [];
    return { ok: true, message: LL.t('{0}대 시장 정책: {1}! {2}', [h.term, p.name, policyText(s, p)]) };
  }
  // 시의회를 사면 지금 고르고 있는 카드에 한 장을 더 보탬
  function topUpOffer(s) {
    const h = s.hall;
    if (!h || !h.offer.length) return;
    const pool = shuffle(POLICIES.filter(function (p) {
      return p.id !== h.lastPolicy && h.offer.indexOf(p.id) < 0 && (!p.need || !!s[p.need]);
    }));
    while (h.offer.length < offerSize(s) && pool.length) h.offer.push(pool.pop().id);
  }

  // ---------- 민원 ----------
  // 새 민원 하나: 게시판에 없는 종류 중 무작위 (못 깨는 민원은 뺌)
  //   avoid: 방금 해결한 종류 (같은 민원이 바로 또 붙지 않게)
  function makePetition(s, avoid) {
    const h = s.hall;
    const on = h.petitions.map(function (p) { return p.id; });
    let pool = PETITIONS.filter(function (p) { return on.indexOf(p.id) < 0 && p.ok(s) && p.id !== avoid; });
    if (!pool.length) pool = PETITIONS.filter(function (p) { return on.indexOf(p.id) < 0 && p.ok(s); });
    if (!pool.length) return null;
    const t = pool[Math.floor(Math.random() * pool.length)];
    let need = t.id === 'earn' ? Math.max(1000, Math.round(E().getIncomePerCycle(s) * EARN_CYCLES / 1000) * 1000) : t.need;
    if (t.id === 'buy') need = Math.min(need, buyLeft(s)); // 남은 업그레이드보다 많이 요구하지 않음
    return { id: t.id, need: need, base: t.count(s) };
  }
  // 게시판을 정해진 장수까지 채움
  //   못 깨게 된 민원(예: 업그레이드를 다 사서 더 살 게 없음)은 다 채운 게 아니면 새 민원으로 바꿈
  function fillBoard(s) {
    const h = s.hall;
    for (let i = 0; i < h.petitions.length; i++) {
      const p = h.petitions[i];
      const t = findPetition(p.id);
      const short = p.id === 'buy' && p.need - progress(s, p) > buyLeft(s); // 남은 업그레이드로 못 채움
      if (t && !isDone(s, p) && (!t.ok(s) || short)) {
        h.petitions.splice(i, 1);
        const next = makePetition(s, p.id);
        if (next) h.petitions.splice(i, 0, next); else i--;
      }
    }
    while (h.petitions.length < boardSize(s)) {
      const p = makePetition(s);
      if (!p) break;
      h.petitions.push(p);
    }
  }
  // 민원 하나의 진행 (0 ~ need)
  function progress(s, p) {
    const t = findPetition(p.id);
    return t ? Math.max(0, Math.min(p.need, t.count(s) - p.base)) : 0;
  }
  function isDone(s, p) { return progress(s, p) >= p.need; }
  function doneCount(s) { return s.hall ? s.hall.petitions.filter(function (p) { return isDone(s, p); }).length : 0; }
  // [해결]: 보상을 받고, 그 자리에 새 민원
  function solve(s, index) {
    const h = s.hall;
    const p = h && h.petitions[index];
    if (!p) return { ok: false, message: LL.t('없는 민원이에요') };
    if (!isDone(s, p)) return { ok: false, message: LL.t('아직 목표를 다 채우지 못했어요') };
    const money = rewardMoney(s);
    LL.Company.earn(s, money);
    s.gems = (s.gems || 0) + CFG.REWARD_GEMS;
    const before = h.happy;
    h.happy = Math.min(100, h.happy + CFG.HAPPY_PER);
    h.solved += 1;
    h.petitions.splice(index, 1);
    const next = makePetition(s, p.id);
    if (next) h.petitions.splice(index, 0, next);
    return { ok: true, money: money, gems: CFG.REWARD_GEMS, full: before < 100 && h.happy >= 100,
      message: LL.t('민원 해결! 주민 만족도 {0}%', [h.happy]) };
  }

  // ---------- 수익이 들어올 때 (game.js processIncome, 켜 둔 동안만) ----------
  //   반환: 새 임기가 시작됐는지
  function payCycles(s, cycles) {
    const h = s.hall;
    if (!h) return false;
    h.termLeft -= Math.min(cycles, 1000);
    if (h.termLeft > 0) return false;
    startTerm(s); // 밀린 주가 많아도 임기는 한 번만 바뀜
    return true;
  }

  // 시청 창 빨간 점: 해결할 민원이 있거나, 정책을 골라야 할 때
  function needsAttention(s) { return !!s.hall && (s.hall.offer.length > 0 || doneCount(s) > 0); }

  // 구매했다고 가정한 상태에 적용 (economy.js의 afterBuy가 씀)
  function applyBuy(copy, buyId) {
    const what = BUY_IDS[buyId];
    if (!what) return false;
    if (what === 'open') { copy.hall = newHall(); return true; }
    if (copy.hall) { const h = Object.assign({}, copy.hall); h[what] += 1; copy.hall = h; }
    return true;
  }
  // 시청을 지을 때: 1대 임기 시작 + 민원 게시판 채우기
  function build(s) {
    s.hall = newHall();
    startTerm(s);
    fillBoard(s);
  }
  // 게임을 시작할 때 (불러온 저장 정리): 임기가 없으면 시작, 정책도 카드도 없으면 카드 뽑기, 게시판 빈자리 채우기
  function repair(s) {
    const h = s.hall;
    if (!h) return;
    if (h.term < 1 || h.termLeft <= 0) startTerm(s);
    else if (!h.policy && !h.offer.length) h.offer = drawOffer(s);
    topUpOffer(s); // 시의회가 있는데 카드가 모자라면 채움
    fillBoard(s);
  }
  // 업그레이드를 산 뒤: 늘어난 자리 채우기
  function afterUpgrade(s, what) {
    if (what === 'window') fillBoard(s);
    if (what === 'council') topUpOffer(s);
  }

  LL.CityHall = {
    CFG: CFG, UPGRADES: UPGRADES, BUY_IDS: BUY_IDS, POLICIES: POLICIES, PETITIONS: PETITIONS,
    unlocked: unlocked, isOpen: isOpen, level: level, newHall: newHall, build: build, afterUpgrade: afterUpgrade, repair: repair,
    findPolicy: findPolicy, findPetition: findPetition,
    boardSize: boardSize, offerSize: offerSize, prBonus: prBonus, policyValue: policyValue, policyText: policyText,
    bonus: bonus, upgradeText: upgradeText, openCost: openCost, upgradeCost: upgradeCost, rewardMoney: rewardMoney,
    startTerm: startTerm, choosePolicy: choosePolicy, fillBoard: fillBoard,
    progress: progress, isDone: isDone, doneCount: doneCount, solve: solve,
    payCycles: payCycles, needsAttention: needsAttention, applyBuy: applyBuy
  };
})(window.LL);
