/* =========================================================
   save.js — localStorage 저장 / 불러오기
   저장이 막힌 브라우저(사생활 보호 모드 등)에서도
   게임이 멈추지 않도록 모든 접근을 try/catch로 감쌉니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  const SAVE_KEY = 'littleLoop.save.v1';
  const BACKUP_KEY = 'littleLoop.save.backup';
  const SETTINGS_KEY = 'littleLoop.settings';

  // 설정 기본값
  const DEFAULT_SETTINGS = {
    sound: true,           // 효과음 켜기
    volume: 0.6,           // 볼륨 0 ~ 1
    incomeSound: true,     // 수익 소리 (주기마다 동전 소리 + 대박 소리)
    alertOnly: false,      // 이벤트 소리만 듣기 (켜면 이벤트·응급 환자 소리만 남음)
    compactNumbers: true,  // 큰 숫자를 "1.2만"처럼 줄여 쓰기
    settlementPopup: true, // 결산을 팝업으로 보여 주기 (끄면 알림만)
    newsSeen: 0,           // 마지막으로 본 새 소식 번호
    lang: ''               // 언어 'ko' / 'en' (비어 있으면 i18n.js가 브라우저 언어로 정함)
  };

  // localStorage를 실제로 쓸 수 있는지 확인
  function isAvailable() {
    try {
      const k = '__littleLoop_test__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  }

  // 저장할 값만 골라서 JSON으로 만듭니다
  function toData(s) {
    return {
      version: 3,            // 3: 직군·평판·프로젝트·날짜 추가 (2: 시설 레벨을 facilities에 저장)
      money: Math.floor(s.money),
      employees: s.employees,
      floors: s.floors,
      deskLevel: s.deskLevel,
      facilities: s.facilities,
      staffRoles: s.staffRoles,
      staffXp: s.staffXp,
      stats: s.stats,
      achievements: s.achievements,
      event: s.event,
      nextEventIn: s.nextEventIn,
      lastEvent: s.lastEvent,
      reputation: s.reputation,
      condition: s.condition,
      days: s.days,
      monthStats: s.monthStats,
      projects: s.projects,
      completedProjects: s.completedProjects,
      pendingSettlement: s.pendingSettlement,
      tutorialStep: s.tutorialStep,
      tutorialVersion: s.tutorialVersion,
      tips: s.tips,
      hospital: s.hospital,
      cafe: s.cafe,
      apt: s.apt,
      station: s.station,
      market: s.market,
      hall: s.hall,
      tower: s.tower,
      ending: s.ending,
      playSecFull: s.playSecFull,
      petDeco: s.petDeco,
      townDeco: s.townDeco,
      townDecoOff: s.townDecoOff,
      startedAt: s.startedAt,
      gems: s.gems,
      pets: s.pets,
      pet: s.pet,
      zooFreeUsed: s.zooFreeUsed,
      zooPulls: s.zooPulls,
      zooPity: s.zooPity,
      lastSaved: s.lastSaved,
      pendingOffline: s.pendingOffline
    };
  }

  function save(s) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(toData(s)));
      return true;
    } catch (e) {
      return false;
    }
  }

  // 게임 재시작 직전 진행 상황을 따로 백업
  function backup(s) {
    try {
      localStorage.setItem(BACKUP_KEY, JSON.stringify(toData(s)));
    } catch (e) { /* 무시 */ }
  }

  // 숫자가 정상인지 확인하는 도우미
  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  // 저장 데이터가 깨졌거나 조작돼도 안전한 값으로 고칩니다
  function sanitize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const C = LL.Economy.CONFIG;
    const s = LL.Economy.createInitialState();
    s.money = Math.max(0, Math.floor(num(raw.money, C.START_MONEY)));
    // 예전 저장 데이터에는 floors가 없으므로 1층으로 처리
    s.floors = Math.min(C.MAX_FLOORS, Math.max(1, Math.floor(num(raw.floors, 1))));
    s.employees = Math.min(s.floors * C.DESKS_PER_FLOOR, Math.max(1, Math.floor(num(raw.employees, 1))));
    // 예전 저장 데이터(deskUpgraded: true)는 책상 Lv.1로 변환
    const legacyDesk = raw.deskUpgraded === true ? 1 : 0;
    s.deskLevel = Math.min(C.DESK_MAX_LEVEL, Math.max(0, Math.floor(num(raw.deskLevel, legacyDesk))));
    // 시설 레벨 불러오기
    //   v2: raw.facilities = { pantry: 2, server: 1, ... }
    //   v1: raw.pantryLevel / raw.meetingLevel
    //   더 예전: raw.pantryUnlocked: true → Lv.1
    const savedFac = (raw.facilities && typeof raw.facilities === 'object') ? raw.facilities : {};
    const legacy = {
      pantry: num(raw.pantryLevel, raw.pantryUnlocked === true ? 1 : 0),
      meeting: num(raw.meetingLevel, raw.meetingUnlocked === true ? 1 : 0)
    };
    LL.Economy.FACILITY_IDS.forEach(function (id) {
      const lv = Math.floor(num(savedFac[id], legacy[id] || 0));
      s.facilities[id] = Math.min(C.FACILITY_MAX_LEVEL, Math.max(0, lv));
    });
    // ---- v3: 회사 운영 데이터 (없으면 새로 시작 값) ----
    const ROLE_IDS = ['dev', 'design', 'sales'];
    // 직군 목록: 직원 수와 길이를 맞춤. 예전 저장은 개발·디자인·영업 순서로 나눠 배정
    const roles = Array.isArray(raw.staffRoles) ? raw.staffRoles.filter(function (r) { return ROLE_IDS.indexOf(r) >= 0; }) : [];
    while (roles.length < s.employees) roles.push(ROLE_IDS[roles.length % 3]);
    s.staffRoles = roles.slice(0, s.employees);
    // 직원 경험치 (예전 저장은 모두 0 → Lv.1부터)
    const xp = Array.isArray(raw.staffXp) ? raw.staffXp.map(function (x) { return Math.max(0, Math.floor(num(x, 0))); }) : [];
    while (xp.length < s.employees) xp.push(0);
    s.staffXp = xp.slice(0, s.employees);
    // 통계와 업적
    const st = (raw.stats && typeof raw.stats === 'object') ? raw.stats : {};
    s.stats = {
      earned: Math.max(0, Math.floor(num(st.earned, 0))),
      hired: Math.max(0, Math.floor(num(st.hired, 0))),
      failed: Math.max(0, Math.floor(num(st.failed, 0))),
      crits: Math.max(0, Math.floor(num(st.crits, 0))),
      events: Math.max(0, Math.floor(num(st.events, 0))),
      // 시청 민원용 횟수 (v1.5): 기차 맞이 · 월세 받은 날 · 구매
      trains: Math.max(0, Math.floor(num(st.trains, 0))),
      rents: Math.max(0, Math.floor(num(st.rents, 0))),
      buys: Math.max(0, Math.floor(num(st.buys, 0))),
      // 켜 둔 시간 (초, v2.0). 엔딩 기록 카드용
      playSec: Math.max(0, Math.floor(num(st.playSec, 0)))
    };
    // 켜 둔 시간을 처음부터 쟀는지: v2.0 전 저장(playSec 없음)은 false
    s.playSecFull = raw.playSecFull === true || (raw.playSecFull === undefined && st.playSec === undefined && !raw.lastSaved);
    // 이벤트 카드: 없는 이벤트 이름이면 버림
    const ev = raw.event;
    s.event = (ev && LL.Company && LL.Company.findEvent(String(ev.id)))
      ? { id: String(ev.id), left: Math.max(1, Math.min(99, Math.floor(num(ev.left, 16)))) } : null;
    s.nextEventIn = Math.max(1, Math.min(60, Math.floor(num(raw.nextEventIn, 12))));
    s.lastEvent = String(raw.lastEvent || '').slice(0, 20);
    s.achievements = {};
    if (raw.achievements && typeof raw.achievements === 'object') {
      Object.keys(raw.achievements).forEach(function (k) { if (raw.achievements[k] === true) s.achievements[k] = true; });
    }
    s.reputation = Math.max(0, Math.floor(num(raw.reputation, 0)));
    s.condition = Math.max(0, Math.min(100, num(raw.condition, 100)));
    s.days = Math.max(0, Math.floor(num(raw.days, 0)));
    s.completedProjects = Math.max(0, Math.floor(num(raw.completedProjects, 0)));
    if (raw.monthStats && typeof raw.monthStats === 'object') {
      s.monthStats = {
        revenue: Math.max(0, num(raw.monthStats.revenue, 0)),
        projects: Math.max(0, Math.floor(num(raw.monthStats.projects, 0))),
        rep: Math.max(0, Math.floor(num(raw.monthStats.rep, 0)))
      };
    }
    s.projects = sanitizeProjects(raw.projects, s.projects);
    const ps = raw.pendingSettlement;
    if (ps && typeof ps === 'object') {
      s.pendingSettlement = {
        label: String(ps.label || ''),
        revenue: Math.max(0, Math.floor(num(ps.revenue, 0))),
        projects: Math.max(0, Math.floor(num(ps.projects, 0))),
        rep: Math.max(0, Math.floor(num(ps.rep, 0))),
        bonus: Math.max(0, Math.floor(num(ps.bonus, 0)))
      };
    }
    // 안내 단계가 없는 예전 저장 데이터는 이미 플레이한 사람이므로 안내를 끝난 것으로 처리
    s.tutorialStep = Math.max(0, Math.floor(num(raw.tutorialStep, 99)));
    // 안내에 새 단계(직원 레벨 등)가 생겼으면 예전에 끝낸 사람도 그 단계만 한 번 봄
    if (LL.Tutorial) s.tutorialStep = LL.Tutorial.migrate(s.tutorialStep, num(raw.tutorialVersion, 1));
    s.tutorialVersion = LL.Tutorial ? LL.Tutorial.VERSION : 3;
    // 병원: 병동 1~5, 의사 ≤ 병동, 간호사 ≤ 의사 × 5, 업그레이드 0~5
    const hr = raw.hospital;
    if (hr && typeof hr === 'object') {
      const clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, Math.floor(num(v, lo)))); };
      const wards = clamp(hr.wards, 1, 5);
      const doctors = clamp(hr.doctors, 1, wards);
      s.hospital = {
        wards: wards, doctors: doctors,
        nurses: clamp(hr.nurses, 0, doctors * 5),
        equip: clamp(hr.equip, 0, 5), care: clamp(hr.care, 0, 5),
        team: clamp(hr.team, 0, 3),
        trust: Math.max(0, Math.round(num(hr.trust, 0) * 100) / 100), // 외래 진료 때문에 소수도 저장
        nextEmergIn: clamp(hr.nextEmergIn === undefined ? 3 : hr.nextEmergIn, 1, 20),
        treated: Math.max(0, Math.floor(num(hr.treated, 0))),
        queue: []
      };
      // 기다리는 응급 환자 (최대 3명, 아는 환자만). 예전 저장의 emerg 한 명도 줄로 옮김
      const known = function (e) { return e && LL.Hospital && LL.Hospital.findCase(String(e.id)); };
      const list = Array.isArray(hr.queue) ? hr.queue : (hr.emerg ? [hr.emerg] : []);
      s.hospital.queue = list.filter(known).slice(0, 3).map(function (e) { return { id: String(e.id) }; });
    } else s.hospital = null;
    // 카페거리: 메뉴 레벨 0~5 (없으면 아직 안 연 것)
    const cr = raw.cafe;
    if (cr && typeof cr === 'object' && LL.Cafe) {
      s.cafe = LL.Cafe.newCafe();
      LL.Cafe.MENU_IDS.forEach(function (id) { s.cafe[id] = Math.max(0, Math.min(LL.Cafe.CFG.MAX_LEVEL, Math.floor(num(cr[id], 0)))); });
    } else s.cafe = null;
    // 아파트: 층 1~5, 세대 0~(층 × 4), 업그레이드 0~5 (없으면 아직 안 지은 것)
    const ar = raw.apt;
    if (ar && typeof ar === 'object' && LL.Apartment) {
      const A = LL.Apartment.CFG;
      const cl = function (v, lo, hi) { return Math.max(lo, Math.min(hi, Math.floor(num(v, lo)))); };
      const floors = cl(ar.floors, 1, A.MAX_FLOORS);
      s.apt = { floors: floors, units: cl(ar.units, 0, floors * A.UNITS_PER_FLOOR), remodel: cl(ar.remodel, 0, A.MAX_LEVEL), manage: cl(ar.manage, 0, A.MAX_LEVEL) };
    } else s.apt = null;
    // 센트럴 역: 업그레이드 0~5, 다음 기차까지 1~40주, 남은 러시아워 0~20주 (없으면 아직 안 지은 것)
    const sr = raw.station;
    if (sr && typeof sr === 'object' && LL.Station) {
      const SC = LL.Station.CFG;
      const cl2 = function (v, lo, hi, d) { return Math.max(lo, Math.min(hi, Math.floor(num(v, d)))); };
      s.station = { lines: cl2(sr.lines, 0, SC.MAX_LEVEL, 0), platform: cl2(sr.platform, 0, SC.MAX_LEVEL, 0), tour: cl2(sr.tour, 0, SC.MAX_LEVEL, 0),
        nextTrainIn: cl2(sr.nextTrainIn, 1, 40, 3), rushLeft: cl2(sr.rushLeft, 0, 20, 0) };
    } else s.station = null;
    // 전통시장: 업그레이드 0~2, 다음 장날까지 0~60주, 진열은 아는 꾸미기 id만 (없으면 아직 안 지은 것)
    const mr = raw.market;
    if (mr && typeof mr === 'object' && LL.Market) {
      const M = LL.Market, MC = M.CFG;
      const cl3 = function (v, lo, hi, d) { return Math.max(lo, Math.min(hi, Math.floor(num(v, d)))); };
      const st0 = mr.stock && typeof mr.stock === 'object' ? mr.stock : {};
      const ids = function (arr, find) { return Array.isArray(arr) ? arr.filter(function (id) { return typeof id === 'string' && find(id); }).slice(0, 4) : []; };
      s.market = { stalls: cl3(mr.stalls, 0, MC.MAX_LEVEL, 0), exchange: cl3(mr.exchange, 0, MC.MAX_LEVEL, 0), banner: cl3(mr.banner, 0, MC.MAX_LEVEL, 0),
        nextDayIn: cl3(mr.nextDayIn, 0, 60, 0), days: cl3(mr.days, 0, 1e9, 0), bought: cl3(mr.bought, 0, 1e9, 0), seenDay: cl3(mr.seenDay, 0, 1e9, 0),
        stock: { ex: cl3(st0.ex, 0, 3, 0), pet: ids(st0.pet, M.findPetDeco), town: ids(st0.town, M.findTownDeco) } };
    } else s.market = null;
    // 시청: 업그레이드 0~최대, 임기 · 정책은 아는 카드만, 민원은 아는 종류만 (없으면 아직 안 지은 것)
    const hl = raw.hall;
    if (hl && typeof hl === 'object' && LL.CityHall) {
      const Hc = LL.CityHall, HC = Hc.CFG;
      const cl4 = function (v, lo, hi, d) { return Math.max(lo, Math.min(hi, Math.floor(num(v, d)))); };
      const pol = function (id) { return typeof id === 'string' && Hc.findPolicy(id) ? id : ''; };
      s.hall = {
        window: cl4(hl.window, 0, HC.MAX.window, 0), pr: cl4(hl.pr, 0, HC.MAX.pr, 0), council: cl4(hl.council, 0, HC.MAX.council, 0),
        term: cl4(hl.term, 1, 1e6, 1), termLeft: cl4(hl.termLeft, 0, HC.TERM_WEEKS, HC.TERM_WEEKS),
        policy: pol(hl.policy), lastPolicy: pol(hl.lastPolicy),
        offer: Array.isArray(hl.offer) ? hl.offer.filter(function (id) { return !!pol(id); }).slice(0, 3) : [],
        happy: cl4(hl.happy, 0, 100, 0), solved: cl4(hl.solved, 0, 1e6, 0),
        petitions: (Array.isArray(hl.petitions) ? hl.petitions : []).filter(function (p) {
          return p && typeof p.id === 'string' && Hc.findPetition(p.id);
        }).slice(0, 5).map(function (p) { return { id: p.id, need: Math.max(1, num(p.need, 1)), base: Math.max(0, num(p.base, 0)) }; })
      };
      // 게시판 빈자리 · 빠진 정책 카드는 게임을 시작할 때 LL.CityHall.repair가 채움
    } else s.hall = null;
    // 본사 타워: 끝낸 공사 단계 0~14 (없으면 착공 전)
    const tw = raw.tower;
    if (tw && typeof tw === 'object' && LL.Tower) {
      s.tower = { step: Math.max(0, Math.min(LL.Tower.TOTAL, Math.floor(num(tw.step, 0)))) };
    } else s.tower = null;
    // 엔딩 기록: 숫자만 남김. 완공했는데 기록이 없으면 game.js가 처음 볼 때 만듦
    const en = raw.ending;
    if (en && typeof en === 'object') {
      const n0 = function (v) { return Math.max(0, num(v, 0)); };
      s.ending = { at: n0(en.at), startedAt: n0(en.startedAt), playSec: Math.floor(n0(en.playSec)), playFull: en.playFull === true,
        days: Math.floor(n0(en.days)), earned: n0(en.earned), employees: Math.floor(n0(en.employees)), pets: Math.floor(n0(en.pets)),
        petDecos: Math.floor(n0(en.petDecos)), townDecos: Math.floor(n0(en.townDecos)), solved: Math.floor(n0(en.solved)), terms: Math.floor(n0(en.terms)), ach: Math.floor(n0(en.ach)) };
    } else s.ending = null;
    // 펫 꾸미기 · 마을 장식 (아는 id만)
    s.petDeco = { owned: {}, worn: {} };
    s.townDeco = {};
    if (LL.Market) {
      const pd = raw.petDeco && typeof raw.petDeco === 'object' ? raw.petDeco : {};
      // 예전 "천사 날개(wings)"는 "마스크(mask)"로 바뀜 (v1.4 안에서 교체)
      const renamed = function (id) { return id === 'wings' ? 'mask' : id; };
      if (pd.owned && pd.owned.wings === true) pd.owned.mask = true;
      if (pd.owned && typeof pd.owned === 'object') LL.Market.PET_DECOS.forEach(function (d) { if (pd.owned[d.id] === true) s.petDeco.owned[d.id] = true; });
      if (pd.worn && typeof pd.worn === 'object') Object.keys(pd.worn).forEach(function (pid) {
        const did = renamed(pd.worn[pid]);
        if (LL.Zoo && LL.Zoo.findPet(pid) && s.petDeco.owned[did]) s.petDeco.worn[pid] = did;
      });
      const td = raw.townDeco && typeof raw.townDeco === 'object' ? raw.townDeco : {};
      LL.Market.TOWN_DECOS.forEach(function (d) { if (td[d.id] === true) s.townDeco[d.id] = true; });
      // 광장에서 치워 둔 장식 (가진 것만)
      s.townDecoOff = {};
      const off = raw.townDecoOff && typeof raw.townDecoOff === 'object' ? raw.townDecoOff : {};
      LL.Market.TOWN_DECOS.forEach(function (d) { if (off[d.id] === true && s.townDeco[d.id]) s.townDecoOff[d.id] = true; });
    }
    // 처음 시작한 시각 (v1.4 전 저장은 0 = 기록 없음)
    s.startedAt = Math.max(0, num(raw.startedAt, 0));
    // 보석·펫. 💎이 없던 예전 저장은 이미 깬 업적만큼 💎을 한 번에 줌
    if (raw.gems === undefined && LL.Company) {
      s.gems = Object.keys(s.achievements).reduce(function (sum, id) { return sum + LL.Company.achievementGems(id); }, 0);
    } else s.gems = Math.max(0, Math.floor(num(raw.gems, 0)));
    s.pets = {};
    if (raw.pets && typeof raw.pets === 'object' && LL.Zoo) {
      LL.Zoo.PET_IDS.forEach(function (id) {
        const lv = Math.floor(num(raw.pets[id], 0));
        if (lv > 0) s.pets[id] = Math.min(LL.Zoo.CFG.MAX_LEVEL, lv);
      });
    }
    s.pet = s.pets[raw.pet] ? String(raw.pet) : '';
    s.zooFreeUsed = raw.zooFreeUsed === true;
    s.zooPulls = Math.max(0, Math.floor(num(raw.zooPulls, 0)));
    s.zooPity = Math.max(0, Math.floor(num(raw.zooPity, 0))); // v2.1 전 저장은 0부터
    // 이미 본 도움말 (아는 이름만)
    s.tips = {};
    if (raw.tips && typeof raw.tips === 'object' && LL.Tutorial) {
      LL.Tutorial.TIP_IDS.forEach(function (id) { if (raw.tips[id] === true) s.tips[id] = true; });
    }
    s.lastSaved = num(raw.lastSaved, Date.now());
    const p = raw.pendingOffline;
    if (p && num(p.amount, 0) > 0) {
      s.pendingOffline = {
        amount: Math.floor(num(p.amount, 0)),
        seconds: Math.max(0, Math.floor(num(p.seconds, 0))),
        capped: p.capped === true
      };
    }
    return s;
  }

  // 프로젝트 하나가 올바른 모양인지 확인하고 숫자를 정리
  //   예전 저장(need/progress = 직군별 일)은 합계로 바꿔서 이어 갑니다
  function cleanProject(p, active) {
    if (!p || typeof p !== 'object') return null;
    let work = num(p.work, 0), done = num(p.done, 0);
    if (p.need && typeof p.need === 'object') {
      work = 0; done = 0;
      Object.keys(p.need).forEach(function (r) {
        work += Math.max(0, num(p.need[r], 0));
        done += Math.max(0, Math.min(num(p.need[r], 0), num(p.progress && p.progress[r], 0)));
      });
    }
    if (!(work > 0)) return null;
    const out = {
      id: Math.floor(num(p.id, 0)),
      title: String(p.title || LL.t('프로젝트')).slice(0, 40),
      work: Math.floor(work),
      deadline: Math.max(1, Math.floor(num(p.deadline, 30))),
      reward: Math.max(0, Math.floor(num(p.reward, 0))),
      rep: Math.max(0, Math.floor(num(p.rep, 0))),
      // 예전 의뢰(크기만 있음)는 "보통"으로, 걸리는 주 수 = 24 × 크기
      kind: ['short', 'normal', 'long'].indexOf(p.kind) >= 0 ? p.kind : 'normal',
      weeks: Math.max(4, Math.min(80, Math.round(num(p.weeks, 24 * Math.max(0.5, Math.min(2, num(p.size, 1)))))))
    };
    if (active) out.auto = p.auto === true;
    if (active) out.outs = Math.max(0, Math.min(3, Math.floor(num(p.outs, 0)))); // 외주 쓴 횟수
    if (num(p.boost, 1) > 1) out.boost = Math.min(2, num(p.boost, 1)); // 급한 의뢰 보상 배수
    if (active) { out.done = Math.max(0, Math.min(out.work, done)); out.left = Math.max(1, Math.floor(num(p.left, out.deadline))); }
    return out;
  }
  function sanitizeProjects(raw, fallback) {
    if (!raw || typeof raw !== 'object') return fallback;
    const clean = function (list, active) {
      return (Array.isArray(list) ? list : []).map(function (p) { return cleanProject(p, active); })
        .filter(Boolean).slice(0, active ? 2 : 3);
    };
    return {
      active: clean(raw.active, true),
      offers: clean(raw.offers, false),
      nextOfferIn: Math.max(1, Math.floor(num(raw.nextOfferIn, 8))),
      nextId: Math.max(1, Math.floor(num(raw.nextId, 1))),
      auto: raw.auto === true,
      autoRest: raw.autoRest === true
    };
  }

  // 저장된 상태를 불러옵니다 (없으면 null)
  function load() {
    try {
      const text = localStorage.getItem(SAVE_KEY);
      if (!text) return null;
      return sanitize(JSON.parse(text));
    } catch (e) {
      return null;
    }
  }

  // 설정 불러오기 (게임 진행과 따로 저장되어 초기화해도 유지)
  function loadSettings() {
    const out = Object.assign({}, DEFAULT_SETTINGS);
    try {
      const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (typeof raw.sound === 'boolean') out.sound = raw.sound;
        ['incomeSound', 'alertOnly'].forEach(function (k) {
          if (typeof raw[k] === 'boolean') out[k] = raw[k];
        });
        if (typeof raw.compactNumbers === 'boolean') out.compactNumbers = raw.compactNumbers;
        if (typeof raw.settlementPopup === 'boolean') out.settlementPopup = raw.settlementPopup;
        out.volume = Math.max(0, Math.min(1, num(raw.volume, out.volume)));
        out.newsSeen = Math.max(0, Math.floor(num(raw.newsSeen, 0)));
        if (raw.lang === 'ko' || raw.lang === 'en') out.lang = raw.lang;
      }
    } catch (e) { /* 기본값 사용 */ }
    return out;
  }
  function saveSettings(st) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(st)); } catch (e) { /* 무시 */ }
  }

  // 개발용: 저장 데이터 완전히 지우기
  function clear() {
    try {
      localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem(BACKUP_KEY);
    } catch (e) { /* 무시 */ }
  }

  // 개발용: 마지막 저장 시간을 과거로 옮겨 오프라인 보상을 테스트
  function shiftLastSaved(deltaMs) {
    try {
      const text = localStorage.getItem(SAVE_KEY);
      if (!text) return false;
      const data = JSON.parse(text);
      data.lastSaved = num(data.lastSaved, Date.now()) + deltaMs;
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---------- 저장 코드 (다른 기기·브라우저로 옮기거나 백업할 때) ----------
  //   "LL1." + 저장 데이터(JSON)를 base64로 바꾼 글자. 한글도 깨지지 않게 UTF-8로 바꿔서 처리
  function exportCode(s) {
    const json = JSON.stringify(toData(s));
    return 'LL1.' + btoa(unescape(encodeURIComponent(json)));
  }
  // 코드를 읽어 안전한 상태로 고쳐서 돌려줌 (잘못된 코드면 null)
  function importCode(text) {
    try {
      const t = String(text || '').trim().replace(/\s+/g, '');
      if (t.indexOf('LL1.') !== 0) return null;
      const json = decodeURIComponent(escape(atob(t.slice(4))));
      return sanitize(JSON.parse(json));
    } catch (e) {
      return null;
    }
  }

  LL.Save = {
    SAVE_KEY: SAVE_KEY,
    exportCode: exportCode,
    importCode: importCode,
    isAvailable: isAvailable,
    save: save,
    backup: backup,
    load: load,
    clear: clear,
    shiftLastSaved: shiftLastSaved,
    loadSettings: loadSettings,
    saveSettings: saveSettings
  };
})(window.LL);
