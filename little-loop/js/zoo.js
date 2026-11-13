/* =========================================================
   zoo.js — 동물원과 펫 (새 구역)
   - 회사가 대기업이 되면 동물원이 열려요 (돈으로 사지 않음)
   - 보석(💎)은 업적과 반기 결산으로 얻어요
   - 동물원에서 💎 또는 큰 돈으로 펫을 뽑아요 (S·A·B·C 등급)
   - 같은 펫이 또 나오면 강화 +1 (최대 +5). 낮은 등급일수록 강화로 많이 세져서
     C등급도 +5까지 키우면 S등급 못지않게 쓸 수 있어요
   - 펫은 한 마리만 데리고 다닐 수 있고, 그 펫의 효과만 적용돼요
   화면(DOM)은 건드리지 않고 상태만 바꿉니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  // ---------- 수정하기 쉬운 수치 ----------
  const CFG = {
    UNLOCK_RANK: 4,        // 동물원이 열리는 회사 등급 (4 = 대기업)
    GEM_COST: 30,          // 보석 뽑기 1번
    MONEY_CYCLES: 80,      // 돈 뽑기 = 한 번의 수익 × 80 (기존 150배에서 완화하여 골드 순환 개선, QA 패치)
    MONEY_MIN: 300000,     // 돈 뽑기 최소 비용 (기존 50만 → 30만으로 대기업 직후 진입 장벽 완화)
    MAX_LEVEL: 6,          // 펫 레벨 1~6 = 화면에선 +0 ~ +5 (같은 펫이 나오면 +1)
    // 강화 1번마다 효과가 기본값의 몇 %씩 늘어나는지 (등급이 낮을수록 많이)
    //   +5일 때: S 2.25배 · A 2.75배 · B 3.5배 · C 5배
    STAR_STEP: { S: 0.25, A: 0.35, B: 0.5, C: 0.8 }
  };
  // 화면에 보이는 강화 수치 (+0 ~ +5)
  function stars(level) { return Math.max(0, (level || 1) - 1); }
  function starText(level) { const n = stars(level); return n > 0 ? '+' + n : ''; }

  // 등급: 확률과 색
  const GRADES = {
    S: { chance: 0.03, color: '#e0a526', name: 'S' },
    A: { chance: 0.12, color: '#9b6bc9', name: 'A' },
    B: { chance: 0.35, color: '#5c84b1', name: 'B' },
    C: { chance: 0.50, color: '#8d8579', name: 'C' }
  };
  const GRADE_IDS = ['S', 'A', 'B', 'C'];

  // 효과 종류와 등급별 크기 (Lv.1 기준)
  //   income: 최종 수익 +%   offline: 오프라인 보상 비율 +%p
  //   crit: 대박 확률 +%p    project: 프로젝트 속도 +%
  const EFFECTS = {
    income:  { name: '수익',          S: 0.18, A: 0.10, B: 0.06, C: 0.03 },
    offline: { name: '오프라인 보상',  S: 0.20, A: 0.12, B: 0.08, C: 0.05 },
    crit:    { name: '대박 확률',      S: 0.10, A: 0.06, B: 0.04, C: 0.02 },
    project: { name: '프로젝트 속도',  S: 0.25, A: 0.15, B: 0.10, C: 0.05 }
  };

  // 펫 12종 (띠 동물). 등급마다 하는 일이 다름
  const PETS = [
    { id: 'dragon',  name: '용',     grade: 'S', effect: 'income' },
    { id: 'tiger',   name: '호랑이', grade: 'S', effect: 'project' },
    { id: 'horse',   name: '말',     grade: 'A', effect: 'project' },
    { id: 'monkey',  name: '원숭이', grade: 'A', effect: 'crit' },
    { id: 'snake',   name: '뱀',     grade: 'A', effect: 'offline' },
    { id: 'ox',      name: '소',     grade: 'B', effect: 'income' },
    { id: 'sheep',   name: '양',     grade: 'B', effect: 'offline' },
    { id: 'dog',     name: '강아지', grade: 'B', effect: 'crit' },
    { id: 'rat',     name: '쥐',     grade: 'C', effect: 'income' },
    { id: 'rabbit',  name: '토끼',   grade: 'C', effect: 'crit' },
    { id: 'rooster', name: '닭',     grade: 'C', effect: 'project' },
    { id: 'pig',     name: '돼지',   grade: 'C', effect: 'offline' }
  ];
  const PET_IDS = PETS.map(function (p) { return p.id; });
  function findPet(id) { return PETS.find(function (p) { return p.id === id; }) || null; }

  function unlocked(s) { return LL.Economy.getRankIndex(s) >= CFG.UNLOCK_RANK; }

  // 펫 하나의 효과 값 (레벨 반영)
  function petValue(id, level) {
    const p = findPet(id);
    if (!p) return 0;
    return EFFECTS[p.effect][p.grade] * (1 + CFG.STAR_STEP[p.grade] * stars(level));
  }
  // 데리고 있는 펫이 주는 효과 (type이 다르면 0)
  function bonus(s, type) {
    const id = s.pet;
    if (!id || !s.pets || !s.pets[id]) return 0;
    const p = findPet(id);
    return p && p.effect === type ? petValue(id, s.pets[id]) : 0;
  }
  // "수익 +18%" 같은 설명
  function effectText(id, level) {
    const p = findPet(id);
    const v = Math.round(petValue(id, level) * 100);
    return EFFECTS[p.effect].name + ' +' + v + (p.effect === 'offline' || p.effect === 'crit' ? '%p' : '%');
  }

  // 돈 뽑기 비용: 지금 수익에 맞춰 커짐 (10만 단위)
  function moneyCost(s) {
    const raw = LL.Economy.getIncomePerCycle(s) * CFG.MONEY_CYCLES;
    return Math.max(CFG.MONEY_MIN, Math.round(raw / 100000) * 100000);
  }

  // 등급 하나 고르기 → 그 등급 펫 중 하나
  function roll() {
    let r = Math.random();
    let grade = 'C';
    for (let i = 0; i < GRADE_IDS.length; i++) {
      r -= GRADES[GRADE_IDS[i]].chance;
      if (r < 0) { grade = GRADE_IDS[i]; break; }
    }
    const list = PETS.filter(function (p) { return p.grade === grade; });
    return list[Math.floor(Math.random() * list.length)];
  }

  // 뽑기. how: 'free'(첫 뽑기) | 'gem' | 'money'
  //   반환: { ok, message, pet, level, isNew, maxed }
  function pull(s, how) {
    if (!unlocked(s)) return { ok: false, message: '대기업이 되면 동물원이 열려요' };
    if (how === 'free') {
      if (s.zooFreeUsed) return { ok: false, message: '무료 뽑기는 이미 썼어요' };
      s.zooFreeUsed = true;
    } else if (how === 'gem') {
      if (s.gems < CFG.GEM_COST) return { ok: false, message: '💎이 ' + (CFG.GEM_COST - s.gems) + '개 부족해요' };
      s.gems -= CFG.GEM_COST;
    } else {
      const cost = moneyCost(s);
      if (s.money < cost) return { ok: false, message: '돈이 ' + Math.ceil(cost - s.money) + ' 부족해요' };
      s.money -= cost;
    }
    const pet = roll();
    const before = s.pets[pet.id] || 0;
    const maxed = before >= CFG.MAX_LEVEL;
    if (!maxed) s.pets[pet.id] = before + 1;
    else s.gems += 10; // 이미 +5면 💎 10개로 돌려줌
    s.zooPulls = (s.zooPulls || 0) + 1;
    if (!s.pet) s.pet = pet.id; // 처음 뽑은 펫은 바로 데리고 다님
    return { ok: true, pet: pet, level: s.pets[pet.id], isNew: before === 0, maxed: maxed };
  }

  function equip(s, id) {
    if (!s.pets[id]) return { ok: false, message: '아직 없는 펫이에요' };
    s.pet = id;
    return { ok: true, message: findPet(id).name + '와(과) 함께해요! ' + effectText(id, s.pets[id]) };
  }

  LL.Zoo = {
    CFG: CFG, GRADES: GRADES, GRADE_IDS: GRADE_IDS, EFFECTS: EFFECTS, PETS: PETS, PET_IDS: PET_IDS,
    findPet: findPet, unlocked: unlocked, petValue: petValue, bonus: bonus, effectText: effectText,
    stars: stars, starText: starText,
    moneyCost: moneyCost, pull: pull, equip: equip
  };
})(window.LL);
