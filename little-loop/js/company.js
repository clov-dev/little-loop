/* =========================================================
   company.js — 회사 운영 시스템 (2단계)
   - 프로젝트(의뢰): 수락하면 매일 "직원 수만큼" 막대가 차고,
     기한 안에 다 채우면 큰 보상과 평판을 얻습니다.
   - 직군(개발/디자인/영업)은 의자 색만 다른 꾸미기 요소입니다.
   - 날짜와 반기 결산: 수익 주기 1번 = 1주, 4주 = 한 달, 6개월마다 결산
   - 직원 경험치: 매주 모든 직원이 1씩 쌓아 레벨이 오름
   - 업적: 해낸 일을 기록하고 작은 보너스를 줌
   - 컨디션: 프로젝트를 하면 떨어지고, 쉬면 회복. 낮으면 일이 느려짐
   화면(DOM)은 건드리지 않고 상태만 바꿉니다. 결과는 "이벤트" 목록으로 돌려줍니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  const E = LL.Economy;

  // ---------- 수정하기 쉬운 수치 ----------
  const CFG = {
    WORK_PER_EMPLOYEE: 10,   // 직원 1명이 1주(주기)에 하는 일의 양
    REWARD_PER_WEEK: 0.6,    // 보상 = 한 번의 수익 × 걸리는 주 수 × 0.6 × 종류 보너스
    REP_PER_WEEK: 0.35,      // 평판 = 걸리는 주 수 × 0.35 × (1 + 0.75 × 등급) × 종류 보너스
    AUTO_RANK: 2,            // 자동 수락이 열리는 회사 등급 (2 = 중소기업)
    AUTO_REST: 40,           // 자동 수락은 컨디션이 이 % 아래면 쉬어 감
    AUTO_RESUME: 80,         // 쉬다가 이 %가 되면 다시 맡음
    OUTSOURCE_RATE: 0.25,    // 외주 한 번에 앞당기는 진행률
    OUTSOURCE_MAX: 3,        // 프로젝트 하나에 외주는 3번까지
    OUTSOURCE_GROWTH: 1.5,   // 외주를 한 번 쓸 때마다 다음 외주 비용 × 1.5
    EVENT_MIN: 16,           // 이벤트 카드는 16~24주(약 2~3분)마다 하나
    EVENT_MAX: 24,
    EVENT_LIFE: 16,          // 고르지 않으면 16주 뒤에 사라짐
    OFFER_INTERVAL: 8,       // 몇 주마다 새 의뢰가 들어오는지
    MAX_OFFERS: 3,           // 의뢰 목록 최대 개수
    WEEKS_PER_MONTH: 4,
    SETTLE_MONTHS: 6,        // 몇 달마다 결산하는지 (6 = 반기, 24주 ≈ 3분)
    MONTH_BASE_REP: 3,       // 결산마다 꾸준히 운영하면 받는 기본 평판
    MONTH_BONUS_RATE: 0.05,  // 결산 보너스 = 기간 매출 × 5% × 완료 프로젝트 수(최대 3)
    ACHIEVEMENT_REWARD: 5    // 업적 보상 = 한 번의 수익 × 5
  };

  // 직군
  const ROLES = {
    dev:    { name: LL.t('개발자'), short: LL.t('개발'), color: '#4f8783', desc: LL.t('홈페이지·앱·시스템 개발을 맡아요') },
    design: { name: LL.t('디자이너'), short: LL.t('디자인'), color: '#d39a2c', desc: LL.t('로고·화면·브랜드 디자인을 맡아요') },
    sales:  { name: LL.t('영업 담당'), short: LL.t('영업'), color: '#c0573e', desc: LL.t('영업·고객 관리를 맡아요') }
  };
  const ROLE_IDS = ['dev', 'design', 'sales'];

  // 프로젝트 길이: 단기·보통·장기
  //   weeks: 컨디션이 좋을 때 걸리는 주 수, deadline: 기한 배수, bonus: 보상·평판 배수, chance: 나올 확률
  //   길수록 기한 여유는 적지만 주당 보상·평판이 더 많아요
  const KINDS = {
    short:  { name: LL.t('단기'), weeks: 12, deadline: 2.0, bonus: 1.0,  chance: 0.4 },
    normal: { name: LL.t('보통'), weeks: 24, deadline: 1.8, bonus: 1.15, chance: 0.4 },
    long:   { name: LL.t('장기'), weeks: 48, deadline: 1.5, bonus: 1.3,  chance: 0.2 }
  };
  const KIND_IDS = ['short', 'normal', 'long'];
  function pickKind() {
    let r = Math.random();
    for (let i = 0; i < KIND_IDS.length; i++) {
      r -= KINDS[KIND_IDS[i]].chance;
      if (r < 0) return KIND_IDS[i];
    }
    return 'normal';
  }

  // 프로젝트 이름에 쓰는 일의 종류 (이름만 다르고 규칙은 같아요)
  const PROJECT_TYPES = [LL.t('홈페이지 제작'), LL.t('로고 디자인'), LL.t('쇼핑몰 구축'), LL.t('광고 캠페인'), LL.t('사내 시스템 개발'),
    LL.t('브랜드 리뉴얼'), LL.t('시장 조사'), LL.t('모바일 앱 개발'), LL.t('전시회 부스 운영')];
  // 회사 등급이 오를수록 더 큰 고객이 찾아옴
  const CLIENTS = [
    [LL.t('동네 빵집'), LL.t('꽃집'), LL.t('분식집'), LL.t('동네 학원')],
    [LL.t('카페 체인'), LL.t('헬스클럽'), LL.t('작은 출판사'), LL.t('여행사')],
    [LL.t('지역 병원'), LL.t('온라인 쇼핑몰'), LL.t('스타트업'), LL.t('중고차 매장')],
    [LL.t('지역 은행'), LL.t('중견 제조사'), LL.t('프랜차이즈 본사'), LL.t('게임 회사')],
    [LL.t('대형 유통사'), LL.t('글로벌 IT 기업'), LL.t('항공사'), LL.t('방송국')]
  ];

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function round10(n) { return Math.max(10, Math.round(n / 10) * 10); }

  // ---------- 계산 도우미 ----------
  function roleCount(s, role) {
    return s.staffRoles.filter(function (r) { return r === role; }).length;
  }
  // 동시에 진행할 수 있는 프로젝트 수 (중소기업부터 2개)
  function maxActive(s) { return E.getRankIndex(s) >= 2 ? 2 : 1; }
  // 컨디션이 낮으면 일이 느려짐 (100% → 1배, 0% → 0.4배)
  function conditionFactor(s) { return 0.4 + 0.6 * s.condition / 100; }
  // 1주에 하는 일의 양 = 직원 수 × 10 × 컨디션
  function workPerDay(s) { return s.employees * CFG.WORK_PER_EMPLOYEE * conditionFactor(s) * (1 + (LL.Zoo ? LL.Zoo.bonus(s, 'project') : 0)); }
  // 컨디션 회복을 돕는 시설과 레벨당 회복력 (화면 설명에도 사용)
  const RECOVERY_FACILITIES = { pantry: 0.5, lounge: 0.7, gym: 1.0 };
  // 시설이 주는 컨디션 회복력 (탕비실·휴게 라운지·헬스장)
  function recoveryPower(s) {
    return E.facilityLevel(s, 'pantry') * 0.5 + E.facilityLevel(s, 'lounge') * 0.7 + E.facilityLevel(s, 'gym') * 1.0;
  }
  // 프로젝트 중 1주에 떨어지는 컨디션 (시설이 많을수록 덜 떨어짐)
  // 카페 디저트가 있으면 소모가 더 줄어듦
  function drain(rec, s) { return Math.max(0, 0.8 - rec * 0.25) * (s && LL.Cafe ? LL.Cafe.drainFactor(s) : 1); }
  // 1주 동안의 컨디션 변화 (화면 표시용)
  function conditionDelta(s) {
    const rec = recoveryPower(s);
    return s.projects.active.length > 0 ? -drain(rec, s) : 3 + rec;
  }

  // 날짜 표시: "3월 2주"  (days = 지난 주 수). 연차는 화면에 안 보이고 기록 탭에만
  function dateText(s) {
    const month0 = Math.floor(s.days / CFG.WEEKS_PER_MONTH);
    const week = s.days % CFG.WEEKS_PER_MONTH + 1;
    // 영어: "Mar · Wk 2"
    if (LL.isEn()) return EN_MONTHS[month0 % 12] + ' · Wk ' + week;
    return (month0 % 12 + 1) + '월 ' + week + '주';
  }
  const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // 결산 이름: "상반기" / "하반기" (영어: First half / Second half)
  function periodLabel(weeks) {
    const month0 = Math.floor(weeks / CFG.WEEKS_PER_MONTH);
    if (LL.isEn()) return month0 % 12 < 6 ? 'First half' : 'Second half';
    return month0 % 12 < 6 ? '상반기' : '하반기';
  }
  // 창립 후 꽉 채운 햇수 / "N년 M개월"
  const WEEKS_PER_YEAR = CFG.WEEKS_PER_MONTH * 12;
  function foundedYears(s) { return Math.floor(s.days / WEEKS_PER_YEAR); }
  function foundedText(s) {
    const y = foundedYears(s), m = Math.floor((s.days % WEEKS_PER_YEAR) / CFG.WEEKS_PER_MONTH);
    if (LL.isEn()) return y > 0 ? y + ' yr ' + m + ' mo' : m + ' mo';
    return y > 0 ? y + '년 ' + m + '개월' : m + '개월';
  }
  // 창립 기념일: 업적으로 남고 💎를 줌 (1년 ≈ 6분 플레이)
  const ANNIVERSARIES = [1, 10, 25, 50, 100];
  function nextAnniversary(s) {
    const y = foundedYears(s);
    for (let i = 0; i < ANNIVERSARIES.length; i++) if (ANNIVERSARIES[i] > y) return ANNIVERSARIES[i];
    return 0;
  }
  const WEEKS_PER_SETTLE = CFG.WEEKS_PER_MONTH * CFG.SETTLE_MONTHS;

  // 돈을 벌 때 통계(총 번 돈)도 함께 올림
  function earn(s, amount) {
    if (!(amount > 0)) return;
    s.money += amount;
    s.stats.earned += amount;
  }

  // ---------- 의뢰 만들기 ----------
  // 일의 양 = 직원 수 × 10 × 걸리는 주 수 → 컨디션이 좋으면 딱 그 주 수만에 끝남
  function workFor(s, weeks) { return round10(s.employees * CFG.WORK_PER_EMPLOYEE * weeks); }
  function kindOf(o) { return KINDS[o.kind] || KINDS.normal; }
  function makeOffer(s) {
    const rank = E.getRankIndex(s);
    const client = pick(CLIENTS[Math.min(rank, CLIENTS.length - 1)]);
    const kind = pickKind();
    const k = KINDS[kind];
    const weeks = Math.round(k.weeks * (0.9 + Math.random() * 0.2)); // ±10%만 흔들림
    return {
      id: s.projects.nextId++,
      title: client + ' ' + pick(PROJECT_TYPES),
      kind: kind,
      weeks: weeks,
      work: workFor(s, weeks),
      deadline: Math.ceil(weeks * k.deadline)
    };
  }

  // 보상·평판은 "걸리는 주 수"에 비례 → 길이가 같으면 거의 같은 값
  //   지금 수익·등급 기준으로 계산하고, 수락하는 순간 고정됨
  function rewardFor(s, offer) {
    const policy = 1 + (LL.CityHall ? LL.CityHall.bonus(s, 'project') : 0); // 시청 정책 "청년 창업"
    return round10(E.getIncomePerCycle(s) * offer.weeks * CFG.REWARD_PER_WEEK * kindOf(offer).bonus * (offer.boost || 1) * policy);
  }
  function repFor(s, offer) {
    const rank = E.getRankIndex(s);
    return Math.max(1, Math.round(offer.weeks * CFG.REP_PER_WEEK * (1 + 0.75 * rank) * kindOf(offer).bonus));
  }

  // 처음 시작할 때 의뢰 2개 준비
  function ensureOffers(s) {
    while (s.projects.offers.length < 2 && s.projects.active.length === 0 && s.completedProjects === 0) {
      s.projects.offers.push(makeOffer(s));
    }
  }

  // 의뢰 수락
  function accept(s, id) {
    const idx = s.projects.offers.findIndex(function (o) { return o.id === id; });
    if (idx < 0) return { ok: false, message: LL.t('이미 사라진 의뢰입니다') };
    if (s.projects.active.length >= maxActive(s)) {
      return { ok: false, message: LL.t('진행 중인 프로젝트가 가득 찼어요{0}', [maxActive(s) < 2 ? LL.t(' (중소기업부터 2개)') : '']) };
    }
    const offer = s.projects.offers.splice(idx, 1)[0];
    start(s, offer, false);
    return { ok: true, message: LL.t('"{0}" 프로젝트를 시작했어요', [offer.title]) };
  }
  // 의뢰를 진행 중으로 옮김: 보상·평판·일의 양을 지금 기준으로 고정
  function start(s, offer, auto) {
    offer.reward = rewardFor(s, offer);
    offer.rep = repFor(s, offer);
    // 일의 양도 수락하는 순간의 직원 수로 다시 맞춤 (오래된 작은 의뢰로 쉽게 버는 것 방지)
    offer.work = workFor(s, offer.weeks);
    s.projects.active.push(Object.assign({}, offer, { done: 0, left: offer.deadline, auto: !!auto }));
  }

  // 컨디션이 줄어드는 것까지 계산해서 기한 안에 끝낼 수 있는지 미리 확인
  function canFinish(s, o) {
    const work = workFor(s, o.weeks), d = drain(recoveryPower(s), s);
    let c = s.condition, done = 0;
    for (let w = 0; w < o.deadline; w++) {
      done += s.employees * CFG.WORK_PER_EMPLOYEE * (0.4 + 0.6 * c / 100);
      if (done >= work) return true;
      c = Math.max(0, c - d);
    }
    return false;
  }

  // ---------- 외주: 남는 돈으로 프로젝트 앞당기기 ----------
  //   비용 = 한 번의 수익 × 걸리는 주 수 × 0.4 × 1.5^(쓴 횟수) → 쓸수록 1.5배씩 비싸짐 (1 → 1.5 → 2.25배)
  //   평판은 여전히 프로젝트를 끝내야만 얻음 (돈만으로 등급을 사지 못하게)
  function outsourceCost(s, p) {
    return round10(E.getIncomePerCycle(s) * (p.weeks || 24) * 0.4 * Math.pow(CFG.OUTSOURCE_GROWTH, p.outs || 0));
  }
  function canOutsource(s, p) {
    return (p.outs || 0) < CFG.OUTSOURCE_MAX && p.done < p.work && s.money >= outsourceCost(s, p);
  }
  function outsource(s, id) {
    const p = s.projects.active.find(function (x) { return x.id === id; });
    if (!p) return { ok: false, message: LL.t('이미 끝난 프로젝트예요') };
    if ((p.outs || 0) >= CFG.OUTSOURCE_MAX) return { ok: false, message: LL.t('외주는 프로젝트마다 {0}번까지예요', [CFG.OUTSOURCE_MAX]) };
    const cost = outsourceCost(s, p);
    if (s.money < cost) return { ok: false, message: LL.t('돈이 {0} 부족해요', [Math.ceil(cost - s.money)]) };
    s.money -= cost;
    p.outs = (p.outs || 0) + 1;
    p.done = Math.min(p.work, p.done + p.work * CFG.OUTSOURCE_RATE);
    return { ok: true, message: LL.t('외주 맡김! "{0}" +{1}%', [p.title, Math.round(CFG.OUTSOURCE_RATE * 100)]) };
  }

  // ---------- 자동 수락 (중소기업부터) ----------
  function autoUnlocked(s) { return E.getRankIndex(s) >= CFG.AUTO_RANK; }
  // 자동은 "한 번에 하나"만 맡음. 컨디션이 낮으면 쉬었다가 다시 시작
  //   기한 안에 끝낼 수 있는 의뢰 중 보상이 가장 큰 것을 고름
  function autoPick(s) {
    const pj = s.projects;
    if (!pj.auto || !autoUnlocked(s) || !pj.offers.length) return null;
    if (pj.active.length >= maxActive(s)) return null;
    if (pj.active.some(function (p) { return p.auto; })) return null;
    // 컨디션이 40% 아래로 떨어지면 80%까지 쉬었다가 다시 시작
    if (pj.autoRest) { if (s.condition >= CFG.AUTO_RESUME) pj.autoRest = false; else return null; }
    if (s.condition < CFG.AUTO_REST) { pj.autoRest = true; return null; }
    let best = null;
    pj.offers.forEach(function (o) {
      if (!canFinish(s, o)) return;
      if (!best || rewardFor(s, o) > rewardFor(s, best)) best = o;
    });
    if (!best) return null;
    pj.offers.splice(pj.offers.indexOf(best), 1);
    start(s, best, true);
    return best;
  }

  // 진행 중인 프로젝트 포기
  function abandon(s, id) {
    const idx = s.projects.active.findIndex(function (p) { return p.id === id; });
    if (idx < 0) return { ok: false, message: LL.t('이미 끝난 프로젝트입니다') };
    const p = s.projects.active.splice(idx, 1)[0];
    return { ok: true, message: LL.t('"{0}" 프로젝트를 포기했어요', [p.title]) };
  }

  // 예상 남은 날 수 (지금 인원·컨디션 기준)
  function estimateDays(s, project) {
    const left = project.work - (project.done || 0);
    return left <= 0 ? 0 : Math.ceil(left / workPerDay(s));
  }

  // ---------- 하루(=수익 주기 1번)가 지날 때마다 ----------
  //   days: 지난 날 수 (보통 1, 탭이 멈췄다 돌아오면 여러 날)
  //   반환: 이벤트 목록 [{type:'done'|'fail'|'offer'|'month'|'rankUp', ...}]
  function tick(s, days) {
    const events = [];
    let rentTotal = 0, rentTimes = 0; // 이번에 받은 아파트 월세 (여러 달이면 합침)
    const rankBefore = E.getRankIndex(s);
    const n = Math.min(days, 3000); // 너무 긴 시간은 잘라서 계산
    // 직원 경험치: 일한 주 수만큼 쌓임 → 레벨이 오른 직원 수를 셈
    let levelUps = 0;
    for (let i = 0; i < s.employees; i++) {
      const before = E.staffLevel(s.staffXp[i] || 0);
      s.staffXp[i] = (s.staffXp[i] || 0) + n;
      levelUps += E.staffLevel(s.staffXp[i]) - before;
    }
    if (levelUps > 0) events.push({ type: 'levelUp', count: levelUps });
    for (let d = 0; d < n; d++) {
      const working = s.projects.active.length > 0;

      // 1) 프로젝트 진행
      for (let i = s.projects.active.length - 1; i >= 0; i--) {
        const p = s.projects.active[i];
        p.done = Math.min(p.work, p.done + workPerDay(s));
        const finished = p.done >= p.work;
        p.left -= 1;
        if (finished) {
          s.projects.active.splice(i, 1);
          earn(s, p.reward);
          s.reputation += p.rep;
          s.completedProjects += 1;
          s.monthStats.projects += 1;
          s.monthStats.rep += p.rep;
          s.monthStats.revenue += p.reward;
          events.push({ type: 'done', project: p });
        } else if (p.left <= 0) {
          s.projects.active.splice(i, 1);
          s.stats.failed += 1;
          events.push({ type: 'fail', project: p });
        }
      }

      // 2) 컨디션
      const rec = recoveryPower(s);
      if (working) s.condition -= drain(rec, s);
      else s.condition += 3 + rec;
      s.condition = Math.max(0, Math.min(100, s.condition));

      // 3) 새 의뢰
      s.projects.nextOfferIn -= 1;
      if (s.projects.nextOfferIn <= 0) {
        s.projects.nextOfferIn = CFG.OFFER_INTERVAL;
        if (s.projects.offers.length < CFG.MAX_OFFERS) {
          s.projects.offers.push(makeOffer(s));
          events.push({ type: 'offer' });
        }
      }

      // 4) 자동 수락
      const picked = autoPick(s);
      if (picked) events.push({ type: 'autoAccept', project: picked });

      // 5) 이벤트 카드
      const card = eventTick(s);
      if (card) events.push(card);

      // 6) 날짜와 반기 결산
      s.days += 1;
      // 7) 아파트 월세 (4주마다 한 번에)
      if (LL.Apartment) { const r = LL.Apartment.weekTick(s); if (r > 0) { rentTotal += r; rentTimes += 1; s.monthStats.revenue += r; s.stats.rents = (s.stats.rents || 0) + 1; } }
      if (s.days % WEEKS_PER_SETTLE === 0) events.push({ type: 'month', settlement: closeMonth(s) });
    }
    if (rentTotal > 0) events.push({ type: 'rent', amount: rentTotal, times: rentTimes });
    const rankAfter = E.getRankIndex(s);
    if (rankAfter > rankBefore) events.push({ type: 'rankUp', rank: rankAfter });
    return events;
  }

  // 결산 기간 마감: 기본 평판을 주고, 성과 보너스는 결산 창에서 "받기"를 눌러야 지급
  function closeMonth(s) {
    // 확인하지 않은 지난 결산이 있으면 그 보너스는 먼저 자동 지급
    if (s.pendingSettlement) earn(s, s.pendingSettlement.bonus);
    const st = s.monthStats;
    s.reputation += CFG.MONTH_BASE_REP;
    const settlement = {
      label: periodLabel(s.days - 1),
      revenue: Math.floor(st.revenue),
      projects: st.projects,
      rep: st.rep + CFG.MONTH_BASE_REP,
      bonus: Math.floor(st.revenue * CFG.MONTH_BONUS_RATE * Math.min(st.projects, 3)),
      // 완료한 프로젝트 1개마다 💎 1개 (최대 3) + 시청 정책 "문화 행사"
      gems: Math.min(st.projects, 3) + (LL.CityHall ? LL.CityHall.bonus(s, 'settle') : 0)
    };
    s.gems += settlement.gems;
    s.pendingSettlement = settlement;
    s.monthStats = { revenue: 0, projects: 0, rep: 0 };
    return settlement;
  }

  // 결산 보너스 받기 (중복 지급 방지)
  function claimSettlement(s) {
    const st = s.pendingSettlement;
    if (!st) return 0;
    s.pendingSettlement = null;
    earn(s, st.bonus);
    return st.bonus;
  }

  // ---------- 이벤트 카드 ----------
  //   가끔 회사에 일이 생기고, 둘 중 하나를 고름. 고르기 전에 결과가 다 보임
  //   효과 종류 (choice 안의 값)
  //     money: 한 번의 수익 × 이 값 (음수면 비용), cond: 컨디션 ±, rep: 평판 +
  //     proj: 진행 중 프로젝트 진행률 ± (0.2 = 20%), xp: 모든 직원 경험치 +주
  //     offer: 보상이 큰 급한 단기 의뢰 추가, cut: 진행 중 프로젝트 보상 × (1 - cut)
  //     luck: 이 확률로만 효과가 생김
  //     rent: 아파트 월세 × 이 값 (needApt: 입주한 세대가 있을 때만 나오는 카드)
  const EVENTS = [
    { id: 'overtime', title: LL.t('야근 자청'), text: LL.t('직원들이 프로젝트를 빨리 끝내자며 야근을 하겠대요.'), needProject: true,
      choices: [{ label: LL.t('허락하기'), proj: 0.2, cond: -15 }, { label: LL.t('칼퇴시키기'), cond: 10 }] },
    { id: 'dinner', title: LL.t('회식 제안'), text: LL.t('팀장이 다 같이 회식을 하자고 하네요.'),
      choices: [{ label: LL.t('회식 가자!'), money: -4, cond: 25 }, { label: LL.t('이번엔 넘어가기'), cond: 0 }] },
    { id: 'rush', title: LL.t('급한 의뢰'), text: LL.t('단골 고객이 급한 일을 맡기고 싶대요. 보상은 두둑해요.'),
      choices: [{ label: LL.t('받기'), offer: true }, { label: LL.t('정중히 거절'), rep: 1 }] },
    { id: 'investor', title: LL.t('투자 제안'), text: LL.t('투자자가 돈을 넣겠대요. 대신 실적 압박이 있어요.'),
      choices: [{ label: LL.t('투자 받기'), money: 10, cond: -15 }, { label: LL.t('거절하기'), rep: 2 }] },
    { id: 'seminar', title: LL.t('업계 세미나'), text: LL.t('업계 세미나에서 발표를 부탁받았어요.'),
      choices: [{ label: LL.t('발표하기'), rep: 5, cond: -10 }, { label: LL.t('쉬기'), cond: 10 }] },
    { id: 'training', title: LL.t('사내 교육'), text: LL.t('외부 강사를 불러 교육을 할 수 있어요.'),
      choices: [{ label: LL.t('교육하기'), money: -4, xp: 4 }, { label: LL.t('이번엔 넘어가기'), cond: 0 }] },
    { id: 'complaint', title: LL.t('고객 불만'), text: LL.t('진행 중인 프로젝트의 고객이 불만을 말해요.'), needProject: true,
      choices: [{ label: LL.t('다시 만들기'), proj: -0.1, rep: 3 }, { label: LL.t('할인해 주기'), cut: 0.2 }] },
    { id: 'raffle', title: LL.t('경품 응모'), text: LL.t('거래처 행사에서 경품 응모권을 받았어요.'),
      choices: [{ label: LL.t('응모하기'), money: 8, luck: 0.5 }, { label: LL.t('동료에게 양보'), cond: 5 }] },
    { id: 'cat', title: LL.t('사무실 고양이'), text: LL.t('길고양이가 사무실에 들어왔어요!'),
      choices: [{ label: LL.t('같이 지내기'), cond: 15 }, { label: LL.t('보호소에 데려다주기'), rep: 2 }] },
    { id: 'press', title: LL.t('취재 요청'), text: LL.t('지역 신문이 회사를 취재하고 싶대요.'),
      choices: [{ label: LL.t('인터뷰하기'), rep: 3, cond: -5 }, { label: LL.t('광고비 내고 크게 싣기'), money: -3, rep: 6 }] },
    // 아파트 입주민 이벤트 (입주한 세대가 있을 때만)
    { id: 'noise', title: LL.t('층간소음 민원'), text: LL.t('아파트에 층간소음 민원이 들어왔어요.'), needApt: true,
      choices: [{ label: LL.t('직접 중재하기'), money: -1, rent: 1 }, { label: LL.t('안내문 붙이기'), rep: 3 }] },
    { id: 'newlywed', title: LL.t('신혼부부 입주'), text: LL.t('신혼부부가 이사 와서 떡을 돌렸어요.'), needApt: true,
      choices: [{ label: LL.t('다 같이 축하하기'), cond: 15 }, { label: LL.t('관리비 깎아 주기'), money: -1, rent: 2 }] },
    { id: 'festival', title: LL.t('단지 축제'), text: LL.t('입주민들이 단지 축제를 열자고 해요.'), needApt: true,
      choices: [{ label: LL.t('축제 열기'), money: -3, rent: 3, cond: 10 }, { label: LL.t('이번엔 넘어가기'), cond: 0 }] }
  ];
  function findEvent(id) { return EVENTS.find(function (e) { return e.id === id; }) || null; }

  // 대기업(최고 등급)이 되면 평판을 더 쓸 곳이 없어서, 이벤트의 평판 보상은 💎로 바꿔 줌 (평판 3 → 💎 1)
  function repAsGems(s, c) {
    if (!c.rep || E.getRankIndex(s) < E.CONFIG.RANKS.length - 1) return 0;
    return Math.ceil(c.rep / 3);
  }

  // 효과 → 화면에 보일 짧은 글 ("돈 +1,200 · 컨디션 -15")
  function choiceText(s, c, fmt) {
    const f = fmt || function (n) { return String(n); };
    const inc = E.getIncomePerCycle(s);
    const parts = [];
    if (c.money) parts.push(LL.t('돈 {0}{1}', [c.money > 0 ? '+' : '-', f(round10(inc * Math.abs(c.money)))]));
    if (c.cond) parts.push(LL.t('컨디션 {0}{1}', [c.cond > 0 ? '+' : '', c.cond]));
    const gems = repAsGems(s, c);
    if (gems) parts.push('💎 +' + gems);
    else if (c.rep) parts.push(LL.t('평판 +{0}', [c.rep]));
    if (c.proj) parts.push(LL.t('프로젝트 {0}{1}%', [c.proj > 0 ? '+' : '', Math.round(c.proj * 100)]));
    if (c.xp) parts.push(LL.t('직원 경험치 +{0}주', [c.xp]));
    if (c.offer) parts.push(LL.t('큰 단기 의뢰 (보상 ×1.5)'));
    if (c.cut) parts.push(LL.t('보상 -{0}%', [Math.round(c.cut * 100)]));
    if (c.rent && LL.Apartment) parts.push(LL.t('월세 {0}번분 +{1}', [c.rent, f(round10(LL.Apartment.rent(s) * c.rent))]));
    let text = parts.join(' · ') || LL.t('변화 없음');
    if (c.luck) text = LL.t('{0}% 확률로 {1}', [Math.round(c.luck * 100), text]);
    return text;
  }
  // 돈이 모자라면 고를 수 없음
  function choiceCost(s, c) { return c.money < 0 ? round10(E.getIncomePerCycle(s) * -c.money) : 0; }

  // 매주: 다음 이벤트까지 세고, 떠 있는 카드는 남은 주를 줄임
  function eventTick(s) {
    if (s.event) {
      s.event.left -= 1;
      if (s.event.left <= 0) s.event = null; // 고르지 않으면 조용히 사라짐
      return null;
    }
    s.nextEventIn -= 1;
    if (s.nextEventIn > 0) return null;
    s.nextEventIn = CFG.EVENT_MIN + Math.floor(Math.random() * (CFG.EVENT_MAX - CFG.EVENT_MIN + 1));
    const hasProject = s.projects.active.length > 0;
    const hasTenants = !!(LL.Apartment && LL.Apartment.hasTenants(s));
    const list = EVENTS.filter(function (e) { return (!e.needProject || hasProject) && (!e.needApt || hasTenants) && e.id !== s.lastEvent; });
    const ev = pick(list);
    s.event = { id: ev.id, left: CFG.EVENT_LIFE };
    s.lastEvent = ev.id;
    return { type: 'eventCard', event: ev };
  }

  // 카드에서 하나를 고름. 반환: { ok, message, levelUps }
  function chooseEvent(s, index, fmt) {
    const ev = s.event && findEvent(s.event.id);
    const c = ev && ev.choices[index];
    if (!c) return { ok: false, message: LL.t('이미 지나간 이벤트예요') };
    const cost = choiceCost(s, c);
    if (cost > s.money) return { ok: false, message: LL.t('돈이 {0} 부족해요', [Math.ceil(cost - s.money)]) };
    s.event = null;
    s.stats.events = (s.stats.events || 0) + 1;
    if (c.luck && Math.random() >= c.luck) return { ok: true, message: LL.t('아쉽게도 꽝이에요!'), lucky: false };
    const inc = E.getIncomePerCycle(s);
    if (c.money > 0) earn(s, round10(inc * c.money));
    if (c.money < 0) s.money -= cost;
    if (c.cond) s.condition = Math.max(0, Math.min(100, s.condition + c.cond));
    if (c.rent && LL.Apartment) earn(s, round10(LL.Apartment.rent(s) * c.rent));
    const gems = repAsGems(s, c);
    if (gems) s.gems = (s.gems || 0) + gems;
    else if (c.rep) s.reputation += c.rep;
    s.projects.active.forEach(function (p) {
      if (c.proj) p.done = Math.max(0, Math.min(p.work - 1, p.done + p.work * c.proj));
      if (c.cut) p.reward = round10(p.reward * (1 - c.cut));
    });
    let levelUps = 0;
    if (c.xp) {
      for (let i = 0; i < s.employees; i++) {
        const before = E.staffLevel(s.staffXp[i] || 0);
        s.staffXp[i] = (s.staffXp[i] || 0) + c.xp;
        levelUps += E.staffLevel(s.staffXp[i]) - before;
      }
    }
    if (c.offer) {
      const o = makeOffer(s);
      o.kind = 'short';
      o.weeks = KINDS.short.weeks;
      o.work = workFor(s, o.weeks);
      o.deadline = Math.ceil(o.weeks * KINDS.short.deadline);
      o.boost = 1.5;
      o.title = LL.t('[급] {0}', [o.title]);
      if (s.projects.offers.length >= CFG.MAX_OFFERS) s.projects.offers.shift();
      s.projects.offers.push(o);
    }
    return { ok: true, message: ev.title + ': ' + choiceText(s, c, fmt), levelUps: levelUps, lucky: !!c.luck };
  }

  // ---------- 업적 ----------
  //   check(s): 달성했는지. 이미 하고 있는 일을 해내면 자동으로 달성
  const ACHIEVEMENTS = [
    { id: 'hire2',    name: LL.t('첫 동료'),       desc: LL.t('직원 2명'),              check: function (s) { return s.employees >= 2; } },
    { id: 'hire10',   name: LL.t('북적이는 사무실'), desc: LL.t('직원 10명'),             check: function (s) { return s.employees >= 10; } },
    { id: 'hire30',   name: LL.t('빈자리 없음'),    desc: LL.t('직원 30명'),             check: function (s) { return s.employees >= 30; } },
    { id: 'desk5',    name: LL.t('최고의 책상'),    desc: LL.t('책상 Lv.5'),             check: function (s) { return s.deskLevel >= 5; } },
    { id: 'facility', name: LL.t('첫 시설'),       desc: LL.t('시설 하나 해금'),         check: function (s) { return E.FACILITY_IDS.some(function (id) { return E.facilityLevel(s, id) > 0; }); } },
    { id: 'facAll',   name: LL.t('시설 수집가'),    desc: LL.t('시설 10개 모두 해금'),     check: function (s) { return E.FACILITY_IDS.every(function (id) { return E.facilityLevel(s, id) > 0; }); } },
    { id: 'floor2',   name: LL.t('위층으로'),       desc: LL.t('2층 열기'),              check: function (s) { return s.floors >= 2; } },
    { id: 'floor5',   name: LL.t('옥상까지'),       desc: LL.t('5층 열기'),              check: function (s) { return s.floors >= 5; } },
    { id: 'proj1',    name: LL.t('첫 납품'),       desc: LL.t('프로젝트 1개 완료'),       check: function (s) { return s.completedProjects >= 1; } },
    { id: 'proj10',   name: LL.t('단골 고객'),      desc: LL.t('프로젝트 10개 완료'),      check: function (s) { return s.completedProjects >= 10; } },
    { id: 'rank2',    name: LL.t('어엿한 회사'),    desc: LL.t('중소기업 달성'),          check: function (s) { return E.getRankIndex(s) >= 2; } },
    { id: 'rank4',    name: LL.t('대기업'),        desc: LL.t('대기업 달성'),            check: function (s) { return E.getRankIndex(s) >= 4; } },
    { id: 'veteran',  name: LL.t('베테랑'),        desc: LL.t('직원 한 명 Lv.5'),        check: function (s) { return s.staffXp.some(function (x) { return E.staffLevel(x) >= 5; }); } },
    { id: 'crit',     name: LL.t('대박!'),         desc: LL.t('대박 수익 1번'),          check: function (s) { return s.stats.crits >= 1; } },
    { id: 'rich',     name: LL.t('백만장자'),       desc: LL.t('총 100만 벌기'),          check: function (s) { return s.stats.earned >= 1000000; } },
    { id: 'events10', name: LL.t('결정의 달인'),    desc: LL.t('이벤트 10번 고르기'),      check: function (s) { return (s.stats.events || 0) >= 10; } },
    { id: 'hospital', name: LL.t('개원'),          desc: LL.t('병원 개업'),              check: function (s) { return !!s.hospital; } },
    // 전통시장 (v1.4)
    { id: 'market1',  name: LL.t('첫 장보기'),      desc: LL.t('시장 가판대에서 하나 사기'), check: function (s) { return !!(s.market && s.market.bought); } },
    { id: 'petDecoAll', name: LL.t('패션 리더'),    desc: LL.t('펫 꾸미기 12개 모두'),    check: function (s) { return !!LL.Market && LL.Market.ownedPetDecos(s).length >= LL.Market.PET_DECOS.length; } },
    { id: 'townDecoAll', name: LL.t('꾸며진 마을'), desc: LL.t('마을 장식 12개 모두'),    check: function (s) { return !!LL.Market && LL.Market.ownedTownDecos(s).length >= LL.Market.TOWN_DECOS.length; } },
    // 시청 (v1.5)
    { id: 'petition1', name: LL.t('첫 민원 해결'),   desc: LL.t('시청 민원 1개 해결'),      check: function (s) { return !!(s.hall && s.hall.solved >= 1); } },
    { id: 'happy100',  name: LL.t('행복한 마을'),    desc: LL.t('주민 만족도 100%'),        check: function (s) { return !!(s.hall && s.hall.happy >= 100); } },
    // 본사 타워 (v2.0)
    { id: 'tower',     name: LL.t('리틀 루프 타워'), desc: LL.t('본사 타워 완공'),          check: function (s) { return !!LL.Tower && LL.Tower.complete(s); } }
  ].concat(ANNIVERSARIES.map(function (y) {
    return { id: 'anniv' + y, name: LL.t('창립 {0}주년', [y]), desc: LL.t('창립 후 {0}년', [y]), anniv: y,
      check: function (s) { return foundedYears(s) >= y; } };
  }));
  // 업적 보상: 보석 💎 (쉬움 5 · 보통 10 · 어려움 20)
  const ACH_GEMS = {
    hire2: 5, facility: 5, floor2: 5, proj1: 5, crit: 5,
    hire10: 10, desk5: 10, rank2: 10, events10: 10, proj10: 10, veteran: 10,
    hire30: 20, facAll: 20, floor5: 20, rank4: 20, rich: 20, hospital: 20,
    anniv1: 5, anniv10: 10, anniv25: 20, anniv50: 30, anniv100: 50,
    market1: 5, petDecoAll: 30, townDecoAll: 30,
    petition1: 5, happy100: 30,
    tower: 50
  };
  function achievementGems(id) { return ACH_GEMS[id] || 5; }
  // 새로 달성한 업적을 찾아 기록하고 💎 지급. 반환: { list: [업적...], gems: 합계 }
  function checkAchievements(s) {
    const list = ACHIEVEMENTS.filter(function (a) { return !s.achievements[a.id] && a.check(s); });
    if (!list.length) return null;
    let gems = 0;
    list.forEach(function (a) { s.achievements[a.id] = true; gems += achievementGems(a.id); });
    s.gems += gems;
    return { list: list, gems: gems };
  }

  LL.Company = {
    CFG: CFG,
    KINDS: KINDS,
    ROLES: ROLES,
    ROLE_IDS: ROLE_IDS,
    roleCount: roleCount,
    maxActive: maxActive,
    conditionFactor: conditionFactor,
    conditionDelta: conditionDelta,
    RECOVERY_FACILITIES: RECOVERY_FACILITIES,
    workPerDay: workPerDay,
    dateText: dateText,
    earn: earn,
    ACHIEVEMENTS: ACHIEVEMENTS,
    ANNIVERSARIES: ANNIVERSARIES,
    foundedYears: foundedYears,
    foundedText: foundedText,
    nextAnniversary: nextAnniversary,
    checkAchievements: checkAchievements,
    achievementGems: achievementGems,
    ensureOffers: ensureOffers,
    accept: accept,
    abandon: abandon,
    estimateDays: estimateDays,
    rewardFor: rewardFor,
    repFor: repFor,
    EVENTS: EVENTS,
    outsourceCost: outsourceCost,
    canOutsource: canOutsource,
    outsource: outsource,
    findEvent: findEvent,
    choiceText: choiceText,
    choiceCost: choiceCost,
    chooseEvent: chooseEvent,
    autoUnlocked: autoUnlocked,
    autoPick: autoPick,
    tick: tick,
    claimSettlement: claimSettlement
  };
})(window.LL);
