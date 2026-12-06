/* =========================================================
   market.js — 전통시장 (7번째 구역, v1.4)
   - 병원이 5병동이 되면 지을 수 있어요 (역 다음, 후반)
   - 장날: 정해진 주(수익 주기)마다 장이 새로 서고 가판대 물건이 바뀜
       · 장은 게임을 켜 둔 동안만 섬 (꺼 둔 동안에는 날짜만 멈춤)
   - 가판대 3곳
       · 환전 가판대: 돈으로 💎 묶음을 삼 (장날마다 수량 제한)
       · 펫 잡화점: 펫 꾸미기 (💎). 펫 한 마리에 하나씩 씌움, 능력치 없음
       · 마을 장식점: 마을 꾸미기 (돈). 마을 지도 아래 "광장"에 놓임, 능력치 없음
     산 꾸미기는 다시 진열되지 않음 (다 사면 "완판")
   - 업그레이드 3개 (각 Lv.1~2): 가판대 확장(진열 수) · 환전소(💎 묶음 수) · 홍보 현수막(장날 간격)
   화면(DOM)은 건드리지 않고 상태와 계산만 다룹니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  // ---------- 수정하기 쉬운 수치 ----------
  const CFG = {
    UNLOCK_WARDS: 5,                        // 짓기에 필요한 병원 병동 수
    OPEN: { cycles: 60, min: 10000000 },    // 시장 짓기 = max(최소, 한 번의 수익 × 60)
    DAY_WEEKS: [48, 40, 32],                // 장날 간격 (주). 홍보 현수막 Lv.0 · 1 · 2
    SHOW: [2, 3, 4],                        // 펫 잡화점·장식점 진열 수. 가판대 확장 Lv.0 · 1 · 2
    EX_PACKS: [1, 2, 3],                    // 장날마다 파는 💎 묶음 수. 환전소 Lv.0 · 1 · 2
    EX_GEMS: 5,                             // 💎 묶음 하나에 든 보석
    EX: { cycles: 10, min: 500000 },       // 💎 묶음 값 = max(최소, 한 번의 수익 × 10). 하루 수익의 1/4~1/3쯤
    TOWN_DECO: { cycles: 80, min: 10000000 },// 마을 장식 값 = max(최소, 한 번의 수익 × 80 × 장식마다 배율)
    MAX_LEVEL: 2,
    // 업그레이드 비용 = max(최소, 한 번의 수익 × 이 값)
    COST_CYCLES: { 1: 100, 2: 200 },
    COST_MIN: { 1: 30000000, 2: 60000000 }
  };

  const UPGRADES = [
    { key: 'stalls',   id: 'mkStalls',   name: LL.t('가판대 확장'), icon: 'market' },
    { key: 'exchange', id: 'mkExchange', name: LL.t('환전소'),     icon: 'gem' },
    { key: 'banner',   id: 'mkBanner',   name: LL.t('홍보 현수막'), icon: 'market' }
  ];
  const BUY_IDS = { mkOpen: 'open', mkStalls: 'stalls', mkExchange: 'exchange', mkBanner: 'banner' };

  // 펫 꾸미기 12개: slot = 머리(hat) · 목(neck) · 얼굴(face) · 등(back), gems = 💎 값
  const PET_DECOS = [
    { id: 'straw',   name: LL.t('밀짚모자'),     slot: 'hat',  gems: 20 },
    { id: 'beanie',  name: LL.t('털모자'),       slot: 'hat',  gems: 20 },
    { id: 'party',   name: LL.t('파티 모자'),    slot: 'hat',  gems: 30 },
    { id: 'crown',   name: LL.t('왕관'),         slot: 'hat',  gems: 60 },
    { id: 'ribbon',  name: LL.t('리본'),         slot: 'neck', gems: 20 },
    { id: 'scarf',   name: LL.t('목도리'),       slot: 'neck', gems: 20 },
    { id: 'bell',    name: LL.t('방울'),         slot: 'neck', gems: 30 },
    { id: 'bowtie',  name: LL.t('나비넥타이'),   slot: 'neck', gems: 30 },
    { id: 'glasses', name: LL.t('동그란 안경'),  slot: 'face', gems: 30 },
    { id: 'shades',  name: LL.t('선글라스'),     slot: 'face', gems: 40 },
    { id: 'cape',    name: LL.t('작은 망토'),    slot: 'back', gems: 40 },
    { id: 'mask',    name: LL.t('마스크'),       slot: 'face', gems: 30 }
  ];
  const SLOT_NAMES = { hat: LL.t('머리'), neck: LL.t('목'), face: LL.t('얼굴'), back: LL.t('등') };
  // 마을 장식 12개: mult = 값 배율 (클수록 비쌈). 광장 자리 순서대로 놓임
  const TOWN_DECOS = [
    { id: 'bench',     name: LL.t('벤치'),         mult: 1 },
    { id: 'lamp',      name: LL.t('가로등'),       mult: 1 },
    { id: 'flowers',   name: LL.t('꽃밭'),         mult: 1 },
    { id: 'bikes',     name: LL.t('자전거 거치대'), mult: 1 },
    { id: 'busstop',   name: LL.t('버스 정류장'),  mult: 2 },
    { id: 'balloon',   name: LL.t('풍선 가판'),    mult: 2 },
    { id: 'banner',    name: LL.t('현수막'),       mult: 2 },
    { id: 'cherry',    name: LL.t('벚나무'),       mult: 2 },
    { id: 'snowman',   name: LL.t('눈사람'),       mult: 2 },
    { id: 'fountain',  name: LL.t('분수'),         mult: 3 },
    { id: 'statue',    name: LL.t('동상'),         mult: 3 },
    { id: 'clock',     name: LL.t('시계탑'),       mult: 3 }
  ];

  function E() { return LL.Economy; }
  // 이름 뒤에 "을" / "를" 붙이기 (받침이 있으면 을)
  function eul(name) {
    const c = String(name).charCodeAt(String(name).length - 1);
    const has = c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0;
    if (LL.isEn()) return name; // 영어는 조사 없음
    return name + (has ? '을' : '를');
  }
  function unlocked(s) { return !!s.hospital && s.hospital.wards >= CFG.UNLOCK_WARDS; }
  function isOpen(s) { return !!s.market; }
  function level(s, key) { return (s.market && s.market[key]) || 0; }
  function findPetDeco(id) { return PET_DECOS.find(function (d) { return d.id === id; }) || null; }
  function findTownDeco(id) { return TOWN_DECOS.find(function (d) { return d.id === id; }) || null; }
  // seenDay: 가판대 창을 마지막으로 연 장날 (days보다 작으면 위쪽에 "🏮 장날" 버튼)
  function newMarket() { return { stalls: 0, exchange: 0, banner: 0, nextDayIn: 0, days: 0, seenDay: 0, stock: { ex: 0, pet: [], town: [] } }; }

  // ---------- 효과 ----------
  function dayWeeks(s) { return CFG.DAY_WEEKS[level(s, 'banner')]; }
  function showCount(s) { return CFG.SHOW[level(s, 'stalls')]; }
  // 장날 💎 묶음 수 = 환전소 + 시청 정책 "상권 활성화"
  function exPacks(s) { return CFG.EX_PACKS[level(s, 'exchange')] + (LL.CityHall ? LL.CityHall.bonus(s, 'exPack') : 0); }
  function upgradeText(key, lv) {
    if (key === 'stalls') return LL.t('꾸미기 진열 {0}개씩', [CFG.SHOW[lv]]);
    if (key === 'exchange') return LL.t('💎 묶음 {0}개씩', [CFG.EX_PACKS[lv]]);
    return LL.t('장날 {0}주마다', [CFG.DAY_WEEKS[lv]]);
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
  function exCost(s) { return scaled(s, CFG.EX.cycles, CFG.EX.min); }
  function townDecoCost(s, id) {
    const d = findTownDeco(id);
    return scaled(s, CFG.TOWN_DECO.cycles * (d ? d.mult : 1), CFG.TOWN_DECO.min * (d ? d.mult : 1));
  }

  // ---------- 가진 꾸미기 ----------
  function ownedPetDecos(s) { return PET_DECOS.filter(function (d) { return s.petDeco && s.petDeco.owned[d.id]; }); }
  function ownedTownDecos(s) { return TOWN_DECOS.filter(function (d) { return s.townDeco && s.townDeco[d.id]; }); }
  // 마을 장식이 광장에 놓여 있는지 (가졌고, 치우지 않았음)
  function isPlaced(s, id) { return !!(s.townDeco && s.townDeco[id]) && !(s.townDecoOff && s.townDecoOff[id]); }
  function placedTownDecos(s) { return TOWN_DECOS.filter(function (d) { return isPlaced(s, d.id); }); }
  // 광장에 놓기 / 치우기 (가진 장식만)
  function toggleTownDeco(s, id) {
    const d = findTownDeco(id);
    if (!d || !s.townDeco[id]) return { ok: false, message: LL.t('아직 없는 장식이에요') };
    s.townDecoOff = s.townDecoOff || {};
    if (s.townDecoOff[id]) { delete s.townDecoOff[id]; return { ok: true, placed: true, message: LL.t('{0} 광장에 놓았어요', [eul(d.name)]) }; }
    s.townDecoOff[id] = true;
    return { ok: true, placed: false, message: LL.t('{0} 치웠어요', [eul(d.name)]) };
  }
  // 지금 이 펫이 쓰고 있는 꾸미기 (없으면 '')
  function wornBy(s, petId) { return (s.petDeco && s.petDeco.worn[petId]) || ''; }

  // ---------- 장날 ----------
  // 진열할 꾸미기 고르기: 아직 안 산 것 중에서 무작위 n개
  function pickUnowned(list, owned, n) {
    const pool = list.filter(function (d) { return !owned[d.id]; }).map(function (d) { return d.id; });
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, n);
  }
  // 장이 새로 섬: 가판대를 모두 다시 채움 (팔리지 않은 물건은 바뀜)
  function openDay(s) {
    const m = s.market;
    m.days += 1;
    m.nextDayIn = dayWeeks(s);
    m.stock = {
      ex: exPacks(s),
      pet: pickUnowned(PET_DECOS, s.petDeco.owned, showCount(s)),
      town: pickUnowned(TOWN_DECOS, s.townDeco, showCount(s))
    };
  }
  // 수익이 들어올 때 (game.js processIncome, 켜 둔 동안만). 반환: 새로 장이 섰는지
  function payCycles(s, cycles) {
    const m = s.market;
    if (!m) return false;
    m.nextDayIn -= Math.min(cycles, 1000);
    if (m.nextDayIn > 0) return false;
    openDay(s); // 밀린 주가 많아도 장은 한 번만 섬
    return true;
  }

  // ---------- 가판대에서 사기 ----------
  function buyExchange(s) {
    const m = s.market;
    if (!m) return { ok: false, message: LL.t('시장을 먼저 지어 주세요') };
    if (m.stock.ex <= 0) return { ok: false, message: LL.t('오늘 💎은 다 팔렸어요. 다음 장날에 와요') };
    const cost = exCost(s);
    if (s.money < cost) return { ok: false, message: LL.t('돈이 부족해요') };
    s.money -= cost;
    m.stock.ex -= 1;
    s.gems += CFG.EX_GEMS;
    m.bought = (m.bought || 0) + 1;
    return { ok: true, message: LL.t('💎 {0}개를 샀어요!', [CFG.EX_GEMS]), gems: CFG.EX_GEMS };
  }
  function buyPetDeco(s, id) {
    const m = s.market, d = findPetDeco(id);
    if (!m || !d || m.stock.pet.indexOf(id) < 0) return { ok: false, message: LL.t('이미 팔린 물건이에요') };
    if (s.petDeco.owned[id]) return { ok: false, message: LL.t('이미 가지고 있어요') };
    if (s.gems < d.gems) return { ok: false, message: LL.t('💎이 {0}개 부족해요', [d.gems - s.gems]) };
    s.gems -= d.gems;
    s.petDeco.owned[id] = true;
    m.stock.pet = m.stock.pet.filter(function (x) { return x !== id; });
    m.bought = (m.bought || 0) + 1;
    // 데리고 다니는 펫이 아무것도 안 쓰고 있으면 바로 씌워 줌
    if (s.pet && !wornBy(s, s.pet)) s.petDeco.worn[s.pet] = id;
    return { ok: true, message: LL.t('{0} 샀어요! 동물원 창 [꾸미기]에서 펫에게 씌울 수 있어요', [eul(d.name)]) };
  }
  function buyTownDeco(s, id) {
    const m = s.market, d = findTownDeco(id);
    if (!m || !d || m.stock.town.indexOf(id) < 0) return { ok: false, message: LL.t('이미 팔린 물건이에요') };
    if (s.townDeco[id]) return { ok: false, message: LL.t('이미 가지고 있어요') };
    const cost = townDecoCost(s, id);
    if (s.money < cost) return { ok: false, message: LL.t('돈이 부족해요') };
    s.money -= cost;
    s.townDeco[id] = true;
    m.stock.town = m.stock.town.filter(function (x) { return x !== id; });
    m.bought = (m.bought || 0) + 1;
    return { ok: true, message: LL.t('{0} 마을 광장에 놓았어요!', [eul(d.name)]) };
  }
  // 펫 꾸미기 씌우기 / 벗기기 (데리고 다니는 펫에게). 같은 꾸미기는 한 마리만 씀
  function wear(s, decoId) {
    if (!s.pet) return { ok: false, message: LL.t('먼저 동물원에서 펫을 데려가 주세요') };
    const d = findPetDeco(decoId);
    if (!d || !s.petDeco.owned[decoId]) return { ok: false, message: LL.t('아직 없는 꾸미기예요') };
    const w = s.petDeco.worn;
    if (w[s.pet] === decoId) { delete w[s.pet]; return { ok: true, message: LL.t('{0} 벗었어요', [eul(d.name)]) }; }
    Object.keys(w).forEach(function (pid) { if (w[pid] === decoId) delete w[pid]; });
    w[s.pet] = decoId;
    return { ok: true, message: LL.t('{0} 씌웠어요!', [eul(d.name)]) };
  }

  // 시장 창 빨간 점: 오늘 💎 묶음이 남아 있고 살 돈이 있을 때
  function hasDeal(s) { return !!s.market && s.market.stock.ex > 0 && s.money >= exCost(s); }
  // 시장 타일 배지: 지금 살 수 있는 가판대 물건 수
  function affordableCount(s) {
    const m = s.market;
    if (!m) return 0;
    let n = m.stock.ex > 0 && s.money >= exCost(s) ? 1 : 0;
    m.stock.pet.forEach(function (id) { if (s.gems >= findPetDeco(id).gems) n += 1; });
    m.stock.town.forEach(function (id) { if (s.money >= townDecoCost(s, id)) n += 1; });
    return n;
  }

  // 구매했다고 가정한 상태에 적용 (economy.js의 afterBuy가 씀)
  function applyBuy(copy, buyId) {
    const what = BUY_IDS[buyId];
    if (!what) return false;
    if (what === 'open') { copy.market = newMarket(); return true; }
    if (copy.market) { const m = Object.assign({}, copy.market); m[what] += 1; copy.market = m; }
    return true;
  }
  // 시장을 지을 때: 상태를 만들고 첫 장을 바로 엶
  function build(s) {
    s.market = newMarket();
    openDay(s);
  }

  LL.Market = {
    CFG: CFG, UPGRADES: UPGRADES, BUY_IDS: BUY_IDS, PET_DECOS: PET_DECOS, TOWN_DECOS: TOWN_DECOS, SLOT_NAMES: SLOT_NAMES,
    unlocked: unlocked, isOpen: isOpen, level: level, newMarket: newMarket, build: build,
    findPetDeco: findPetDeco, findTownDeco: findTownDeco,
    dayWeeks: dayWeeks, showCount: showCount, exPacks: exPacks, upgradeText: upgradeText,
    openCost: openCost, upgradeCost: upgradeCost, exCost: exCost, townDecoCost: townDecoCost,
    ownedPetDecos: ownedPetDecos, ownedTownDecos: ownedTownDecos, wornBy: wornBy,
    isPlaced: isPlaced, placedTownDecos: placedTownDecos, toggleTownDeco: toggleTownDeco,
    openDay: openDay, payCycles: payCycles,
    buyExchange: buyExchange, buyPetDeco: buyPetDeco, buyTownDeco: buyTownDeco, wear: wear,
    hasDeal: hasDeal, affordableCount: affordableCount, applyBuy: applyBuy
  };
})(window.LL);
