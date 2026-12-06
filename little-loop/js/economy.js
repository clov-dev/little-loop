/* =========================================================
   economy.js — 경제 설정과 계산
   숫자를 바꾸고 싶으면 아래 CONFIG와 FACILITIES만 고치면 됩니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  // ---------- 수정하기 쉬운 경제 수치 ----------
  const CONFIG = {
    CYCLE_SECONDS: 8,          // 기본 수익 주기 (초). 서버실이 줄여 줌
    INCOME_PER_EMPLOYEE: 10,   // 직원 1명당 주기 수익
    START_MONEY: 50,           // 시작 돈 (바로 고용을 테스트할 수 있는 값)
    START_EMPLOYEES: 1,        // 기본 직원 1명 (무료)

    // 오피스 확장: 한 층에 책상 6자리, 최대 5층
    DESKS_PER_FLOOR: 6,
    MAX_FLOORS: 5,
    FLOOR_COSTS: { 2: 2500, 3: 12000, 4: 45000, 5: 80000 },  // N층을 여는 비용
    FLOOR_BONUS_RATE: 0.25,              // 층을 하나 늘릴 때마다 수익 +25%

    // N번째 직원을 고용할 때 드는 비용 (2~6번째는 기획서 값)
    HIRE_COSTS: { 2: 20, 3: 60, 4: 140, 5: 280, 6: 500 },
    // 7번째부터는 앞 직원 비용 × 이 값 (10 단위로 반올림)
    HIRE_COST_GROWTH: 1.2,

    // 책상 업그레이드: 레벨마다 책상(직원) 1개당 주기 수익 +3
    DESK_MAX_LEVEL: 5,
    DESK_LEVEL_COSTS: { 1: 40, 2: 400, 3: 2000, 4: 8000, 5: 30000 },  // N레벨로 올리는 비용
    DESK_UPGRADE_BONUS: 3,

    FACILITY_MAX_LEVEL: 3,

    // 직원 레벨: 일한 주(수익 주기) 수가 쌓이면 오름. 레벨마다 그 직원 수익 +1
    //   Lv.2 = 3주, Lv.3 = 9주, Lv.4 = 19주, Lv.5 = 34주 (3·6·10·15주씩 더)
    STAFF_LEVEL_WEEKS: [0, 3, 9, 19, 34],
    STAFF_LEVEL_BONUS: 1,
    CRIT_MULTIPLIER: 2,        // "대박" 수익 기본 배율 (임원실이 올려 줌)

    // 회사 등급: 평판(rep)이 쌓이면 오름. 등급마다 수익 +5%
    RANKS: [
      { name: LL.t('스타트업'), rep: 0 },
      { name: LL.t('소기업'), rep: 30 },
      { name: LL.t('중소기업'), rep: 90 },
      { name: LL.t('중견기업'), rep: 200 },
      { name: LL.t('대기업'), rep: 400 }
    ],
    RANK_INCOME_BONUS: 0.05,
    // N층을 열려면 필요한 회사 등급 (RANKS의 번호)
    FLOOR_RANKS: { 2: 0, 3: 1, 4: 2, 5: 3 },

    // ---------- 새 구역: 병원 ----------
    //   병동 하나 = 의사 1명 + 간호사 5명. 최대 5병동
    HOSPITAL: {
      OPEN_COST: 1500000,      // 개업 비용 (1병동 + 첫 의사 포함). 오피스를 다 채운 뒤 기다리는 시간이 길어 300만 → 200만 → 150만
      OPEN_RANK: 4,            // 개업에 필요한 회사 등급 (4 = 대기업)
      MAX_WARDS: 5,
      NURSES_PER_WARD: 5,
      DOCTOR_INCOME: 1500,     // 의사 1명 주기 수익
      NURSE_INCOME: 300,       // 간호사 1명 주기 수익
      EQUIP_BONUS: 600,        // 진료 장비 레벨마다 의사 1명 +600
      CARE_BONUS: 120,         // 간호 교육 레벨마다 간호사 1명 +120
      MAX_LEVEL: 5,
      NURSE_FIRST: 50000,      // 첫 간호사 비용
      NURSE_GROWTH: 1.18,      // 다음 간호사는 × 1.18
      DOCTOR_COSTS: { 2: 800000, 3: 3000000, 4: 8000000, 5: 20000000 },
      WARD_COSTS: { 2: 5000000, 3: 12000000, 4: 25000000, 5: 50000000 },
      EQUIP_COSTS: { 1: 300000, 2: 1500000, 3: 5000000, 4: 15000000, 5: 40000000 },
      CARE_COSTS: { 1: 100000, 2: 600000, 3: 2500000, 4: 8000000, 5: 20000000 },
      // 병원 등급: 신뢰도(응급 환자 치료)로 오름. 등급마다 병원 수익 +10%
      RANKS: [
        { name: LL.t('동네 의원'), trust: 0 },
        { name: LL.t('의원'), trust: 20 },
        { name: LL.t('병원'), trust: 70 },
        { name: LL.t('종합병원'), trust: 200 },
        { name: LL.t('대학병원'), trust: 450 }
      ],
      RANK_BONUS: 0.1,
      // N병동을 열려면 필요한 병원 등급 (RANKS 번호)
      WARD_RANKS: { 2: 1, 3: 2, 4: 3, 5: 4 }
    },

    OFFLINE_MAX_SECONDS: 24 * 60 * 60, // 오프라인 보상 최대 24시간
    OFFLINE_RATE: 0.5,                  // 오프라인 보상 기본 비율 (휴게 라운지가 올려 줌)
    OFFLINE_MAX_RATE: 0.9,              // 오프라인 보상 상한. 켜 둔 쪽이 늘 더 낫게 100%는 못 넘김 (꺼 두면 대박·프로젝트·응급·이벤트도 없음)
    OFFLINE_POLICY_MAX: 0.95,           // 시청 정책 "녹지 조성"을 골라도 오프라인 보상은 95%까지
    AUTOSAVE_SECONDS: 5                 // 자동 저장 간격
  };

  // ---------- 층별 시설 ----------
  //   floor: 몇 층에 있는지 (그 층을 열어야 살 수 있음)
  //   slot: 0 = 왼쪽 방, 1 = 오른쪽 방
  //   type: 효과 종류 (아래 describe()에 설명)
  //   values[N]: N레벨일 때 효과 값, costs[N]: N레벨로 올리는 비용
  const FACILITIES = {
    pantry:   { floor: 1, slot: 0, name: LL.t('탕비실'), type: 'rate',
                values: { 1: 0.2, 2: 0.35, 3: 0.5 }, costs: { 1: 200, 2: 3000, 3: 20000 } },
    meeting:  { floor: 1, slot: 1, name: LL.t('회의실'), type: 'rate',
                values: { 1: 0.4, 2: 0.6, 3: 0.8 }, costs: { 1: 600, 2: 8000, 3: 40000 } },
    lounge:   { floor: 2, slot: 0, name: LL.t('휴게 라운지'), type: 'offline',
                values: { 1: 0.6, 2: 0.7, 3: 0.8 }, costs: { 1: 1500, 2: 6000, 3: 20000 } },
    server:   { floor: 2, slot: 1, name: LL.t('서버실'), type: 'cycle',
                values: { 1: 7.5, 2: 7, 3: 6 }, costs: { 1: 4000, 2: 15000, 3: 45000 } },
    training: { floor: 3, slot: 0, name: LL.t('교육실'), type: 'hireDiscount',
                values: { 1: 0.1, 2: 0.2, 3: 0.3 }, costs: { 1: 3000, 2: 8000, 3: 20000 } }, // v2.1: 6,000/20,000/50,000 → 남은 고용비(13~30번째 약 23만)의 30%를 아껴도 본전이 안 돼서 내림
    studio:   { floor: 3, slot: 1, name: LL.t('디자인 스튜디오'), type: 'critChance',
                values: { 1: 0.1, 2: 0.2, 3: 0.3 }, costs: { 1: 9000, 2: 30000, 3: 70000 } },
    gym:      { floor: 4, slot: 0, name: LL.t('헬스장'), type: 'flat',
                values: { 1: 3, 2: 6, 3: 10 }, costs: { 1: 25000, 2: 60000, 3: 120000 } },
    sales:    { floor: 4, slot: 1, name: LL.t('영업팀'), type: 'rate',
                values: { 1: 0.5, 2: 0.8, 3: 1.2 }, costs: { 1: 35000, 2: 80000, 3: 160000 } },
    garden:   { floor: 5, slot: 0, name: LL.t('옥상 정원'), type: 'mult',
                values: { 1: 1.1, 2: 1.2, 3: 1.35 }, costs: { 1: 70000, 2: 150000, 3: 300000 } },
    exec:     { floor: 5, slot: 1, name: LL.t('임원실'), type: 'critMult',
                values: { 1: 3, 2: 4, 3: 5 }, costs: { 1: 60000, 2: 130000, 3: 260000 } }
  };
  const FACILITY_IDS = Object.keys(FACILITIES);

  // 처음 시작할 때의 게임 상태
  function createInitialState() {
    const facilities = {};
    FACILITY_IDS.forEach(function (id) { facilities[id] = 0; }); // 0 = 잠김
    return {
      money: CONFIG.START_MONEY,
      employees: CONFIG.START_EMPLOYEES,
      floors: 1,             // 열린 층 수
      deskLevel: 0,          // 책상 레벨 (0 = 업그레이드 안 함)
      facilities: facilities, // 시설별 레벨
      staffRoles: ['dev'],   // 직원마다 직군 (dev 개발 / design 디자인 / sales 영업)
      staffXp: [0],          // 직원마다 일한 주 수 (→ 직원 레벨)
      reputation: 0,         // 평판 → 회사 등급
      condition: 100,        // 직원 컨디션 0~100
      days: 0,               // 지난 주 수 (수익 주기 1번 = 1주)
      monthStats: { revenue: 0, projects: 0, rep: 0 }, // 이번 결산 기간(반기) 기록
      stats: { earned: 0, hired: 0, failed: 0, crits: 0, events: 0, trains: 0, rents: 0, buys: 0, playSec: 0 }, // 통계: 총 번 돈·총 고용·프로젝트 실패·대박·고른 이벤트·기차·월세·구매 횟수·켜 둔 시간(초)
      playSecFull: true,     // 켜 둔 시간을 처음부터 쟀는지 (v2.0 전 저장은 false → 엔딩 카드에 "v2.0부터 잰 시간")
      event: null,           // 떠 있는 이벤트 카드 { id, left: 사라지기까지 남은 주 }
      nextEventIn: 12,       // 다음 이벤트 카드까지 남은 주
      lastEvent: '',         // 같은 이벤트가 연달아 나오지 않게
      achievements: {},      // 달성한 업적 { id: true }
      projects: { active: [], offers: [], nextOfferIn: 2, nextId: 1, auto: false },
      completedProjects: 0,
      pendingSettlement: null, // 아직 확인하지 않은 반기 결산
      tutorialStep: 0,       // 처음 하는 사람 안내 단계 (끝나면 tutorial.js의 DONE 값)
      tutorialVersion: 3,    // 안내 내용 판 (새 단계가 생기면 예전 사람에게 그 단계만 보여 줌)
      tips: {},              // 이미 본 한 번짜리 도움말 { id: true }
      hospital: null,        // 병원 (개업 전 null) { wards, doctors, nurses, equip, care }
      cafe: null,            // 카페거리 (개업 전 null) { roast, dessert, brunch } 메뉴 레벨
      apt: null,             // 아파트 (짓기 전 null) { floors, units, remodel, manage }
      station: null,         // 센트럴 역 (짓기 전 null) { lines, platform, tour, nextTrainIn, rushLeft }
      hall: null,            // 시청 (짓기 전 null) { window, pr, council, term, termLeft, policy, offer, petitions, happy, solved }
      tower: null,           // 본사 타워 (착공 전 null) { step: 끝낸 공사 단계 수 0~14 }
      ending: null,          // 엔딩 기록 (완공 전 null) { at, playSec, days, earned, ... } — tower.js makeRecord
      market: null,          // 전통시장 (짓기 전 null) { stalls, exchange, banner, nextDayIn, days, stock: { ex, pet: [], town: [] } }
      petDeco: { owned: {}, worn: {} }, // 펫 꾸미기 { owned: { 꾸미기id: true }, worn: { 펫id: 꾸미기id } }
      townDeco: {},          // 마을 장식 { 장식id: true }
      townDecoOff: {},       // 광장에서 치워 둔 장식 { 장식id: true }
      startedAt: Date.now(), // 처음 시작한 시각 (엔딩 기록용. v1.4 전 저장은 0)
      gems: 0,             // 보석 💎 (업적·결산으로 얻고 펫 뽑기에 씀)
      pets: {},              // 가진 펫 { id: 레벨 }
      pet: '',               // 데리고 다니는 펫 id
      zooFreeUsed: false,    // 첫 무료 뽑기를 썼는지
      zooPulls: 0,           // 뽑기 횟수
      zooPity: 0,            // S가 안 나온 연속 뽑기 수 (zoo.js PITY번이면 다음은 S 확정, v2.1)
      lastSaved: Date.now(),
      pendingOffline: null   // 아직 받지 않은 오프라인 보상 {amount, seconds, capped}
    };
  }

  // ---------- 직원 레벨 ----------
  // 일한 주 수 → 레벨 (1~5)
  function staffLevel(xp) {
    const t = CONFIG.STAFF_LEVEL_WEEKS;
    let lv = 1;
    for (let i = 1; i < t.length; i++) if (xp >= t[i]) lv = i + 1;
    return lv;
  }
  // 직원 레벨로 늘어난 주기 수익 합계 (레벨 1은 +0)
  function staffLevelBonus(s) {
    let total = 0;
    for (let i = 0; i < s.employees; i++) total += (staffLevel((s.staffXp && s.staffXp[i]) || 0) - 1) * CONFIG.STAFF_LEVEL_BONUS;
    return total;
  }

  // ---------- 시설 효과 읽기 ----------
  function level(s, id) { return (s.facilities && s.facilities[id]) || 0; }
  // 레벨이 0이면 fallback(기본값)을 돌려줌
  function effect(s, id, fallback) {
    const lv = level(s, id);
    return lv > 0 ? FACILITIES[id].values[lv] : fallback;
  }
  // 같은 종류(type)의 시설 효과를 모두 더함
  function sumType(s, type) {
    let total = 0;
    FACILITY_IDS.forEach(function (id) {
      if (FACILITIES[id].type === type) total += effect(s, id, 0);
    });
    return total;
  }
  function facilitiesOnFloor(floorNo) {
    return FACILITY_IDS.filter(function (id) { return FACILITIES[id].floor === floorNo; })
      .sort(function (a, b) { return FACILITIES[a].slot - FACILITIES[b].slot; });
  }

  // 회사 등급 번호 (0 = 스타트업)
  function getRankIndex(s) {
    let idx = 0;
    CONFIG.RANKS.forEach(function (r, i) { if ((s.reputation || 0) >= r.rep) idx = i; });
    return idx;
  }
  function getRank(s) { return CONFIG.RANKS[getRankIndex(s)]; }

  // 수익 주기 = 서버실 값 × 카페 원두 로스팅 (소수 첫째 자리까지)
  function getCycleSeconds(s) {
    const base = effect(s, 'server', CONFIG.CYCLE_SECONDS);
    const policy = 1 - hallBonus(s, 'cycle'); // 시청 정책 "출퇴근 지원"
    return Math.round(base * (LL.Cafe ? LL.Cafe.cycleFactor(s) : 1) * policy * 10) / 10;
  }
  // 오프라인 보상 비율 (상한 90%). 시청 정책 "녹지 조성"은 비율과 상한을 함께 올림
  function getOfflineRate(s) {
    const green = hallBonus(s, 'offline');
    return Math.min(Math.min(CONFIG.OFFLINE_POLICY_MAX, CONFIG.OFFLINE_MAX_RATE + green), effect(s, 'lounge', CONFIG.OFFLINE_RATE) + petBonus(s, 'offline') + (LL.Apartment ? LL.Apartment.offlineBonus(s) : 0) + green);
  }
  // 시청 정책 효과 (cityhall.js가 나중에 읽히므로 실행할 때 찾아 씀)
  function hallBonus(s, key) { return LL.CityHall ? LL.CityHall.bonus(s, key) : 0; }
  function getHireDiscount(s) { return effect(s, 'training', 0); }
  // 펫 효과 (zoo.js가 나중에 읽히므로 실행할 때 찾아 씀)
  function petBonus(s, type) { return LL.Zoo ? LL.Zoo.bonus(s, type) : 0; }
  function getCritChance(s) { return effect(s, 'studio', 0) + petBonus(s, 'crit'); }
  function getCritMultiplier(s) { return effect(s, 'exec', CONFIG.CRIT_MULTIPLIER); }

  // 지금 고용할 수 있는 최대 인원 = 층 수 × 6
  function getMaxEmployees(s) {
    return s.floors * CONFIG.DESKS_PER_FLOOR;
  }

  // 한 번의 수익 (대박 제외)
  //   기본   = 직원 수 × (10 + 책상 레벨 × 3 + 헬스장 보너스)
  //   비율   = 1 + 층 보너스 + 회사 등급 보너스 + 탕비실·회의실·영업팀 비율
  //   배율   = 옥상 정원 (없으면 1)
  //   수익   = 기본 × 비율 × 배율
  function getIncomeParts(s) {
    const perEmployee = CONFIG.INCOME_PER_EMPLOYEE + CONFIG.DESK_UPGRADE_BONUS * s.deskLevel + sumType(s, 'flat');
    const levelBonus = staffLevelBonus(s);
    const base = s.employees * perEmployee + levelBonus;
    const rate = 1 + (s.floors - 1) * CONFIG.FLOOR_BONUS_RATE + getRankIndex(s) * CONFIG.RANK_INCOME_BONUS + sumType(s, 'rate');
    const mult = effect(s, 'garden', 1);
    const office = Math.round(base * rate * mult);
    const hospital = hospitalIncome(s);
    // 펫(수익 종류)은 오피스 + 병원 합계에 곱함
    const pet = 1 + petBonus(s, 'income');
    // 본사 타워: 골조 한 층마다 +2% (tower.js가 나중에 읽히므로 실행할 때 찾아 씀)
    const tower = 1 + (LL.Tower ? LL.Tower.incomeBonus(s) : 0);
    return { perEmployee: perEmployee, levelBonus: levelBonus, base: base, rate: rate, mult: mult,
      office: office, hospital: hospital, pet: pet, tower: tower, total: Math.round((office + hospital) * pet * tower) };
  }

  // ---------- 병원 ----------
  const H = CONFIG.HOSPITAL;
  // 병원 한 번의 수익 = 의사 × (1500 + 장비 × 600) + 간호사 × (300 + 교육 × 120)
  function doctorIncome(s) { return H.DOCTOR_INCOME + H.EQUIP_BONUS * ((s.hospital && s.hospital.equip) || 0); }
  function nurseIncome(s) { return H.NURSE_INCOME + H.CARE_BONUS * ((s.hospital && s.hospital.care) || 0); }
  function hospitalIncome(s) {
    const h = s.hospital;
    if (!h) return 0;
    const base = h.doctors * doctorIncome(s) + h.nurses * nurseIncome(s);
    return Math.round(base * (1 + getHospitalRankIndex(s) * H.RANK_BONUS));
  }
  // 병원 등급 번호 (0 = 동네 의원)
  function getHospitalRankIndex(s) {
    const t = (s.hospital && s.hospital.trust) || 0;
    let idx = 0;
    H.RANKS.forEach(function (r, i) { if (t >= r.trust) idx = i; });
    return idx;
  }
  // N번째 간호사 비용
  function nurseCostFor(n) { return Math.round(H.NURSE_FIRST * Math.pow(H.NURSE_GROWTH, n - 1) / 1000) * 1000; }
  // 병원 안 사람 수 (화면·층 계산용): 병동 w에 의사가 있는지, 간호사가 몇 명인지
  function wardDoctor(s, w) { return !!s.hospital && s.hospital.doctors > w; }
  function wardNurses(s, w) {
    if (!s.hospital) return 0;
    return Math.max(0, Math.min(H.NURSES_PER_WARD, s.hospital.nurses - w * H.NURSES_PER_WARD));
  }
  function getIncomePerCycle(s) { return getIncomeParts(s).total; }

  // 1초에 평균 얼마를 버는지 (대박 확률과 수익 주기까지 반영) — 추천 순위 계산용
  function getExpectedPerSecond(s) {
    const crit = 1 + getCritChance(s) * (getCritMultiplier(s) - 1);
    // 아파트 월세도 초당으로 나눠 더함 (4주마다 받지만 추천 비교용)
    // 역 러시아워는 켜 둔 동안 평균 수익을 올려 줌 (avgBoost)
    const rush = 1 + (LL.Station ? LL.Station.avgBoost(s) : 0);
    return getIncomePerCycle(s) * crit * rush / getCycleSeconds(s) + (LL.Apartment ? LL.Apartment.rentPerSecond(s) : 0);
  }

  // 항목 하나를 샀다고 가정한 상태 (원래 상태는 건드리지 않음)
  function afterBuy(s, id) {
    const copy = Object.assign({}, s, { facilities: Object.assign({}, s.facilities), staffRoles: s.staffRoles.slice(), staffXp: (s.staffXp || []).slice(),
      hospital: s.hospital ? Object.assign({}, s.hospital) : null });
    const h = copy.hospital;
    if (LL.Cafe && LL.Cafe.applyBuy(copy, id)) return copy;
    if (LL.Apartment && LL.Apartment.applyBuy(copy, id)) return copy;
    if (LL.Station && LL.Station.applyBuy(copy, id)) return copy;
    if (LL.Market && LL.Market.applyBuy(copy, id)) return copy;
    if (LL.CityHall && LL.CityHall.applyBuy(copy, id)) return copy;
    if (LL.Tower && LL.Tower.applyBuy(copy, id)) return copy;
    if (id === 'hospOpen') copy.hospital = { wards: 1, doctors: 1, nurses: 0, equip: 0, care: 0, team: 0, trust: 0, queue: [] };
    else if (h && HOSPITAL_KEYS[id]) h[HOSPITAL_KEYS[id]] += 1;
    else if (id === 'hire') copy.employees += 1;
    else if (id === 'expand') copy.floors += 1;
    else if (id === 'desk') copy.deskLevel += 1;
    else if (FACILITIES[id]) copy.facilities[id] = level(s, id) + 1;
    return copy;
  }
  // 병원 구매 id → 늘어나는 값
  const HOSPITAL_KEYS = { nurse: 'nurses', doctor: 'doctors', ward: 'wards', equip: 'equip', care: 'care' };
  // 사면 한 번의 수익이 얼마나 늘어나는지 (버튼 표시용)
  function previewGain(s, id) {
    return getIncomePerCycle(afterBuy(s, id)) - getIncomePerCycle(s);
  }
  // 사면 1초당 평균 수익이 얼마나 늘어나는지 (추천 순위용)
  function valueGain(s, id) {
    return getExpectedPerSecond(afterBuy(s, id)) - getExpectedPerSecond(s);
  }

  // ---------- 비용 ----------
  // N번째 직원 고용 비용 (교육실 할인 전)
  function hireCostFor(n) {
    if (CONFIG.HIRE_COSTS[n]) return CONFIG.HIRE_COSTS[n];
    let cost = CONFIG.HIRE_COSTS[6];
    for (let k = 7; k <= n; k++) cost = Math.round(cost * CONFIG.HIRE_COST_GROWTH / 10) * 10;
    return cost;
  }
  // 다음 직원 고용 비용 (지금 층이 꽉 찼으면 null). 교육실 할인 적용
  function getHireCost(s) {
    if (s.employees >= getMaxEmployees(s)) return null;
    const raw = hireCostFor(s.employees + 1);
    const d = getHireDiscount(s);
    return d > 0 ? Math.max(10, Math.round(raw * (1 - d) / 10) * 10) : raw;
  }
  function getDeskCost(s) {
    if (s.deskLevel >= CONFIG.DESK_MAX_LEVEL) return null;
    return CONFIG.DESK_LEVEL_COSTS[s.deskLevel + 1];
  }
  function getExpandCost(s) {
    if (s.floors >= CONFIG.MAX_FLOORS) return null;
    return CONFIG.FLOOR_COSTS[s.floors + 1];
  }
  function getFacilityCost(s, id) {
    const lv = level(s, id);
    if (lv >= CONFIG.FACILITY_MAX_LEVEL) return null;
    return FACILITIES[id].costs[lv + 1];
  }

  // ---------- 오프라인 보상 ----------
  // 음수·이상한 값은 0, 24시간 초과는 24시간으로 자름
  function calcOffline(s, elapsedMs) {
    let ms = Number(elapsedMs);
    if (!Number.isFinite(ms) || ms <= 0) return { seconds: 0, cycles: 0, reward: 0, capped: false };
    const maxMs = CONFIG.OFFLINE_MAX_SECONDS * 1000;
    const capped = ms > maxMs;
    ms = Math.min(ms, maxMs);
    const cycles = Math.floor(ms / (getCycleSeconds(s) * 1000));
    return {
      seconds: Math.floor(ms / 1000),
      cycles: cycles,
      reward: offlineFor(s, cycles),
      capped: capped
    };
  }
  // 꺼 둔 동안 번 돈: (한 번의 수익 × 주기 수 + 그동안의 아파트 월세) × 오프라인 비율
  function offlineFor(s, cycles) {
    const rentPart = LL.Apartment ? LL.Apartment.rent(s) * Math.floor(cycles / LL.Apartment.CFG.WEEKS_PER_RENT) : 0;
    return Math.floor((cycles * getIncomePerCycle(s) + rentPart) * getOfflineRate(s));
  }
  // 24시간 동안 받을 수 있는 최대 보상 (보상 중복 누적 방지용 상한)
  function getMaxOfflineReward(s) {
    return offlineFor(s, Math.floor(CONFIG.OFFLINE_MAX_SECONDS / getCycleSeconds(s)));
  }

  // ---------- 화면 표시용 문구 ----------
  const pct = function (v) { return Math.round(v * 100) + '%'; };
  // 시설 효과 값을 사람이 읽는 문장으로
  function describe(type, v) {
    switch (type) {
      case 'rate': return LL.t('수익 +{0}', [pct(v)]);
      case 'offline': return LL.t('오프라인 보상 {0}', [pct(v)]);
      case 'cycle': return LL.t('수익 주기 {0}초', [v]);
      case 'hireDiscount': return LL.t('고용비 -{0}', [pct(v)]);
      case 'critChance': return LL.t('대박 확률 {0}', [pct(v)]);
      case 'flat': return LL.t('직원당 +{0} / 주기', [v]);
      case 'mult': return LL.t('최종 수익 ×{0}', [v]);
      case 'critMult': return LL.t('대박 배율 ×{0}', [v]);
    }
    return '';
  }
  // 효과가 없을 때(Lv.0)의 기본 상태
  function describeBase(type) {
    switch (type) {
      case 'offline': return LL.t('오프라인 보상 {0}', [pct(CONFIG.OFFLINE_RATE)]);
      case 'cycle': return LL.t('수익 주기 {0}초', [CONFIG.CYCLE_SECONDS]);
      case 'critMult': return LL.t('대박 배율 ×{0}', [CONFIG.CRIT_MULTIPLIER]);
      case 'critChance': return LL.t('대박 확률 0%');
    }
    return LL.t('효과 없음');
  }

  // 상태 판정: done(더 살 수 없음) / locked(층이 안 열림) / ok(구매 가능) / need(돈 부족)
  function withStatus(s, it) {
    if (it.done) it.status = 'done';
    else if (it.locked) it.status = 'locked';
    else if (s.money >= it.cost) it.status = 'ok';
    else it.status = 'need';
    it.need = Math.max(0, it.cost - Math.floor(s.money));
    return it;
  }

  // 큰 노란 버튼: 자리가 있으면 "직원 고용", 꽉 찼으면 "사무실 확장"
  function getMainItem(s) {
    const hireCost = getHireCost(s);
    if (hireCost !== null) {
      const d = getHireDiscount(s);
      return withStatus(s, {
        id: 'hire', icon: 'hire',
        name: LL.t('직원 고용'),
        cost: hireCost,
        effect: LL.t('수익 +{0}{1}', [previewGain(s, 'hire'), d > 0 ? LL.t(' · 할인 {0}', [pct(d)]) : '']),
        done: false
      });
    }
    const expandCost = getExpandCost(s);
    if (expandCost !== null) {
      const needRank = CONFIG.FLOOR_RANKS[s.floors + 1] || 0;
      return withStatus(s, {
        id: 'expand', icon: 'expand',
        name: LL.t('{0}층 확장', [s.floors + 1]),
        cost: expandCost,
        effect: LL.t('책상 {0}개 · 수익 +{1}', [CONFIG.DESKS_PER_FLOOR, pct(CONFIG.FLOOR_BONUS_RATE)]),
        // 회사 등급이 모자라면 잠김 (프로젝트로 평판을 쌓아야 함)
        locked: getRankIndex(s) < needRank,
        needRank: needRank,
        lockText: LL.t('{0} 필요', [CONFIG.RANKS[needRank].name]),
        done: false
      });
    }
    // 오피스가 다 찼으면: 병원 개업 → 병원 다음 구매
    return getHospitalMainItem(s);
  }

  // 병원 큰 버튼: 개업 → (간호사 채우기 → 병동 열기 → 의사 고용) 반복
  function getHospitalMainItem(s) {
    const h = s.hospital;
    if (!h) {
      return withStatus(s, {
        id: 'hospOpen', icon: 'hospital', name: LL.t('병원 개업'),
        cost: H.OPEN_COST,
        effect: LL.t('새 구역! 의사 1명 · 수익 +{0}', [H.DOCTOR_INCOME]),
        locked: getRankIndex(s) < H.OPEN_RANK,
        needRank: H.OPEN_RANK,
        lockText: LL.t('{0} 필요', [CONFIG.RANKS[H.OPEN_RANK].name]),
        done: false
      });
    }
    if (h.nurses < h.doctors * H.NURSES_PER_WARD) {
      return withStatus(s, {
        id: 'nurse', icon: 'nurse', name: LL.t('간호사 고용'),
        cost: nurseCostFor(h.nurses + 1),
        effect: LL.t('수익 +{0}', [previewGain(s, 'nurse')]), done: false
      });
    }
    if (h.doctors < h.wards) {
      return withStatus(s, {
        id: 'doctor', icon: 'doctor', name: LL.t('의사 고용'),
        cost: H.DOCTOR_COSTS[h.doctors + 1],
        effect: LL.t('수익 +{0} · 간호사 5자리', [previewGain(s, 'doctor')]), done: false
      });
    }
    if (h.wards < H.MAX_WARDS) {
      // 병원 등급이 모자라면 잠김 (응급 환자를 치료해 신뢰도를 쌓아야 함)
      const needRank = H.WARD_RANKS[h.wards + 1] || 0;
      return withStatus(s, {
        id: 'ward', icon: 'hospital', name: LL.t('{0}병동 열기', [h.wards + 1]),
        cost: H.WARD_COSTS[h.wards + 1],
        effect: LL.t('의사 1 · 간호사 5 자리'),
        locked: getHospitalRankIndex(s) < needRank,
        lockText: LL.t('{0} 필요', [H.RANKS[needRank].name]),
        lockHint: LL.t('응급 환자를 치료해 신뢰도를 쌓으세요'),
        progressText: LL.t(' · 신뢰도 {0}/{1}', [Math.floor(h.trust || 0), H.RANKS[needRank].trust]),
        done: false
      });
    }
    return withStatus(s, {
      id: 'nurse', icon: 'nurse', name: LL.t('간호사 고용'), cost: 0,
      effect: LL.t('병원이 꽉 찼어요'), done: true, doneText: LL.t('최대')
    });
  }

  // 병원 업그레이드 카드 3개 (병원을 열어야 보임): 진료 장비 · 간호 교육 · 응급팀
  function getHospitalUpgrades(s) {
    const h = s.hospital;
    if (!h) return [];
    return getHospitalBasicUpgrades(s).concat([getTeamUpgrade(s)]);
  }
  // 응급팀: 가벼운 응급 환자를 오자마자 자동 치료 (보상 70%)
  function getTeamUpgrade(s) {
    const Hs = LL.Hospital, lv = s.hospital.team || 0, cost = Hs.teamCost(s);
    return withStatus(s, {
      id: 'team', icon: 'hospital', group: 'hospital',
      title: LL.t('응급팀'), level: lv, maxLevel: Hs.TEAM_MAX,
      name: LL.t('응급팀 Lv.{0}', [cost === null ? lv : lv + 1]),
      cost: cost || 0,
      now: Hs.teamText(lv),
      next: cost === null ? null : Hs.teamText(lv + 1),
      effect: cost === null ? LL.t('{0} · 신뢰도·돈 70%', [Hs.teamText(lv)]) : LL.t('{0} · 신뢰도·돈 70%', [Hs.teamText(lv + 1)]),
      done: cost === null, doneText: LL.t('최대')
    });
  }
  function getHospitalBasicUpgrades(s) {
    const h = s.hospital;
    return [
      ['equip', LL.t('진료 장비'), H.EQUIP_COSTS, LL.t('의사당 +'), H.EQUIP_BONUS],
      ['care', LL.t('간호 교육'), H.CARE_COSTS, LL.t('간호사당 +'), H.CARE_BONUS]
    ].map(function (d) {
      const lv = h[d[0]];
      const cost = lv >= H.MAX_LEVEL ? null : d[2][lv + 1];
      return withStatus(s, {
        id: d[0], icon: d[0], group: 'hospital',
        title: d[1], level: lv, maxLevel: H.MAX_LEVEL,
        name: d[1] + ' Lv.' + (cost === null ? lv : lv + 1),
        cost: cost || 0,
        now: lv > 0 ? d[3] + d[4] * lv : LL.t('효과 없음'),
        next: cost === null ? null : d[3] + d[4] * (lv + 1),
        effect: cost === null ? d[3] + d[4] * lv : LL.t('수익 +{0}', [previewGain(s, d[0])]),
        done: cost === null, doneText: LL.t('최대')
      });
    });
  }

  // 책상 업그레이드 카드
  function getDeskItem(s) {
    const cost = getDeskCost(s);
    const lv = s.deskLevel;
    return withStatus(s, {
      id: 'desk', icon: 'desk', group: 'common',
      title: LL.t('책상 업그레이드'), level: lv, maxLevel: CONFIG.DESK_MAX_LEVEL,
      name: cost === null ? LL.t('책상 Lv.{0}', [lv]) : LL.t('책상 Lv.{0}', [lv + 1]),
      cost: cost || 0,
      now: lv > 0 ? LL.t('책상당 +{0}', [CONFIG.DESK_UPGRADE_BONUS * lv]) : LL.t('효과 없음'),
      next: cost === null ? null : LL.t('책상당 +{0}', [CONFIG.DESK_UPGRADE_BONUS * (lv + 1)]),
      effect: cost === null ? LL.t('책상당 +{0}', [CONFIG.DESK_UPGRADE_BONUS * lv]) : LL.t('수익 +{0}', [previewGain(s, 'desk')]),
      done: cost === null, doneText: LL.t('최대')
    });
  }

  // 시설 카드: 잠김 → "해금", 해금 후 → "Lv.2", "Lv.3"
  function getFacilityItem(s, id) {
    const f = FACILITIES[id];
    const lv = level(s, id);
    const cost = getFacilityCost(s, id);
    const gain = cost === null ? 0 : previewGain(s, id);
    const nextText = cost === null ? null : describe(f.type, f.values[lv + 1]);
    return withStatus(s, {
      id: id, icon: id, group: f.floor,
      title: f.name, level: lv, maxLevel: CONFIG.FACILITY_MAX_LEVEL,
      name: cost === null ? f.name + ' Lv.' + lv : (lv === 0 ? LL.t('{0} 해금', [f.name]) : f.name + ' Lv.' + (lv + 1)),
      cost: cost || 0,
      now: lv > 0 ? describe(f.type, f.values[lv]) : describeBase(f.type),
      next: nextText,
      effect: cost === null ? describe(f.type, f.values[lv]) : nextText + (gain > 0 ? ' (+' + gain + ')' : ''),
      locked: s.floors < f.floor,
      lockText: LL.t('{0}층을 열면 살 수 있어요', [f.floor]),
      done: cost === null, doneText: LL.t('최대')
    });
  }

  // 카페 카드: 개업 전에는 "카페거리 개업" + 잠긴 메뉴 3개, 개업 후에는 메뉴 3개
  function getCafeUpgrades(s) {
    const Cf = LL.Cafe;
    if (!Cf || !Cf.unlocked(s)) return [];
    const list = [];
    if (!s.cafe) {
      list.push(withStatus(s, {
        id: 'cafeOpen', icon: 'cafe', group: 'cafe',
        title: LL.t('카페거리 개업'), level: 0, maxLevel: 1,
        name: LL.t('카페거리 개업'), cost: Cf.openCost(s),
        now: LL.t('새 구역! 메뉴 3가지를 키울 수 있어요'), next: null,
        effect: LL.t('새 구역 · 메뉴 3가지'), done: false
      }));
    }
    Cf.MENUS.forEach(function (m) {
      const lv = Cf.level(s, m.id);
      const cost = Cf.menuCost(s, m.id);
      const buyId = 'cafe' + m.id.charAt(0).toUpperCase() + m.id.slice(1);
      const needHospital = m.id === 'brunch' && !s.hospital;
      const gain = s.cafe && cost !== null && m.id === 'roast' ? previewGain(s, buyId) : 0;
      list.push(withStatus(s, {
        id: buyId, icon: m.icon, group: 'cafe',
        title: m.name, level: lv, maxLevel: Cf.CFG.MAX_LEVEL,
        name: m.name + ' Lv.' + (cost === null ? lv : lv + 1),
        cost: cost || 0,
        now: Cf.effectText(m.id, lv),
        next: cost === null ? null : Cf.effectText(m.id, lv + 1),
        effect: cost === null ? Cf.effectText(m.id, lv) : Cf.effectText(m.id, lv + 1) + (gain > 0 ? ' (+' + gain + ')' : ''),
        locked: !s.cafe || needHospital,
        lockText: !s.cafe ? LL.t('카페를 먼저 열어 주세요') : LL.t('병원을 열면 살 수 있어요'),
        lockShort: !s.cafe ? LL.t('개업 필요') : LL.t('병원 필요'),
        done: cost === null, doneText: LL.t('최대')
      }));
    });
    return list;
  }

  // ---------- 아파트 ----------
  // 큰 버튼: 아파트 짓기 → 입주자 모집(세대 채우기) → 층 올리기 → … → 만실
  function getAptMainItem(s) {
    const A = LL.Apartment;
    if (!A) return null;
    const a = s.apt;
    if (!a) {
      return withStatus(s, {
        id: 'aptOpen', icon: 'apt', name: LL.t('아파트 짓기'), cost: A.openCost(s),
        effect: LL.t('새 구역! 1층 4세대 · 월세는 4주마다'),
        locked: !A.unlocked(s), lockText: LL.t('병원 {0}병동 필요', [A.CFG.UNLOCK_WARDS]),
        lockHint: LL.t('병원을 {0}병동까지 키우면 지을 수 있어요', [A.CFG.UNLOCK_WARDS]), done: false
      });
    }
    if (a.units < A.maxUnits(s)) {
      const perUnit = Math.round(E_rentPerUnit(s));
      return withStatus(s, {
        id: 'aptUnit', icon: 'apt', name: LL.t('입주자 모집'), cost: A.unitCost(s),
        effect: LL.t('{0}번째 세대 · 월세 +{1}', [a.units + 1, perUnit]), done: false
      });
    }
    const fc = A.floorCost(s);
    if (fc !== null) {
      return withStatus(s, {
        id: 'aptFloor', icon: 'apt', name: LL.t('{0}층 올리기', [a.floors + 1]), cost: fc,
        effect: LL.t('{0}세대 더', [A.CFG.UNITS_PER_FLOOR]), done: false
      });
    }
    return withStatus(s, { id: 'aptDone', icon: 'apt', name: LL.t('아파트 만실'), cost: 0, effect: LL.t('모든 세대가 찼어요'), done: true, doneText: LL.t('만실') });
  }
  // 한 세대가 한 달에 내는 월세 (버튼 표시용)
  function E_rentPerUnit(s) {
    const A = LL.Apartment;
    return getIncomePerCycle(s) * A.CFG.RENT_RATE * A.remodelFactor(s);
  }
  // 아파트 업그레이드 카드 2개: 리모델링(월세) · 관리사무소(오프라인 보상)
  function getAptUpgrades(s) {
    const A = LL.Apartment;
    if (!A || !A.unlocked(s)) return [];
    return [['remodel', LL.t('리모델링'), 'aptRemodel'], ['manage', LL.t('관리사무소'), 'aptManage']].map(function (d) {
      const lv = (s.apt && s.apt[d[0]]) || 0;
      const cost = A.upgradeCost(s, d[0]);
      return withStatus(s, {
        id: d[2], icon: d[0] === 'remodel' ? 'apt' : 'gear', group: 'apt',
        title: d[1], level: lv, maxLevel: A.CFG.MAX_LEVEL,
        name: d[1] + ' Lv.' + (cost === null ? lv : lv + 1),
        cost: cost || 0,
        now: A.upgradeText(d[0], lv),
        next: cost === null ? null : A.upgradeText(d[0], lv + 1),
        effect: cost === null ? A.upgradeText(d[0], lv) : A.upgradeText(d[0], lv + 1),
        locked: !s.apt, lockText: LL.t('아파트를 먼저 지어 주세요'), lockShort: LL.t('짓기 필요'),
        done: cost === null, doneText: LL.t('최대')
      });
    });
  }

  // ---------- 센트럴 역 ----------
  // 업그레이드 카드 3개: 노선 확장(기차 간격) · 플랫폼 증설(러시아워 길이) · 관광 안내소(💎 확률)
  function getStationUpgrades(s) {
    const St = LL.Station;
    if (!St || !St.unlocked(s)) return [];
    return St.UPGRADES.map(function (u) {
      const lv = St.level(s, u.key);
      const cost = St.upgradeCost(s, u.key);
      return withStatus(s, {
        id: u.id, icon: u.icon, group: 'station',
        title: u.name, level: lv, maxLevel: St.CFG.MAX_LEVEL,
        name: u.name + ' Lv.' + (cost === null ? lv : lv + 1),
        cost: cost || 0,
        now: St.upgradeText(u.key, lv),
        next: cost === null ? null : St.upgradeText(u.key, lv + 1),
        effect: St.upgradeText(u.key, cost === null ? lv : lv + 1),
        locked: !s.station, lockText: LL.t('역을 먼저 지어 주세요'), lockShort: LL.t('짓기 필요'),
        done: cost === null, doneText: LL.t('최대')
      });
    });
  }
  // 큰 버튼: 역 짓기 → (지은 뒤) 아직 살 수 있는 업그레이드 중 가장 싼 것 → 역 완성
  function getStationMainItem(s) {
    const St = LL.Station;
    if (!s.station) {
      return withStatus(s, {
        id: 'stOpen', icon: 'station', name: LL.t('센트럴 역 짓기'), cost: St.openCost(s),
        effect: LL.t('새 구역! {0}주마다 러시아워 수익 ×{1}', [St.CFG.TRAIN_EVERY, St.CFG.RUSH_MULT]),
        locked: !St.unlocked(s), lockText: LL.t('병원 {0}병동 필요', [St.CFG.UNLOCK_WARDS]),
        lockHint: LL.t('병원을 {0}병동까지 키우면 지을 수 있어요', [St.CFG.UNLOCK_WARDS]), done: false
      });
    }
    const open = getStationUpgrades(s).filter(function (it) { return !it.done; });
    if (open.length) return open.reduce(function (a, b) { return b.cost < a.cost ? b : a; });
    return withStatus(s, { id: 'stDone', icon: 'station', name: LL.t('역 완성'), cost: 0, effect: LL.t('모든 업그레이드를 마쳤어요'), done: true, doneText: LL.t('완성') });
  }

  // ---------- 전통시장 ----------
  // 업그레이드 카드 3개: 가판대 확장(진열 수) · 환전소(💎 묶음 수) · 홍보 현수막(장날 간격)
  //   가판대 물건(💎 묶음·꾸미기)은 업그레이드가 아니라 시장 창에서 삼
  function getMarketUpgrades(s) {
    const M = LL.Market;
    if (!M || !M.unlocked(s)) return [];
    return M.UPGRADES.map(function (u) {
      const lv = M.level(s, u.key);
      const cost = M.upgradeCost(s, u.key);
      return withStatus(s, {
        id: u.id, icon: u.icon, group: 'market',
        title: u.name, level: lv, maxLevel: M.CFG.MAX_LEVEL,
        name: u.name + ' Lv.' + (cost === null ? lv : lv + 1),
        cost: cost || 0,
        now: M.upgradeText(u.key, lv),
        next: cost === null ? null : M.upgradeText(u.key, lv + 1),
        effect: M.upgradeText(u.key, cost === null ? lv : lv + 1),
        locked: !s.market, lockText: LL.t('시장을 먼저 지어 주세요'), lockShort: LL.t('짓기 필요'),
        done: cost === null, doneText: LL.t('최대')
      });
    });
  }
  // 큰 버튼: 시장 짓기 → (지은 뒤) 아직 살 수 있는 업그레이드 중 가장 싼 것 → 시장 완성
  function getMarketMainItem(s) {
    const M = LL.Market;
    if (!s.market) {
      return withStatus(s, {
        id: 'mkOpen', icon: 'market', name: LL.t('전통시장 짓기'), cost: M.openCost(s),
        effect: LL.t('새 구역! 장날마다 💎 · 꾸미기'),
        locked: !M.unlocked(s), lockText: LL.t('병원 {0}병동 필요', [M.CFG.UNLOCK_WARDS]),
        lockHint: LL.t('병원을 {0}병동까지 키우면 지을 수 있어요', [M.CFG.UNLOCK_WARDS]), done: false
      });
    }
    const open = getMarketUpgrades(s).filter(function (it) { return !it.done; });
    if (open.length) return open.reduce(function (a, b) { return b.cost < a.cost ? b : a; });
    return withStatus(s, { id: 'mkDone', icon: 'market', name: LL.t('시장 완성'), cost: 0, effect: LL.t('모든 업그레이드를 마쳤어요'), done: true, doneText: LL.t('완성') });
  }

  // ---------- 시청 ----------
  // 업그레이드 카드 3개: 민원 창구(게시판 장수) · 홍보과(정책 효과) · 시의회(정책 카드 수)
  //   정책 고르기와 민원 해결은 업그레이드가 아니라 시청 창에서 함
  function getHallUpgrades(s) {
    const Hl = LL.CityHall;
    if (!Hl || !Hl.unlocked(s)) return [];
    return Hl.UPGRADES.map(function (u) {
      const lv = Hl.level(s, u.key);
      const cost = Hl.upgradeCost(s, u.key);
      return withStatus(s, {
        id: u.id, icon: u.icon, group: 'hall',
        title: u.name, level: lv, maxLevel: Hl.CFG.MAX[u.key],
        name: u.name + ' Lv.' + (cost === null ? lv : lv + 1),
        cost: cost || 0,
        now: Hl.upgradeText(u.key, lv),
        next: cost === null ? null : Hl.upgradeText(u.key, lv + 1),
        effect: Hl.upgradeText(u.key, cost === null ? lv : lv + 1),
        locked: !s.hall, lockText: LL.t('시청을 먼저 지어 주세요'), lockShort: LL.t('짓기 필요'),
        done: cost === null, doneText: LL.t('최대')
      });
    });
  }
  // 큰 버튼: 시청 짓기 → (지은 뒤) 아직 살 수 있는 업그레이드 중 가장 싼 것 → 시청 완성
  function getHallMainItem(s) {
    const Hl = LL.CityHall;
    if (!s.hall) {
      return withStatus(s, {
        id: 'hlOpen', icon: 'hall', name: LL.t('시청 짓기'), cost: Hl.openCost(s),
        effect: LL.t('새 구역! 임기마다 정책 · 주민 민원'),
        locked: !Hl.unlocked(s), lockText: LL.t('시장 가판대 확장 Lv.{0} 필요', [Hl.CFG.UNLOCK_STALLS]),
        lockHint: LL.t('시장 업그레이드 "가판대 확장"을 Lv.{0}까지 올리면 지을 수 있어요', [Hl.CFG.UNLOCK_STALLS]), done: false
      });
    }
    const open = getHallUpgrades(s).filter(function (it) { return !it.done; });
    if (open.length) return open.reduce(function (a, b) { return b.cost < a.cost ? b : a; });
    return withStatus(s, { id: 'hlDone', icon: 'hall', name: LL.t('시청 완성'), cost: 0, effect: LL.t('모든 업그레이드를 마쳤어요'), done: true, doneText: LL.t('완성') });
  }

  // ---------- 본사 타워 ----------
  //   공사 단계를 차례로 하나씩 삼 (터파기 → 기초 → 골조 10층 → 외벽 → 완공)
  //   업그레이드 창에는 "다음 단계" 카드 하나만 보임 (착공한 뒤부터)
  function towerStepItem(s) {
    const T = LL.Tower;
    const st = T.nextStep(s);
    if (!st) return null;
    const n = T.stepDone(s);
    const bonusNow = Math.round(T.incomeBonus(s) * 100);
    return withStatus(s, {
      id: n === 0 ? 'twOpen' : 'twStep', icon: 'tower', group: 'tower',
      title: LL.t('본사 타워'), level: n, maxLevel: T.TOTAL,
      name: (n === 0 ? LL.t('본사 타워 착공: ') : '') + st.name + (st.kind === 'top' ? ' 🎆' : ''),
      cost: T.stepCost(s, st),
      now: n === 0 ? LL.t('착공 전') : LL.t('공사 {0}/{1}{2}', [n, T.TOTAL, bonusNow ? LL.t(' · 수익 +{0}%', [bonusNow]) : '']),
      next: st.text,
      effect: st.kind === 'frame' ? LL.t('모든 수익 +{0}% (한 층 +2%)', [bonusNow + 2]) : st.text,
      locked: !T.unlocked(s), lockText: LL.t('주민 만족도 {0}% 필요', [T.CFG.UNLOCK_HAPPY]), lockShort: LL.t('만족도 100%'),
      lockHint: LL.t('시청 민원을 해결해 주민 만족도를 {0}%로 만들면 착공할 수 있어요', [T.CFG.UNLOCK_HAPPY]),
      done: false
    });
  }
  function getTowerUpgrades(s) {
    const T = LL.Tower;
    if (!T || !s.tower || T.complete(s)) return [];
    return [towerStepItem(s)];
  }
  // 큰 버튼: 착공 → 다음 공사 단계 → (완공 뒤) 본사 타워 완공
  function getTowerMainItem(s) {
    const T = LL.Tower;
    if (!T.complete(s)) return towerStepItem(s);
    return withStatus(s, { id: 'twDone', icon: 'tower', name: LL.t('본사 타워 완공'), cost: 0, effect: LL.t('모든 수익 +{0}% · 엔딩을 봤어요', [Math.round(T.incomeBonus(s) * 100)]), done: true, doneText: LL.t('완공') });
  }

  // 업그레이드 창의 모든 카드 (책상 + 시설 10개 + 병원 + 카페 + 아파트 + 역 + 시장 + 시청 + 타워)
  function getUpgrades(s) {
    return [getDeskItem(s)].concat(FACILITY_IDS.map(function (id) { return getFacilityItem(s, id); }), getHospitalUpgrades(s), getCafeUpgrades(s), getAptUpgrades(s), getStationUpgrades(s), getMarketUpgrades(s), getHallUpgrades(s), getTowerUpgrades(s));
  }

  // 지금 살 수 있는 업그레이드 수 (업그레이드 버튼 배지용)
  function countAffordable(s) {
    return getUpgrades(s).filter(function (it) { return it.status === 'ok'; }).length;
  }

  // 추천 항목: 아직 살 수 있는 것 중 "비용 ÷ 늘어나는 초당 수익"이 가장 작은 것
  //   opts.excludeMain: 큰 버튼(고용·확장)은 빼고 고르기
  //   반환: { item, need(남은 돈), seconds(지금 수익으로 모으는 데 걸리는 시간) } 또는 null
  function getNextGoal(s, opts) {
    const candidates = getUpgrades(s).filter(function (it) { return it.status === 'ok' || it.status === 'need'; });
    if (!(opts && opts.excludeMain)) {
      const main = getMainItem(s);
      if (!main.done && main.status !== 'locked') candidates.push(main);
    }
    let best = null;
    candidates.forEach(function (it) {
      let gain = valueGain(s, it.id);
      // 확장은 자리를 늘리는 의미가 커서 수익 증가가 작아도 후보로 둠
      if (it.id === 'expand' || it.id === 'ward') gain = Math.max(gain, getExpectedPerSecond(s) * 0.25);
      if (gain <= 0) return; // 할인·오프라인처럼 바로 수익이 늘지 않는 것은 추천하지 않음
      const score = it.cost / gain;
      if (!best || score < best.score) best = { item: it, score: score };
    });
    if (!best) return null;
    const need = Math.max(0, best.item.cost - Math.floor(s.money));
    const perSec = getExpectedPerSecond(s);
    return { item: best.item, need: need, seconds: perSec > 0 ? Math.ceil(need / perSec) : 0 };
  }

  // ---------- 구역별 버튼판 · 업그레이드 창 ----------
  //   아래 버튼판과 업그레이드 창은 "지금 보고 있는 구역" 것만 보여 줌
  //   구역: office(오피스) · cafe(카페) · hospital(병원) · apt(아파트) · station(역) · market(시장) · hall(시청). 마을·동물원에서는 오피스 기준
  const SHOP_ZONES = ['office', 'cafe', 'hospital', 'apt', 'station', 'market', 'hall', 'tower'];
  function shopZone(zone) { return SHOP_ZONES.indexOf(zone) >= 0 ? zone : 'office'; }
  // 업그레이드 카드가 어느 구역 것인지
  function itemZone(it) { return SHOP_ZONES.indexOf(it.group) > 0 ? it.group : 'office'; }
  function getZoneUpgrades(s, zone) {
    const z = shopZone(zone);
    return getUpgrades(s).filter(function (it) { return itemZone(it) === z; });
  }
  // 그 구역이 열려 있는지 (탭·빨간 점용)
  function zoneOpen(s, zone) {
    if (zone === 'hospital') return !!s.hospital;
    if (zone === 'cafe') return !!(LL.Cafe && LL.Cafe.unlocked(s));
    if (zone === 'apt') return !!(LL.Apartment && LL.Apartment.unlocked(s));
    if (zone === 'station') return !!(LL.Station && LL.Station.unlocked(s));
    if (zone === 'market') return !!(LL.Market && LL.Market.unlocked(s));
    if (zone === 'hall') return !!(LL.CityHall && LL.CityHall.unlocked(s));
    if (zone === 'tower') return !!(LL.Tower && LL.Tower.unlocked(s));
    return zone === 'office';
  }

  // 큰 노란 버튼: 그 구역의 다음 구매
  function getZoneMainItem(s, zone) {
    const z = shopZone(zone);
    if (z === 'hospital') return getHospitalMainItem(s);
    if (z === 'apt') return getAptMainItem(s);
    if (z === 'station') return getStationMainItem(s);
    if (z === 'market') return getMarketMainItem(s);
    if (z === 'hall') return getHallMainItem(s);
    if (z === 'tower') return getTowerMainItem(s);
    if (z === 'cafe') {
      const list = getCafeUpgrades(s);
      if (!list.length) return withStatus(s, { id: 'cafeOpen', icon: 'cafe', name: LL.t('카페거리 개업'), cost: 0, effect: LL.t('소기업부터 열 수 있어요'), locked: true, lockText: LL.t('소기업 필요'), done: false });
      if (!s.cafe) return list[0]; // 개업 카드
      // 아직 살 수 있는 메뉴 중 가장 싼 것
      const open = list.filter(function (it) { return !it.done && !it.locked; });
      if (open.length) return open.reduce(function (a, b) { return b.cost < a.cost ? b : a; });
      const lockedOne = list.find(function (it) { return !it.done; });
      if (lockedOne) return lockedOne; // 병원이 필요한 브런치만 남음
      return withStatus(s, { id: 'cafeDone', icon: 'cafe', name: LL.t('카페 메뉴 완성'), cost: 0, effect: LL.t('메뉴를 모두 최대로 키웠어요'), done: true, doneText: LL.t('완성') });
    }
    // 오피스: 고용 → 확장 → (다 차면) 병원 개업. 병원을 연 뒤에는 오피스 완성
    const main = getMainItem(s);
    if (main.id === 'hire' || main.id === 'expand' || main.id === 'hospOpen') return main;
    return withStatus(s, { id: 'officeDone', icon: 'expand', name: LL.t('오피스 완성'), cost: 0, effect: LL.t('병원에서 계속 키워요'), done: true, doneText: LL.t('완성') });
  }

  // ---------- 새 구역 알림 (오랜만에 돌아온 사람도 놓치지 않게) ----------
  //   열 수 있는데 아직 안 지은 구역: 카페(개업) · 아파트(짓기) · 역(짓기) · 시장(짓기)
  //   병원은 오피스 큰 버튼이 이미 "병원 개업"으로 알려 줌
  const NEW_ZONE_NAMES = { cafe: LL.t('카페거리'), apt: LL.t('아파트'), station: LL.t('센트럴 역'), market: LL.t('전통시장'), hall: LL.t('시청'), tower: LL.t('본사 타워') };
  function newZones(s) {
    return ['cafe', 'apt', 'station', 'market', 'hall', 'tower'].filter(function (z) {
      return zoneOpen(s, z) && !s[z];
    });
  }
  // 목표 띠에 보여 줄 "새 구역 짓기" (가장 싼 것). 없으면 null
  function getNewZoneGoal(s) {
    let best = null;
    newZones(s).forEach(function (z) {
      const it = getZoneMainItem(s, z);
      if (!it || it.locked || it.done) return;
      if (!best || it.cost < best.item.cost) best = { zone: z, name: NEW_ZONE_NAMES[z], item: it };
    });
    if (!best) return null;
    best.need = Math.max(0, best.item.cost - Math.floor(s.money));
    const perSec = getExpectedPerSecond(s);
    best.seconds = perSec > 0 ? Math.ceil(best.need / perSec) : 0;
    return best;
  }

  // 추천: 그 구역 업그레이드 중 "비용 ÷ 늘어나는 초당 수익"이 가장 작은 것.
  //   수익이 바로 늘지 않는 것만 남으면(카페 디저트 등) 가장 싼 것
  function getZoneRec(s, zone, mainId) {
    const list = getZoneUpgrades(s, zone).filter(function (it) {
      return it.id !== mainId && (it.status === 'ok' || it.status === 'need');
    });
    let best = null, cheapest = null;
    list.forEach(function (it) {
      if (!cheapest || it.cost < cheapest.cost) cheapest = it;
      const gain = valueGain(s, it.id);
      if (gain <= 0) return;
      const score = it.cost / gain;
      if (!best || score < best.score) best = { item: it, score: score };
    });
    return best ? best.item : cheapest;
  }

  // 하단 버튼: [큰 버튼(그 구역의 다음 구매), 추천 업그레이드]
  function getShopItems(s, zone) {
    const main = getZoneMainItem(s, zone);
    return [main, getZoneRec(s, zone, main.id)];
  }
  // 그 구역에서 지금 살 수 있는 업그레이드 수 (업그레이드 버튼 배지)
  function countZoneAffordable(s, zone) {
    return getZoneUpgrades(s, zone).filter(function (it) { return it.status === 'ok'; }).length;
  }
  // 그 구역에 지금 살 수 있는 것이 있는지 (구역 탭 빨간 점)
  function zoneHasAffordable(s, zone) {
    if (!zoneOpen(s, zone)) return false;
    if (zone === 'market' && LL.Market.hasDeal(s)) return true; // 오늘 💎 묶음을 살 수 있음
    if (zone === 'hall' && LL.CityHall.needsAttention(s)) return true; // 해결할 민원 · 고를 정책
    return countZoneAffordable(s, zone) > 0 || getZoneMainItem(s, zone).status === 'ok';
  }

  // ---------- 구매 ----------
  function buy(s, id, opts) {
    const fail = function (msg) { return { ok: false, message: msg }; };
    const ok = function (msg) { return { ok: true, message: msg }; };
    const lack = function (cost) { return fail(LL.t('돈이 {0} 부족합니다', [cost - Math.floor(s.money)])); };

    if (id === 'hire') {
      const cost = getHireCost(s);
      if (cost === null) {
        return fail(s.floors < CONFIG.MAX_FLOORS ? LL.t('자리가 없어요. 사무실을 확장해 보세요') : LL.t('모든 층이 가득 찼어요'));
      }
      if (s.money < cost) return lack(cost);
      const gain = previewGain(s, 'hire');
      s.money -= cost;
      s.employees += 1;
      // 직군은 개발 → 디자인 → 영업 순서로 자동 배정 (의자 색만 달라짐)
      s.staffRoles.push(['dev', 'design', 'sales'][s.staffRoles.length % 3]);
      s.staffXp.push(0);       // 새 직원은 Lv.1부터
      s.stats.hired += 1;
      return ok(LL.t('{0}번째 직원을 고용했어요! 수익 +{1}', [s.employees, gain]));
    }
    if (id === 'expand') {
      const cost = getExpandCost(s);
      if (cost === null) return fail(LL.t('더 확장할 층이 없어요'));
      if (s.employees < getMaxEmployees(s)) return fail(LL.t('지금 층의 자리를 먼저 채워 주세요'));
      const needRank = CONFIG.FLOOR_RANKS[s.floors + 1] || 0;
      if (getRankIndex(s) < needRank) return fail(LL.t('{0} 등급이 되어야 열 수 있어요. 프로젝트로 평판을 쌓으세요', [CONFIG.RANKS[needRank].name]));
      if (s.money < cost) return lack(cost);
      s.money -= cost;
      s.floors += 1;
      return ok(LL.t('{0}층을 열었어요! 책상 {1}자리와 새 시설 2개', [s.floors, CONFIG.DESKS_PER_FLOOR]));
    }
    // 병원: 큰 버튼과 같은 계산을 써서 순서·조건이 어긋나지 않게
    if (id === 'hospOpen' || id === 'nurse' || id === 'doctor' || id === 'ward') {
      const it = getHospitalMainItem(s);
      if (it.id !== id || it.done) return fail(LL.t('지금은 살 수 없어요'));
      if (it.locked) return fail(it.lockText + ' · ' + (it.lockHint || LL.t('프로젝트로 평판을 쌓으세요')));
      if (s.money < it.cost) return lack(it.cost);
      const gain = previewGain(s, id);
      s.money -= it.cost;
      if (id === 'hospOpen') {
        s.hospital = { wards: 1, doctors: 1, nurses: 0, equip: 0, care: 0, team: 0, trust: 0, queue: [], nextEmergIn: 3, treated: 0 };
        return ok(LL.t('병원을 열었어요! 첫 의사가 출근했어요'));
      }
      s.hospital[HOSPITAL_KEYS[id]] += 1;
      if (id === 'ward') return ok(LL.t('{0}병동을 열었어요! 의사를 뽑아 보세요', [s.hospital.wards]));
      if (id === 'doctor') return ok(LL.t('{0}번째 의사가 왔어요! 수익 +{1}', [s.hospital.doctors, gain]));
      return ok(LL.t('{0}번째 간호사가 왔어요! 수익 +{1}', [s.hospital.nurses, gain]));
    }
    if (id === 'team') {
      if (!s.hospital) return fail(LL.t('병원을 먼저 열어 주세요'));
      const it = getTeamUpgrade(s);
      if (it.done) return fail(LL.t('응급팀은 이미 최대 레벨입니다'));
      if (s.money < it.cost) return lack(it.cost);
      s.money -= it.cost;
      s.hospital.team = (s.hospital.team || 0) + 1;
      return ok(LL.t('응급팀 Lv.{0}! {1}', [s.hospital.team, it.next]));
    }
    if (id === 'equip' || id === 'care') {
      const it = getHospitalUpgrades(s).find(function (x) { return x.id === id; });
      if (!it) return fail(LL.t('병원을 먼저 열어 주세요'));
      if (it.done) return fail(LL.t('{0}은(는) 이미 최대 레벨입니다', [it.title]));
      if (s.money < it.cost) return lack(it.cost);
      s.money -= it.cost;
      s.hospital[id] += 1;
      return ok(it.title + ' Lv.' + s.hospital[id] + '! ' + it.next);
    }
    // 전통시장: 짓기 · 업그레이드 3개 (가판대 물건은 LL.Market.buy… 로 따로 삼)
    if (LL.Market && LL.Market.BUY_IDS[id]) {
      const M = LL.Market;
      const it = id === 'mkOpen' ? getMarketMainItem(s) : getMarketUpgrades(s).find(function (x) { return x.id === id; });
      if (!it || it.id !== id) return fail(LL.t('지금은 살 수 없어요'));
      if (it.done) return fail(LL.t('{0}은(는) 이미 최대 레벨입니다', [it.title]));
      if (it.locked) return fail(it.lockText);
      if (s.money < it.cost) return lack(it.cost);
      s.money -= it.cost;
      const what = M.BUY_IDS[id];
      if (what === 'open') { M.build(s); return ok(LL.t('전통시장을 지었어요! 🏮 첫 장이 섰어요')); }
      s.market[what] += 1;
      return ok(it.title + ' Lv.' + s.market[what] + '! ' + M.upgradeText(what, s.market[what]));
    }
    // 시청: 짓기 · 업그레이드 3개 (정책·민원은 LL.CityHall로 따로)
    if (LL.CityHall && LL.CityHall.BUY_IDS[id]) {
      const Hl = LL.CityHall;
      const it = id === 'hlOpen' ? getHallMainItem(s) : getHallUpgrades(s).find(function (x) { return x.id === id; });
      if (!it || it.id !== id) return fail(LL.t('지금은 살 수 없어요'));
      if (it.done) return fail(LL.t('{0}은(는) 이미 최대 레벨입니다', [it.title]));
      if (it.locked) return fail(it.lockText);
      if (s.money < it.cost) return lack(it.cost);
      s.money -= it.cost;
      const what = Hl.BUY_IDS[id];
      if (what === 'open') { Hl.build(s); return ok(LL.t('시청을 지었어요! 🏛 1대 시장 정책을 골라 주세요')); }
      s.hall[what] += 1;
      Hl.afterUpgrade(s, what);
      return ok(it.title + ' Lv.' + s.hall[what] + '! ' + Hl.upgradeText(what, s.hall[what]));
    }
    // 본사 타워: 공사 단계 하나씩 (마지막 "완공"을 사면 game.js가 엔딩을 보여 줌)
    if (LL.Tower && LL.Tower.BUY_IDS[id]) {
      const T = LL.Tower;
      const it = towerStepItem(s);
      if (!it || it.id !== id) return fail(T.complete(s) ? LL.t('본사 타워는 이미 완공했어요') : LL.t('지금은 살 수 없어요'));
      if (it.locked) return fail(it.lockText);
      if (s.money < it.cost) return lack(it.cost);
      s.money -= it.cost;
      const st = T.advance(s);
      if (st.kind === 'top') { T.finish(s); return ok(LL.t('🎆 본사 타워 완공!')); }
      if (st.kind === 'frame') return ok(LL.t('골조 {0}층을 올렸어요! 모든 수익 +{1}%', [st.floor, Math.round(T.incomeBonus(s) * 100)]));
      return ok(LL.t('{0} 끝! 다음: {1}', [st.name, T.nextStep(s).name]));
    }
    // 센트럴 역: 짓기 · 업그레이드 3개
    if (LL.Station && LL.Station.BUY_IDS[id]) {
      const St = LL.Station;
      const it = id === 'stOpen' ? getStationMainItem(s) : getStationUpgrades(s).find(function (x) { return x.id === id; });
      if (!it || it.id !== id) return fail(LL.t('지금은 살 수 없어요'));
      if (it.done) return fail(LL.t('{0}은(는) 이미 최대 레벨입니다', [it.title]));
      if (it.locked) return fail(it.lockText);
      if (s.money < it.cost) return lack(it.cost);
      s.money -= it.cost;
      const what = St.BUY_IDS[id];
      if (what === 'open') { s.station = St.newStation(); return ok(LL.t('센트럴 역을 지었어요! 🚆 곧 첫 기차가 들어와요')); }
      s.station[what] += 1;
      return ok(it.title + ' Lv.' + s.station[what] + '! ' + St.upgradeText(what, s.station[what]));
    }
    // 아파트: 짓기 · 입주자 모집 · 층 올리기 (큰 버튼과 같은 계산) · 리모델링 · 관리사무소
    if (LL.Apartment && LL.Apartment.BUY_IDS[id]) {
      const A = LL.Apartment;
      const it = (id === 'aptRemodel' || id === 'aptManage')
        ? getAptUpgrades(s).find(function (x) { return x.id === id; })
        : getAptMainItem(s);
      if (!it || it.id !== id) return fail(LL.t('지금은 살 수 없어요'));
      if (it.done) return fail(it.title ? LL.t('{0}은(는) 이미 최대 레벨입니다', [it.title]) : LL.t('아파트가 다 찼어요'));
      if (it.locked) return fail(it.lockText);
      if (s.money < it.cost) return lack(it.cost);
      s.money -= it.cost;
      const what = A.BUY_IDS[id];
      if (what === 'open') { s.apt = A.newApt(); return ok(LL.t('아파트를 지었어요! 🏠 입주자를 모집해 보세요')); }
      if (what === 'unit') { s.apt.units += 1; return ok(LL.t('{0}번째 세대가 입주했어요! 월세 {1} (4주마다)', [s.apt.units, A.rent(s)])); }
      if (what === 'floor') { s.apt.floors += 1; return ok(LL.t('{0}층을 올렸어요! 세대 {1}개 더', [s.apt.floors, A.CFG.UNITS_PER_FLOOR])); }
      s.apt[what] += 1;
      return ok(it.title + ' Lv.' + s.apt[what] + '! ' + A.upgradeText(what, s.apt[what]));
    }
    // 카페거리: 개업 · 메뉴 3가지
    if (LL.Cafe && LL.Cafe.BUY_IDS[id]) {
      const it = getCafeUpgrades(s).find(function (x) { return x.id === id; });
      if (!it) return fail(LL.t('소기업이 되면 카페거리를 열 수 있어요'));
      if (it.done) return fail(LL.t('{0}은(는) 이미 최대 레벨입니다', [it.title]));
      if (it.locked) return fail(it.lockText);
      if (s.money < it.cost) return lack(it.cost);
      s.money -= it.cost;
      if (id === 'cafeOpen') {
        s.cafe = LL.Cafe.newCafe();
        return ok(LL.t('카페거리를 열었어요! ☕ 메뉴를 키워 보세요'));
      }
      const key = LL.Cafe.BUY_IDS[id];
      s.cafe[key] += 1;
      return ok(it.title + ' Lv.' + s.cafe[key] + '! ' + LL.Cafe.effectText(key, s.cafe[key]));
    }
    if (id === 'desk') {
      const cost = getDeskCost(s);
      if (cost === null) return fail(LL.t('책상이 이미 최대 레벨입니다'));
      if (s.money < cost) return lack(cost);
      s.money -= cost;
      s.deskLevel += 1;
      return ok(LL.t('책상 Lv.{0}! 책상당 수익 +{1}', [s.deskLevel, CONFIG.DESK_UPGRADE_BONUS]));
    }
    if (FACILITIES[id]) {
      const f = FACILITIES[id];
      if (s.floors < f.floor) return fail(LL.t('{0}층을 먼저 열어 주세요', [f.floor]));
      const cost = getFacilityCost(s, id);
      if (cost === null) return fail(LL.t('{0}은(는) 이미 최대 레벨입니다', [f.name]));
      if (s.money < cost) return lack(cost);
      s.money -= cost;
      s.facilities[id] = level(s, id) + 1;
      const lv = s.facilities[id];
      return ok((lv === 1 ? LL.t('{0} 문을 열었어요! ', [f.name]) : f.name + ' Lv.' + lv + '! ') + describe(f.type, f.values[lv]));
    }
    return fail(LL.t('알 수 없는 항목입니다'));
  }

  // 회사 현황 창에 보여 줄 수익 계산 내역
  function getBreakdown(s) {
    const p = getIncomeParts(s);
    return [
      [LL.t('직원 수'), LL.t('{0} / {1}명', [s.employees, getMaxEmployees(s)])],
      [LL.t('직원 1명당 기본 수익'), '+' + p.perEmployee],
      [LL.t('직원 레벨 보너스'), '+' + p.levelBonus],
      [LL.t('수익 비율 (층·등급·시설)'), '×' + p.rate.toFixed(2)],
      [LL.t('최종 배율 (옥상 정원)'), '×' + p.mult],
      [LL.t('한 번의 수익'), '+' + p.total],
      [LL.t('수익 주기'), LL.t('{0}초', [getCycleSeconds(s)])],
      [LL.t('대박 확률 / 배율'), pct(getCritChance(s)) + ' / ×' + getCritMultiplier(s)],
      [LL.t('평균 초당 수익'), '+' + getExpectedPerSecond(s).toFixed(1)],
      [LL.t('오프라인 보상'), LL.t('{0} (상한 {1} · 최대 24시간)', [pct(getOfflineRate(s)), pct(CONFIG.OFFLINE_MAX_RATE)])],
      [LL.t('고용비 할인'), pct(getHireDiscount(s))]
    ].concat(p.pet > 1 ? [[LL.t('펫 보너스'), '×' + p.pet.toFixed(2)]] : []).concat(p.tower > 1 ? [[LL.t('본사 타워 보너스'), '×' + p.tower.toFixed(2)]] : []).concat(s.hospital ? [
      [LL.t('오피스 수익 (한 번)'), '+' + p.office],
      [LL.t('병원 수익 (한 번)'), '+' + p.hospital],
      [LL.t('의사 / 간호사'), LL.t('{0}명 / {1}명', [s.hospital.doctors, s.hospital.nurses])]
    ] : []).concat(s.apt && LL.Apartment ? [
      [LL.t('아파트 월세 (4주마다)'), LL.t('+{0} · {1}세대', [LL.Apartment.rent(s), s.apt.units])]
    ] : []).concat(s.station && LL.Station ? [
      [LL.t('역 러시아워'), LL.t('×{0} · {1}주 / {2}주마다 (켜 둔 동안 평균 +{3}%)', [LL.Station.CFG.RUSH_MULT, LL.Station.rushWeeks(s), LL.Station.trainEvery(s), Math.round(LL.Station.avgBoost(s) * 100)])]
    ] : []);
  }

  LL.Economy = {
    CONFIG: CONFIG,
    FACILITIES: FACILITIES,
    FACILITY_IDS: FACILITY_IDS,
    createInitialState: createInitialState,
    staffLevel: staffLevel,
    staffLevelBonus: staffLevelBonus,
    getRankIndex: getRankIndex,
    getRank: getRank,
    facilityLevel: level,
    facilitiesOnFloor: facilitiesOnFloor,
    describe: describe,
    getMaxEmployees: getMaxEmployees,
    getIncomePerCycle: getIncomePerCycle,
    getExpectedPerSecond: getExpectedPerSecond,
    getCycleSeconds: getCycleSeconds,
    getOfflineRate: getOfflineRate,
    getCritChance: getCritChance,
    getCritMultiplier: getCritMultiplier,
    previewGain: previewGain,
    valueGain: valueGain,
    hireCostFor: hireCostFor,
    getHireCost: getHireCost,
    getExpandCost: getExpandCost,
    getDeskCost: getDeskCost,
    calcOffline: calcOffline,
    getMaxOfflineReward: getMaxOfflineReward,
    getMainItem: getMainItem,
    getUpgrades: getUpgrades,
    countAffordable: countAffordable,
    getNextGoal: getNextGoal,
    getShopItems: getShopItems,
    SHOP_ZONES: SHOP_ZONES,
    shopZone: shopZone,
    getZoneUpgrades: getZoneUpgrades,
    getZoneMainItem: getZoneMainItem,
    countZoneAffordable: countZoneAffordable,
    zoneHasAffordable: zoneHasAffordable,
    newZones: newZones,
    getNewZoneGoal: getNewZoneGoal,
    NEW_ZONE_NAMES: NEW_ZONE_NAMES,
    zoneOpen: zoneOpen,
    getAptMainItem: getAptMainItem,
    getStationMainItem: getStationMainItem,
    getMarketMainItem: getMarketMainItem,
    getHallMainItem: getHallMainItem,
    getTowerMainItem: getTowerMainItem,
    getBreakdown: getBreakdown,
    wardDoctor: wardDoctor,
    wardNurses: wardNurses,
    hospitalIncome: hospitalIncome,
    getHospitalRankIndex: getHospitalRankIndex,
    buy: buy
  };
})(window.LL);
