/* =========================================================
   ui.js — HTML 화면(HUD, 버튼, 팝업, 알림) 갱신
   게임 규칙은 모르고, 받은 상태를 화면에 보여 주기만 합니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  const $ = function (id) { return document.getElementById(id); };
  // 숫자 표시: 1만부터는 늘 1.25만, 12.5만, 3.4억처럼 줄여 씀 (v36: 끄는 설정을 없앰)
  //   작을수록 소수 자리를 더 보여 줌: 10 미만은 둘째 자리, 100 미만은 첫째 자리, 그 위는 정수
  const compactNumbers = true;
  function shortNum(n, unit) {
    const v = n / unit;
    if (v >= 100) return Math.floor(v).toLocaleString('ko-KR');
    return (v >= 10 ? Math.floor(v * 10) / 10 : Math.floor(v * 100) / 100).toString();
  }
  // 영어: 1만 → 10K, 1백만 → 1.25M, 10억 → 1.25B, 1조 → 1.25T (자릿수 규칙은 한국어와 같음)
  const EN_UNITS = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e4, 'K']];
  function enUnit(n) {
    for (let i = 0; i < EN_UNITS.length; i++) if (n >= EN_UNITS[i][0]) return EN_UNITS[i];
    return null;
  }
  const fmt = function (n) {
    n = Math.floor(n);
    if (LL.isEn()) {
      const u = compactNumbers && enUnit(n);
      return u ? shortNum(n, u[0]) + u[1] : n.toLocaleString('en-US');
    }
    if (compactNumbers && n >= 100000000) return shortNum(n, 100000000) + '억';
    if (compactNumbers && n >= 10000) return shortNum(n, 10000) + '만';
    return n.toLocaleString('ko-KR');
  };
  // 위쪽 돈 알약 전용: 1억 이상은 설정과 상관없이 "10.05억" (자릿수가 늘어 옆 알약에 닿지 않게). 영어는 "1.25B"
  function hudMoney(n) {
    n = Math.floor(n);
    if (LL.isEn()) {
      const u = n >= 1e9 ? enUnit(n) : null;
      if (!u) return fmt(n);
      const v = n / u[0];
      return (v >= 1000 ? Math.floor(v).toLocaleString('en-US') : (Math.floor(v * 100) / 100).toFixed(2)) + u[1];
    }
    if (n < 100000000) return fmt(n);
    const v = n / 100000000;
    return (v >= 1000 ? Math.floor(v).toLocaleString('ko-KR') : (Math.floor(v * 100) / 100).toFixed(2)) + '억';
  }
  // 효과 글("돈 -300 · 컨디션 +10")에 색 입히기: 얻는 것은 초록, 잃는 것은 빨강
  function effectHtml(text) {
    return String(text).split(' · ').map(function (part) {
      const cls = /-\d/.test(part) ? 'minus' : (/\+/.test(part) ? 'plus' : '');
      return cls ? '<span class="' + cls + '">' + escapeHtml(part) + '</span>' : escapeHtml(part);
    }).join(' · ');
  }
  // 다 키운 구역의 큰 버튼이 데려다줄 곳: 아직 할 일이 남은 다른 구역 (없으면 null)
  const GO_TEXT = { office: LL.t('오피스로'), cafe: LL.t('카페로'), hospital: LL.t('병원으로'), apt: LL.t('아파트로'), station: LL.t('역으로'), market: LL.t('시장으로'), hall: LL.t('시청으로'), tower: LL.t('타워로') };
  function nextBusyZone(state, from) {
    const E = LL.Economy;
    const cur = E.shopZone(from);
    return E.SHOP_ZONES.find(function (z) {
      if (z === cur || !E.zoneOpen(state, z)) return false;
      const main = E.getZoneMainItem(state, z);
      return (main && !main.done) || E.countZoneAffordable(state, z) > 0;
    }) || null;
  }
  function setCompactNumbers() {
    shopKey = ''; // 버튼 글자를 다시 그리게 함
    labelKey = '';
    goalKey = '';
    sheetKey = '';
  }

  // 클릭으로 구매하는 하단 버튼: 큰 버튼(고용·확장)과 추천 버튼
  const SHOP_IDS = ['hire', 'rec'];
  let sheetKey = '';
  let els = {};
  let handlers = {};
  let shopKey = '';
  let labelKey = '';
  let toastTimer = null;
  // 키보드(Tab)로 조작 중일 때만 창을 열면서 첫 버튼에 초점을 줌
  //   마우스·터치로 하는 사람에게는 초점 테두리(청록색 줄)가 잠깐 번쩍이지 않게
  let usingKeyboard = false;
  window.addEventListener('keydown', function (e) { if (e.key === 'Tab') usingKeyboard = true; });
  window.addEventListener('pointerdown', function () { usingKeyboard = false; });

  function init(h) {
    handlers = h;
    els = {
      money: $('moneyValue'), moneyPill: $('moneyPill'), staff: $('staffValue'),
      income: $('incomeValue'), cycle: $('cycleValue'), timer: $('timerValue'),
      progress: $('progressFill'), floatLayer: $('floatLayer'),
      officeArea: $('officeArea'), stage: $('stage'),
      roomLabels: [$('roomLabelA'), $('roomLabelB')],
      sheetOverlay: $('sheetOverlay'), sheetTitle: $('sheetTitle'),
      sheetTabs: $('sheetTabs'), sheetBody: $('sheetBody'),
      upgradeBadge: $('upgradeBadge'),
      toast: $('toast'), startOverlay: $('startOverlay'), startBtn: $('startBtn'),
      startNote: $('startNote'), titleCanvas: $('titleCanvas'),
      modalOverlay: $('modalOverlay'), modal: $('modal'), goal: $('goalText')
    };

    // 픽셀 아이콘 그리기
    LL.Office.drawIcon($('iconCoin'), 'coin');
    LL.Office.drawIcon($('iconStaff'), 'staff');
    LL.Office.drawIcon($('iconGear'), 'gear');
    LL.Office.drawIcon($('iconUpgrades'), 'upgrade');
    LL.Office.drawIcon($('iconCompany'), 'company');
    LL.Office.drawIcon($('iconGem'), 'gem');
    LL.Office.drawIcon($('iconZoo'), 'zoo');
    LL.Office.drawIcon($('iconTown'), 'town');
    // 구역 탭 아이콘
    $('zoneTabs').querySelectorAll('[data-icon]').forEach(function (b) { LL.Office.drawIcon(b.querySelector('canvas'), b.getAttribute('data-icon')); });
    $('mapBtn').addEventListener('click', function () { if (handlers.toggleMap) handlers.toggleMap(); });
    // 마을 지도: 그림을 누른 위치를 그림 좌표로 바꿔서 알려 줌
    //   지도가 화면보다 길면 휠이나 끌기로 위아래로 밀어서 봄 (끈 뒤의 클릭은 무시)
    const canvas = $('officeCanvas');
    let drag = null, dragMoved = false;
    function toMapDy(px) { return px / canvas.getBoundingClientRect().height * LL.Office.H; }
    canvas.addEventListener('click', function (e) {
      if (dragMoved) { dragMoved = false; return; }
      if (!handlers.stageClick) return;
      const rc = this.getBoundingClientRect();
      handlers.stageClick((e.clientX - rc.left) / rc.width * LL.Office.W, (e.clientY - rc.top) / rc.height * LL.Office.H);
    });
    canvas.addEventListener('wheel', function (e) {
      if (tileZone !== 'town' || !handlers.scrollTown) return;
      e.preventDefault();
      handlers.scrollTown(toMapDy(e.deltaY) * 0.5);
    }, { passive: false });
    canvas.addEventListener('pointerdown', function (e) {
      if (tileZone !== 'town') return;
      drag = { y: e.clientY, total: 0 };
      dragMoved = false;
    });
    window.addEventListener('pointermove', function (e) {
      if (!drag || !handlers.scrollTown) return;
      const dy = drag.y - e.clientY;
      drag.y = e.clientY;
      drag.total += Math.abs(dy);
      if (drag.total > 6) dragMoved = true;
      handlers.scrollTown(toMapDy(dy));
    });
    window.addEventListener('pointerup', function () { drag = null; });
    $('btn-zoo').addEventListener('click', function () { if (handlers.openZoo) handlers.openZoo(); });
    $('emergBtn').addEventListener('click', function () { if (handlers.openEmergency) handlers.openEmergency(); });
    $('marketBtn').addEventListener('click', function () { if (handlers.openMarket) handlers.openMarket(); });
    $('hallBtn').addEventListener('click', function () { if (handlers.openHall) handlers.openHall(); });
    LL.Office.drawIcon($('iconProjects'), 'projects');
    $('btn-projects').addEventListener('click', function () { handlers.openSheet('projects'); });
    $('stageInfo').addEventListener('click', function () { handlers.openSheet('condition'); });
    $('eventBtn').addEventListener('click', function () { if (handlers.openEvent) handlers.openEvent(); });

    // 업그레이드·회사 현황 창
    $('btn-upgrades').addEventListener('click', function () { handlers.openSheet('upgrades'); });
    $('btn-company').addEventListener('click', function () { handlers.openSheet('company'); });
    $('sheetClose').addEventListener('click', function () { closeSheet(); if (LL.Sound) LL.Sound.play('click'); });
    // 창 바깥(어두운 부분)을 누르면 닫힘
    els.sheetOverlay.addEventListener('click', function (e) { if (e.target === els.sheetOverlay) closeSheet(); });
    // 탭과 구매 버튼은 창 내용이 자주 다시 그려지므로 "이벤트 위임"으로 처리
    els.sheetTabs.addEventListener('click', function (e) {
      const t = e.target.closest('[data-tab]');
      if (!t) return;
      sheet.tab = t.getAttribute('data-tab');
      sheetKey = '';
      if (LL.Sound) LL.Sound.play('click');
    });
    els.sheetBody.addEventListener('click', function (e) {
      const b = e.target.closest('[data-buy]');
      if (b && !b.disabled) handlers.buy(b.getAttribute('data-buy'));
      const a = e.target.closest('[data-accept]');
      if (a && !a.disabled) handlers.acceptProject(Number(a.getAttribute('data-accept')));
      const q = e.target.closest('[data-abandon]');
      if (q) handlers.abandonProject(Number(q.getAttribute('data-abandon')));
      const pl = e.target.closest('[data-pull]');
      if (pl && !pl.disabled && handlers.pull) handlers.pull(pl.getAttribute('data-pull'));
      const eq = e.target.closest('[data-equip]');
      if (eq && !eq.disabled && handlers.equipPet) handlers.equipPet(eq.getAttribute('data-equip'));
      const mk = e.target.closest('[data-mk]');
      if (mk && !mk.disabled && handlers.marketBuy) handlers.marketBuy(mk.getAttribute('data-mk'), mk.getAttribute('data-id') || '');
      const ts = e.target.closest('[data-town-see]');
      if (ts && !ts.disabled && handlers.showTownDeco) handlers.showTownDeco(ts.getAttribute('data-town-see'));
      const tt = e.target.closest('[data-town-toggle]');
      if (tt && !tt.disabled && handlers.toggleTownDeco) handlers.toggleTownDeco(tt.getAttribute('data-town-toggle'));
      const zd = e.target.closest('[data-zoo-deco]');
      if (zd && handlers.openZoo) handlers.openZoo('deco');
      const wr = e.target.closest('[data-wear]');
      if (wr && !wr.disabled && handlers.wearDeco) handlers.wearDeco(wr.getAttribute('data-wear'));
      const hp = e.target.closest('[data-hall-pick]');
      if (hp && !hp.disabled && handlers.hallPick) handlers.hallPick(hp.getAttribute('data-hall-pick'));
      const hs = e.target.closest('[data-hall-solve]');
      if (hs && !hs.disabled && handlers.hallSolve) handlers.hallSolve(Number(hs.getAttribute('data-hall-solve')));
      const re = e.target.closest('[data-replay-ending]');
      if (re && handlers.replayEnding) handlers.replayEnding();
      const o = e.target.closest('[data-outsource]');
      if (o && !o.disabled && handlers.outsource) handlers.outsource(Number(o.getAttribute('data-outsource')));
    });

    // 상점 버튼 만들기 + 클릭(마우스·터치 모두 click 이벤트로 처리)
    SHOP_IDS.forEach(function (id) {
      const btn = $('btn-' + id);
      buildShopButton(btn, id);
      // 큰 버튼은 "고용"과 "확장"을 오가므로 지금 표시된 항목 id로 구매
      btn.addEventListener('click', function () {
        // 다 키운 구역에서는 큰 버튼이 "다음 구역으로 가기"가 됨
        if (btn._goZone && handlers.changeZone) { handlers.changeZone(btn._goZone); return; }
        handlers.buy(btn._itemId || id);
      });
      els['btn_' + id] = btn;
    });

    $('menuBtn').addEventListener('click', function () { handlers.openMenu(); });

    // 비활성 버튼은 클릭이 통과(pointer-events: none)하므로
    // 하단 영역에서 눌린 위치를 확인해 "돈 부족" 안내를 띄웁니다
    document.querySelector('.shop').addEventListener('click', function (e) {
      if (e.target.closest('.shop-btn')) return;
      SHOP_IDS.forEach(function (id) {
        const btn = els['btn_' + id];
        const rc = btn.getBoundingClientRect();
        if (btn.disabled && e.clientX >= rc.left && e.clientX <= rc.right && e.clientY >= rc.top && e.clientY <= rc.bottom) {
          handlers.denied(btn._itemId || id);
        }
      });
    });
    $('zoneTabs').addEventListener('click', function (e) {
      const b = e.target.closest('[data-zone]');
      if (b && handlers.changeZone) handlers.changeZone(b.getAttribute('data-zone'));
    });
    $('floorDown').addEventListener('click', function () { handlers.changeFloor(-1); });
    $('floorUp').addEventListener('click', function () { handlers.changeFloor(1); });
    // 시작 화면은 아무 곳이나 누르면 시작 (새 게임은 설정 → 게임 → 새로 하기)
    els.startOverlay.addEventListener('click', function () {
      if (els.startOverlay.classList.contains('show') && !isModalOpen()) handlers.start();
    });
    // 시작 화면 지구본: 언어 고르기 (눌러도 게임은 시작하지 않음)
    LL.Office.drawIcon($('iconGlobe'), 'globe');
    $('titleLangText').textContent = LL.lang === 'en' ? 'English' : '한국어';
    $('titleLang').addEventListener('click', function (e) {
      e.stopPropagation();
      if (LL.Sound) LL.Sound.play('click');
      if (handlers.language) handlers.language();
    });


    window.addEventListener('resize', fitStage);
    if (window.ResizeObserver) new ResizeObserver(fitStage).observe(els.officeArea);
    fitStage();
  }

  // 버튼 안쪽 구조: 아이콘 / 이름 / 비용 / 효과 / 구매 가능 여부
  function buildShopButton(btn, id) {
    btn.innerHTML =
      '<span class="btn-icon"><canvas width="16" height="16"></canvas></span>' +
      '<span class="btn-body">' +
        '<span class="btn-name"></span>' +
        '<span class="btn-cost"><canvas width="16" height="16"></canvas><span class="cost-num"></span></span>' +
        '<span class="btn-effect"></span>' +
      '</span>' +
      '<span class="btn-status"></span>';
    const canvases = btn.querySelectorAll('canvas');
    LL.Office.drawIcon(canvases[0], id);
    LL.Office.drawIcon(canvases[1], 'coin');
    btn._iconCanvas = canvases[0];
    btn._icon = id;
    btn._itemId = id;
    btn._name = btn.querySelector('.btn-name');
    btn._cost = btn.querySelector('.cost-num');
    btn._effect = btn.querySelector('.btn-effect');
    btn._status = btn.querySelector('.btn-status');
  }

  // 오피스 canvas를 남는 공간에 비율을 지키며 맞춤
  //   빈 띠가 남지 않게 더 큰 쪽 배율을 씀 (cover).
  //   양옆이 넘치면 가운데 기준으로 잘리고, 위아래가 넘치면 위(벽)가 잘림 → 아래 방은 항상 보임
  function fitStage() {
    const a = els.officeArea;
    if (!a) return;
    const aw = a.clientWidth, ah = a.clientHeight;
    const s = Math.max(aw / LL.Office.W, ah / LL.Office.H);
    if (!(s > 0)) return;
    const w = Math.ceil(LL.Office.W * s), h = Math.ceil(LL.Office.H * s);
    els.stage.style.width = w + 'px';
    els.stage.style.height = h + 'px';
    els.stage.style.left = Math.floor((aw - w) / 2) + 'px';
    els.stage.style.top = (h > ah ? ah - h : 0) + 'px';
  }

  // ---------- 상단 HUD ----------
  let staffIconKey = 'staff';
  function updateHud(state, info) {
    els.money.textContent = hudMoney(state.money);
    const h = state.hospital;
    const staffText = info.zone === 'hospital' && h
      ? LL.t('의료진 {0} / {1}', [h.doctors + h.nurses, h.wards * 6])
      : info.zone === 'apt' && state.apt ? LL.t('세대 {0} / {1}', [state.apt.units, LL.Apartment.maxUnits(state)])
      : info.zone === 'cafe' && state.cafe ? LL.t('메뉴 Lv.{0}', [LL.Cafe.totalLevel(state)])
      : info.zone === 'station' && state.station ? LL.t('역 Lv.{0}', [state.station.lines + state.station.platform + state.station.tour])
      : info.zone === 'market' && state.market ? LL.t('장날까지 {0}주', [Math.max(1, state.market.nextDayIn)])
      : info.zone === 'hall' && state.hall ? LL.t('만족도 {0}%', [state.hall.happy])
      : info.zone === 'tower' ? (state.tower ? (LL.Tower.complete(state) ? LL.t('완공 · 수익 +{0}%', [Math.round(LL.Tower.incomeBonus(state) * 100)]) : LL.t('공사 {0}/{1}', [LL.Tower.stepDone(state), LL.Tower.TOTAL])) : LL.t('착공 전'))
      : LL.t('직원 {0} / {1}', [state.employees, LL.Economy.getMaxEmployees(state)]);
    if (els.staff.textContent !== staffText) els.staff.textContent = staffText;
    // 알약 아이콘도 구역에 맞게 (카페·아파트·역은 그 구역 아이콘, 나머지는 사람)
    const staffIcon = (info.zone === 'cafe' && state.cafe) ? 'cafe' : (info.zone === 'apt' && state.apt) ? 'apt' : (info.zone === 'station' && state.station) ? 'station' : (info.zone === 'market' && state.market) ? 'market' : (info.zone === 'hall' && state.hall) ? 'hall' : info.zone === 'tower' ? 'tower' : 'staff';
    if (staffIconKey !== staffIcon) { LL.Office.drawIcon($('iconStaff'), staffIcon); staffIconKey = staffIcon; }
    const gp = $('gemPill');
    const showGem = state.gems > 0 || LL.Zoo.unlocked(state);
    if (gp.hidden === showGem) gp.hidden = !showGem;
    $('gemValue').textContent = state.gems;
    els.income.textContent = '+' + fmt(info.income);
    els.cycle.textContent = info.cycle;
    // 역 러시아워 중이면 오른쪽 "다음 수익 N초" 자리에 "🚆 러시아워 ×2" (수익 옆에 붙이면 글자가 겹침)
    //   남은 시간은 아래 막대로 보이니 러시아워 동안만 글을 바꿈. 막대는 주황 줄무늬로
    const rush = info.running && LL.Station.rushActive(state);
    els.timer.textContent = rush ? LL.t('🚆 러시아워 ×{0}', [LL.Station.CFG.RUSH_MULT])
      : (info.running ? '' : LL.t('대기 중')); // 남은 시간은 아래 막대가 보여 주니 글은 뺌
    els.timer.classList.toggle('rush', rush);
    els.progress.classList.toggle('rush', rush);
    els.progress.style.width = (Math.max(0, Math.min(1, info.progress)) * 100).toFixed(1) + '%';
  }

  // ---------- 하단 버튼 (상태가 바뀔 때만 다시 그림) ----------
  function updateShop(state, running) {
    const E = LL.Economy;
    // 보고 있는 구역의 [큰 버튼, 추천] (마을·동물원에서는 오피스)
    const items = E.getShopItems(state, tileZone);
    // 추천할 것이 없으면 "모두 완료" 카드
    if (!items[1]) items[1] = { id: 'none', icon: 'upgrade', name: LL.t('추천 없음'), cost: 0, effect: LL.t('다 샀어요'), done: true, status: 'done', doneText: LL.t('완료') };
    // 큰 버튼이 "완성"이면 할 일이 남은 다른 구역으로 가는 버튼으로 씀
    const goZone = items[0].status === 'done' ? nextBusyZone(state, tileZone) : null;
    // 업그레이드 배지: 마을·동물원에서는 모든 구역 합계, 그 밖에는 보고 있는 구역만
    const affordable = E.SHOP_ZONES.indexOf(tileZone) >= 0 ? E.countZoneAffordable(state, tileZone)
      : E.SHOP_ZONES.reduce(function (n, z) { return n + (E.zoneOpen(state, z) ? E.countZoneAffordable(state, z) : 0); }, 0);
    const perSec = E.getExpectedPerSecond(state);
    const key = running + '|' + tileZone + '|' + goZone + '|' + affordable + '|' + state.reputation + '|' + Math.round(perSec * 10) + '|' + items.map(function (it) {
      return [it.id, it.status, it.cost, it.name, it.need, it.effect].join(':');
    }).join('|');
    if (key === shopKey) return;
    shopKey = key;

    // 업그레이드 타일: 지금 살 수 있는 개수
    els.upgradeBadge.textContent = affordable > 0 ? LL.t('{0}개', [affordable]) : '';
    els.upgradeBadge.className = 'btn-status badge';
    // 이 구역에 살 수 있는 업그레이드가 있으면 업그레이드 버튼에도 빨간 점 (구역 탭 빨간 점을 보고 들어왔을 때 어디를 누를지 보이게)
    $('btn-upgrades').classList.toggle('has-dot', affordable > 0);

    // [0] 큰 노란 버튼(고용 또는 확장), [1] 추천 업그레이드
    items.forEach(function (it, idx) {
      const btn = els['btn_' + SHOP_IDS[idx]];
      btn._itemId = it.id;
      if (btn._icon !== it.icon) {
        LL.Office.drawIcon(btn._iconCanvas, it.icon);
        btn._icon = it.icon;
      }
      btn._name.textContent = it.name;
      // 더 살 수 없는 항목(최대 인원, 최대 레벨)은 비용 대신 "-"
      btn._cost.textContent = it.done && !it.cost ? '-' : fmt(it.cost);
      const go = idx === 0 ? goZone : null;
      btn._goZone = go;
      btn._effect.textContent = go ? LL.t('{0} 가기 ▸', [GO_TEXT[go]]) : it.effect;
      // 더 살 것이 없으면 비용 줄(동전 · -)은 숨김
      btn.classList.toggle('no-cost', !!it.done && !it.cost);
      btn.classList.toggle('go', !!go);
      let statusText;
      // 살 수 있을 때는 버튼 색으로 충분하니 글을 비움
      if (it.status === 'done') statusText = it.doneText + ' ✓';
      else if (it.status === 'ok') statusText = '';
      else if (it.status === 'locked') statusText = '🔒 ' + it.lockText + lockRepText(state, it);
      else statusText = LL.t('{0} 부족', [fmt(it.need)]);
      btn._status.textContent = statusText;
      btn._status.className = 'btn-status ' + it.status;
      // 돈이 부족하거나 이미 구매했으면 누를 수 없음
      btn.disabled = !running || (it.status !== 'ok' && !go);
      btn.classList.toggle('is-done', it.status === 'done');
      btn.setAttribute('aria-label', LL.t('{0}, 비용 {1}, {2}, {3}', [it.name, it.cost, it.effect, statusText]));
    });
  }

  // 방 이름표: 잠김 / 해금
  // 보고 있는 층의 시설 2개 이름표
  //   잠긴 방은 자물쇠 아래, 해금된 방은 칸막이 위(문패처럼)에 표시
  function updateRoomLabels(state, floor, zone) {
    const E = LL.Economy;
    updateTownLabels(state, zone);
    const hideLabels = zone === 'zoo' || zone === 'town' || zone === 'cafe' || zone === 'apt' || zone === 'station' || zone === 'market' || zone === 'hall' || zone === 'tower';
    els.roomLabels.forEach(function (el) { if (el.hidden !== hideLabels) el.hidden = hideLabels; });
    if (hideLabels) { labelKey = 'zoo'; return; }
    if (zone === 'hospital') {
      if (labelKey === 'hospital') return;
      labelKey = 'hospital';
      setLabel(els.roomLabels[0], 44, 143, true, LL.t('대기실'), '');
      setLabel(els.roomLabels[1], 136, 143, true, LL.t('병실'), '');
      return;
    }
    const ids = E.facilitiesOnFloor(floor + 1);
    const key = floor + '|' + ids.map(function (id) { return E.facilityLevel(state, id); }).join(',');
    if (key === labelKey) return;
    labelKey = key;
    ids.forEach(function (id, slot) {
      const f = E.FACILITIES[id];
      const lv = E.facilityLevel(state, id);
      const open = lv > 0;
      setLabel(els.roomLabels[slot], slot === 0 ? 44 : 136, open ? 143 : 186, open,
        f.name + ' Lv.' + lv, '🔒 ' + f.name + ' · ' + fmt(f.costs[1]));
    });
  }

  // 마을 지도 땅 이름표 (칸이 좁아서 짧게): "오피스 5층" / "🔒 병원" / "☕ 카페 개업" ...
  //   잠긴 땅의 조건은 누르면 알림으로 알려 줌
  //   살 수 있는 것이 있는 구역은 이름표 오른쪽 위에 빨간 점 (구역 탭과 같은 기준)
  //   지도를 위아래로 밀면 이름표도 같이 움직이고, 화면 밖이면 숨김
  //   칸 목록은 office.js의 TOWN_LOTS (이름표 칸은 모자라면 여기서 만들어 붙임)
  let townKey = '';
  function townLabelEl(i) {
    let el = $('townLabel' + i);
    if (!el) {
      el = document.createElement('div');
      el.id = 'townLabel' + i;
      el.className = 'room-label town-label';
      el.hidden = true;
      els.stage.appendChild(el);
    }
    return el;
  }
  function updateTownLabels(state, zone) {
    const on = zone === 'town';
    const zooOpen = LL.Zoo.unlocked(state);
    const h = state.hospital, A = LL.Apartment, Cf = LL.Cafe, St = LL.Station, Mk = LL.Market, Hl = LL.CityHall, E = LL.Economy;
    const byId = {
      office: [LL.t('오피스 {0}층', [state.floors]), true],
      cafe: state.cafe ? [LL.t('카페 Lv.{0}', [Cf.totalLevel(state)]), true] : (Cf.unlocked(state) ? [LL.t('☕ 카페 개업'), 'soon'] : [LL.t('🔒 카페'), false]),
      hospital: h ? [LL.t('병원 {0}병동', [h.wards]), true] : [LL.t('🔒 병원'), false],
      zoo: zooOpen ? [LL.t('동물원 {0}/12', [Object.keys(state.pets).length]), true] : [LL.t('🔒 동물원'), false],
      apt: state.apt ? [LL.t('아파트 {0}세대', [state.apt.units]), true] : (A.unlocked(state) ? [LL.t('🏠 아파트 짓기'), 'soon'] : [LL.t('🔒 아파트'), false]),
      station: state.station ? [(St.rushActive(state) ? LL.t('🚆 러시아워') : LL.t('센트럴 역')), true] : (St.unlocked(state) ? [LL.t('🚆 역 짓기'), 'soon'] : [LL.t('🔒 역'), false]),
      market: state.market ? [LL.t('전통시장'), true] : (Mk.unlocked(state) ? [LL.t('🏮 시장 짓기'), 'soon'] : [LL.t('🔒 시장'), false]),
      hall: state.hall ? [LL.t('시청 😊{0}%', [state.hall.happy]), true] : (Hl.unlocked(state) ? [LL.t('🏛 시청 짓기'), 'soon'] : [LL.t('🔒 시청'), false]),
      tower: state.tower ? (LL.Tower.complete(state) ? [LL.t('🏢 본사 타워'), true] : [LL.t('🏗 타워 {0}', [LL.Tower.stageText(state)]), true])
        : (LL.Tower.unlocked(state) ? [LL.t('🏗 타워 착공'), 'soon'] : (state.hall ? [LL.t('🔒 본사 타워'), false] : null)),
      plaza: state.market ? [LL.t('🌳 광장 {0}/{1}', [Mk.placedTownDecos(state).length, Mk.TOWN_DECOS.length]), true] : null
    };
    const lots = on ? LL.Office.townLots(state) : [];
    const scroll = LL.Office.getTownScroll();
    const texts = lots.map(function (lot) {
      const t = byId[lot.id];
      return t ? t.concat([E.SHOP_ZONES.indexOf(lot.id) >= 0 && E.zoneHasAffordable(state, lot.id)]) : null;
    });
    const key = on + '|' + scroll + '|' + JSON.stringify(texts);
    if (key === townKey) return;
    townKey = key;
    els.stage.classList.toggle('clickable', on);
    LL.Office.TOWN_LOTS.forEach(function (lot, i) {
      const el = townLabelEl(i);
      const idx = lots.indexOf(lot);
      const t = idx >= 0 ? texts[idx] : null;
      const y = lot.y + lot.h - (lot.id === 'plaza' ? 6 : 3) - scroll; // 광장 이름표는 맨 아래 가장자리에 걸리지 않게 조금 위
      // 지도를 아래로 밀어서 이름표가 화면 위쪽(돈·수익 알약 자리)에 걸리면 숨김
      const show = on && !!t && y > 34 && y < LL.Office.H - 2;
      el.hidden = !show;
      if (!show) return;
      el.style.left = ((lot.x + lot.w / 2) / LL.Office.W * 100) + '%';
      el.style.top = (y / LL.Office.H * 100) + '%';
      el.textContent = t[0];
      el.className = 'room-label town-label ' + (t[1] === 'soon' ? 'soon' : (t[1] ? 'open' : 'locked')) + (t[2] ? ' has-dot' : '');
    });
  }

  // 층 확장이 잠겼을 때 " · 평판 120/200"
  function lockRepText(state, it) {
    if (it.progressText) return it.progressText;
    if (it.needRank === undefined) return '';
    return LL.t(' · 평판 {0}/{1}', [state.reputation, LL.Economy.CONFIG.RANKS[it.needRank].rep]);
  }

  // 다음 목표 한 줄: "다음 목표 회의실 해금 · 320 남음 (약 40초)"
  let goalKey = '';
  function updateGoal(state, running) {
    const E = LL.Economy;
    const g = E.getNextGoal(state);
    const main = E.getMainItem(state);
    let text, ready = false;
    // 열 수 있는 새 구역이 있으면 그걸 먼저 (오랜만에 돌아온 사람도 놓치지 않게)
    const nz = E.getNewZoneGoal(state);
    if (nz) {
      if (nz.need <= 0) { text = LL.t('새 구역 {0} · 지금 열 수 있어요! 위 탭 [{1}]', [nz.name, { station: LL.t('역'), market: LL.t('시장'), hall: LL.t('시청'), tower: LL.t('타워') }[nz.zone] || nz.name.replace('거리', '')]); ready = true; }
      else text = LL.t('새 구역: {0} · 약 {1}', [nz.name, shortTime(nz.seconds)]);
    } else if (state.tower && !LL.Tower.complete(state)) {
      // 본사 타워 공사 중: 다음 공사 단계가 목표 (완공 = 엔딩)
      const tw = E.getTowerMainItem(state);
      const perSec = E.getExpectedPerSecond(state);
      if (tw.status === 'ok') { text = LL.t('본사 타워: {0} 할 수 있어요! 위 탭 [타워]', [tw.name]); ready = true; }
      else text = LL.t('본사 타워 {0}/{1}: {2} · 약 {3}', [LL.Tower.stepDone(state), LL.Tower.TOTAL, tw.name, shortTime(perSec > 0 ? Math.ceil(tw.need / perSec) : 0)]);
    } else if (main.status === 'locked') {
      // 확장·병원 개업에 회사 등급이 필요할 때: 평판 목표를 보여 줌
      const needRank = main.needRank;
      if (main.id === 'ward') {
        text = LL.t('{0}: 응급 환자로 신뢰도{1} → {2}', [main.name.replace(' 열기', ''), main.progressText.replace(' · 신뢰도', ''), main.lockText.replace(' 필요', '')]);
      } else {
      const what = main.id === 'expand' ? LL.t('{0}층', [state.floors + 1]) : LL.t('병원');
      text = LL.t('{0}: 프로젝트로 평판 {1}/{2} → {3}', [what, state.reputation, E.CONFIG.RANKS[needRank].rep, E.CONFIG.RANKS[needRank].name]);
      }
    } else if (!g) {
      // 살 것을 다 샀으면 다음 회사 등급 → 업적 순서로 목표를 보여 줌
      const R = E.CONFIG.RANKS, ri = E.getRankIndex(state);
      const got = Object.keys(state.achievements).length, total = LL.Company.ACHIEVEMENTS.length;
      if (state.hall && state.hall.happy < 100) text = LL.t('시청 민원을 해결해 주민 만족도 {0}% → 100% (본사 타워 착공)', [state.hall.happy]);
      else if (LL.Tower.complete(state)) text = LL.t('🏢 본사 타워 완공! 마을은 계속 돌아가요');
      else if (ri < R.length - 1) text = LL.t('{0}까지 평판 {1}/{2}', [R[ri + 1].name, state.reputation, R[ri + 1].rep]);
      else if (got < total) text = LL.t('업적 모으기 {0}/{1}', [got, total]);
      else text = LL.t('모든 목표 달성! 🎉');
    } else if (g.need <= 0) {
      text = LL.t('{0} 살 수 있어요!', [g.item.name]);
      ready = true;
    } else {
      text = LL.t('다음: {0} · 약 {1}', [g.item.name, shortTime(g.seconds)]);
    }
    const key = text + ready + running;
    if (key === goalKey) return;
    goalKey = key;
    els.goal.textContent = text;
    els.goal.classList.toggle('ready', ready && running);
    els.goal.parentNode.classList.toggle('ready', ready && running);
  }
  // 초 → "40초", "3분", "1시간 5분"
  function shortTime(sec) {
    const U = LL.isEn() ? ['s', 'm', 'h'] : ['초', '분', '시간'];
    if (sec < 60) return Math.max(1, sec) + U[0];
    if (sec < 3600) return Math.round(sec / 60) + U[1];
    const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    return h + U[2] + (m ? ' ' + m + U[1] : '');
  }
  function setLabel(el, x, y, open, openText, lockedText) {
    el.style.left = (x / LL.Office.W * 100) + '%';
    el.style.top = (y / LL.Office.H * 100) + '%';
    el.textContent = open ? openText : lockedText;
    el.className = 'room-label ' + (open ? 'open' : 'locked');
  }

  // 층 이동 버튼: 2층 이상 열렸을 때만 보임
  let floorKey = '';
  function updateFloorNav(state, floor, zone) {
    const hosp = zone === 'hospital';
    const zooOpen = LL.Zoo.unlocked(state);
    const count = (zone === 'zoo' || zone === 'town' || zone === 'cafe' || zone === 'apt' || zone === 'station' || zone === 'market' || zone === 'hall' || zone === 'tower') ? 1 : (hosp ? (state.hospital ? state.hospital.wards : 1) : state.floors);
    $('mapLabel').textContent = zone === 'town' ? LL.t('나가기') : LL.t('마을');
    // 구역 탭이 보이면 탭에 마을이 있으니 오른쪽 위 마을 버튼은 숨김 (같은 기능이 두 군데 있지 않게)
    const tabsOn = !!state.hospital || zooOpen || LL.Cafe.unlocked(state);
    if ($('mapBtn').hidden !== tabsOn) $('mapBtn').hidden = tabsOn;
    const cafeOn = LL.Cafe.unlocked(state);
    const aptOn = LL.Apartment.unlocked(state);
    const stOn = LL.Station.unlocked(state);
    const mkOn = LL.Market.unlocked(state);
    const hlOn = LL.CityHall.unlocked(state);
    const twOn = LL.Tower.unlocked(state);
    // 다른 구역에 살 수 있는 것이 있으면 그 구역 탭에 빨간 점
    const E = LL.Economy;
    const dots = E.SHOP_ZONES.filter(function (z) { return z !== zone && E.zoneHasAffordable(state, z); });
    // 열 수 있는데 아직 안 지은 구역: 노란 N 표시 (돈이 모자라도)
    const fresh = E.newZones(state);
    const key = zone + '|' + count + '|' + floor + '|' + !!state.hospital + '|' + zooOpen + '|' + cafeOn + '|' + aptOn + '|' + stOn + '|' + mkOn + '|' + hlOn + '|' + twOn + '|' + dots.join(',') + '|' + fresh.join(',');
    if (key === floorKey) return;
    floorKey = key;
    // 구역 탭이 보이면 층 버튼 자리는 늘 비워 둠 (층이 없는 구역에서는 안 보이게만) → 탭 위치·크기가 구역마다 같음
    const tabsShown = !!state.hospital || zooOpen || cafeOn;
    $('floorNav').hidden = count < 2 && !tabsShown;
    $('floorNav').classList.toggle('off', count < 2);
    const stripEmpty = count < 2 && !state.hospital && !zooOpen && !cafeOn;
    if ($('navStrip').hidden !== stripEmpty) { $('navStrip').hidden = stripEmpty; fitStage(); }
    $('floorName').textContent = hosp ? LL.t('{0}병동', [floor + 1]) : (floor + 1) + 'F';
    $('floorDown').disabled = floor <= 0;
    $('floorUp').disabled = floor >= count - 1;
    // 구역 탭: 병원·동물원·카페 중 하나라도 열렸을 때만. 아직 안 열린 구역 버튼은 숨김
    $('zoneTabs').hidden = !state.hospital && !zooOpen && !cafeOn;
    $('zoneTabs').querySelectorAll('[data-zone]').forEach(function (b) {
      const z = b.getAttribute('data-zone');
      b.hidden = (z === 'hospital' && !state.hospital) || (z === 'zoo' && !zooOpen) || (z === 'cafe' && !cafeOn) || (z === 'apt' && !aptOn) || (z === 'station' && !stOn) || (z === 'market' && !mkOn) || (z === 'hall' && !hlOn) || (z === 'tower' && !twOn);
      b.classList.toggle('active', z === zone);
      b.classList.toggle('has-dot', dots.indexOf(z) >= 0);
      b.classList.toggle('is-new', fresh.indexOf(z) >= 0);
    });
  }

  // ---------- 피드백 ----------
  function floatText(text, big) {
    const d = document.createElement('div');
    d.className = 'float-text' + (big ? ' big' : '');
    d.textContent = text;
    els.floatLayer.appendChild(d);
    setTimeout(function () { d.remove(); }, 1300);
  }

  function bumpMoney() {
    els.moneyPill.classList.remove('bump');
    void els.moneyPill.offsetWidth; // 애니메이션 다시 시작
    els.moneyPill.classList.add('bump');
  }

  function toast(msg, type) {
    els.toast.textContent = msg;
    els.toast.className = 'toast show ' + (type || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.className = 'toast'; }, 1800);
  }

  // ---------- 언어 고르기 창 (지구본) ----------
  //   두 말로 같이 적어서 어느 언어를 쓰는 사람이든 알아봄. onPick('ko' | 'en')
  function showLanguagePicker(onPick) {
    const cur = LL.lang;
    showModal({
      title: '🌐 Language · 언어',
      html: '<div class="lang-pick"></div>',
      buttons: [
        { label: '한국어' + (cur === 'ko' ? ' ✓' : ''), cls: cur === 'ko' ? 'primary' : '', onClick: function () { if (cur !== 'ko') onPick('ko'); } },
        { label: 'English' + (cur === 'en' ? ' ✓' : ''), cls: cur === 'en' ? 'primary' : '', onClick: function () { if (cur !== 'en') onPick('en'); } },
        { label: cur === 'en' ? 'Close' : '닫기' }
      ]
    });
  }

  // ---------- 시작 화면 ----------
  function showStart(hasSave, storageOk) {
    els.startBtn.textContent = hasSave ? LL.t('화면을 눌러 이어하기') : LL.t('화면을 눌러 시작');
    // 저장이 될 때는 따로 알리지 않고, 막혀 있을 때만 경고
    els.startNote.textContent = storageOk ? '' : LL.t('저장이 막혀 있어 새로고침하면 진행이 사라져요');
    $('titleVer').textContent = LL.GAME_VERSION || '';
    els.startOverlay.classList.add('show');
  }
  function hideStart() { els.startOverlay.classList.remove('show'); }
  function isStartShown() { return els.startOverlay.classList.contains('show'); }

  // ---------- 공용 팝업 ----------
  // opts: { title, html, buttons: [{label, cls, onClick}], dev: [{label, cls, onClick}] }
  function showModal(opts) {
    const m = els.modal;
    m.innerHTML = '';
    if (opts.title) {
      const h = document.createElement('h2');
      h.textContent = opts.title;
      m.appendChild(h);
    }
    if (opts.html) {
      const body = document.createElement('div');
      body.innerHTML = opts.html;
      body.style.display = 'flex';
      body.style.flexDirection = 'column';
      body.style.gap = '2cqw';
      m.appendChild(body);
    }
    function makeButtons(list, parent) {
      list.forEach(function (b) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'menu-btn ' + (b.cls || '');
        if (b.sub) btn.innerHTML = '<b>' + escapeHtml(b.label) + '</b><small>' + b.sub + '</small>';
        else btn.textContent = b.label;
        if (b.disabled) btn.disabled = true;
        btn.addEventListener('click', function () {
          if (LL.Sound) LL.Sound.play('click');
          if (!b.keepOpen) hideModal();
          if (b.onClick) b.onClick();
        });
        parent.appendChild(btn);
      });
    }
    const stack = document.createElement('div');
    stack.className = 'btn-stack';
    makeButtons(opts.buttons || [], stack);
    m.appendChild(stack);
    if (opts.dev && opts.dev.length) {
      // 개발용 도구는 접어 두고, 눌러야 펼쳐짐
      const dev = document.createElement('details');
      dev.className = 'dev-box';
      const t = document.createElement('summary');
      t.className = 'dev-title';
      t.textContent = LL.t('개발용 도구');
      dev.appendChild(t);
      makeButtons(opts.dev, dev);
      m.appendChild(dev);
    }
    els.modalOverlay.classList.add('show');
    const first = m.querySelector('button');
    if (first && usingKeyboard) first.focus();
  }
  function hideModal() { els.modalOverlay.classList.remove('show'); }
  function isModalOpen() { return els.modalOverlay.classList.contains('show'); }

  // 마을·동물원에서 업그레이드를 누르면: 구역 고르기 ("카페 · 1개 살 수 있어요")
  function showZonePicker(state, onPick) {
    const E = LL.Economy;
    const buttons = E.SHOP_ZONES.filter(function (z) { return E.zoneOpen(state, z); }).map(function (z) {
      const n = E.countZoneAffordable(state, z) + (E.getZoneMainItem(state, z).status === 'ok' ? 1 : 0);
      return {
        label: ZONE_NAMES[z] + (n > 0 ? LL.t(' · {0}개 살 수 있어요', [n]) : ''),
        cls: n > 0 ? 'primary' : '',
        onClick: function () { onPick(z); }
      };
    });
    buttons.push({ label: LL.t('닫기') });
    showModal({ title: LL.t('어느 구역을 볼까요?'), buttons: buttons });
  }

  // 확인창 (브라우저 confirm 대신 게임 안 팝업 사용)
  function confirmBox(title, message, yesLabel, onYes) {
    showModal({
      title: title,
      html: '<p>' + message + '</p>',
      buttons: [
        { label: yesLabel, cls: 'danger', onClick: onYes },
        { label: LL.t('취소') }
      ]
    });
  }

  // 초 → "1시간 2분 3초"
  function formatDuration(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const parts = [];
    const U = LL.isEn() ? ['h', 'm', 's'] : ['시간', '분', '초'];
    if (h) parts.push(h + U[0]);
    if (m) parts.push(m + U[1]);
    if (!h && (s || !parts.length)) parts.push(s + U[2]);
    return parts.join(' ');
  }

  // 오프라인 보상 팝업
  function showOffline(pending, onClaim, rate) {
    showModal({
      title: LL.t('다녀오셨군요!'),
      html:
        LL.t('<p><b>{0}</b> 동안 번 돈{1}</p><div class="reward">+{2}</div>', [formatDuration(pending.seconds), pending.capped ? LL.t(' (최대 24시간)') : '', fmt(pending.amount)]),
      buttons: [{ label: LL.t('보상 받기'), cls: 'primary', onClick: onClaim }]
    });
  }

  // ---------- 아래에서 올라오는 창: 업그레이드 / 회사 현황 ----------
  //   업그레이드 창은 구역마다 따로: 오피스 = 공통·1F~5F 탭, 병원·카페 = 탭 없이 카드만
  const sheet = { kind: null, tab: 'common', zone: 'office' };
  const OFFICE_TABS = ['common', '1', '2', '3', '4', '5'];
  const ZONE_NAMES = { office: LL.t('오피스'), hospital: LL.t('병원'), cafe: LL.t('카페'), apt: LL.t('아파트'), station: LL.t('센트럴 역'), market: LL.t('전통시장'), hall: LL.t('시청'), tower: LL.t('본사 타워') };

  // openSheet('upgrades', state, zone): zone을 안 주면 지금 보고 있는 구역
  function openSheet(kind, state, tab) {
    sheet.kind = kind;
    if (kind === 'company') sheet.tab = tab || 'company';
    if (kind === 'market') sheet.tab = tab || 'stalls';
    if (kind === 'hall') sheet.tab = tab || 'petitions';
    if (kind === 'zoo') sheet.tab = tab || 'pets';
    if (kind === 'upgrades') {
      sheet.zone = LL.Economy.shopZone(tab || tileZone);
      if (sheet.zone !== 'office') sheet.tab = sheet.zone;
      else {
        // 오피스는 "살 수 있는 것이 있는 첫 탭"을 먼저 보여 줌
        const items = LL.Economy.getZoneUpgrades(state, 'office');
        const firstOk = OFFICE_TABS.find(function (t) { return tabItems(items, t).some(function (it) { return it.status === 'ok'; }); });
        sheet.tab = firstOk || (OFFICE_TABS.indexOf(sheet.tab) >= 0 ? sheet.tab : 'common');
      }
    }
    sheetKey = '';
    els.sheetOverlay.classList.add('show');
    updateSheet(state);
    if (usingKeyboard) $('sheetClose').focus();
  }
  function closeSheet() { sheet.kind = null; els.sheetOverlay.classList.remove('show'); }
  function isSheetOpen() { return !!sheet.kind; }

  function tabItems(items, tab) {
    return items.filter(function (it) { return String(it.group) === tab; });
  }

  // 매 프레임 호출: 창이 열려 있고 내용이 바뀌었을 때만 다시 그림
  function updateSheet(state) {
    if (!sheet.kind) return;
    if (sheet.kind === 'upgrades') renderUpgrades(state);
    else if (sheet.kind === 'projects') renderProjects(state);
    else if (sheet.kind === 'condition') renderCondition(state);
    else if (sheet.kind === 'news') renderNews();
    else if (sheet.kind === 'zoo') renderZooSheet(state);
    else if (sheet.kind === 'market') renderMarketSheet(state);
    else if (sheet.kind === 'hall') renderHallSheet(state);
    else if (sheet.kind === 'tower') renderTowerSheet(state);
    else renderCompany(state);
  }

  function renderUpgrades(state) {
    const E = LL.Economy;
    const items = E.getZoneUpgrades(state, sheet.zone);
    const key = 'up|' + sheet.zone + '|' + sheet.tab + '|' + state.floors + '|' + items.map(function (it) {
      // it.need(부족한 돈)도 넣어야 돈이 들어올 때마다 "○○ 부족"이 바로 바뀜
      return [it.id, it.status, it.level, it.cost, it.effect, it.need].join(':');
    }).join('|');
    if (key === sheetKey) return;
    sheetKey = key;
    els.sheetTitle.textContent = LL.t('업그레이드 · {0}', [ZONE_NAMES[sheet.zone]]);

    // 오피스만 탭: 공통 / 1F ~ 5F (빨간 점 = 살 수 있는 것이 있음). 병원·카페는 탭 없이 카드만
    els.sheetTabs.innerHTML = sheet.zone !== 'office' ? '' : OFFICE_TABS.map(function (t) {
      const locked = t !== 'common' && Number(t) > state.floors;
      const hasOk = tabItems(items, t).some(function (it) { return it.status === 'ok'; });
      const label = t === 'common' ? LL.t('공통') : (locked ? '🔒' : '') + t + 'F';
      return '<button type="button" role="tab" class="sheet-tab' + (sheet.tab === t ? ' active' : '') +
        (locked ? ' locked' : '') + '" data-tab="' + t + '" aria-selected="' + (sheet.tab === t) + '">' +
        label + (hasOk ? '<span class="dot"></span>' : '') + '</button>';
    }).join('');

    const list = sheet.zone === 'office' ? tabItems(items, sheet.tab) : items;
    let html = '';
    list.forEach(function (it) {
      // 처음 살 때는 얻는 효과만, 그다음부터는 "지금 → 다음"
      const effectLine = !it.next ? '<b>' + escapeHtml(it.now) + '</b>'
        : (it.level === 0 ? '<b>' + escapeHtml(it.next) + '</b>' : escapeHtml(it.now) + ' → <b>' + escapeHtml(it.next) + '</b>');
      let btnText, sub, disabled = it.status !== 'ok';
      if (it.status === 'done') { btnText = LL.t('최대'); sub = ''; }
      else if (it.status === 'locked') { btnText = '🔒'; sub = it.lockShort || LL.t('{0}층 필요', [sheet.tab]); }
      else { btnText = fmt(it.cost); sub = it.status === 'ok' ? '' : LL.t('{0} 부족', [fmt(it.need)]); }
      html +=
        '<div class="up-card' + (it.status === 'locked' ? ' locked' : '') + '">' +
          '<canvas width="16" height="16" data-icon="' + it.icon + '"></canvas>' +
          '<div class="up-info">' +
            '<div class="up-name">' + escapeHtml(it.title) + '<span class="up-lv">Lv.' + it.level + '/' + it.maxLevel + '</span></div>' +
            '<div class="up-effect">' + effectLine +
              (LL.Company.RECOVERY_FACILITIES[it.id] ? LL.t(' <span class="up-tag">♥ 컨디션 회복</span>') : '') + '</div>' +
          '</div>' +
          '<button type="button" class="up-buy ' + it.status + '" data-buy="' + it.id + '"' + (disabled ? ' disabled' : '') + '>' +
            btnText + (sub ? '<small>' + sub + '</small>' : '') + '</button>' +
        '</div>';
    });
    els.sheetBody.innerHTML = html;
    els.sheetBody.querySelectorAll('canvas[data-icon]').forEach(function (c) {
      LL.Office.drawIcon(c, c.getAttribute('data-icon'));
    });
  }

  // ---------- 컨디션 창 (사무실 오른쪽 위 날짜·컨디션을 누르면 열림) ----------
  function renderCondition(state) {
    const E = LL.Economy, Co = LL.Company;
    const c = Math.round(state.condition);
    const delta = Co.conditionDelta(state);
    const key = 'cond|' + c + '|' + delta.toFixed(2) + '|' + JSON.stringify(state.facilities) + '|' + state.floors;
    if (key === sheetKey) return;
    sheetKey = key;
    els.sheetTitle.textContent = LL.t('컨디션');
    els.sheetTabs.innerHTML = '';
    const working = state.projects.active.length > 0;
    const speed = Math.round(Co.conditionFactor(state) * 100);
    let html = LL.t('<div class="rank-card"><div class="rank-name">{0}%</div><div class="proj-team"><span class="cond-bar"><div style="width:{1}%;background:{2}"></div></span></div><div class="proj-meta">{3} · 1주 <b{4}>{5}{6}%</b> · 프로젝트 속도 {7}%</div></div>', [c, c, conditionColor(c), working ? LL.t('프로젝트 중') : LL.t('쉬는 중'), delta < 0 ? ' class="minus"' : '', delta >= 0 ? '+' : '', delta.toFixed(1), speed]);
    html += '<div class="help-list">' +
      helpRow('projects', LL.t('프로젝트를 하면 조금씩 줄어요')) +
      helpRow('lounge', LL.t('프로젝트가 없으면 저절로 차요')) +
      helpRow('company', LL.t('낮으면 프로젝트가 느려져요')) +
      '</div>';
    // 회복을 돕는 시설 3개와 지금 레벨
    html += LL.t('<div class="sheet-section">회복을 돕는 시설</div><div class="help-list">');
    Object.keys(Co.RECOVERY_FACILITIES).forEach(function (id) {
      const f = E.FACILITIES[id];
      const lv = E.facilityLevel(state, id);
      html += LL.t('<div class="help-row"><canvas width="16" height="16" data-icon="{0}"></canvas><div><b>{1}</b><span>{2}층 · {3}</span></div></div>', [id, f.name, f.floor, lv > 0 ? 'Lv.' + lv : LL.t('아직 없음')]);
    });
    html += LL.t('</div><p class="sheet-note">레벨이 높을수록 덜 줄고 빨리 차요.</p>');
    els.sheetBody.innerHTML = html;
    drawSheetIcons();
  }

  // 아이콘 + 제목 + 설명 한 줄
  function helpRow(icon, title, desc) {
    return '<div class="help-row"><canvas width="16" height="16" data-icon="' + icon + '"></canvas><div>' +
      (desc ? '<b>' + title + '</b><span>' + desc + '</span>' : '<span class="solo">' + title + '</span>') + '</div></div>';
  }
  function drawSheetIcons() {
    els.sheetBody.querySelectorAll('canvas[data-icon]').forEach(function (cv) {
      LL.Office.drawIcon(cv, cv.getAttribute('data-icon'));
    });
  }

  function conditionColor(c) { return c >= 60 ? '#6fae4f' : (c >= 30 ? '#f2c14e' : '#c0573e'); }

  // ---------- 프로젝트 창 (설명은 줄이고 한눈에 보이게) ----------
  function renderProjects(state) {
    const Co = LL.Company;
    const pj = state.projects;
    const key = 'pj|' + compactNumbers + '|' + JSON.stringify(pj) + '|' + Co.autoUnlocked(state) + '|' + LL.Economy.getRankIndex(state) + '|' +
      pj.active.map(function (p) { return Co.canOutsource(state, p); }).join(',') + '|' +
      Math.round(state.condition) + '|' + LL.Economy.getIncomePerCycle(state);
    if (key === sheetKey) return;
    sheetKey = key;
    els.sheetTitle.textContent = LL.t('프로젝트');
    els.sheetTabs.innerHTML = '';
    const full = pj.active.length >= Co.maxActive(state);
    let html = '';

    // 자동 수락 (중소기업부터): 한 번에 하나씩 알아서 맡아요
    if (Co.autoUnlocked(state)) {
      html += LL.t('<div class="auto-row"><span>자동 수락 <small>{0}</small></span><button type="button" class="toggle{1}" id="autoToggle" aria-pressed="{2}">{3}</button></div>', [pj.auto && pj.autoRest ? LL.t('쉬는 중 (컨디션 {0}%까지)', [Co.CFG.AUTO_RESUME]) : LL.t('의뢰를 하나씩 받아요'), pj.auto ? ' on' : '', pj.auto, pj.auto ? LL.t('켜짐') : LL.t('꺼짐')]);
    } else {
      html += LL.t('<div class="auto-row locked"><span>🔒 자동 수락 <small>중소기업부터</small></span></div>');
    }

    // 최고 등급이면 평판 안내는 필요 없으니 숨김
    if (LL.Economy.getRankIndex(state) < LL.Economy.CONFIG.RANKS.length - 1) {
      html += LL.t('<p class="sheet-hint">끝내면 돈과 <b>평판</b>을 받아요. 평판이 쌓이면 회사 등급이 올라요.</p>');
    }

    // 진행 중: 이름 · 막대 하나 · 남은 날짜
    pj.active.forEach(function (p) {
      const oc = Co.outsourceCost(state, p);
      const outsLeft = Co.CFG.OUTSOURCE_MAX - (p.outs || 0);
      const outBtn = outsLeft > 0
        ? LL.t('<button type="button" class="proj-boost" data-outsource="{0}"{1}>외주 +25% · {2}</button>', [p.id, Co.canOutsource(state, p) ? '' : ' disabled', fmt(oc)])
        : LL.t('<span class="proj-meta">외주 끝</span>');
      const pct = Math.floor(Math.min(1, p.done / p.work) * 100);
      const late = Co.estimateDays(state, p) > p.left;
      html += LL.t('<div class="proj-card active"><div class="proj-top"><div class="proj-title">{0}{1}{2}</div><span class="{3}">{4}주 남음</span></div><div class="proj-one"><span class="track"><div class="fill" style="width:{5}%"></div></span><b>{6}%</b></div><div class="proj-top"><div class="proj-meta">보상 <b>{7}</b> · 평판 <b>+{8}</b></div><button type="button" class="proj-quit" data-abandon="{9}">포기</button></div><div class="proj-top">{10}{11}</div></div>', [kindChip(p), escapeHtml(p.title), p.auto ? LL.t(' <small class="auto-mark">자동</small>') : '', late ? 'proj-warn' : 'proj-meta', p.left, pct, pct, fmt(p.reward), p.rep, p.id, outBtn, outsLeft > 0 ? LL.t('<span class="proj-meta">{0}번 남음</span>', [outsLeft]) : '']);
    });

    // 의뢰: 이름 · 보상 · 수락
    if (pj.active.length && pj.offers.length) html += LL.t('<div class="sheet-section">의뢰</div>');
    pj.offers.forEach(function (o) {
      const btn = LL.t('<button type="button" class="proj-btn" data-accept="{0}"{1}>수락</button>', [o.id, full ? ' disabled' : '']);
      html += LL.t('<div class="proj-card"><div class="proj-top"><div class="proj-title">{0}{1}</div>{2}</div><div class="proj-stats"><div><span>보상</span><b class="g">{3}</b></div><div><span>평판</span><b class="g">+{4}</b></div><div><span>기간 · 기한</span><b>{5}주 · {6}주</b></div></div></div>', [kindChip(o), escapeHtml(o.title), btn, fmt(Co.rewardFor(state, o)), Co.repFor(state, o), o.weeks, o.deadline]);
    });
    if (!pj.active.length && !pj.offers.length) html += LL.t('<p class="sheet-note">새 의뢰까지 {0}주</p>', [pj.nextOfferIn]);
    els.sheetBody.innerHTML = html;
    const t = $('autoToggle');
    if (t) t.addEventListener('click', function () {
      state.projects.auto = !state.projects.auto;
      sheetKey = '';
      if (LL.Sound) LL.Sound.play('click');
      if (handlers.onAutoToggle) handlers.onAutoToggle(state.projects.auto);
    });
  }
  // 단기·보통·장기 표시
  function kindChip(p) {
    const k = LL.Company.KINDS[p.kind] || LL.Company.KINDS.normal;
    return '<span class="kind-chip k-' + (p.kind || 'normal') + '">' + k.name + '</span>';
  }

  // ---------- 회사 창: [회사] 등급·직원 / [기록] 통계·업적 ----------
  function renderCompany(state) {
    const E = LL.Economy, Co = LL.Company;
    const rows = E.getBreakdown(state);
    const key = 'co|' + sheet.tab + '|' + compactNumbers + '|' + JSON.stringify(rows) + '|' + state.floors + '|' + state.reputation + '|' +
      state.monthStats.projects + '|' + Math.floor(state.monthStats.revenue) + '|' + JSON.stringify(state.stats) + '|' +
      Object.keys(state.achievements).length + '|' + state.staffXp.join(',') + '|' + JSON.stringify(state.hospital) + '|' + state.gems + '|' + state.zooPulls + '|' + Math.floor(state.days / Co.CFG.WEEKS_PER_MONTH);
    if (key === sheetKey) return;
    sheetKey = key;
    const tabs = [['company', LL.t('회사')]].concat(state.hospital ? [['hospital', LL.t('병원')]] : [], [['records', LL.t('기록')]]);
    if (sheet.tab === 'hospital' && !state.hospital) sheet.tab = 'company';
    els.sheetTitle.textContent = { company: LL.t('회사'), hospital: LL.t('병원'), records: LL.t('기록') }[sheet.tab];
    els.sheetTabs.innerHTML = tabs.map(function (t) {
      return '<button type="button" role="tab" class="sheet-tab' + (sheet.tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] +
        '" aria-selected="' + (sheet.tab === t[0]) + '">' + t[1] + '</button>';
    }).join('');

    let html = '';
    if (sheet.tab === 'hospital') {
      // 병원 현황: 병동·사람 수·수익·업그레이드
      const h = state.hospital, Hc = E.CONFIG.HOSPITAL;
      const HR = Hc.RANKS, hri = E.getHospitalRankIndex(state), hn = HR[hri + 1];
      const hprev = HR[hri].trust, hratio = hn ? (h.trust - hprev) / (hn.trust - hprev) : 1;
      const nextWardRank = Hc.WARD_RANKS[h.wards + 1];
      html += LL.t('<div class="rank-card"><div class="rank-name">{0} · {1}병동</div><div class="proj-team"><span>{2}</span><span class="cond-bar"><div style="width:{3}%;background:#e8705f"></div></span></div><div class="proj-meta">병원 수익 +{4}% · {5}</div><div class="proj-meta">신뢰도가 오르는 곳: <b>응급 환자</b> 직접 치료(100%) · <b>응급팀</b> 자동 치료(70%) · <b>외래 진료</b> 매주 +{6}</div><div class="proj-meta">응급팀 Lv.{7} · {8}{9}</div><div class="proj-meta">한 번의 병원 수익 <b>+{10}</b> · 치료한 환자 {11}명</div></div>', [HR[hri].name, h.wards, hn ? LL.t('{0}까지 신뢰도 {1}/{2}', [hn.name, Math.floor(h.trust), hn.trust]) : LL.t('최고 등급'), Math.min(100, hratio * 100).toFixed(1), Math.round(hri * Hc.RANK_BONUS * 100), nextWardRank === undefined ? LL.t('병동 모두 열 수 있음') : LL.t('{0}병동: {1}{2}', [h.wards + 1, HR[nextWardRank].name, hri >= nextWardRank ? ' ✓' : LL.t(' 필요')]), LL.Hospital.fmtTrust(LL.Hospital.outpatientPerWeek(state)), h.team || 0, LL.Hospital.teamText(h.team || 0), (h.team || 0) > 0 ? LL.t(' (신뢰도·돈 70%)') : '', fmt(E.hospitalIncome(state)), h.treated || 0]);
      html += LL.t('<div class="mini-stats"><div class="mini-stat"><span>의사</span><b>{0}명</b></div><div class="mini-stat"><span>간호사</span><b>{1}/{2}명</b></div><div class="mini-stat"><span>진료 장비</span><b>Lv.{3}</b></div><div class="mini-stat"><span>간호 교육</span><b>Lv.{4}</b></div></div>', [h.doctors, h.nurses, h.doctors * Hc.NURSES_PER_WARD, h.equip, h.care]);
      html += LL.t('<p class="sheet-note">의사 1명 +{0} · 간호사 1명 +{1} (한 번에)</p>', [fmt(Hc.DOCTOR_INCOME + Hc.EQUIP_BONUS * h.equip), fmt(Hc.NURSE_INCOME + Hc.CARE_BONUS * h.care)]);
      els.sheetBody.innerHTML = html;
      return;
    }
    if (sheet.tab === 'records') {
      // 통계 4칸
      const st = state.stats;
      html += LL.t('<div class="mini-stats"><div class="mini-stat"><span>총 번 돈</span><b>{0}</b></div><div class="mini-stat"><span>총 고용</span><b>{1}명</b></div><div class="mini-stat"><span>프로젝트 성공</span><b>{2}개</b></div><div class="mini-stat"><span>프로젝트 실패</span><b>{3}개</b></div><div class="mini-stat"><span>💎 보석</span><b>{4}개</b></div><div class="mini-stat"><span>펫 뽑기</span><b>{5}번</b></div><div class="mini-stat"><span>창립</span><b>{6}째</b></div><div class="mini-stat"><span>다음 기념일</span><b>{7}</b></div>{8}{9}<div class="mini-stat"><span>켜 둔 시간</span><b>{10}</b></div></div>', [fmt(st.earned), st.hired, state.completedProjects, st.failed, state.gems, state.zooPulls || 0, Co.foundedText(state), annivText(state), state.hall ? LL.t('<div class="mini-stat"><span>시청</span><b>{0}대 시장 임기 중</b></div><div class="mini-stat"><span>해결한 민원</span><b>{1}개</b></div>', [state.hall.term, state.hall.solved]) : '', state.tower ? LL.t('<div class="mini-stat"><span>본사 타워</span><b>{0}</b></div>', [LL.Tower.complete(state) ? LL.t('완공') : LL.t('공사 {0}/{1}', [LL.Tower.stepDone(state), LL.Tower.TOTAL])]) : '', playTimeText(st.playSec)]);
      if (LL.Tower.complete(state)) html += LL.t('<button type="button" class="menu-btn primary replay-btn" data-replay-ending>🎆 엔딩 다시 보기</button>');
      // 업적 목록
      const got = Co.ACHIEVEMENTS.filter(function (a) { return state.achievements[a.id]; }).length;
      html += LL.t('<div class="sheet-section">업적 {0}/{1}</div><div class="ach-list">', [got, Co.ACHIEVEMENTS.length]);
      Co.ACHIEVEMENTS.forEach(function (a) {
        const ok = !!state.achievements[a.id];
        html += '<div class="ach' + (ok ? ' ok' : '') + '"><b>' + (ok ? '★ ' : '☆ ') + escapeHtml(a.name) + '</b><span>' + escapeHtml(a.desc) +
          ' · 💎' + Co.achievementGems(a.id) + '</span></div>';
      });
      html += '</div>';
      els.sheetBody.innerHTML = html;
      return;
    }

    const ri = E.getRankIndex(state);
    const ranks = E.CONFIG.RANKS;
    const next = ranks[ri + 1];
    const prev = ranks[ri].rep;
    const ratio = next ? (state.reputation - prev) / (next.rep - prev) : 1;
    // 등급 카드: 이름 · 평판 막대 · 혜택 한 줄
    html += LL.t('<div class="rank-card"><div class="rank-name">{0}</div><div class="proj-team"><span>{1}</span><span class="cond-bar"><div style="width:{2}%;background:#d39a2c"></div></span></div><div class="proj-meta">수익 +{3}% · {4}</div><div class="proj-meta">평판은 <b>프로젝트</b>를 끝내면 올라요</div></div>', [ranks[ri].name, next ? LL.t('{0}까지 {1}/{2}', [next.name, state.reputation, next.rep]) : LL.t('최고 등급'), Math.min(100, ratio * 100).toFixed(1), Math.round(ri * E.CONFIG.RANK_INCOME_BONUS * 100), rankFloorText(state)]);
    // 이번 결산 기간 요약 2칸
    html += LL.t('<div class="mini-stats"><div class="mini-stat"><span>이번 반기 매출</span><b>{0}</b></div><div class="mini-stat"><span>이번 반기 프로젝트</span><b>{1}개</b></div></div>', [fmt(state.monthStats.revenue), state.monthStats.projects]);
    // 직원 레벨: 레벨별 인원
    const byLv = [0, 0, 0, 0, 0];
    for (let i = 0; i < state.employees; i++) byLv[E.staffLevel(state.staffXp[i] || 0) - 1] += 1;
    html += LL.t('<div class="sheet-section">직원 레벨 <small>수익 +{0} · 게임을 켜 둔 동안만 올라요</small></div><div class="lv-row">', [E.staffLevelBonus(state)]);
    for (let lv = 5; lv >= 1; lv--) {
      html += '<div class="lv-chip' + (byLv[lv - 1] ? '' : ' empty') + '"><span>Lv.' + lv + '</span><b>' + byLv[lv - 1] + '</b></div>';
    }
    html += '</div>';
    // 수익 계산은 궁금한 사람만 펼쳐 보기
    html += LL.t('<details class="more"><summary>수익 계산 자세히</summary><div class="stat-list">');
    rows.forEach(function (row, i) {
      html += '<div class="stat-row' + (i === 5 || i === 8 ? ' total' : '') + '"><span>' +
        escapeHtml(row[0]) + '</span><b>' + escapeHtml(row[1]) + '</b></div>';
    });
    html += '</div></details>';
    // 다시 그릴 때 펼침 상태 유지
    const wasOpen = els.sheetBody.querySelector('details.more[open]');
    els.sheetBody.innerHTML = html;
    if (wasOpen) els.sheetBody.querySelector('details.more').open = true;
  }
  // "10주년 · 3년 남음" / "1주년 · 5달 남음" / 다 지나면 "모두 지났어요"
  function annivText(state) {
    const Co = LL.Company;
    const next = Co.nextAnniversary(state);
    if (!next) return LL.t('모두 지났어요');
    const leftMonths = Math.ceil((next * Co.CFG.WEEKS_PER_MONTH * 12 - state.days) / Co.CFG.WEEKS_PER_MONTH);
    return LL.t('{0}주년 · {1} 남음', [next, leftMonths >= 12 ? LL.t('{0}년', [Math.floor(leftMonths / 12)]) : LL.t('{0}달', [leftMonths])]);
  }
  function rankFloorText(state) {
    const E = LL.Economy;
    const nextFloor = state.floors + 1;
    if (nextFloor > E.CONFIG.MAX_FLOORS) return LL.t('모든 층 열림');
    const need = E.CONFIG.FLOOR_RANKS[nextFloor];
    return LL.t('{0}층: {1}{2}', [nextFloor, E.CONFIG.RANKS[need].name, E.getRankIndex(state) >= need ? ' ✓' : LL.t(' 필요')]);
  }

  // ---------- 오피스 위 날짜·등급·컨디션 ----------
  let infoKey = '';
  function updateCompanyInfo(state) {
    const Co = LL.Company;
    const key = state.days + '|' + state.reputation + '|' + Math.round(state.condition);
    if (key === infoKey) return;
    infoKey = key;
    $('dateText').textContent = Co.dateText(state);
    const c = $('condText');
    c.textContent = LL.t('컨디션 {0}%', [Math.round(state.condition)]);
    c.className = state.condition < 30 ? 'cond-low' : '';
  }

  // 하단 프로젝트·회사 타일
  let tileKey = '';
  function updateTiles(state) {
    const Co = LL.Company;
    const pj = state.projects;
    const marketTile = tileZone === 'market' && !!state.market;
    const deals = marketTile ? LL.Market.affordableCount(state) : 0;
    const hallTile = tileZone === 'hall' && !!state.hall;
    const hallDone = hallTile ? LL.CityHall.doneCount(state) : 0;
    const hallPick = hallTile && state.hall.offer.length > 0;
    const towerTile = tileZone === 'tower';
    const twText = towerTile ? (!state.tower ? LL.t('착공 전') : (LL.Tower.complete(state) ? LL.t('완공') : LL.Tower.stepDone(state) + '/' + LL.Tower.TOTAL)) : '';
    const key = twText + '|' + pj.active.length + '|' + pj.offers.length + '|' + state.reputation + '|' + Co.maxActive(state) + '|' + tileZone + '|' +
      state.gems + '|' + (state.hospital ? state.hospital.doctors : 0) + '|' + LL.Zoo.unlocked(state) + '|' + marketTile + '|' + deals + '|' + hallTile + '|' + hallDone + '|' + hallPick;
    if (key === tileKey) return;
    tileKey = key;
    const badge = $('projectBadge');
    const canStart = pj.active.length < Co.maxActive(state) && pj.offers.length > 0;
    // 새 의뢰를 받을 수 있으면 "의뢰 2", 진행 중이면 "진행 중", 아니면 비움
    badge.textContent = canStart ? LL.t('의뢰 {0}', [pj.offers.length]) : (pj.active.length ? LL.t('진행 중') : '');
    badge.className = 'btn-status ' + (canStart ? 'badge' : 'done');
    // 4번째 타일: 오피스 → 회사 / 병원 → 병원 / 시장 → 시장(가판대 창)
    const t = tileZone === 'hospital' && state.hospital
      ? ['hospital', LL.t('병원'), LL.Economy.CONFIG.HOSPITAL.RANKS[LL.Economy.getHospitalRankIndex(state)].name]
      : marketTile ? ['market', LL.t('시장'), deals > 0 ? LL.t('{0}개', [deals]) : LL.t('장보기')]
      : hallTile ? ['hall', LL.t('시청'), hallPick ? LL.t('정책!') : (hallDone > 0 ? LL.t('해결 {0}', [hallDone]) : LL.t('민원'))]
      : towerTile ? ['tower', LL.t('공사'), twText]
      : ['company', LL.t('회사'), LL.Economy.getRank(state).name];
    $('companyBadge').className = 'btn-status ' + ((marketTile && deals > 0) || (hallTile && (hallDone > 0 || hallPick)) ? 'badge' : 'done');
    $('btn-company').classList.toggle('has-dot', (marketTile && LL.Market.hasDeal(state)) || (hallTile && LL.CityHall.needsAttention(state)));
    const zb = $('zooBadge');
    zb.textContent = LL.Zoo.unlocked(state) ? '💎 ' + state.gems : LL.t('🔒 대기업');
    zb.className = 'btn-status ' + (LL.Zoo.unlocked(state) && state.gems >= LL.Zoo.CFG.GEM_COST ? 'badge' : 'done');
    $('companyName').textContent = t[1];
    $('companyBadge').textContent = t[2];
    if (tileIcon !== t[0]) { LL.Office.drawIcon($('iconCompany'), t[0]); tileIcon = t[0]; }
  }
  let tileZone = 'office', tileIcon = 'company';
  function setTileZone(z) { tileZone = z; }

  // ---------- 반기 결산 ----------
  function showSettlement(st, onClaim) {
    showModal({
      title: LL.t('{0} 결산', [st.label]),
      html: LL.t('<p class="settle-line">매출 {0} · 프로젝트 {1}개 · 평판 +{2}{3}</p>{4}', [fmt(st.revenue), st.projects, st.rep, st.gems ? ' · 💎+' + st.gems : '', st.bonus > 0 ? '<div class="reward">+' + fmt(st.bonus) + '</div>' : '']),
      buttons: [{ label: st.bonus > 0 ? LL.t('보너스 받기') : LL.t('확인'), cls: 'primary', onClick: onClaim }]
    });
  }

  // ---------- 회사 등급 상승 ----------
  function showRankUp(state, rankIndex) {
    const E = LL.Economy;
    const perks = [LL.t('수익 +{0}%', [Math.round(rankIndex * E.CONFIG.RANK_INCOME_BONUS * 100)])];
    if (rankIndex === 2) perks.push(LL.t('프로젝트 2개 동시 진행'));
    if (rankIndex === LL.Zoo.CFG.UNLOCK_RANK) perks.push(LL.t('동물원 개장! (펫 뽑기)'));
    if (rankIndex === LL.Cafe.CFG.UNLOCK_RANK) perks.push(LL.t('카페거리 개업 가능! (마을 지도)'));
    if (rankIndex === E.CONFIG.HOSPITAL.OPEN_RANK) perks.push(LL.t('병원 개업 가능'));
    Object.keys(E.CONFIG.FLOOR_RANKS).forEach(function (f) {
      if (E.CONFIG.FLOOR_RANKS[f] === rankIndex && Number(f) > 1) perks.push(LL.t('{0}층 확장 가능', [f]));
    });
    showModal({
      title: LL.t('회사 등급 상승!'),
      html: '<div class="reward">' + E.CONFIG.RANKS[rankIndex].name + '</div>' +
        '<p>' + perks.map(escapeHtml).join('<br>') + '</p>',
      buttons: [{ label: LL.t('좋아요'), cls: 'primary' }]
    });
  }

  // 글자를 HTML에 넣기 전에 특수문자 처리 (보안상 안전하게)
  function escapeHtml(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- 동물원 창 ----------
  //   [펫] 뽑기 + 펫 도감   [꾸미기] 가진 펫 꾸미기를 데리고 다니는 펫에게 씌우기 (사는 곳은 전통시장 펫 잡화점)
  function renderZooSheet(state) {
    const Z = LL.Zoo;
    const mc = Z.moneyCost(state);
    if (sheet.tab !== 'pets' && sheet.tab !== 'deco') sheet.tab = 'pets';
    const key = 'zoo|' + sheet.tab + '|' + !!state.market + '|' + compactNumbers + '|' + state.gems + '|' + JSON.stringify(state.pets) + '|' + state.pet + '|' + JSON.stringify(state.petDeco) + '|' +
      state.zooFreeUsed + '|' + mc + '|' + (state.money >= mc) + '|' + (state.zooPity || 0);
    if (key === sheetKey) return;
    sheetKey = key;
    els.sheetTitle.textContent = LL.t('동물원');
    els.sheetTabs.innerHTML = [['pets', LL.t('펫')], ['deco', LL.t('꾸미기')]].map(function (t) {
      return '<button type="button" role="tab" class="sheet-tab' + (sheet.tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] +
        '" aria-selected="' + (sheet.tab === t[0]) + '">' + t[1] + '</button>';
    }).join('');
    let html = LL.t('<div class="zoo-head"><canvas width="16" height="16" data-icon="gem"></canvas><b>{0}</b><span>업적·결산으로 모아요</span></div>', [state.gems]);
    if (sheet.tab === 'deco') {
      els.sheetBody.innerHTML = html + petDecoHtml(state);
      drawSheetIcons();
      return;
    }
    html += '<div class="zoo-pulls">';
    if (!state.zooFreeUsed) html += LL.t('<button type="button" class="proj-btn zoo-free" data-pull="free">무료 뽑기!</button>');
    html += LL.t('<button type="button" class="proj-btn" data-pull="gem"{0}>💎 {1} 뽑기</button><button type="button" class="proj-btn" data-pull="money"{2}><canvas width="16" height="16" data-icon="coin"></canvas>{3} 뽑기</button></div>', [state.gems >= Z.CFG.GEM_COST ? '' : ' disabled', Z.CFG.GEM_COST, state.money >= mc ? '' : ' disabled', fmt(mc)]);
    const G = Z.GRADES, pl = Z.pityLeft(state);
    html += LL.t('<p class="sheet-hint">{0} · <b>{1}</b><br>같은 펫이 나오면 강화 +1 · 낮은 등급일수록 크게 세져요</p>', [Z.GRADE_IDS.map(function (g) { return g + ' ' + Math.round(G[g].chance * 100) + '%'; }).join(' · '), pl <= 1 ? LL.t('다음 뽑기는 S 확정!') : LL.t('S 확정까지 {0}번', [pl])]);
    html += '<div class="pet-list">';
    Z.PETS.forEach(function (p) {
      const lv = state.pets[p.id] || 0;
      const g = Z.GRADES[p.grade];
      const on = state.pet === p.id;
      html += '<div class="pet-card' + (lv ? '' : ' unknown') + (on ? ' on' : '') + '">' +
        '<span class="pet-grade" style="background:' + g.color + '">' + p.grade + '</span>' +
        ((lv ? '<canvas width="16" height="16" data-icon="' + petIcon(state, p.id) + '"></canvas>' : '<div class="pet-q">?</div>')) +
        '<b>' + (lv ? p.name + (Z.stars(lv) ? ' <small class="pet-star">' + Z.starText(lv) + '</small>' : '') : '???') + '</b>' +
        '<span>' + Z.EFFECTS[p.effect].name + (lv ? ' +' + Math.round(Z.petValue(p.id, lv) * 100) + (p.effect === 'offline' || p.effect === 'crit' ? '%p' : '%') : '') + '</span>' +
        (lv ? (on ? LL.t('<em>함께하는 중</em>') : LL.t('<button type="button" class="pet-equip" data-equip="{0}">데려가기</button>', [p.id])) : '') +
        '</div>';
    });
    html += '</div>';
    // 도감 세트: 같은 효과 3마리를 모으면 (데리고 다니지 않아도) 효과
    html += LL.t('<div class="sheet-section">도감 세트 · 갖고만 있어도 효과</div><div class="set-list">');
    Z.allSets().forEach(function (set) {
      const members = Z.setMembers(set);
      const owned = Z.setOwned(state, set);
      const done = owned >= members.length;
      html += '<div class="set-row' + (done ? ' done' : '') + '">' +
        '<div class="set-info"><b>' + set.name + '</b><span>' + Z.setText(set) + '</span></div>' +
        (set.id === 'all'
          ? '<div class="set-count">' + owned + ' / ' + members.length + '</div>'
          : '<div class="set-pets">' + members.map(function (id) {
              return state.pets[id] ? '<canvas width="16" height="16" data-icon="pet_' + id + '"></canvas>' : '<i>?</i>';
            }).join('') + '</div>') +
        '<em>' + (done ? LL.t('완성!') : owned + '/' + members.length) + '</em>' +
        '</div>';
    });
    html += '</div>';
    els.sheetBody.innerHTML = html;
    drawSheetIcons();
  }
  // 동물원 창 [꾸미기]: 데리고 다니는 펫에게 씌우기 / 벗기기
  function petDecoHtml(state) {
    const M = LL.Market, pd = state.petDeco || { owned: {}, worn: {} };
    const petN = M.ownedPetDecos(state).length;
    const pet = state.pet ? LL.Zoo.findPet(state.pet) : null;
    // 꾸미기는 효과가 없다는 안내를 맨 위에 한 번만 (카드마다 쓰지 않음)
    let html = LL.t('<p class="deco-notice">🎀 꾸미기는 모습만 바뀌어요. 펫 효과(능력치)는 그대로예요.</p><div class="sheet-section">펫 꾸미기 {0}/{1} <small>{2}</small></div>', [petN, M.PET_DECOS.length, pet ? LL.t('누르면 {0}에게 씌워요 · 다시 누르면 벗어요', [escapeHtml(pet.name)]) : LL.t('[펫] 탭에서 펫을 데려가면 씌울 수 있어요')]);
    if (pet) {
      const worn = M.wornBy(state, state.pet);
      html += '<div class="mk-pet"><canvas width="16" height="16" data-icon="' + petIcon(state, state.pet) + '"></canvas><b>' + escapeHtml(pet.name) + '</b>' +
        '<span>' + (worn ? LL.t('{0} 쓰는 중', [escapeHtml(M.findPetDeco(worn).name)]) : LL.t('아무것도 안 씀')) + '</span></div>';
    }
    html += '<div class="deco-grid">';
    M.PET_DECOS.forEach(function (d) {
      const own = !!pd.owned[d.id];
      const on = own && state.pet && M.wornBy(state, state.pet) === d.id;
      let who = '';
      if (own && !on) Object.keys(pd.worn).forEach(function (pid) { if (pd.worn[pid] === d.id) who = LL.Zoo.findPet(pid).name; });
      html += '<button type="button" class="deco-chip' + (own ? '' : ' unknown') + (on ? ' on' : '') + '"' + (own && pet ? ' data-wear="' + d.id + '"' : ' disabled') + '>' +
        (own ? '<canvas width="16" height="16" data-icon="deco_' + d.id + '"></canvas>' : '<i>?</i>') +
        '<span>' + (own ? escapeHtml(d.name) : '???') + '</span>' + (who ? '<small>' + escapeHtml(who) + '</small>' : '') + '</button>';
    });
    html += '</div>';
    html += '<p class="sheet-hint">' + (state.market
      ? LL.t('꾸미기는 전통시장 장날에 펫 잡화점에서 💎로 사요<br>다른 펫을 꾸미려면 [펫] 탭에서 그 펫을 데려가요')
      : LL.t('전통시장을 지으면 장날에 펫 잡화점에서 꾸미기를 살 수 있어요')) + '</p>';
    return html;
  }
  // 펫 그림 아이콘 이름: 꾸미기를 쓰고 있으면 "pet_용@crown"
  function petIcon(state, id) {
    const d = LL.Market ? LL.Market.wornBy(state, id) : '';
    return 'pet_' + id + (d ? '@' + d : '');
  }

  // ---------- 전통시장 창 (시장 구역의 4번째 타일) ----------
  // ---------- 시청 창 ----------
  //   [민원] 주민 만족도 막대 + 게시판 민원 (목표를 채우면 [해결])
  //   [정책] 지금 임기 · 고른 정책. 새 임기면 카드 2~3장 중 하나 고르기
  function renderHallSheet(state) {
    const Hl = LL.CityHall, h = state.hall;
    if (!h) { closeSheet(); return; }
    if (sheet.tab !== 'petitions' && sheet.tab !== 'policy') sheet.tab = 'petitions';
    const prog = h.petitions.map(function (p) { return Hl.progress(state, p); });
    const key = 'hl|' + sheet.tab + '|' + compactNumbers + '|' + JSON.stringify(h) + '|' + prog.join(',') + '|' + Hl.rewardMoney(state);
    if (key === sheetKey) return;
    sheetKey = key;
    els.sheetTitle.textContent = LL.t('시청');
    els.sheetTabs.innerHTML = [['petitions', LL.t('민원')], ['policy', LL.t('정책')]].map(function (t) {
      const dot = t[0] === 'petitions' ? Hl.doneCount(state) > 0 : h.offer.length > 0;
      return '<button type="button" role="tab" class="sheet-tab' + (sheet.tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] +
        '" aria-selected="' + (sheet.tab === t[0]) + '">' + t[1] + (dot ? '<span class="dot"></span>' : '') + '</button>';
    }).join('');
    let html = '';
    if (sheet.tab === 'petitions') {
      // 주민 만족도 막대
      html += LL.t('<div class="rank-card hall-happy"><div class="rank-name">주민 만족도 {0}%</div><div class="hall-bar"><i style="width:{1}%"></i></div><p class="hall-note">{2}</p></div>', [h.happy, h.happy, h.happy >= 100 ? LL.t('모두가 행복해요! 위 탭 [타워]에서 본사 타워를 지어요')
          : LL.t('민원 하나 해결 = +{0}% · 100%가 되면 본사 타워를 착공할 수 있어요', [Hl.CFG.HAPPY_PER])]);
      html += LL.t('<div class="sheet-section">민원 게시판 <small>{0}장 · 해결하면 💎{1} · {2}</small></div>', [h.petitions.length, Hl.CFG.REWARD_GEMS, fmt(Hl.rewardMoney(state))]);
      if (!h.petitions.length) html += LL.t('<p class="sheet-hint">지금은 들어온 민원이 없어요</p>');
      h.petitions.forEach(function (p, i) {
        const t = Hl.findPetition(p.id), done = prog[i] >= p.need;
        const numText = p.id === 'earn' ? fmt(prog[i]) + ' / ' + fmt(p.need) : prog[i] + ' / ' + p.need + t.unit;
        html += '<div class="mk-row hall-pet' + (done ? ' done' : '') + '"><canvas width="16" height="16" data-icon="' + (done ? 'hall' : 'note') + '"></canvas>' +
          '<div class="mk-info"><b>' + escapeHtml(t.text) + '</b><span>' + escapeHtml(t.who) + ' · ' + numText + '</span>' +
          '<div class="hall-bar small"><i style="width:' + Math.round(prog[i] / p.need * 100) + '%"></i></div></div>' +
          (done ? LL.t('<button type="button" class="proj-btn" data-hall-solve="{0}">해결</button>', [i]) : LL.t('<em>진행 중</em>')) + '</div>';
      });
      html += LL.t('<p class="sheet-hint">민원은 게시판에 붙은 뒤부터 세요 · 해결하면 새 민원이 붙어요</p>');
    } else {
      html += LL.t('<div class="zoo-head"><canvas width="16" height="16" data-icon="hall"></canvas><b>{0}대 시장</b><span>임기 끝까지 {1}주</span></div>', [h.term, Math.max(1, h.termLeft)]);
      if (h.offer.length) {
        html += LL.t('<div class="sheet-section">이번 임기 정책 고르기 <small>{0}장 중 하나 · 이번 임기 내내 효과</small></div>', [h.offer.length]);
        h.offer.forEach(function (id) {
          const pol = Hl.findPolicy(id);
          html += LL.t('<div class="mk-row hall-card"><canvas width="16" height="16" data-icon="hall"></canvas><div class="mk-info"><b>{0}</b><span>{1}</span></div><button type="button" class="proj-btn" data-hall-pick="{2}">고르기</button></div>', [escapeHtml(pol.name), escapeHtml(Hl.policyText(state, pol)), id]);
        });
        html += LL.t('<p class="sheet-hint">고르기 전까지는 정책 효과가 없어요</p>');
      } else {
        const pol = Hl.findPolicy(h.policy);
        html += LL.t('<div class="sheet-section">지금 정책</div>');
        html += pol ? LL.t('<div class="mk-row hall-card on"><canvas width="16" height="16" data-icon="hall"></canvas><div class="mk-info"><b>{0}</b><span>{1}</span></div><em>시행 중</em></div>', [escapeHtml(pol.name), escapeHtml(Hl.policyText(state, pol))])
          : LL.t('<p class="sheet-hint">고른 정책이 없어요</p>');
        html += LL.t('<p class="sheet-hint">임기가 끝나면 새 정책 카드가 나와요 · 같은 정책은 두 임기 연달아 나오지 않아요</p>');
      }
      if (Hl.prBonus(state) > 0) html += LL.t('<p class="sheet-hint">홍보과 덕분에 정책 효과 +{0}%</p>', [Math.round(Hl.prBonus(state) * 100)]);
    }
    els.sheetBody.innerHTML = html;
    drawSheetIcons();
  }

  // 켜 둔 시간 "3시간 12분"
  function playTimeText(sec) {
    const m = Math.floor((sec || 0) / 60);
    return m < 60 ? LL.t('{0}분', [m]) : LL.t('{0}시간 {1}분', [Math.floor(m / 60), m % 60]);
  }
  //   본사 타워 창 (4번째 타일 "공사"): 공사 단계 14개 · 수익 보너스 · 완공 뒤 엔딩 다시 보기
  function renderTowerSheet(state) {
    const T = LL.Tower, E = LL.Economy;
    const n = T.stepDone(state), main = E.getTowerMainItem(state);
    const key = 'tw|' + n + '|' + compactNumbers + '|' + main.cost + '|' + main.status;
    if (key === sheetKey) return;
    sheetKey = key;
    els.sheetTitle.textContent = LL.t('본사 타워');
    els.sheetTabs.innerHTML = '';
    let html = LL.t('<div class="rank-card"><div class="rank-name">{0}</div><div class="hall-bar"><i style="width:{1}%"></i></div><p class="hall-note">골조 {2}/{3}층 · 모든 수익 +{4}%{5}</p></div>', [T.complete(state) ? LL.t('완공! 🎆') : LL.t('공사 {0} / {1}', [n, T.TOTAL]), Math.round(n / T.TOTAL * 100), T.floors(state), T.CFG.FLOORS, Math.round(T.incomeBonus(state) * 100), T.complete(state) ? '' : LL.t(' · 완공하면 엔딩')]);
    html += LL.t('<div class="sheet-section">공사 단계 <small>큰 노란 버튼으로 하나씩</small></div><div class="tw-steps">');
    T.STEPS.forEach(function (st, i) {
      const state0 = i < n ? 'done' : (i === n ? 'now' : 'wait');
      const right = state0 === 'done' ? '✓' : state0 === 'now' ? (main.status === 'locked' ? '🔒' : fmt(main.cost)) : '';
      html += '<div class="tw-step ' + state0 + '"><b>' + (i + 1) + '. ' + escapeHtml(st.name) + (st.kind === 'top' ? ' 🎆' : '') + '</b><span>' + right + '</span></div>';
    });
    html += '</div>';
    if (!state.tower && !T.unlocked(state)) html += LL.t('<p class="sheet-hint">시청 주민 만족도가 100%가 되면 착공할 수 있어요</p>');
    if (T.complete(state)) html += LL.t('<button type="button" class="menu-btn primary replay-btn" data-replay-ending>🎆 엔딩 다시 보기</button>');
    els.sheetBody.innerHTML = html;
  }
  // 엔딩 기록 카드 (THE END). rec = tower.js makeRecord 로 남긴 기록
  //   머리 그림(밤의 타워) → THE END → 한 줄 소개 → 큰 기록 2개 → 작은 기록 6개 → 날짜 → 인사
  //   다 모은 항목(12/12 등)은 금색으로 표시
  function showEnding(state, rec, replay, onClose) {
    const Co = LL.Company, Mk = LL.Market, Z = LL.Zoo;
    const d2 = function (ms) { const d = new Date(ms); return d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate(); };
    const realDays = rec.startedAt > 0 ? Math.max(1, Math.ceil((rec.at - rec.startedAt) / 86400000)) : 0;
    let i = 0, allFull = true;
    const hero = function (label, val, sub) {
      return '<div class="end-hero" style="--i:' + (i++) + '"><span>' + label + '</span><b>' + val + '</b><small>' + sub + '</small></div>';
    };
    const stat = function (label, val, full) {
      return '<div class="mini-stat' + (full ? ' full' : '') + '" style="--i:' + (i++) + '"><span>' + label + '</span><b>' + val + '</b></div>';
    };
    const of = function (label, n, max) { if (n < max) allFull = false; return stat(label, n + '/' + max, n >= max); };
    const html = LL.t('<canvas class="end-art" id="endArt" width="120" height="46"></canvas><h2 class="end-title">THE END</h2><p class="end-lead">1층 작은 사무실에서 시작한 회사가<br>마을에서 가장 높은 <b>본사 타워</b>를 세웠어요.</p><div class="end-heroes">{0}{1}</div><div class="mini-stats end-stats">{2}{3}{4}{5}{6}{7}</div><p class="end-meta">{8}</p><p class="end-thanks"><b>함께해 주셔서 고마워요!</b><br><span class="muted">엔딩 뒤에도 마을은 그대로 돌아가요. {9}{10}</span></p>', [hero(LL.t('완공까지'), LL.t('창립 {0}', [Co.foundedText({ days: rec.days })]), LL.t('켜 둔 시간 {0}{1}', [playTimeText(rec.playSec), rec.playFull ? '' : LL.t(' (v2.0부터)')])), hero(LL.t('총 번 돈'), fmt(rec.earned), LL.t('직원 {0}명과 함께', [rec.employees])), of(LL.t('펫'), rec.pets, Z ? Z.PET_IDS.length : 12), of(LL.t('펫 꾸미기'), rec.petDecos, Mk ? Mk.PET_DECOS.length : 12), of(LL.t('마을 장식'), rec.townDecos, Mk ? Mk.TOWN_DECOS.length : 12), stat(LL.t('민원 해결'), LL.t('{0}건', [rec.solved])), stat(LL.t('시청'), LL.t('{0}대 시장', [rec.terms])), of(LL.t('업적'), rec.ach || 0, Co.ACHIEVEMENTS.length), rec.startedAt > 0 ? LL.t('{0} 시작 · {1} 완공 ({2}일째)', [d2(rec.startedAt), d2(rec.at), realDays]) : LL.t('{0} 완공', [d2(rec.at)]), allFull ? LL.t('모을 수 있는 건 전부 모았어요. 대단해요!') : LL.t('남은 꾸미기와 업적도 마저 모아 보세요.'), replay ? '' : LL.t('<br>이 장면은 회사 → 기록에서 다시 볼 수 있어요.')]);
    showModal({ html: html, buttons: [{ label: LL.t('계속 플레이하기'), cls: 'primary', onClick: onClose }] });
    els.modal.classList.add('ending-card');
    els.modalOverlay.classList.add('ending-overlay');
    const art = els.modal.querySelector('#endArt');
    if (art && LL.Office.drawEndingBadge) LL.Office.drawEndingBadge(art);
    // [계속 플레이하기]를 누르면 엔딩 모양을 지움 (다음 팝업에 남지 않게)
    const btn = els.modal.querySelector('.btn-stack .menu-btn');
    if (btn) btn.addEventListener('click', function () { els.modal.classList.remove('ending-card'); els.modalOverlay.classList.remove('ending-overlay'); });
  }
  // 엔딩 연출 중: 위쪽 숫자 · 이름표를 숨기고 아래 버튼판을 어둡게 (css body.ending-mode). "누르면 건너뛰기" 안내도 같이
  function endingMode(on) {
    document.body.classList.toggle('ending-mode', !!on);
    const sk = document.getElementById('endingSkip');
    if (sk) sk.classList.toggle('show', !!on);
    if (!on) endingCaption(false);
  }
  // 엔딩 자막 "본사 타워 완공!" (로고에 불이 켜진 뒤). 끄면 건너뛰기 안내도 같이 꺼짐
  function endingCaption(on) {
    const c = document.getElementById('endingCaption'), sk = document.getElementById('endingSkip');
    if (c) c.classList.toggle('show', !!on);
    if (!on && sk) sk.classList.remove('show');
  }

  //   [장터] 가판대 3곳: 환전(💎 묶음) · 펫 잡화점(💎) · 마을 장식점(돈)
  //   [광장] 마을 장식 놓기 · 치우기 (펫 꾸미기 씌우기는 동물원 창 [꾸미기]로 옮김)
  function renderMarketSheet(state) {
    const M = LL.Market, m = state.market;
    if (!m) { closeSheet(); return; }
    if (sheet.tab !== 'stalls' && sheet.tab !== 'deco') sheet.tab = 'stalls';
    const exCost = M.exCost(state);
    const key = 'mk|' + sheet.tab + '|' + compactNumbers + '|' + state.gems + '|' + JSON.stringify(m) + '|' + JSON.stringify(state.petDeco) + '|' +
      JSON.stringify(state.townDeco) + '|' + JSON.stringify(state.townDecoOff || {}) + '|' + state.pet + '|' + exCost + '|' + (state.money >= exCost) + '|' +
      m.stock.town.map(function (id) { return state.money >= M.townDecoCost(state, id); }).join(',');
    if (key === sheetKey) return;
    sheetKey = key;
    els.sheetTitle.textContent = LL.t('전통시장');
    const petN = M.ownedPetDecos(state).length, townN = M.ownedTownDecos(state).length;
    els.sheetTabs.innerHTML = [['stalls', LL.t('장터')], ['deco', LL.t('광장')]].map(function (t) {
      const dot = t[0] === 'stalls' && M.hasDeal(state);
      return '<button type="button" role="tab" class="sheet-tab' + (sheet.tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] +
        '" aria-selected="' + (sheet.tab === t[0]) + '">' + t[1] + (dot ? '<span class="dot"></span>' : '') + '</button>';
    }).join('');
    let html = LL.t('<div class="zoo-head"><canvas width="16" height="16" data-icon="gem"></canvas><b>{0}</b><span>다음 장날까지 {1}주</span></div>', [state.gems, Math.max(1, m.nextDayIn)]);
    if (sheet.tab === 'stalls') {
      // 환전 가판대
      html += LL.t('<div class="sheet-section">환전 가판대 <small>돈으로 💎 사기 · 남은 {0}묶음</small></div>', [m.stock.ex]);
      html += LL.t('<div class="mk-row"><canvas width="16" height="16" data-icon="gem"></canvas><div class="mk-info"><b>💎 {0}개 묶음</b><span>장날마다 {1}묶음</span></div>{2}</div>', [M.CFG.EX_GEMS, M.exPacks(state), m.stock.ex > 0
          ? '<button type="button" class="proj-btn" data-mk="ex"' + (state.money >= exCost ? '' : ' disabled') + '><canvas width="16" height="16" data-icon="coin"></canvas>' + fmt(exCost) + '</button>'
          : LL.t('<em>다 팔림</em>')]);
      // 펫 잡화점
      const petLeft = M.PET_DECOS.length - petN;
      html += LL.t('<div class="sheet-section">펫 잡화점 <small>💎로 사기 · 모은 꾸미기 {0}/{1}</small></div>', [petN, M.PET_DECOS.length]);
      html += LL.t('<p class="deco-notice">🎀 꾸미기는 모습만 바뀌어요. 펫 효과(능력치)는 그대로예요.</p>');
      if (!m.stock.pet.length) html += '<p class="sheet-hint">' + (petLeft ? LL.t('오늘 물건은 다 팔렸어요. 다음 장날에 와요') : LL.t('펫 꾸미기를 모두 모았어요! 완판 🎉')) + '</p>';
      m.stock.pet.forEach(function (id) {
        const d = M.findPetDeco(id);
        html += LL.t('<div class="mk-row"><canvas width="16" height="16" data-icon="{0}"></canvas><div class="mk-info"><b>{1}</b><span>{2}에 씌워요</span></div><button type="button" class="proj-btn" data-mk="pet" data-id="{3}"{4}>💎 {5}</button></div>', [state.pet ? 'pet_' + state.pet + '@' + id : 'deco_' + id, escapeHtml(d.name), M.SLOT_NAMES[d.slot], id, state.gems >= d.gems ? '' : ' disabled', d.gems]);
      });
      // 마을 장식점
      const townLeft = M.TOWN_DECOS.length - townN;
      html += LL.t('<div class="sheet-section">마을 장식점 <small>마을 지도 광장에 놓여요 · {0}/{1}</small></div>', [townN, M.TOWN_DECOS.length]);
      // 산 장식은 창을 닫지 않고 광장에 놓임. 다 산 뒤 한 번에 보러 가기
      if (townN) html += LL.t('<button type="button" class="proj-btn mk-see" data-town-see="">🗺 광장 보러 가기 ({0}/{1})</button>', [M.placedTownDecos(state).length, M.TOWN_DECOS.length]);
      if (!m.stock.town.length) html += '<p class="sheet-hint">' + (townLeft ? LL.t('오늘 물건은 다 팔렸어요. 다음 장날에 와요') : LL.t('마을 장식을 모두 놓았어요! 완판 🎉')) + '</p>';
      m.stock.town.forEach(function (id) {
        const d = M.findTownDeco(id), c = M.townDecoCost(state, id);
        html += LL.t('<div class="mk-row"><canvas width="16" height="16" data-icon="town_{0}"></canvas><div class="mk-info"><b>{1}</b><span>마을 장식</span></div><button type="button" class="proj-btn" data-mk="town" data-id="{2}"{3}><canvas width="16" height="16" data-icon="coin"></canvas>{4}</button></div>', [id, escapeHtml(d.name), id, state.money >= c ? '' : ' disabled', fmt(c)]);
      });
      html += LL.t('<p class="sheet-hint">팔리지 않은 물건은 다음 장날에 바뀌어요 · 장은 켜 둔 동안만 서요</p>');
    } else {
      // 펫 꾸미기 씌우기는 동물원 창 [꾸미기]에서 (여기서는 바로 가는 버튼만)
      html += LL.t('<button type="button" class="proj-btn mk-see" data-zoo-deco="">🐾 펫 꾸미기는 동물원에서 ({0}/{1})</button>', [petN, M.PET_DECOS.length]);
      // 마을 장식: 누르면 광장에 놓기 / 치우기. 12개를 다 놓으면 광장 아치와 꼬마전구가 켜짐
      const placedN = M.placedTownDecos(state).length;
      html += LL.t('<div class="sheet-section">마을 광장 {0}/{1} <small>누르면 놓기 · 치우기 · 다 놓으면 광장 완성!</small></div>', [placedN, M.TOWN_DECOS.length]);
      html += LL.t('<button type="button" class="proj-btn mk-see" data-town-see="">🗺 광장 보러 가기</button><div class="deco-grid">');
      M.TOWN_DECOS.forEach(function (d) {
        const own = !!state.townDeco[d.id], on = own && M.isPlaced(state, d.id);
        html += '<button type="button" class="deco-chip' + (own ? '' : ' unknown') + (on ? ' on' : '') + '"' + (own ? ' data-town-toggle="' + d.id + '"' : ' disabled') + '>' +
          (own ? '<canvas width="16" height="16" data-icon="town_' + d.id + '"></canvas>' : '<i>?</i>') +
          '<span>' + (own ? escapeHtml(d.name) : '???') + '</span>' + (own ? '<small>' + (on ? LL.t('놓음') : LL.t('치움')) + '</small>' : '') + '</button>';
      });
      html += '</div>';
    }
    els.sheetBody.innerHTML = html;
    drawSheetIcons();
  }

  // 개발용: 꾸미기 전체 목록 (펫 꾸미기 12 · 마을 장식 12, 그림 · 이름 · 값 · 가졌는지)
  function showDecoList(state, onGiveAll) {
    const M = LL.Market;
    const row = function (icon, name, sub, own) {
      return '<div class="deco-chip' + (own ? ' on' : '') + '"><canvas width="16" height="16" data-icon="' + icon + '"></canvas>' +
        '<span>' + escapeHtml(name) + '</span><small>' + sub + (own ? ' ✓' : '') + '</small></div>';
    };
    let html = LL.t('<p class="sheet-hint">✓ = 가지고 있음 · 노란 칸 = 가진 것</p>');
    html += LL.t('<div class="sheet-section">펫 꾸미기 12 (💎)</div><div class="deco-grid">');
    M.PET_DECOS.forEach(function (d) { html += row('deco_' + d.id, d.name, M.SLOT_NAMES[d.slot] + ' · 💎' + d.gems, !!state.petDeco.owned[d.id]); });
    html += LL.t('</div><div class="sheet-section">마을 장식 12 (돈 × 배율)</div><div class="deco-grid">');
    M.TOWN_DECOS.forEach(function (d) { html += row('town_' + d.id, d.name, '×' + d.mult, !!state.townDeco[d.id]); });
    html += '</div>';
    showModal({
      title: LL.t('꾸미기 목록 (개발용)'),
      html: '<div class="dev-deco">' + html + '</div>',
      buttons: [
        { label: LL.t('모두 받기 (시험용)'), cls: 'primary', onClick: onGiveAll },
        { label: LL.t('닫기') }
      ]
    });
    els.modal.querySelectorAll('canvas[data-icon]').forEach(function (cv) { LL.Office.drawIcon(cv, cv.getAttribute('data-icon')); });
  }

  // 뽑기 결과 창
  function showPetResult(state, res, onEquip) {
    const Z = LL.Zoo, p = res.pet, g = Z.GRADES[p.grade];
    const line = res.maxed ? LL.t('이미 +5라 💎 10개로 돌려받았어요') : (res.isNew ? LL.t('새 펫!') : LL.t('강화 성공! {0} {1}', [p.name, Z.starText(res.level)]));
    showModal({
      title: LL.t('{0}등급 · {1}{2}', [p.grade, p.name, Z.stars(state.pets[p.id]) ? ' ' + Z.starText(state.pets[p.id]) : '']),
      html: '<div class="pet-result" style="border-color:' + g.color + '"><canvas width="16" height="16" id="petResultIcon"></canvas></div>' +
        '<p class="settle-line"><b>' + line + '</b><br>' + Z.effectText(p.id, state.pets[p.id]) + '</p>' +
        (res.newSets || []).map(function (set) {
          return LL.t('<p class="set-new">🎉 도감 세트 완성! <b>{0}</b> · {1}</p>', [set.name, Z.setText(set)]);
        }).join(''),
      buttons: state.pet === p.id ? [{ label: LL.t('확인'), cls: 'primary' }]
        : [{ label: LL.t('데려가기'), cls: 'primary', onClick: onEquip }, { label: LL.t('확인') }]
    });
    LL.Office.drawIcon($('petResultIcon'), 'pet_' + p.id);
  }

  // ---------- 새 소식 창 (메뉴 → 새 소식) ----------
  function renderNews() {
    if (sheetKey === 'news') return;
    sheetKey = 'news';
    els.sheetTitle.textContent = LL.t('새 소식');
    els.sheetTabs.innerHTML = '';
    els.sheetBody.innerHTML = LL.News.list.map(function (n, i) {
      return '<div class="news-card' + (i === 0 ? ' latest' : '') + '">' +
        '<div class="news-head"><b>' + n.title + '</b><span>' + n.date + '</span></div>' +
        '<ul>' + n.items.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul></div>';
    }).join('');
  }
  // 메뉴 버튼의 빨간 점 (안 본 소식이 있을 때)
  function setMenuDot(on) {
    const d = $('menuDot');
    if (d && d.hidden === on) d.hidden = !on;
  }

  // ---------- 저장 코드 창 ----------
  function showSaveCode(code) {
    showModal({
      title: LL.t('저장 코드'),
      html: LL.t('<p class="event-text">코드를 보관해 두면<br>다른 기기에서 이어 할 수 있어요.</p><textarea class="save-code" id="saveCodeBox" readonly></textarea>'),
      buttons: [
        { label: LL.t('복사하기'), cls: 'primary', keepOpen: true, onClick: function () {
          const box = $('saveCodeBox');
          box.select();
          const done = function () { toast(LL.t('저장 코드를 복사했어요'), 'ok'); };
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, function () { document.execCommand('copy'); done(); });
          else { document.execCommand('copy'); done(); }
        } },
        { label: LL.t('닫기') }
      ]
    });
    $('saveCodeBox').value = code;
  }
  function showImport(onSubmit) {
    showModal({
      title: LL.t('저장 코드 불러오기'),
      html: LL.t('<p class="event-text">저장 코드를 붙여 넣으세요.<br><b>지금 진행은 백업해 둬요.</b></p><textarea class="save-code" id="importBox" placeholder="LL1. 로 시작하는 코드"></textarea>'),
      buttons: [
        { label: LL.t('불러오기'), cls: 'primary', keepOpen: true, onClick: function () { onSubmit($('importBox').value); } },
        { label: LL.t('취소') }
      ]
    });
  }

  // ---------- 응급 환자 ----------
  function showEmergency(state, onTreat, onTransfer) {
    const Hs = LL.Hospital, h = state.hospital;
    const c = Hs.firstCase(state);
    if (!c) return;
    const lv = Hs.LEVELS[c.level];
    const ok = Hs.canTreat(state, c);
    const waiting = Hs.queue(state).length;
    showModal({
      title: '🚑 ' + c.name,
      html: LL.t('<p class="event-text"><b>{0}</b> · 기다리는 환자 {1}/{2}명{3}{4}</p>', [lv.name, waiting, Hs.CFG.QUEUE_MAX, waiting >= Hs.CFG.QUEUE_MAX ? LL.t('<br>줄이 꽉 차서 새 환자가 오지 않아요') : '', ok ? '' : '<br><span class="need-red">' + Hs.needText(state, c) + '</span>']),
      buttons: [
        { label: LL.t('치료하기'), sub: effectHtml(LL.t('신뢰도 +{0} · 돈 +{1}', [lv.trust, fmt(Hs.moneyFor(state, c))])), cls: 'primary event-choice', disabled: !ok, onClick: onTreat },
        { label: LL.t('다른 병원으로 보내기'), sub: effectHtml(LL.t('신뢰도 +{0} · 돈 +{1}', [Hs.CFG.TRANSFER_TRUST, fmt(Hs.transferMoney(state))])), cls: 'event-choice', onClick: onTransfer },
        { label: LL.t('나중에'), cls: 'event-later' }
      ]
    });
  }
  function showHospitalRankUp(state, idx) {
    const Hc = LL.Economy.CONFIG.HOSPITAL;
    const perks = [LL.t('병원 수익 +{0}%', [Math.round(idx * Hc.RANK_BONUS * 100)])];
    Object.keys(Hc.WARD_RANKS).forEach(function (w) { if (Hc.WARD_RANKS[w] === idx) perks.push(LL.t('{0}병동 열기 가능', [w])); });
    showModal({
      title: LL.t('병원 등급 상승!'),
      html: '<div class="reward">' + Hc.RANKS[idx].name + '</div><p>' + perks.join('<br>') + '</p>',
      buttons: [{ label: LL.t('좋아요'), cls: 'primary' }]
    });
  }

  // ---------- 이벤트 카드 ----------
  // 사무실 오른쪽 위 "✉ 이벤트" 버튼: 카드가 있을 때만 보임
  function updateEventButton(state) {
    const b = $('eventBtn');
    const show = !!state.event;
    if (b.hidden === show) b.hidden = !show;
    const e = $('emergBtn');
    const n = LL.Hospital.queue(state).length;
    const em = n > 0;
    if (e.hidden === em) e.hidden = !em;
    const label = LL.t('🚑 응급 환자{0}', [n > 1 ? ' ' + n : '']);
    if (em && e.textContent !== label) e.textContent = label;
    // 전통시장: 새 장이 섰는데 아직 가판대 창을 안 열었으면 어느 구역에서든 "🏮 장날" 버튼
    const m = state.market;
    const mk = !!m && (m.seenDay || 0) < m.days && !(sheet.kind === 'market');
    const mb = $('marketBtn');
    if (mb.hidden === mk) mb.hidden = !mk;
    // 시청: 새 임기에 정책을 아직 안 골랐으면 "🏛 정책" 버튼
    const hl = !!state.hall && state.hall.offer.length > 0 && sheet.kind !== 'hall';
    const hb = $('hallBtn');
    if (hb.hidden === hl) hb.hidden = !hl;
  }
  // 카드 창: 상황 한 줄 + 고를 것 2개 (각각 결과가 미리 보임)
  //   onChoose(번호)
  function showEvent(state, onChoose) {
    const Co = LL.Company;
    const ev = state.event && Co.findEvent(state.event.id);
    if (!ev) return;
    const btns = ev.choices.map(function (c, i) {
      const cost = Co.choiceCost(state, c);
      return {
        label: c.label,
        sub: effectHtml(Co.choiceText(state, c, fmt)),
        cls: i === 0 ? 'primary event-choice' : 'event-choice',
        disabled: cost > state.money,
        onClick: function () { onChoose(i); }
      };
    });
    btns.push({ label: LL.t('나중에 정하기 · {0}주 남음', [state.event.left]), cls: 'event-later' });
    showModal({
      title: '✉ ' + ev.title,
      html: '<p class="event-text">' + ev.text + '</p>',
      buttons: btns
    });
  }

  // ---------- 설정창 ----------
  // settings: 현재 설정, onChange(새 설정): 바뀔 때마다 호출
  // ---------- 설정 창: 오디오 · 게임 · 저장 탭 ----------
  //   h: { onChange(새 설정), onNewGame, onSaveNow, onExport, onImport, info() }
  let settingsTab = 'audio';
  function showSettings(settings, h, tab) {
    if (tab) settingsTab = tab;
    const st = Object.assign({}, settings);
    const info = h.info();
    const TABS = [['audio', LL.t('오디오')], ['game', LL.t('게임')], ['save', LL.t('저장')]];
    let html = '<div class="sheet-tabs settings-tabs" role="tablist">' + TABS.map(function (t) {
      return '<button type="button" role="tab" class="sheet-tab' + (settingsTab === t[0] ? ' active' : '') + '" data-stab="' + t[0] +
        '" aria-selected="' + (settingsTab === t[0]) + '">' + t[1] + '</button>';
    }).join('') + '</div><div class="setting-list compact">';
    if (settingsTab === 'audio') {
      html += LL.t('{0}<label class="setting-row" for="setVolume"><span>볼륨</span><input type="range" id="setVolume" min="0" max="100" step="5" value="{1}"><b id="setVolumeText">{2}%</b></label>{3}{4}', [toggleRow('setSound', LL.t('효과음 전체'), st.sound), Math.round(st.volume * 100), Math.round(st.volume * 100), toggleRow('setIncomeSound', LL.t('수익 소리'), st.incomeSound), toggleRow('setAlertOnly', LL.t('이벤트·응급 소리만'), st.alertOnly)]);
    } else if (settingsTab === 'game') {
      // 언어: 두 말로 같이 적어서 어느 언어에서든 찾을 수 있게. 바꾸면 저장하고 새로고침
      const lang = LL.lang;
      html += '<div class="setting-row lang-row"><span>언어 · Language</span><span class="lang-btns">' +
        '<button type="button" class="toggle' + (lang === 'ko' ? ' on' : '') + '" data-lang="ko" aria-pressed="' + (lang === 'ko') + '">한국어</button>' +
        '<button type="button" class="toggle' + (lang === 'en' ? ' on' : '') + '" data-lang="en" aria-pressed="' + (lang === 'en') + '">English</button></span></div>';
      html += LL.t('{0}<button type="button" class="menu-btn setting-act danger" data-act="newGame">새로 하기</button><p class="setting-note">Little Loop {1}</p>', [toggleRow('setSettlement', LL.t('결산 팝업'), st.settlementPopup), escapeHtml(info.version)]);
    } else {
      html += LL.t('<div class="setting-row"><span>마지막 저장</span><b id="lastSavedText">{0}</b></div><button type="button" class="menu-btn setting-act" data-act="saveNow">지금 저장</button><button type="button" class="menu-btn setting-act" data-act="export">저장 코드 복사</button><button type="button" class="menu-btn setting-act" data-act="import">저장 코드 불러오기</button><p class="setting-note">자동 저장돼요.<br>기기를 옮길 땐 저장 코드를 쓰세요.</p>', [agoText(info.lastSaved)]);
    }
    html += '</div>';
    showModal({ title: LL.t('설정'), html: html, buttons: [{ label: LL.t('닫기'), cls: 'primary' }] });

    // 탭 바꾸기
    els.modal.querySelectorAll('[data-stab]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (LL.Sound) LL.Sound.play('click');
        showSettings(st, h, b.getAttribute('data-stab'));
      });
    });
    // 탭 안의 버튼들
    els.modal.querySelectorAll('[data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        const act = b.getAttribute('data-act');
        if (LL.Sound) LL.Sound.play('click');
        if (act === 'newGame') h.onNewGame();
        else if (act === 'saveNow') { h.onSaveNow(); const t = $('lastSavedText'); if (t) t.textContent = agoText(h.info().lastSaved); }
        else if (act === 'export') h.onExport();
        else if (act === 'import') h.onImport();
      });
    });
    // 언어 바꾸기: 설정에 저장 → 게임 저장 → 새로고침 (모든 글을 그 언어로 다시 만듦)
    els.modal.querySelectorAll('[data-lang]').forEach(function (b) {
      b.addEventListener('click', function () {
        const lang = b.getAttribute('data-lang');
        if (lang === LL.lang) return;
        if (LL.Sound) LL.Sound.play('click');
        st.lang = lang;
        h.onChange(Object.assign({}, st));
        if (h.onLanguage) h.onLanguage(lang);
      });
    });
    function bindToggle(id, key) {
      const b = $(id);
      if (!b) return;
      b.addEventListener('click', function () {
        st[key] = !st[key];
        b.textContent = st[key] ? LL.t('켜짐') : LL.t('꺼짐');
        b.classList.toggle('on', st[key]);
        b.setAttribute('aria-pressed', st[key]);
        h.onChange(Object.assign({}, st));
        if (!LL.Sound) return;
        // 바꾼 결과를 바로 들려줌 (이벤트 소리만 듣기를 켜면 초인종)
        if (st[key] && key === 'alertOnly') LL.Sound.play('event', 'alert');
        else if (st[key] && key === 'incomeSound') LL.Sound.play('coin', 'income');
        else LL.Sound.play('click');
      });
    }
    bindToggle('setSound', 'sound');
    bindToggle('setIncomeSound', 'incomeSound');
    bindToggle('setAlertOnly', 'alertOnly');
    bindToggle('setSettlement', 'settlementPopup');
    const vol = $('setVolume');
    if (vol) {
      vol.addEventListener('input', function () {
        st.volume = Number(vol.value) / 100;
        $('setVolumeText').textContent = vol.value + '%';
        h.onChange(Object.assign({}, st));
      });
      // 손을 뗐을 때 바뀐 크기를 들려줌
      vol.addEventListener('change', function () { if (LL.Sound) LL.Sound.play('coin'); });
    }
  }
  // "방금", "3분 전" 같은 글
  function agoText(t) {
    if (!t) return LL.t('아직 없음');
    const sec = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (sec < 5) return LL.t('방금');
    if (sec < 60) return LL.t('{0}초 전', [sec]);
    if (sec < 3600) return LL.t('{0}분 전', [Math.floor(sec / 60)]);
    return LL.t('{0}시간 전', [Math.floor(sec / 3600)]);
  }
  function toggleRow(id, label, on) {
    return '<div class="setting-row"><span>' + label + '</span>' +
      '<button type="button" class="toggle' + (on ? ' on' : '') + '" id="' + id + '" aria-pressed="' + on + '">' +
      (on ? LL.t('켜짐') : LL.t('꺼짐')) + '</button></div>';
  }

  LL.UI = {
    fmt: fmt,
    setCompactNumbers: setCompactNumbers,
    showSettings: showSettings,
    showLanguagePicker: showLanguagePicker,
    showEvent: showEvent,
    showPetResult: showPetResult,
    showDecoList: showDecoList,
    showSaveCode: showSaveCode,
    showImport: showImport,
    showEmergency: showEmergency,
    showHospitalRankUp: showHospitalRankUp,
    setTileZone: setTileZone,
    setMenuDot: setMenuDot,
    updateEventButton: updateEventButton,
    init: init,
    fitStage: fitStage,
    updateHud: updateHud,
    updateShop: updateShop,
    updateRoomLabels: updateRoomLabels,
    updateCompanyInfo: updateCompanyInfo,
    updateTiles: updateTiles,
    showSettlement: showSettlement,
    showEnding: showEnding,
    endingMode: endingMode,
    endingCaption: endingCaption,
    showRankUp: showRankUp,
    openSheet: openSheet,
    closeSheet: closeSheet,
    isSheetOpen: isSheetOpen,
    updateSheet: updateSheet,
    updateGoal: updateGoal,
    updateFloorNav: updateFloorNav,
    floatText: floatText,
    bumpMoney: bumpMoney,
    toast: toast,
    showStart: showStart,
    hideStart: hideStart,
    isStartShown: isStartShown,
    titleCanvas: function () { return els.titleCanvas; },
    showModal: showModal,
    showZonePicker: showZonePicker,
    hideModal: hideModal,
    isModalOpen: isModalOpen,
    confirmBox: confirmBox,
    showOffline: showOffline,
    formatDuration: formatDuration
  };
})(window.LL);
