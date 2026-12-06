/* =========================================================
   game.js — 게임 진행 (시작, 8초 수익, 구매, 저장, 오프라인 보상)
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  const E = LL.Economy, Save = LL.Save, UI = LL.UI, Office = LL.Office, Sound = LL.Sound;
  const TabLock = LL.TabLock, Tutorial = LL.Tutorial, Company = LL.Company;
  const C = E.CONFIG;
  // 수익 주기는 서버실 레벨에 따라 바뀌므로 매번 계산
  function cycleMs() { return E.getCycleSeconds(state) * 1000; }

  let state = null;        // 현재 게임 상태
  let hasSave = false;     // 저장 데이터가 있었는지
  let storageOk = true;    // localStorage 사용 가능 여부
  let running = false;     // 시작 버튼을 눌러 게임이 진행 중인지
  let nextPayAt = 0;       // 다음 수익이 들어올 시각 (ms)
  let lastAutosaveAt = 0;
  let lastFrameAt = 0;
  let blockSave = false;   // 초기화·테스트용 새로고침 중에는 저장 금지
  let viewFloor = 0;       // 화면에 보이는 층 (0 = 1층). 저장하지 않음
  let zone = 'office';     // 보고 있는 구역: 'office' · 'hospital' · 'zoo' · 'cafe' · 'town'(마을 지도)
  let zoneBeforeMap = 'office'; // 마을 지도를 닫으면 돌아갈 구역
  let viewWard = 0;        // 병원에서 보고 있는 병동 (0 = 1병동)
  const HOSPITAL_IDS = { hospOpen: 1, nurse: 1, doctor: 1, ward: 1, equip: 1, care: 1, team: 1 };
  let settings = null;     // 소리·숫자 표시 설정
  let lockLost = false;    // 다른 탭이 게임을 가져가서 이 탭이 멈췄는지
  // 개발용 도구는 내 컴퓨터에서 열었을 때(localhost·파일)나 주소에 ?dev 가 있을 때만 보임
  //   itch.io·공유 링크로 들어온 플레이어에게는 보이지 않음
  const DEV_MODE = (function () {
    try {
      const h = location.hostname;
      return location.protocol === 'file:' || h === 'localhost' || h === '127.0.0.1' ||
        new URLSearchParams(location.search).has('dev');
    } catch (e) { return false; }
  })();
  const modalQueue = [];   // 다른 팝업이 닫힌 뒤 차례로 보여 줄 팝업 (등급 상승 등)

  // 설정을 게임 전체에 적용
  function applySettings(st) {
    settings = st;
    Sound.setEnabled(st.sound);
    Sound.setVolume(st.volume);
    // 이벤트 소리만 듣기: 이벤트·응급 소리만. 아니면 수익 소리(대박 포함)만 따로 끌 수 있음
    if (st.alertOnly) Sound.setCategories({ ui: false, income: false, crit: false, auto: false, alert: true });
    else Sound.setCategories({ ui: true, income: st.incomeSound, crit: st.incomeSound, auto: true, alert: true });
    UI.setCompactNumbers(st.compactNumbers);
  }

  // 구매 항목별 효과음 (시설은 처음 열 때 'unlock', 레벨업은 'upgrade')
  function buySound(id) {
    if (id === 'hire' || id === 'nurse' || id === 'doctor') return 'hire';
    if (id === 'expand' || id === 'ward' || id === 'hospOpen' || id === 'cafeOpen' || id === 'aptOpen' || id === 'aptFloor' || id === 'stOpen' || id === 'mkOpen' || id === 'hlOpen' || id === 'twOpen') return 'expand';
    if (id === 'aptUnit') return 'hire';
    if (E.FACILITIES[id]) return E.facilityLevel(state, id) === 1 ? 'unlock' : 'upgrade';
    return 'upgrade';
  }

  // 가장 최근 직원이 앉은 층 (새 직원이 들어갈 층)
  function latestFloor() {
    return Math.min(state.floors - 1, Math.floor((state.employees - 1) / C.DESKS_PER_FLOOR));
  }

  // ---------- 시작 ----------
  function boot() {
    Office.init(document.getElementById('officeCanvas'));
    UI.init({
      start: startGame,
      language: openLanguage,
      buy: buy,
      openMenu: openMenu,
      changeFloor: changeFloor,
      denied: denied,
      // 4번째 타일은 보고 있는 구역의 창을 엶 (회사 / 병원 / 시장)
      openSheet: function (kind) {
        Sound.play('click');
        if (kind === 'company' && zone === 'market' && state.market) { state.market.seenDay = state.market.days; UI.openSheet('market', state); }
        else if (kind === 'company' && zone === 'hall' && state.hall) UI.openSheet('hall', state, state.hall.offer.length ? 'policy' : 'petitions');
        else if (kind === 'company' && zone === 'tower') UI.openSheet('tower', state);
        else if (kind === 'company') UI.openSheet('company', state, zone === 'hospital' && state.hospital ? 'hospital' : 'company');
        // 마을·동물원에서 업그레이드: 어느 구역 것을 볼지 고르고, 그 구역으로 이동
        else if (kind === 'upgrades' && E.SHOP_ZONES.indexOf(zone) < 0) {
          UI.showZonePicker(state, function (z) {
            if (z !== 'cafe' || state.cafe) { zone = z; Office.clearParticles(); }
            UI.openSheet('upgrades', state, z);
          });
        }
        else UI.openSheet(kind, state);
      },
      acceptProject: acceptProject,
      abandonProject: abandonProject,
      openEvent: openEvent,
      openMarket: openMarket,
      openHall: openHall,
      hallPick: hallPick,
      hallSolve: hallSolve,
      replayEnding: replayEnding,
      pull: doPull,
      // tab: 'deco'를 주면 [꾸미기] 탭으로 엶 (시장 창의 "펫 꾸미기는 동물원에서" 버튼)
      openZoo: function (tab) {
        if (!LL.Zoo.unlocked(state)) { UI.toast(LL.t('대기업이 되면 동물원이 열려요'), 'error'); Sound.play('error'); return; }
        Sound.play('click');
        UI.openSheet('zoo', state, tab === 'deco' ? 'deco' : undefined);
      },
      openEmergency: openEmergency,
      // 마을 버튼: 지도 열기 ↔ 원래 구역으로
      toggleMap: function () {
        Sound.play('click');
        if (zone === 'town') zone = zoneBeforeMap;
        else { zoneBeforeMap = zone; zone = 'town'; }
        Office.clearParticles();
      },
      // 마을 지도에서 건물을 누르면 그 구역으로
      // 마을 지도 위아래로 밀기 (휠·끌기)
      scrollTown: function (dy) { if (zone === 'town' && !endingPlaying) Office.scrollTown(state, dy); },
      stageClick: function (cx, cy) {
        if (endingPlaying) { skipEnding(); return; }
        if (zone !== 'town' || !running) return;
        const id = Office.townHit(cx, cy, state);
        if (!id) return;
        // 광장: 시장 창 [광장]을 엶 (장식 놓기 · 치우기)
        if (id === 'plaza') { if (state.market) { Sound.play('click'); UI.openSheet('market', state, 'deco'); } return; }
        if (id === 'office' || (id === 'hospital' && state.hospital) || (id === 'zoo' && LL.Zoo.unlocked(state)) || (id === 'cafe' && state.cafe) || (id === 'apt' && LL.Apartment.unlocked(state)) || (id === 'station' && LL.Station.unlocked(state)) || (id === 'market' && LL.Market.unlocked(state)) || (id === 'hall' && LL.CityHall.unlocked(state)) || (id === 'tower' && LL.Tower.unlocked(state))) {
          zone = id; Office.clearParticles(); Sound.play('click'); return;
        }
        // 카페: 열 수 있으면 업그레이드 창의 카페 탭으로 (개업 버튼)
        if (id === 'cafe' && LL.Cafe.unlocked(state)) { Sound.play('click'); UI.openSheet('upgrades', state, 'cafe'); return; }
        Sound.play('error');
        if (id === 'hospital') UI.toast(LL.t('오피스를 다 채우고 대기업이 되면 병원을 열 수 있어요'), 'error');
        else if (id === 'zoo') UI.toast(LL.t('대기업이 되면 동물원이 열려요'), 'error');
        else if (id === 'cafe') UI.toast(LL.t('소기업이 되면 카페거리를 열 수 있어요'), 'error');
        else if (id === 'apt') UI.toast(LL.t('병원을 {0}병동까지 키우면 아파트를 지을 수 있어요', [LL.Apartment.CFG.UNLOCK_WARDS]), 'error');
        else if (id === 'station') UI.toast(LL.t('병원을 {0}병동까지 키우면 역을 지을 수 있어요', [LL.Station.CFG.UNLOCK_WARDS]), 'error');
        else if (id === 'market') UI.toast(LL.t('병원을 {0}병동까지 키우면 전통시장을 지을 수 있어요', [LL.Market.CFG.UNLOCK_WARDS]), 'error');
        else if (id === 'hall') UI.toast(LL.t('시장 "가판대 확장"을 Lv.{0}까지 올리면 시청을 지을 수 있어요', [LL.CityHall.CFG.UNLOCK_STALLS]), 'error');
        else if (id === 'tower' && state.hall) UI.toast(LL.t('시청 민원을 해결해 주민 만족도가 100%가 되면 본사 타워를 착공할 수 있어요'), 'error');
        else UI.toast(LL.t('🚧 다음 구역을 준비하고 있어요!'), 'error');
      },
      equipPet: function (id) {
        const res = LL.Zoo.equip(state, id);
        UI.toast(res.message, res.ok ? 'ok' : 'error');
        Sound.play(res.ok ? 'click' : 'error');
        if (res.ok) { saveNow(); }
      },
      // 시장 가판대에서 사기: kind = 'ex'(💎 묶음) · 'pet'(펫 꾸미기) · 'town'(마을 장식)
      marketBuy: function (kind, id) {
        if (!running) return;
        const M = LL.Market;
        const res = kind === 'ex' ? M.buyExchange(state) : (kind === 'pet' ? M.buyPetDeco(state, id) : M.buyTownDeco(state, id));
        UI.toast(res.message, res.ok ? 'ok' : 'error');
        Sound.play(res.ok ? (kind === 'ex' ? 'reward' : 'upgrade') : 'error');
        if (!res.ok) return;
        if (kind !== 'pet') UI.bumpMoney();
        if (kind === 'ex') UI.floatText('💎+' + res.gems, true);
        saveNow();
        // 마을 장식을 사도 창은 그대로 (여러 개를 이어서 살 수 있게). 다 산 뒤 [광장 보러 가기]로 확인
        Office.celebrateMarket();
      },
      // 시장 창 [광장]에서 마을 장식을 누르면 마을 지도에서 보기
      showTownDeco: function (id) { Sound.play('click'); showTownDeco(id); },
      // 마을 장식 광장에 놓기 / 치우기
      toggleTownDeco: function (id) {
        const res = LL.Market.toggleTownDeco(state, id);
        UI.toast(res.message, res.ok ? 'ok' : 'error');
        Sound.play(res.ok ? 'click' : 'error');
        if (res.ok) saveNow();
      },
      // 펫 꾸미기 씌우기 / 벗기기 (데리고 다니는 펫)
      wearDeco: function (id) {
        const res = LL.Market.wear(state, id);
        UI.toast(res.message, res.ok ? 'ok' : 'error');
        Sound.play(res.ok ? 'click' : 'error');
        if (res.ok) saveNow();
      },
      changeZone: function (z) {
        if (z === zone || (z === 'hospital' && !state.hospital) || (z === 'zoo' && !LL.Zoo.unlocked(state)) || (z === 'cafe' && !LL.Cafe.unlocked(state)) || (z === 'apt' && !LL.Apartment.unlocked(state)) || (z === 'station' && !LL.Station.unlocked(state)) || (z === 'market' && !LL.Market.unlocked(state)) || (z === 'hall' && !LL.CityHall.unlocked(state)) || (z === 'tower' && !LL.Tower.unlocked(state))) return;
        // 카페는 열 수 있지만 아직 개업 전이면 업그레이드 창의 카페 탭을 엶
        if (z === 'cafe' && !state.cafe) { Sound.play('click'); UI.openSheet('upgrades', state, 'cafe'); return; }
        if (z === 'town') zoneBeforeMap = zone;
        zone = z;
        Office.clearParticles();
        Sound.play('click');
      },
      outsource: function (id) {
        if (!running) return;
        const res = Company.outsource(state, id);
        UI.toast(res.message, res.ok ? 'ok' : 'error');
        Sound.play(res.ok ? 'upgrade' : 'error');
        if (res.ok) { UI.bumpMoney(); saveNow(); }
      },
      // 자동 수락을 켜면 바로 하나 맡아 봄
      onAutoToggle: function (on) {
        if (on) handleCompanyEvents((function () {
          const p = Company.autoPick(state);
          return p ? [{ type: 'autoAccept', project: p }] : [];
        })());
        saveNow();
      }
    });
    applySettings(Save.loadSettings());
    UI.setMenuDot(LL.News.hasUnseen(settings.newsSeen));
    Tutorial.init(skipTutorial);

    // 다른 탭이 "이 탭에서 플레이"를 누르면: 마지막으로 저장하고 이 탭은 멈춤
    TabLock.onTakenOver(function () {
      if (!running) return;
      saveNow();
      pauseForOtherTab();
    });

    storageOk = Save.isAvailable();
    const loaded = Save.load();
    hasSave = !!loaded;
    state = loaded || E.createInitialState();
    viewFloor = latestFloor();
    UI.showStart(hasSave, storageOk);

    // 페이지를 닫거나 탭을 숨길 때 저장
    window.addEventListener('pagehide', function () {
      saveIfRunning();
      TabLock.release(); // 닫히는 탭의 잠금을 풀어 다른 탭이 바로 시작할 수 있게
    });
    window.addEventListener('beforeunload', saveIfRunning);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) saveIfRunning();
      else { processIncome(Date.now()); document.title = BASE_TITLE; } // 돌아오면 탭 제목 원래대로
    });

    // 탭이 백그라운드여도 1초마다 수익·자동 저장 확인
    setInterval(tick, 1000);
    lastFrameAt = performance.now();
    requestAnimationFrame(frame);
  }

  // 시작 버튼: 다른 탭에서 이미 게임 중이면 먼저 물어봄
  function startGame() {
    Sound.play('click'); // 첫 클릭에서 오디오를 깨워 둠
    if (TabLock.otherTabActive()) {
      UI.showModal({
        title: LL.t('다른 탭에서 플레이 중'),
        html: LL.t('<p>이 게임이 다른 탭에서 이미 열려 있어요.<br>두 탭에서 동시에 진행하면 저장이 꼬일 수 있어요.</p><p class="muted">여기서 플레이하면 다른 탭은 멈추고, 그 진행을 이어받아요.</p>'),
        buttons: [
          { label: LL.t('이 탭에서 플레이'), cls: 'primary', onClick: takeOverFromOtherTab },
          { label: LL.t('취소') }
        ]
      });
      return;
    }
    beginGame();
  }

  // 다른 탭에서 게임을 가져옴: 잠금을 가져가면 그 탭이 마지막 저장을 하므로
  // 잠시 기다렸다가 최신 저장을 불러와 시작
  function takeOverFromOtherTab() {
    TabLock.claim();
    UI.toast(LL.t('다른 탭의 진행을 불러오는 중...'), 'ok');
    setTimeout(function () {
      const loaded = Save.load();
      if (loaded) { state = loaded; hasSave = true; viewFloor = latestFloor(); }
      beginGame();
    }, 700);
  }

  // 다른 탭에 게임을 넘겨주고 이 탭은 멈춤 (이후 이 탭은 저장하지 않음)
  function pauseForOtherTab() {
    running = false;
    lockLost = true;
    UI.showModal({
      title: LL.t('다른 탭에서 열렸어요'),
      html: LL.t('<p>다른 탭에서 열어서 이 탭은 멈췄어요.<br>진행은 저장되어 있어요.</p>'),
      buttons: [{ label: LL.t('이 탭에서 다시 플레이'), cls: 'primary', onClick: function () { location.reload(); } }]
    });
  }

  function beginGame() {
    const now = Date.now();
    TabLock.claim();
    Company.ensureOffers(state); // 처음이면 의뢰 2개 준비
    LL.CityHall.repair(state);   // 시청: 빠진 정책 카드 · 민원 채우기
    // 저장 데이터가 있으면 마지막 저장 이후 시간을 오프라인 보상으로 계산
    if (hasSave) {
      const off = E.calcOffline(state, now - state.lastSaved);
      if (off.reward > 0) addPendingOffline(off);
      // 꺼 둔 동안의 외래 진료 신뢰도 (최대 8시간, 오프라인 보상 비율만큼)
      const ot = LL.Hospital.offlineTrust(state, now - state.lastSaved);
      if (ot >= 0.1) {
        const up = LL.Hospital.addTrust(state, ot);
        setTimeout(function () { UI.toast(LL.t('🏥 자리 비운 동안 외래 진료로 신뢰도 +{0}', [LL.Hospital.fmtTrust(ot)]), 'ok'); }, 600);
        if (up >= 0) queueHospitalRankUp(up);
      }
    }
    running = true;
    hasSave = true;
    nextPayAt = now + cycleMs();
    UI.hideStart();
    // 계산 직후 바로 저장: lastSaved가 지금으로 바뀌어 같은 시간을 두 번 보상하지 않음
    saveNow();
    if (state.pendingOffline) showOfflineReward();
  }

  // 받지 않은 보상이 있으면 합치되, 24시간 분량을 넘지 않게
  function addPendingOffline(off) {
    const prev = state.pendingOffline || { amount: 0, seconds: 0, capped: false };
    state.pendingOffline = {
      amount: Math.min(prev.amount + off.reward, E.getMaxOfflineReward(state)),
      seconds: Math.min(prev.seconds + off.seconds, C.OFFLINE_MAX_SECONDS),
      capped: prev.capped || off.capped
    };
  }

  function showOfflineReward() {
    UI.showOffline(state.pendingOffline, function () {
      if (!state.pendingOffline) return; // 이미 받았으면 무시 (중복 지급 방지)
      const amount = state.pendingOffline.amount;
      state.pendingOffline = null;
      Company.earn(state, amount);
      saveNow();
      UI.floatText('+' + UI.fmt(amount), true);
      UI.bumpMoney();
      Sound.play('reward');
      Office.celebrate('offline', state);
      UI.toast(LL.t('오프라인 보상 {0} 받았어요', [UI.fmt(amount)]), 'ok');
    }, E.getOfflineRate(state));
  }

  function resetToNewGame() {
    state = E.createInitialState();
    viewFloor = 0;
    nextPayAt = Date.now() + cycleMs();
    Office.clearParticles();
    saveNow();
  }


  // ---------- 8초 수익 ----------
  function processIncome(now) {
    if (!running) return;
    const ms = cycleMs();
    // 컴퓨터 시계가 뒤로 바뀐 경우: 대기 시간을 다시 맞춤
    if (nextPayAt - now > ms) { nextPayAt = now + ms; return; }
    if (now < nextPayAt) return;
    // 탭이 잠시 멈췄다면 밀린 주기를 한꺼번에 지급 (최대 24시간 분량)
    let cycles = Math.floor((now - nextPayAt) / ms) + 1;
    cycles = Math.min(cycles, Math.floor(C.OFFLINE_MAX_SECONDS * 1000 / ms));
    const income = E.getIncomePerCycle(state);
    const chance = E.getCritChance(state), critMult = E.getCritMultiplier(state);
    let amount, crit = false;
    if (cycles === 1) {
      // 디자인 스튜디오: 확률적으로 "대박" (수익 × 배율)
      crit = chance > 0 && Math.random() < chance;
      amount = crit ? income * critMult : income;
    } else {
      // 밀린 주기는 대박을 평균값으로 계산
      amount = Math.round(income * cycles * (1 + chance * (critMult - 1)));
    }
    // 센트럴 역: 러시아워였던 주는 수익 × 2. 기차가 들어오면 알림 (켜 둔 동안만)
    const train = LL.Station.payCycles(state, cycles);
    const rushMult = LL.Station.CFG.RUSH_MULT;
    if (train.rush > 0) amount += Math.round(amount / cycles * train.rush * (rushMult - 1));
    if (train.trains > 0) {
      state.stats.trains = (state.stats.trains || 0) + train.trains; // 시청 민원 "기차 맞이"용
      UI.toast(LL.t('🚆 기차 도착! 러시아워 {0}주 동안 수익 ×{1}{2}', [LL.Station.rushWeeks(state), rushMult, train.gems ? LL.t(' · 관광객이 💎 {0}개를 줬어요', [train.gems]) : '']), 'ok');
      Sound.play('reward', 'auto');
      if (zone === 'station') Office.celebrateStation();
    }
    // 전통시장: 장날이 되면 가판대가 새로 채워짐 (켜 둔 동안만)
    if (LL.Market.payCycles(state, cycles) && !train.trains) {
      UI.toast(LL.t('🏮 장이 섰어요! 시장 가판대 물건이 바뀌었어요'), 'ok');
      Sound.play('reward', 'auto');
      if (zone === 'market') Office.celebrateMarket();
    }
    // 시청: 임기가 끝나면 새 임기 · 새 정책 카드 (켜 둔 동안만)
    if (LL.CityHall.payCycles(state, cycles)) {
      UI.toast(LL.t('🏛 {0}대 시장 임기 시작! 새 정책을 골라 주세요 (오른쪽 위)', [state.hall.term]), 'ok');
      Sound.play('event', 'alert');
      markTabTitle(LL.t('🏛 새 임기!'));
    }
    Company.earn(state, amount);
    state.monthStats.revenue += amount;
    if (crit) state.stats.crits += 1;
    nextPayAt += cycles * ms;
    if (nextPayAt <= now) nextPayAt = now + ms;
    // 시각 피드백
    UI.floatText((train.rush > 0 && cycles === 1 ? '🚆×' + rushMult + ' ' : '') + (crit ? LL.t('대박! ×{0} ', [critMult]) : '') + '+' + UI.fmt(amount), crit || train.rush > 0);
    UI.bumpMoney();
    Tutorial.notifyPaid();
    if (crit) Sound.play('reward', 'crit');
    else Sound.play('coin', 'income');
    if (zone === 'hospital') Office.spawnHospitalIncome(state, viewWard);
    else if (zone === 'office') Office.spawnIncome(state, viewFloor);
    else if (zone === 'town') Office.spawnTownIncome(state);
    // 수익 주기 1번 = 1주: 프로젝트·컨디션·직원 경험치·날짜 진행
    const yearBefore = Company.foundedYears(state);
    handleCompanyEvents(Company.tick(state, cycles));
    handleHospitalEvents(LL.Hospital.tick(state, cycles));
    if (LL.Tower.complete(state) && Company.foundedYears(state) > yearBefore && !endingPlaying) {
      UI.toast(LL.t('🎆 창립 {0}주년! 본사 타워 위로 폭죽이 터져요', [Company.foundedYears(state)]), 'ok');
      Office.towerFireworks(5);
      Sound.play('firework', 'auto');
    }
  }

  // 병원 이벤트: 응급 환자가 줄 섬 / 응급팀이 자동 치료 / 외래 진료로 등급 상승
  // 다른 탭을 보고 있을 때 이벤트가 오면 탭 제목에 표시 (돌아오면 원래대로)
  const BASE_TITLE = document.title;
  function markTabTitle(text) {
    if (document.hidden) document.title = text + ' · ' + BASE_TITLE;
  }
  function handleHospitalEvents(events) {
    let important = false;
    events.forEach(function (ev) {
      if (ev.type === 'emergency') {
        UI.toast(LL.t('🚑 응급 환자: {0} (오른쪽 위를 눌러요)', [ev.name]), 'error');
        Sound.play('siren', 'alert');
        markTabTitle(LL.t('🚑 응급 환자!'));
        important = true;
      } else if (ev.type === 'autoTreat') {
        UI.toast(LL.t('🚑 응급팀이 {0}를 치료했어요 · 신뢰도 +{1} · +{2}', [ev.name, ev.trust, UI.fmt(ev.money)]), 'ok');
        UI.bumpMoney();
        if (ev.rankUp >= 0) queueHospitalRankUp(ev.rankUp);
        important = true;
      } else if (ev.type === 'hospRank') {
        queueHospitalRankUp(ev.rank);
        important = true;
      }
    });
    if (important) saveNow();
  }
  function queueHospitalRankUp(rank) {
    Sound.play('expand', 'auto');
    modalQueue.push(function () { UI.showHospitalRankUp(state, rank); });
  }
  // 응급 환자 창: 치료하기 / 보내기
  function openEmergency() {
    if (!running || !LL.Hospital.queue(state).length) return;
    Sound.play('click');
    UI.showEmergency(state, function () { finishEmergency(LL.Hospital.treat(state)); },
      function () { finishEmergency(LL.Hospital.transfer(state)); });
  }
  function finishEmergency(res) {
    if (!res.ok) { UI.toast(res.message, 'error'); Sound.play('error'); return; }
    UI.toast(res.message + (res.money ? ' · +' + UI.fmt(res.money) : ''), 'ok');
    if (res.money) { UI.floatText('+' + UI.fmt(res.money), true); UI.bumpMoney(); }
    Sound.play('reward');
    if (res.rankUp >= 0) queueHospitalRankUp(res.rankUp);
    // 기다리는 환자가 더 있으면 다음 환자 창을 이어서 띄움
    if (LL.Hospital.queue(state).length) modalQueue.push(openEmergency);
    saveNow();
  }

  // 회사 운영 이벤트 처리 (프로젝트 완료·실패, 월말, 등급 상승)
  function handleCompanyEvents(events) {
    events.forEach(function (ev) {
      if (ev.type === 'done') {
        const p = ev.project;
        UI.toast(LL.t('프로젝트 완료! "{0}" +{1} · 평판 +{2}', [p.title, UI.fmt(p.reward), p.rep]), 'ok');
        UI.floatText('+' + UI.fmt(p.reward), true);
        Sound.play('reward', 'auto');
        Office.celebrate('offline', state);
      } else if (ev.type === 'fail') {
        UI.toast(LL.t('기한 초과로 "{0}" 프로젝트에 실패했어요', [ev.project.title]), 'error');
        Sound.play('error', 'auto');
      } else if (ev.type === 'eventCard') {
        UI.toast(LL.t('✉ 이벤트: {0} (오른쪽 위를 눌러요)', [ev.event.title]), 'ok');
        Sound.play('event', 'alert');
        markTabTitle(LL.t('✉ 이벤트!'));
      } else if (ev.type === 'autoAccept') {
        UI.toast(LL.t('자동 수락: "{0}"', [ev.project.title]), 'ok');
      } else if (ev.type === 'rent') {
        // 아파트 월세: 4주마다 한 번에
        UI.toast(LL.t('🏠 월세가 들어왔어요! +{0}{1}', [UI.fmt(ev.amount), ev.times > 1 ? LL.t(' ({0}달치)', [ev.times]) : '']), 'ok');
        UI.floatText('🏠 +' + UI.fmt(ev.amount), true);
        Sound.play('reward', 'auto');
        if (zone === 'apt') Office.celebrateApt('rent');
      } else if (ev.type === 'levelUp') {
        UI.toast(LL.t('직원 레벨 업! ×{0} · 수익 +{1}', [ev.count, ev.count]), 'ok');
        Sound.play('upgrade', 'auto');
      } else if (ev.type === 'rankUp') {
        Sound.play('expand', 'auto');
        modalQueue.push(function () { UI.showRankUp(state, ev.rank); });
      }
    });
    if (events.length) saveNow();
  }

  // 업적 확인: 새로 달성하면 알림 + 보너스 (여러 개면 한 번에)
  let achieveCheckAt = 0;
  function checkAchievements() {
    if (!running || lockLost) return;
    const now = Date.now();
    if (now < achieveCheckAt) return;
    achieveCheckAt = now + 500;
    const res = Company.checkAchievements(state);
    if (!res) return;
    const name = res.list.length === 1 ? '"' + res.list[0].name + '"' : LL.t('{0}개', [res.list.length]);
    // 창립 기념일만 있으면 따로 축하 (가장 큰 기념일 이름으로)
    const annivs = res.list.filter(function (a) { return a.anniv; });
    if (annivs.length === res.list.length) {
      UI.toast(LL.t('🎉 창립 {0}주년을 축하해요! 💎+{1}', [annivs[annivs.length - 1].anniv, res.gems]), 'ok');
    } else {
      UI.toast(LL.t('업적 {0} 달성! 💎+{1}', [name, res.gems]), 'ok');
    }
    UI.floatText('💎+' + res.gems, true);
    Sound.play('reward');
    saveNow();
  }

  // 팝업 차례로 보여 주기: 다른 팝업·창이 없을 때만
  function flushPopups() {
    if (!running || lockLost || endingPlaying || UI.isModalOpen() || UI.isSheetOpen()) return;
    const st = state.pendingSettlement;
    if (st) {
      if (settings.settlementPopup) {
        UI.showSettlement(st, claimSettlement);
      } else {
        // 팝업을 끈 경우: 알림만 띄우고 보너스 자동 지급
        const bonus = Company.claimSettlement(state);
        UI.toast(LL.t('{0} 결산 · 평판 +{1}{2}', [st.label, st.rep, bonus ? LL.t(' · 보너스 +{0}', [UI.fmt(bonus)]) : '']), 'ok');
        saveNow();
      }
      return;
    }
    if (modalQueue.length) modalQueue.shift()();
  }
  function claimSettlement() {
    const bonus = Company.claimSettlement(state);
    if (bonus > 0) {
      UI.floatText('+' + UI.fmt(bonus), true);
      UI.bumpMoney();
      Sound.play('reward');
    }
    saveNow();
  }

  // ---------- 프로젝트 ----------
  function acceptProject(id) {
    if (!running) return;
    const res = Company.accept(state, id);
    UI.toast(res.message, res.ok ? 'ok' : 'error');
    Sound.play(res.ok ? 'unlock' : 'error');
    if (res.ok) saveNow();
  }
  function abandonProject(id) {
    UI.confirmBox(LL.t('프로젝트 포기'), LL.t('진행한 일은 모두 사라지고 보상도 받을 수 없어요.<br>포기할까요?'), LL.t('포기'), function () {
      const res = Company.abandon(state, id);
      UI.toast(res.message, res.ok ? 'ok' : 'error');
      saveNow();
    });
  }

  // ---------- 저장 ----------
  function saveNow() {
    if (blockSave || lockLost || !running) return;
    const now = Date.now();
    processIncome(now);
    state.lastSaved = now;
    Save.save(state);
    lastAutosaveAt = now;
  }
  function saveIfRunning() { if (running) saveNow(); }

  let lastPlayAt = 0;
  function countPlayTime(now) {
    if (running && lastPlayAt) state.stats.playSec = (state.stats.playSec || 0) + Math.min(5000, Math.max(0, now - lastPlayAt)) / 1000;
    lastPlayAt = now;
  }
  function tick() {
    const now = Date.now();
    countPlayTime(now);
    // 1초마다 "이 탭이 게임 중"이라고 표시. 다른 탭이 가져갔으면 저장하지 않고 멈춤
    if (running && !TabLock.heartbeat()) { pauseForOtherTab(); return; }
    processIncome(now);
    if (running && now - lastAutosaveAt >= C.AUTOSAVE_SECONDS * 1000) saveNow();
  }

  // ---------- 매 프레임 화면 갱신 ----------
  function frame(t) {
    const dt = Math.min(0.1, (t - lastFrameAt) / 1000);
    lastFrameAt = t;
    const now = Date.now();
    processIncome(now);
    // 시작 화면이 보이는 동안은 마을 그림을 움직임
    if (UI.isStartShown()) Office.renderTitle(UI.titleCanvas(), now, dt);

    const ms = cycleMs();
    const remainingMs = running ? Math.max(0, nextPayAt - now) : ms;
    if (zone === 'hospital' && !state.hospital) zone = 'office'; // 재시작 등으로 병원이 없어졌을 때
    if (zone === 'zoo' && !LL.Zoo.unlocked(state)) zone = 'office';
    if (zone === 'cafe' && !state.cafe) zone = 'office';
    if (zone === 'apt' && !LL.Apartment.unlocked(state)) zone = 'office';
    if (zone === 'station' && !LL.Station.unlocked(state)) zone = 'office';
    if (zone === 'market' && !LL.Market.unlocked(state)) zone = 'office';
    if (zone === 'hall' && !LL.CityHall.unlocked(state)) zone = 'office';
    if (zone === 'tower' && !LL.Tower.unlocked(state)) zone = 'office';
    if (endingPlaying) zone = Office.endingShot(now) === 2 ? 'tower' : 'town'; // 엔딩: 지도 → 타워 화면
    UI.setTileZone(zone);
    if (zone === 'town') Office.renderTown(state, now, dt);
    else if (zone === 'zoo') Office.renderZoo(state, now, dt);
    else if (zone === 'cafe') Office.renderCafe(state, now, dt);
    else if (zone === 'apt') Office.renderApt(state, now, dt);
    else if (zone === 'station') Office.renderStation(state, now, dt);
    else if (zone === 'market') Office.renderMarket(state, now, dt);
    else if (zone === 'hall') Office.renderHall(state, now, dt);
    else if (zone === 'tower') Office.renderTower(state, now, dt);
    else if (zone === 'hospital') Office.renderHospital(state, now, dt, viewWard);
    else Office.render(state, now, dt, viewFloor);
    if (!Office.isEnding()) Office.drawPet(state, zone, now, dt); // 데리고 다니는 펫이 돌아다님 (엔딩 밤 장면에서는 타워 앞에 모여 있음)
    UI.updateHud(state, {
      zone: zone,
      income: E.getIncomePerCycle(state),
      cycle: E.getCycleSeconds(state),
      progress: running ? 1 - Math.min(1, remainingMs / ms) : 0,
      remaining: remainingMs / 1000,
      running: running
    });
    UI.updateShop(state, running);
    UI.updateRoomLabels(state, zone === 'hospital' ? viewWard : viewFloor, zone);
    UI.updateFloorNav(state, zone === 'hospital' ? viewWard : viewFloor, zone);
    UI.updateGoal(state, running);
    checkAchievements();
    UI.updateSheet(state);
    UI.updateCompanyInfo(state);
    UI.updateTiles(state);
    UI.updateEventButton(state);
    flushPopups();
    // 안내 말풍선: 게임 중이고 팝업·창이 없을 때만
    if (Tutorial.update(state, running && !UI.isModalOpen() && !UI.isSheetOpen())) {
      Sound.play('click');
      saveNow();
    }
    requestAnimationFrame(frame);
  }

  // ---------- 구매 ----------
  function buy(id) { doBuy(id); }

  function doBuy(id, opts) {
    if (!running) return;
    const res = E.buy(state, id, opts);
    if (!res.ok) { UI.toast(res.message, 'error'); Sound.play('error'); return; }
    UI.toast(res.message, 'ok');
    Sound.play(buySound(id));
    state.stats.buys = (state.stats.buys || 0) + 1; // 시청 민원 "업그레이드 사기"용
    if (state.hall) LL.CityHall.fillBoard(state); // 더 살 게 없어져 못 깨는 민원이 생기면 바꿔 줌
    // 병원 구매: 병원 화면으로 가서 바뀐 병동을 보여 줌
    if (HOSPITAL_IDS[id]) {
      const h = state.hospital;
      zone = 'hospital';
      if (id === 'ward' || id === 'hospOpen' || id === 'doctor') viewWard = (id === 'doctor' ? h.doctors : h.wards) - 1;
      else if (id === 'nurse') viewWard = Math.floor((h.nurses - 1) / 5);
      Office.celebrateHospital(id, state, viewWard);
      saveNow();
      return;
    }
    // 타워 구매: 타워 화면으로 가서 반짝임. 완공이면 엔딩
    if (LL.Tower.BUY_IDS[id]) {
      if (LL.Tower.complete(state)) { saveNow(); playEnding(false); return; }
      zone = 'tower';
      Office.clearParticles();
      Office.celebrateTower(state);
      saveNow();
      return;
    }
    // 시청 구매: 시청 화면으로 가서 반짝임. 처음 지으면 바로 정책 고르기 창
    if (LL.CityHall.BUY_IDS[id]) {
      zone = 'hall';
      Office.clearParticles();
      Office.celebrateHall();
      saveNow();
      if (id === 'hlOpen') UI.openSheet('hall', state, 'policy');
      return;
    }
    // 시장 구매: 시장 화면으로 가서 반짝임
    if (LL.Market.BUY_IDS[id]) {
      zone = 'market';
      Office.clearParticles();
      Office.celebrateMarket();
      saveNow();
      return;
    }
    // 역 구매: 역 화면으로 가서 반짝임
    if (LL.Station.BUY_IDS[id]) {
      zone = 'station';
      Office.clearParticles();
      Office.celebrateStation();
      saveNow();
      return;
    }
    // 아파트 구매: 아파트 화면으로 가서 반짝임
    if (LL.Apartment.BUY_IDS[id]) {
      zone = 'apt';
      Office.clearParticles();
      Office.celebrateApt(id);
      saveNow();
      return;
    }
    // 카페 구매: 카페 화면으로 가서 반짝임
    if (LL.Cafe.BUY_IDS[id]) {
      zone = 'cafe';
      Office.clearParticles();
      Office.celebrateCafe(id);
      saveNow();
      return;
    }
    zone = 'office';
    // 고용·확장 후에는 새 자리가 있는 층을 보여 줌
    if (id === 'hire' || id === 'expand') viewFloor = id === 'expand' ? state.floors - 1 : latestFloor();
    // 시설은 그 시설이 있는 층으로 이동
    if (E.FACILITIES[id]) viewFloor = E.FACILITIES[id].floor - 1;
    Office.celebrate(id, state, viewFloor);
    saveNow(); // 구매 직후 저장
  }

  // 비활성 버튼을 눌렀을 때: 돈 부족이면 얼마가 모자란지 알려 줌
  function denied(id) {
    if (!running) return;
    const item = E.getShopItems(state, zone).find(function (it) { return it && it.id === id; });
    if (item && item.status === 'locked') {
      UI.toast(item.lockText + ' · ' + (item.lockHint || LL.t('프로젝트를 끝내 평판을 쌓으세요')), 'error');
      Sound.play('error');
      return;
    }
    if (!item || item.status !== 'need') return;
    UI.toast(LL.t('{0} 더 모으면 살 수 있어요', [UI.fmt(item.need)]), 'error');
    Sound.play('error');
  }

  // ▲▼ 버튼으로 층 이동
  function changeFloor(delta) {
    if (zone === 'zoo' || zone === 'town' || zone === 'cafe' || zone === 'apt' || zone === 'station' || zone === 'market' || zone === 'hall' || zone === 'tower') return;
    if (zone === 'hospital') {
      const nw = Math.max(0, Math.min((state.hospital ? state.hospital.wards : 1) - 1, viewWard + delta));
      if (nw !== viewWard) Sound.play('click');
      viewWard = nw;
      return;
    }
    const next = Math.max(0, Math.min(state.floors - 1, viewFloor + delta));
    if (next !== viewFloor) Sound.play('click');
    viewFloor = next;
  }

  function skipTutorial() {
    state.tutorialStep = Tutorial.DONE;
    Sound.play('click');
    saveNow();
  }

  // 언어 고르기 (시작 화면 지구본 · 메뉴): 설정에 저장 → 진행 저장 → 새로고침
  function openLanguage() {
    UI.showLanguagePicker(function (lang) {
      settings.lang = lang;
      Save.saveSettings(settings);
      if (running) saveNow();
      location.reload();
    });
  }

  // 설정 창 (오디오 · 게임 · 저장 탭)
  function openSettings() {
    UI.showSettings(settings, {
      onChange: function (st) {
        applySettings(st);
        Save.saveSettings(st);
      },
      // 새로 하기: 확인 창을 띄움
      onNewGame: askRestart,
      // 지금 저장
      onSaveNow: function () {
        if (!running) return;
        saveNow();
        UI.toast(LL.t('저장했어요'), 'ok');
      },
      // 언어 바꾸기: 진행을 저장하고 새로고침 (설정은 onChange가 이미 저장)
      onLanguage: function () {
        if (running) saveNow();
        location.reload();
      },
      // 저장 코드 복사: 지금 상태를 먼저 저장한 뒤 코드로 바꿈
      onExport: function () {
        saveNow();
        UI.showSaveCode(Save.exportCode(state));
      },
      onImport: function () {
        UI.showImport(importSave);
      },
      // 설정 창에 보여 줄 정보
      info: function () {
        return { cycle: E.getCycleSeconds(state), lastSaved: running ? state.lastSaved : 0, version: LL.GAME_VERSION || '' };
      }
    });
  }

  // 저장 코드 불러오기: 코드 확인 → 지금 진행 백업 → 바꾼 뒤 새로고침
  function importSave(text) {
    const loaded = Save.importCode(text);
    if (!loaded) { UI.toast(LL.t('저장 코드가 올바르지 않아요'), 'error'); Sound.play('error'); return; }
    UI.hideModal();
    UI.confirmBox(LL.t('저장 코드 불러오기'), LL.t('돈 {0} · 직원 {1}명 진행으로 바꿀까요?<br>지금 진행은 백업돼요.', [UI.fmt(loaded.money), loaded.employees]), LL.t('불러오기'), function () {
      saveNow();
      Save.backup(state);
      blockSave = true;          // 새로고침하면서 지금 상태가 다시 저장되지 않게
      loaded.lastSaved = Date.now();
      Save.save(loaded);
      location.reload();
    });
  }

  // ---------- 전통시장 ----------
  // 마을 장식이 놓인 자리 보여 주기: 창을 닫고 마을 지도 맨 아래 광장으로 ("나가기"는 원래 구역으로)
  function showTownDeco(id) {
    UI.closeSheet();
    if (zone !== 'town') { zoneBeforeMap = zone; zone = 'town'; }
    Office.focusTownDeco(state, id);
  }
  // 위쪽 "🏮 장날" 버튼: 시장으로 가서 가판대 창을 엶 (본 장날은 기록해서 버튼을 숨김)
  function openMarket() {
    if (!running || !state.market) return;
    Sound.play('click');
    state.market.seenDay = state.market.days;
    zone = 'market';
    Office.clearParticles();
    UI.openSheet('market', state);
    saveNow();
  }

  // ---------- 시청 ----------
  // 위쪽 "🏛 정책" 버튼: 시청으로 가서 정책 고르기 창
  function openHall() {
    if (!running || !state.hall) return;
    Sound.play('click');
    zone = 'hall';
    Office.clearParticles();
    UI.openSheet('hall', state, 'policy');
  }
  // 정책 카드 고르기
  function hallPick(id) {
    if (!running) return;
    const res = LL.CityHall.choosePolicy(state, id);
    UI.toast(res.message, res.ok ? 'ok' : 'error');
    Sound.play(res.ok ? 'unlock' : 'error');
    if (!res.ok) return;
    Office.celebrateHall();
    saveNow();
  }
  // 민원 [해결]: 💎 · 돈 · 만족도
  function hallSolve(index) {
    if (!running) return;
    const res = LL.CityHall.solve(state, index);
    if (!res.ok) { UI.toast(res.message, 'error'); Sound.play('error'); return; }
    UI.toast(res.message + ' · 💎+' + res.gems + ' · +' + UI.fmt(res.money), 'ok');
    UI.floatText('😊 +' + UI.fmt(res.money), true);
    UI.bumpMoney();
    Sound.play('reward');
    Office.celebrateHall();
    if (res.full) {
      Sound.play('expand');
      modalQueue.push(function () {
        UI.showModal({
          title: LL.t('주민 만족도 100%! 🎉'),
          html: LL.t('<p>마을 사람들이 모두 행복해졌어요.</p><p>이제 마지막 칸 <b>본사 타워</b>를 착공할 수 있어요! 🏗</p><p class="muted">민원은 계속 들어오고, 해결하면 💎와 돈을 받아요.</p>'),
          buttons: [{ label: LL.t('타워로 가기'), cls: 'primary', onClick: function () { zone = 'tower'; Office.clearParticles(); } }, { label: LL.t('나중에') }]
        });
      });
    }
    saveNow();
  }

  // ---------- 엔딩 (본사 타워 완공) ----------
  //   장면 1) 마을 지도: 노을이 지고 밤 → 가로등이 타워 쪽으로 차례로 켜짐 · 주민이 나와 손을 흔듦 · 기차
  //   장면 2) 타워 화면: 창이 아래층부터 켜짐 → 로고 점등 → 폭죽 · 직원과 펫 · 색종이 (그림과 시간표는 office.js END)
  //   약 14초 뒤 기록 카드 "THE END" → [계속 플레이하기]를 누르면 다시 낮 (모든 것이 그대로 계속 돌아감)
  //   화면을 누르면 바로 기록 카드로 건너뜀. 엔딩 동안에는 위쪽 숫자 · 아래 버튼판을 숨김 (UI.endingMode)
  //   replay: 기록 탭 "엔딩 다시 보기" (기록은 처음 완공했을 때 것 그대로)
  let endingPlaying = false, endingCardShown = false, endingReplay = false, endingStartedAt = 0;
  const endingTimers = [];
  function playEnding(replay) {
    if (!running || endingPlaying) return;
    if (!state.ending) LL.Tower.finish(state); // 완공했는데 기록이 없는 저장 (안전장치)
    endingPlaying = true; endingCardShown = false; endingReplay = !!replay; endingStartedAt = Date.now();
    UI.closeSheet();
    UI.hideModal();
    zoneBeforeMap = 'tower';
    zone = 'town';
    Office.clearParticles();
    Office.startEnding(Date.now());
    UI.endingMode(true);
    Sound.play('expand');
    const X = Office.END;
    const at = function (sec, fn) { endingTimers.push(setTimeout(fn, sec * 1000)); };
    at(2.7, function () { Sound.play('horn', 'auto'); });                 // 역 기차 경적
    for (let k = 0; k < LL.Tower.CFG.FLOORS; k++) (function (f) {         // 한 층씩 불이 켜지는 소리 (점점 높게)
      at(X.FLOOR0 + f * X.FLOOR_STEP, function () { Sound.play('lightUp', 'auto', f); });
    })(k);
    at(X.LOGO, function () { Sound.play('unlock', 'auto'); });            // 로고에 불
    for (let k = 0; k < 8; k++) at(X.FW + k * 0.52, function () { Sound.play('firework', 'auto'); });
    at(X.CAPTION, function () { UI.endingCaption(true); });
    at(X.CARD, showEndingCard);
  }
  function showEndingCard() {
    if (!endingPlaying || endingCardShown) return;
    endingCardShown = true;
    endingTimers.forEach(clearTimeout); endingTimers.length = 0;
    Office.skipEnding();      // 건너뛰었으면 그림도 마지막 장면으로
    UI.endingCaption(false);
    Sound.play('fanfare', 'auto');
    UI.showEnding(state, state.ending, endingReplay, function () {
      endingPlaying = false;
      Office.endEnding();
      UI.endingMode(false);
      saveNow();
    });
  }
  // 엔딩 도중 화면을 누르면 기록 카드로 (시작하자마자 잘못 눌러 넘기지 않게 1.2초 뒤부터)
  function skipEnding() {
    if (endingPlaying && !endingCardShown && Date.now() - endingStartedAt > 1200) showEndingCard();
  }
  function replayEnding() {
    if (!running || !LL.Tower.complete(state)) return;
    Sound.play('click');
    playEnding(true);
  }

  // ---------- 동물원 뽑기 ----------
  function doPull(how) {
    if (!running) return;
    const res = LL.Zoo.pull(state, how);
    if (!res.ok) { UI.toast(res.message, 'error'); Sound.play('error'); return; }
    Sound.play(res.pet.grade === 'S' || res.pet.grade === 'A' ? 'expand' : 'reward');
    zone = 'zoo';
    Office.celebratePet(res.pet.id);
    if (how === 'money') UI.bumpMoney();
    saveNow();
    UI.showPetResult(state, res, function () {
      LL.Zoo.equip(state, res.pet.id);
      UI.toast(LL.t('{0}와(과) 함께해요!', [LL.Zoo.findPet(res.pet.id).name]), 'ok');
      saveNow();
    });
  }

  // ---------- 이벤트 카드 ----------
  function openEvent() {
    if (!running || !state.event) return;
    Sound.play('click');
    UI.showEvent(state, function (i) {
      const res = Company.chooseEvent(state, i, UI.fmt);
      if (!res.ok) { UI.toast(res.message, 'error'); Sound.play('error'); return; }
      UI.toast(res.message, res.lucky === false ? 'error' : 'ok');
      Sound.play(res.lucky === false ? 'error' : 'reward');
      if (res.levelUps > 0) UI.toast(LL.t('직원 레벨 업! ×{0}', [res.levelUps]), 'ok');
      UI.bumpMoney();
      saveNow();
    });
  }

  // 새 소식: 열면 "다 봤음"으로 기록하고 빨간 점을 끔
  function openNews() {
    UI.openSheet('news', state);
    settings.newsSeen = LL.News.latest;
    Save.saveSettings(settings);
    UI.setMenuDot(false);
  }

  // ---------- 메뉴 ----------
  function openMenu() {
    Sound.play('click');
    UI.showModal({
      title: LL.t('메뉴'),
      html: '',
      buttons: [
        { label: LL.t('계속하기'), cls: 'primary' },
        { label: LL.t('튜토리얼'), onClick: function () { UI.closeSheet(); Tutorial.startReplay(); } },
        { label: LL.t('{0}새 소식', [LL.News.hasUnseen(settings.newsSeen) ? '● ' : '']), onClick: openNews },
        { label: LL.t('설정'), onClick: openSettings },
        { label: LL.lang === 'en' ? '🌐 Language · 언어' : '🌐 언어 · Language', onClick: openLanguage }
      ],
      dev: !DEV_MODE ? null : [
        { label: LL.t('돈 +100'), onClick: function () { if (!running) return; state.money += 100; UI.bumpMoney(); saveNow(); } },
        { label: LL.t('돈 +10만'), onClick: function () { if (!running) return; state.money += 100000; UI.bumpMoney(); saveNow(); } },
        { label: LL.t('평판 +50'), onClick: function () { if (!running) return; handleCompanyEvents(devAddRep(50)); } },
        { label: LL.t('10주 지나가기'), onClick: function () { if (!running) return; handleCompanyEvents(Company.tick(state, 10)); } },
        { label: LL.t('타워: 만족도 100% · 완공 직전까지 짓기'), onClick: function () {
          if (!running) return;
          if (!state.hall) LL.CityHall.build(state);
          state.hall.happy = 100;
          state.tower = { step: LL.Tower.TOTAL - 1 };
          state.money += LL.Tower.stepCost(state, LL.Tower.STEPS[LL.Tower.TOTAL - 1]);
          zone = 'tower'; Office.clearParticles(); UI.bumpMoney(); saveNow();
          UI.toast(LL.t('완공 직전이에요 (시험용). 큰 버튼으로 완공!'), 'ok');
        } },
        { label: LL.t('타워: 착공 전으로 (만족도 100%)'), onClick: function () {
          if (!running) return;
          if (!state.hall) LL.CityHall.build(state);
          state.hall.happy = 100; state.tower = null; state.ending = null;
          if (state.achievements) delete state.achievements.tower;
          zone = 'tower'; Office.clearParticles(); saveNow();
        } },
        { label: LL.t('시청 임기 바로 넘기기'), onClick: function () { if (!running || !state.hall) return; state.hall.termLeft = 1; nextPayAt = Date.now(); processIncome(Date.now()); saveNow(); } },
        { label: LL.t('이벤트 카드 바로 받기'), onClick: function () { if (!running) return; state.event = null; state.nextEventIn = 1; handleCompanyEvents(Company.tick(state, 1)); } },
        { label: LL.t('다음 수익 바로 받기'), onClick: function () { if (!running) return; nextPayAt = Date.now(); processIncome(Date.now()); saveNow(); } },
        { label: LL.t('만렙 만들기 (모든 구역 · 건물 전부 최대)'), onClick: devMaxOut },
        { label: LL.t('꾸미기 목록 보기 (펫 12 · 마을 12)'), onClick: function () {
          UI.showDecoList(state, function () {
            if (!running) return;
            LL.Market.PET_DECOS.forEach(function (d) { state.petDeco.owned[d.id] = true; });
            LL.Market.TOWN_DECOS.forEach(function (d) { state.townDeco[d.id] = true; });
            if (state.market) state.market.stock = { ex: state.market.stock.ex, pet: [], town: [] };
            saveNow();
            UI.toast(LL.t('꾸미기를 모두 받았어요 (시험용)'), 'ok');
          });
        } },
        { label: LL.t('오프라인 1시간 테스트 (새로고침)'), onClick: devOfflineTest },
        { label: LL.t('저장 데이터 초기화'), cls: 'danger', onClick: devResetSave }
      ]
    });
  }

  // 새로 하기 (설정 → 게임): 지금 진행을 백업하고 처음부터
  function askRestart() {
    UI.confirmBox(LL.t('새로 하기'), LL.t('처음부터 다시 시작할까요?<br>지금 진행은 백업한 뒤 지워져요.'), LL.t('새로 하기'), function () {
      saveNow();          // 재시작 직전 저장
      Save.backup(state); // 이전 진행을 백업 키에 보관
      resetToNewGame();
      if (!running) startGame();
      UI.toast(LL.t('새 게임을 시작했어요'), 'ok');
    });
  }

  // 개발용: 평판 추가 (등급이 오르면 이벤트로 알려 줌)
  function devAddRep(n) {
    const before = E.getRankIndex(state);
    state.reputation += n;
    const after = E.getRankIndex(state);
    return after > before ? [{ type: 'rankUp', rank: after }] : [];
  }

  // 개발용: 한 번에 끝 단계로 (최고 회사 등급 · 넉넉한 돈과 보석 · 펫 12종 전부 +5)
  //   오피스 5층·30명·책상·시설 전부 최대, 직원 Lv.5 / 병원 5병동 꽉 참·업그레이드 최대·대학병원
  //   카페 메뉴 전부 Lv.5 / 아파트 5층 20세대·업그레이드 최대 / 역 업그레이드 최대 / 펫 12종 전부 +5 / 대기업
  //   새 구역을 추가하면 여기에도 한 줄 더하기
  function devMaxOut() {
    if (!running) return;
    const top = E.CONFIG.RANKS[E.CONFIG.RANKS.length - 1].rep;
    const H = E.CONFIG.HOSPITAL, Hs = LL.Hospital;
    // 오피스
    state.floors = C.MAX_FLOORS;
    const maxStaff = E.getMaxEmployees(state);
    while (state.staffRoles.length < maxStaff) state.staffRoles.push(['dev', 'design', 'sales'][state.staffRoles.length % 3]);
    state.employees = maxStaff;
    const maxXp = C.STAFF_LEVEL_WEEKS[C.STAFF_LEVEL_WEEKS.length - 1];
    state.staffXp = state.staffRoles.map(function (_, i) { return Math.max(maxXp, state.staffXp[i] || 0); });
    state.deskLevel = C.DESK_MAX_LEVEL;
    E.FACILITY_IDS.forEach(function (id) { state.facilities[id] = C.FACILITY_MAX_LEVEL; });
    // 병원
    const h = state.hospital || { queue: [], nextEmergIn: 3, treated: 0 };
    h.wards = H.MAX_WARDS; h.doctors = H.MAX_WARDS; h.nurses = H.MAX_WARDS * H.NURSES_PER_WARD;
    h.equip = H.MAX_LEVEL; h.care = H.MAX_LEVEL; h.team = Hs.TEAM_MAX;
    h.trust = Math.max(h.trust || 0, H.RANKS[H.RANKS.length - 1].trust);
    state.hospital = h;
    // 카페
    state.cafe = LL.Cafe.newCafe();
    LL.Cafe.MENU_IDS.forEach(function (id) { state.cafe[id] = LL.Cafe.CFG.MAX_LEVEL; });
    // 아파트
    const AC = LL.Apartment.CFG;
    state.apt = { floors: AC.MAX_FLOORS, units: AC.MAX_FLOORS * AC.UNITS_PER_FLOOR, remodel: AC.MAX_LEVEL, manage: AC.MAX_LEVEL };
    // 센트럴 역
    const SC = LL.Station.CFG;
    state.station = Object.assign(state.station || LL.Station.newStation(), { lines: SC.MAX_LEVEL, platform: SC.MAX_LEVEL, tour: SC.MAX_LEVEL });
    // 전통시장 (업그레이드 최대, 꾸미기는 사지 않음 → 장날 가판대를 시험할 수 있게)
    const Mk = LL.Market;
    if (!state.market) Mk.build(state);
    Object.assign(state.market, { stalls: Mk.CFG.MAX_LEVEL, exchange: Mk.CFG.MAX_LEVEL, banner: Mk.CFG.MAX_LEVEL });
    Mk.openDay(state);
    // 시청 (업그레이드 최대. 정책·민원은 그대로 시험할 수 있게)
    const Hc = LL.CityHall;
    if (!state.hall) Hc.build(state);
    Object.assign(state.hall, { window: Hc.CFG.MAX.window, pr: Hc.CFG.MAX.pr, council: Hc.CFG.MAX.council });
    Hc.repair(state);
    // 동물원 · 돈 · 보석
    LL.Zoo.PET_IDS.forEach(function (id) { state.pets[id] = LL.Zoo.CFG.MAX_LEVEL; });
    if (!state.pet) state.pet = LL.Zoo.PET_IDS[0];
    state.zooFreeUsed = true;
    state.money += 1e9;
    state.gems += 500;
    UI.bumpMoney();
    handleCompanyEvents(devAddRep(Math.max(0, top - state.reputation)));
    saveNow();
    UI.toast(LL.t('만렙으로 만들었어요 (모든 구역 최대)'), 'ok');
  }

  // 마지막 저장 시간을 1시간 전으로 옮기고 새로고침 → 오프라인 보상 확인용
  function devOfflineTest() {
    if (!running) return;
    saveNow();
    blockSave = true;
    if (!Save.shiftLastSaved(-60 * 60 * 1000)) {
      blockSave = false;
      UI.toast(LL.t('저장소를 쓸 수 없어 테스트할 수 없어요'), 'error');
      return;
    }
    location.reload();
  }

  function devResetSave() {
    UI.confirmBox(LL.t('저장 데이터 초기화'), LL.t('저장된 데이터를 모두 지우고 새로고침해요.<br>되돌릴 수 없어요.'), LL.t('초기화'), function () {
      blockSave = true;
      Save.clear();
      location.reload();
    });
  }

  // 키보드 Esc로 팝업 닫기
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (endingPlaying) return; // 엔딩 중에는 [계속하기]로만 닫음
    if (UI.isModalOpen()) { if (!lockLost && !(state && state.pendingOffline)) UI.hideModal(); }
    else if (UI.isSheetOpen()) UI.closeSheet();
  });

  // 테스트 확인용으로 현재 상태를 콘솔에서 볼 수 있게 노출
  LL.Game = {
    getState: function () { return state; },
    isRunning: function () { return running; },
    getNextPayAt: function () { return nextPayAt; }
  };

  // ---------- 실행 ----------
  // Artifact로 공유할 때는 새 버전을 배포하면 열려 있는 화면도 자동으로 바뀝니다.
  //   1) 바뀌기 직전(snapshot): 지금 진행을 localStorage에 저장
  //   2) 바뀐 뒤(ready): 게임 중이었다면 시작 화면 없이 바로 이어서 진행
  // itch.io나 로컬 파일에는 window.claude가 없으므로 평소처럼 시작 화면부터 나옵니다.
  const hot = window.claude && window.claude.hot;
  if (hot && typeof hot.snapshot === 'function') {
    hot.snapshot(function () {
      saveIfRunning();
      return { resume: running };
    });
  }
  function startup(data) {
    boot();
    if (data && data.resume && hasSave) beginGame();
  }
  function launch() {
    if (hot && typeof hot.ready === 'function') hot.ready(startup);
    else startup((hot && hot.data) || {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', launch);
  else launch();
})(window.LL);
