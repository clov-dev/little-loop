/* =========================================================
   zoo.js — 동물원과 펫 (새 구역)
   - 회사가 대기업이 되면 동물원이 열려요 (돈으로 사지 않음)
   - 보석(💎)은 업적과 반기 결산으로 얻어요
   - 동물원에서 💎 또는 큰 돈으로 펫을 뽑아요 (S·A·B·C 등급)
   - 같은 펫이 또 나오면 강화 +1 (최대 +5). 낮은 등급일수록 강화로 많이 세지지만,
     +5까지 키워도 바로 윗 등급 +0보다는 조금 아래예요 (v2.1: 등급이 뒤집히지 않게)
   - S가 PITY번 연속으로 안 나오면 다음 뽑기는 S 확정 (v2.1)
   - 펫은 한 마리만 데리고 다닐 수 있고, 그 펫의 효과만 적용돼요
   - 도감 세트: 같은 효과의 펫 3마리를 모두 가지면(데리고 다니지 않아도) 세트 효과,
     12마리를 다 모으면 십이지 완성 효과가 더해져요
   화면(DOM)은 건드리지 않고 상태만 바꿉니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  // ---------- 수정하기 쉬운 수치 ----------
  const CFG = {
    UNLOCK_RANK: 4,        // 동물원이 열리는 회사 등급 (4 = 대기업)
    GEM_COST: 30,          // 보석 뽑기 1번
    MONEY_CYCLES: 120,     // 돈 뽑기 = 한 번의 수익 × 120 (대박 포함 실제로 약 5~6분 수익)
    MONEY_MIN: 300000,     // 돈 뽑기 최소 비용 (대기업 직후 첫 뽑기 부담 완화)
    MAX_LEVEL: 6,          // 펫 레벨 1~6 = 화면에선 +0 ~ +5 (같은 펫이 나오면 +1)
    // 강화 1번마다 효과가 기본값의 몇 %씩 늘어나는지 (등급이 낮을수록 많이)
    //   +5일 때: S 2배 · A 2배 · B 2.5배 · C 3.75배
    //   v2.1 전에는 S 2.25 · A 2.75 · B 3.5 · C 5배 → 소(B) +5가 용(S) +0보다 세서 등급이 뒤집혔음
    //   지금 기준: 낮은 등급 +5 는 바로 위 등급 +0 보다 조금 아래 (아래 EFFECTS 표와 같이 맞춤)
    STAR_STEP: { S: 0.2, A: 0.2, B: 0.3, C: 0.55 },
    PITY: 30               // S가 이만큼 연속으로 안 나오면 다음 뽑기는 S 확정 (천장)
  };
  // 화면에 보이는 강화 수치 (+0 ~ +5)
  function stars(level) { return Math.max(0, (level || 1) - 1); }
  function starText(level) { const n = stars(level); return n > 0 ? '+' + n : ''; }

  // 등급: 확률과 색
  const GRADES = {
    S: { chance: 0.05, color: '#e0a526', name: 'S' },   // v2.1: 3% → 5% (S가 너무 안 나온다는 피드백)
    A: { chance: 0.15, color: '#9b6bc9', name: 'A' },   //       12% → 15%
    B: { chance: 0.35, color: '#5c84b1', name: 'B' },
    C: { chance: 0.45, color: '#8d8579', name: 'C' }    //       50% → 45%
  };
  const GRADE_IDS = ['S', 'A', 'B', 'C'];

  // 효과 종류와 등급별 크기 (Lv.1 기준)
  //   income: 최종 수익 +%   offline: 오프라인 보상 비율 +%p
  //   crit: 대박 확률 +%p    project: 프로젝트 속도 +%
  //   v2.1: S 수익 18% → 24%, S 프로젝트 25% → 32% (A·B +5 보다 S +0 이 위에 오게)
  //   대박 확률 1%p 는 시설을 다 올렸을 때(확률 30% · 배율 ×5) 수익 약 1.8% 와 같음
  //     → 원숭이 +5 (12%p ≈ 수익 22%) < 용 +0 (수익 24%)
  //   +5 일 때 수익 환산: 용 48% · 원숭이 22% · 강아지 18% · 소 15% · 토끼 14% · 쥐 11%
  const EFFECTS = {
    income:  { name: LL.t('수익'),          S: 0.24, A: 0.10, B: 0.06, C: 0.03 },
    offline: { name: LL.t('오프라인 보상'),  S: 0.20, A: 0.12, B: 0.08, C: 0.05 },
    crit:    { name: LL.t('대박 확률'),      S: 0.10, A: 0.06, B: 0.04, C: 0.02 },
    project: { name: LL.t('프로젝트 속도'),  S: 0.32, A: 0.15, B: 0.10, C: 0.05 }
  };

  // 펫 12종 (띠 동물). 등급마다 하는 일이 다름
  const PETS = [
    { id: 'dragon',  name: LL.t('용'),     grade: 'S', effect: 'income' },
    { id: 'tiger',   name: LL.t('호랑이'), grade: 'S', effect: 'project' },
    { id: 'horse',   name: LL.t('말'),     grade: 'A', effect: 'project' },
    { id: 'monkey',  name: LL.t('원숭이'), grade: 'A', effect: 'crit' },
    { id: 'snake',   name: LL.t('뱀'),     grade: 'A', effect: 'offline' },
    { id: 'ox',      name: LL.t('소'),     grade: 'B', effect: 'income' },
    { id: 'sheep',   name: LL.t('양'),     grade: 'B', effect: 'offline' },
    { id: 'dog',     name: LL.t('강아지'), grade: 'B', effect: 'crit' },
    { id: 'rat',     name: LL.t('쥐'),     grade: 'C', effect: 'income' },
    { id: 'rabbit',  name: LL.t('토끼'),   grade: 'C', effect: 'crit' },
    { id: 'rooster', name: LL.t('닭'),     grade: 'C', effect: 'project' },
    { id: 'pig',     name: LL.t('돼지'),   grade: 'C', effect: 'offline' }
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
  function equipBonus(s, type) {
    const id = s.pet;
    if (!id || !s.pets || !s.pets[id]) return 0;
    const p = findPet(id);
    return p && p.effect === type ? petValue(id, s.pets[id]) : 0;
  }

  // ---------- 도감 세트 ----------
  //   효과 종류마다 펫이 3마리씩 있어요 (S·A 1마리 + B 1마리 + C 1마리 정도)
  //   그 3마리를 모두 가지면 세트 효과. 강화 레벨과 상관없이 갖고만 있으면 돼요
  const SETS = [
    { id: 'income',  name: LL.t('부자 세트'),   effect: 'income',  value: 0.05 },  // 용 · 소 · 쥐
    { id: 'project', name: LL.t('부지런 세트'), effect: 'project', value: 0.10 },  // 호랑이 · 말 · 닭
    { id: 'crit',    name: LL.t('행운 세트'),   effect: 'crit',    value: 0.03 },  // 원숭이 · 강아지 · 토끼
    { id: 'offline', name: LL.t('꿀잠 세트'),   effect: 'offline', value: 0.10 }   // 뱀 · 양 · 돼지
  ];
  const FULL_SET = { id: 'all', name: LL.t('십이지 완성'), effect: 'income', value: 0.10 }; // 12종 모두
  function setMembers(set) {
    if (set.id === 'all') return PET_IDS.slice();
    return PETS.filter(function (p) { return p.effect === set.effect; }).map(function (p) { return p.id; });
  }
  function setOwned(s, set) {
    return setMembers(set).filter(function (id) { return s.pets && s.pets[id]; }).length;
  }
  function setDone(s, set) { return setOwned(s, set) >= setMembers(set).length; }
  function allSets() { return SETS.concat([FULL_SET]); }
  // 완성한 세트들이 주는 효과 합계
  function setBonus(s, type) {
    return allSets().reduce(function (sum, set) {
      return sum + (set.effect === type && setDone(s, set) ? set.value : 0);
    }, 0);
  }
  // 지금 완성된 세트 id 목록 (뽑기 전후 비교용)
  function doneSetIds(s) { return allSets().filter(function (set) { return setDone(s, set); }).map(function (set) { return set.id; }); }
  // "수익 +5%" 같은 세트 효과 설명
  function setText(set) {
    const v = Math.round(set.value * 100);
    return EFFECTS[set.effect].name + ' +' + v + (set.effect === 'offline' || set.effect === 'crit' ? '%p' : '%');
  }

  // 펫이 주는 효과 전체 = 데리고 다니는 펫 + 도감 세트
  function bonus(s, type) { return equipBonus(s, type) + setBonus(s, type); }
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

  // S 확정까지 남은 뽑기 수 (1 = 다음 뽑기가 S 확정)
  function pityLeft(s) { return Math.max(1, CFG.PITY - (s.zooPity || 0)); }
  // 등급 하나 고르기 → 그 등급 펫 중 하나. forceS: 천장 (S 확정)
  function roll(forceS) {
    let r = Math.random();
    let grade = 'C';
    for (let i = 0; i < GRADE_IDS.length; i++) {
      r -= GRADES[GRADE_IDS[i]].chance;
      if (r < 0) { grade = GRADE_IDS[i]; break; }
    }
    if (forceS) grade = 'S';
    const list = PETS.filter(function (p) { return p.grade === grade; });
    return list[Math.floor(Math.random() * list.length)];
  }

  // 뽑기. how: 'free'(첫 뽑기) | 'gem' | 'money'
  //   반환: { ok, message, pet, level, isNew, maxed }
  function pull(s, how) {
    if (!unlocked(s)) return { ok: false, message: LL.t('대기업이 되면 동물원이 열려요') };
    if (how === 'free') {
      if (s.zooFreeUsed) return { ok: false, message: LL.t('무료 뽑기는 이미 썼어요') };
      s.zooFreeUsed = true;
    } else if (how === 'gem') {
      if (s.gems < CFG.GEM_COST) return { ok: false, message: LL.t('💎이 {0}개 부족해요', [CFG.GEM_COST - s.gems]) };
      s.gems -= CFG.GEM_COST;
    } else {
      const cost = moneyCost(s);
      if (s.money < cost) return { ok: false, message: LL.t('돈이 {0} 부족해요', [Math.ceil(cost - s.money)]) };
      s.money -= cost;
    }
    const setsBefore = doneSetIds(s);
    const pity = pityLeft(s) <= 1;
    const pet = roll(pity);
    s.zooPity = pet.grade === 'S' ? 0 : (s.zooPity || 0) + 1; // S가 나오면 천장을 다시 셈
    const before = s.pets[pet.id] || 0;
    const maxed = before >= CFG.MAX_LEVEL;
    if (!maxed) s.pets[pet.id] = before + 1;
    else s.gems += 10; // 이미 +5면 💎 10개로 돌려줌
    s.zooPulls = (s.zooPulls || 0) + 1;
    if (!s.pet) s.pet = pet.id; // 처음 뽑은 펫은 바로 데리고 다님
    // 이번 뽑기로 새로 완성된 도감 세트
    const newSets = allSets().filter(function (set) { return setsBefore.indexOf(set.id) < 0 && setDone(s, set); });
    return { ok: true, pet: pet, level: s.pets[pet.id], isNew: before === 0, maxed: maxed, newSets: newSets, pity: pity };
  }

  function equip(s, id) {
    if (!s.pets[id]) return { ok: false, message: LL.t('아직 없는 펫이에요') };
    s.pet = id;
    return { ok: true, message: LL.t('{0}와(과) 함께해요! {1}', [findPet(id).name, effectText(id, s.pets[id])]) };
  }

  LL.Zoo = {
    CFG: CFG, GRADES: GRADES, GRADE_IDS: GRADE_IDS, EFFECTS: EFFECTS, PETS: PETS, PET_IDS: PET_IDS,
    findPet: findPet, unlocked: unlocked, petValue: petValue, bonus: bonus, equipBonus: equipBonus, effectText: effectText,
    SETS: SETS, FULL_SET: FULL_SET, allSets: allSets, setMembers: setMembers, setOwned: setOwned, setDone: setDone, setBonus: setBonus, setText: setText,
    stars: stars, starText: starText,
    moneyCost: moneyCost, pityLeft: pityLeft, pull: pull, equip: equip
  };
})(window.LL);
