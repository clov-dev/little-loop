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
  const fmt = function (n) {
    n = Math.floor(n);
    if (compactNumbers && n >= 100000000) return shortNum(n, 100000000) + '억';
    if (compactNumbers && n >= 10000) return shortNum(n, 10000) + '만';
    return n.toLocaleString('ko-KR');
  };
  // 위쪽 돈 알약 전용: 1억 이상은 설정과 상관없이 "10.05억" (자릿수가 늘어 옆 알약에 닿지 않게)
  function hudMoney(n) {
    n = Math.floor(n);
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
  const GO_TEXT = { office: '오피스로', cafe: '카페로', hospital: '병원으로', apt: '아파트로', station: '역으로', market: '시장으로', hall: '시청으로', tower: '타워로' };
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
      ? '의료진 ' + (h.doctors + h.nurses) + ' / ' + h.wards * 6
      : info.zone === 'apt' && state.apt ? '세대 ' + state.apt.units + ' / ' + LL.Apartment.maxUnits(state)
      : info.zone === 'cafe' && state.cafe ? '메뉴 Lv.' + LL.Cafe.totalLevel(state)
      : info.zone === 'station' && state.station ? '역 Lv.' + (state.station.lines + state.station.platform + state.station.tour)
      : info.zone === 'market' && state.market ? '장날까지 ' + Math.max(1, state.market.nextDayIn) + '주'
      : info.zone === 'hall' && state.hall ? '만족도 ' + state.hall.happy + '%'
      : info.zone === 'tower' ? (state.tower ? (LL.Tower.complete(state) ? '완공 · 수익 +' + Math.round(LL.Tower.incomeBonus(state) * 100) + '%' : '공사 ' + LL.Tower.stepDone(state) + '/' + LL.Tower.TOTAL) : '착공 전')
      : '직원 ' + state.employees + ' / ' + LL.Economy.getMaxEmployees(state);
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
    els.timer.textContent = rush ? '🚆 러시아워 ×' + LL.Station.CFG.RUSH_MULT
      : (info.running ? '' : '대기 중'); // 남은 시간은 아래 막대가 보여 주니 글은 뺌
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
    if (!items[1]) items[1] = { id: 'none', icon: 'upgrade', name: '추천 없음', cost: 0, effect: '다 샀어요', done: true, status: 'done', doneText: '완료' };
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
    els.upgradeBadge.textContent = affordable > 0 ? affordable + '개' : '';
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
      btn._effect.textContent = go ? GO_TEXT[go] + ' 가기 ▸' : it.effect;
      // 더 살 것이 없으면 비용 줄(동전 · -)은 숨김
      btn.classList.toggle('no-cost', !!it.done && !it.cost);
      btn.classList.toggle('go', !!go);
      let statusText;
      // 살 수 있을 때는 버튼 색으로 충분하니 글을 비움
      if (it.status === 'done') statusText = it.doneText + ' ✓';
      else if (it.status === 'ok') statusText = '';
      else if (it.status === 'locked') statusText = '🔒 ' + it.lockText + lockRepText(state, it);
      else statusText = fmt(it.need) + ' 부족';
      btn._status.textContent = statusText;
      btn._status.className = 'btn-status ' + it.status;
      // 돈이 부족하거나 이미 구매했으면 누를 수 없음
      btn.disabled = !running || (it.status !== 'ok' && !go);
      btn.classList.toggle('is-done', it.status === 'done');
      btn.setAttribute('aria-label', it.name + ', 비용 ' + it.cost + ', ' + it.effect + ', ' + statusText);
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
      setLabel(els.roomLabels[0], 44, 143, true, '대기실', '');
      setLabel(els.roomLabels[1], 136, 143, true, '병실', '');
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
      office: ['오피스 ' + state.floors + '층', true],
      cafe: state.cafe ? ['카페 Lv.' + Cf.totalLevel(state), true] : (Cf.unlocked(state) ? ['☕ 카페 개업', 'soon'] : ['🔒 카페', false]),
      hospital: h ? ['병원 ' + h.wards + '병동', true] : ['🔒 병원', false],
      zoo: zooOpen ? ['동물원 ' + Object.keys(state.pets).length + '/12', true] : ['🔒 동물원', false],
      apt: state.apt ? ['아파트 ' + state.apt.units + '세대', true] : (A.unlocked(state) ? ['🏠 아파트 짓기', 'soon'] : ['🔒 아파트', false]),
      station: state.station ? [(St.rushActive(state) ? '🚆 러시아워' : '센트럴 역'), true] : (St.unlocked(state) ? ['🚆 역 짓기', 'soon'] : ['🔒 역', false]),
      market: state.market ? ['전통시장', true] : (Mk.unlocked(state) ? ['🏮 시장 짓기', 'soon'] : ['🔒 시장', false]),
      hall: state.hall ? ['시청 😊' + state.hall.happy + '%', true] : (Hl.unlocked(state) ? ['🏛 시청 짓기', 'soon'] : ['🔒 시청', false]),
      tower: state.tower ? (LL.Tower.complete(state) ? ['🏢 본사 타워', true] : ['🏗 타워 ' + LL.Tower.stageText(state), true])
        : (LL.Tower.unlocked(state) ? ['🏗 타워 착공', 'soon'] : (state.hall ? ['🔒 본사 타워', false] : null)),
      plaza: state.market ? ['🌳 광장 ' + Mk.placedTownDecos(state).length + '/' + Mk.TOWN_DECOS.length, true] : null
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
    return ' · 평판 ' + state.reputation + '/' + LL.Economy.CONFIG.RANKS[it.needRank].rep;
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
      if (nz.need <= 0) { text = '새 구역 ' + nz.name + ' · 지금 열 수 있어요! 위 탭 [' + ({ station: '역', market: '시장', hall: '시청', tower: '타워' }[nz.zone] || nz.name.replace('거리', '')) + ']'; ready = true; }
      else text = '새 구역: ' + nz.name + ' · 약 ' + shortTime(nz.seconds);
    } else if (state.tower && !LL.Tower.complete(state)) {
      // 본사 타워 공사 중: 다음 공사 단계가 목표 (완공 = 엔딩)
      const tw = E.getTowerMainItem(state);
      const perSec = E.getExpectedPerSecond(state);
      if (tw.status === 'ok') { text = '본사 타워: ' + tw.name + ' 할 수 있어요! 위 탭 [타워]'; ready = true; }
      else text = '본사 타워 ' + LL.Tower.stepDone(state) + '/' + LL.Tower.TOTAL + ': ' + tw.name + ' · 약 ' + shortTime(perSec > 0 ? Math.ceil(tw.need / perSec) : 0);
    } else if (main.status === 'locked') {
      // 확장·병원 개업에 회사 등급이 필요할 때: 평판 목표를 보여 줌
      const needRank = main.needRank;
      if (main.id === 'ward') {
        text = main.name.replace(' 열기', '') + ': 응급 환자로 신뢰도' + main.progressText.replace(' · 신뢰도', '') + ' → ' + main.lockText.replace(' 필요', '');
      } else {
      const what = main.id === 'expand' ? (state.floors + 1) + '층' : '병원';
      text = what + ': 프로젝트로 평판 ' + state.reputation + '/' + E.CONFIG.RANKS[needRank].rep + ' → ' + E.CONFIG.RANKS[needRank].name;
      }
    } else if (!g) {
      // 살 것을 다 샀으면 다음 회사 등급 → 업적 순서로 목표를 보여 줌
      const R = E.CONFIG.RANKS, ri = E.getRankIndex(state);
      const got = Object.keys(state.achievements).length, total = LL.Company.ACHIEVEMENTS.length;
      if (state.hall && state.hall.happy < 100) text = '시청 민원을 해결해 주민 만족도 ' + state.hall.happy + '% → 100% (본사 타워 착공)';
      else if (LL.Tower.complete(state)) text = '🏢 본사 타워 완공! 마을은 계속 돌아가요';
      else if (ri < R.length - 1) text = R[ri + 1].name + '까지 평판 ' + state.reputation + '/' + R[ri + 1].rep;
      else if (got < total) text = '업적 모으기 ' + got + '/' + total;
      else text = '모든 목표 달성! 🎉';
    } else if (g.need <= 0) {
      text = g.item.name + ' 살 수 있어요!';
      ready = true;
    } else {
      text = '다음: ' + g.item.name + ' · 약 ' + shortTime(g.seconds);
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
    if (sec < 60) return Math.max(1, sec) + '초';
    if (sec < 3600) return Math.round(sec / 60) + '분';
    const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    return h + '시간' + (m ? ' ' + m + '분' : '');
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
    $('mapLabel').textContent = zone === 'town' ? '나가기' : '마을';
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
    $('floorName').textContent = hosp ? (floor + 1) + '병동' : (floor + 1) + 'F';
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

  // ---------- 시작 화면 ----------
  function showStart(hasSave, storageOk) {
    els.startBtn.textContent = hasSave ? '화면을 눌러 이어하기' : '화면을 눌러 시작';
    // 저장이 될 때는 따로 알리지 않고, 막혀 있을 때만 경고
    els.startNote.textContent = storageOk ? '' : '저장이 막혀 있어 새로고침하면 진행이 사라져요';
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
      t.textContent = '개발용 도구';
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
        label: ZONE_NAMES[z] + (n > 0 ? ' · ' + n + '개 살 수 있어요' : ''),
        cls: n > 0 ? 'primary' : '',
        onClick: function () { onPick(z); }
      };
    });
    buttons.push({ label: '닫기' });
    showModal({ title: '어느 구역을 볼까요?', buttons: buttons });
  }

  // 확인창 (브라우저 confirm 대신 게임 안 팝업 사용)
  function confirmBox(title, message, yesLabel, onYes) {
    showModal({
      title: title,
      html: '<p>' + message + '</p>',
      buttons: [
        { label: yesLabel, cls: 'danger', onClick: onYes },
        { label: '취소' }
      ]
    });
  }

  // 초 → "1시간 2분 3초"
  function formatDuration(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const parts = [];
    if (h) parts.push(h + '시간');
    if (m) parts.push(m + '분');
    if (!h && (s || !parts.length)) parts.push(s + '초');
    return parts.join(' ');
  }

  // 오프라인 보상 팝업
  function showOffline(pending, onClaim, rate) {
    showModal({
      title: '다녀오셨군요!',
      html:
        '<p><b>' + formatDuration(pending.seconds) + '</b> 동안 번 돈' + (pending.capped ? ' (최대 24시간)' : '') + '</p>' +
        '<div class="reward">+' + fmt(pending.amount) + '</div>',
      buttons: [{ label: '보상 받기', cls: 'primary', onClick: onClaim }]
    });
  }

  // ---------- 아래에서 올라오는 창: 업그레이드 / 회사 현황 ----------
  //   업그레이드 창은 구역마다 따로: 오피스 = 공통·1F~5F 탭, 병원·카페 = 탭 없이 카드만
  const sheet = { kind: null, tab: 'common', zone: 'office' };
  const OFFICE_TABS = ['common', '1', '2', '3', '4', '5'];
  const ZONE_NAMES = { office: '오피스', hospital: '병원', cafe: '카페', apt: '아파트', station: '센트럴 역', market: '전통시장', hall: '시청', tower: '본사 타워' };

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
    els.sheetTitle.textContent = '업그레이드 · ' + ZONE_NAMES[sheet.zone];

    // 오피스만 탭: 공통 / 1F ~ 5F (빨간 점 = 살 수 있는 것이 있음). 병원·카페는 탭 없이 카드만
    els.sheetTabs.innerHTML = sheet.zone !== 'office' ? '' : OFFICE_TABS.map(function (t) {
      const locked = t !== 'common' && Number(t) > state.floors;
      const hasOk = tabItems(items, t).some(function (it) { return it.status === 'ok'; });
      const label = t === 'common' ? '공통' : (locked ? '🔒' : '') + t + 'F';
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
      if (it.status === 'done') { btnText = '최대'; sub = ''; }
      else if (it.status === 'locked') { btnText = '🔒'; sub = it.lockShort || sheet.tab + '층 필요'; }
      else { btnText = fmt(it.cost); sub = it.status === 'ok' ? '' : fmt(it.need) + ' 부족'; }
      html +=
        '<div class="up-card' + (it.status === 'locked' ? ' locked' : '') + '">' +
          '<canvas width="16" height="16" data-icon="' + it.icon + '"></canvas>' +
          '<div class="up-info">' +
            '<div class="up-name">' + escapeHtml(it.title) + '<span class="up-lv">Lv.' + it.level + '/' + it.maxLevel + '</span></div>' +
            '<div class="up-effect">' + effectLine +
              (LL.Company.RECOVERY_FACILITIES[it.id] ? ' <span class="up-tag">♥ 컨디션 회복</span>' : '') + '</div>' +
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
    els.sheetTitle.textContent = '컨디션';
    els.sheetTabs.innerHTML = '';
    const working = state.projects.active.length > 0;
    const speed = Math.round(Co.conditionFactor(state) * 100);
    let html = '<div class="rank-card">' +
      '<div class="rank-name">' + c + '%</div>' +
      '<div class="proj-team"><span class="cond-bar"><div style="width:' + c + '%;background:' + conditionColor(c) + '"></div></span></div>' +
      '<div class="proj-meta">' + (working ? '프로젝트 중' : '쉬는 중') + ' · 1주 <b' + (delta < 0 ? ' class="minus"' : '') + '>' +
        (delta >= 0 ? '+' : '') + delta.toFixed(1) + '%</b> · 프로젝트 속도 ' + speed + '%</div>' +
      '</div>';
    html += '<div class="help-list">' +
      helpRow('projects', '프로젝트를 하면 조금씩 줄어요') +
      helpRow('lounge', '프로젝트가 없으면 저절로 차요') +
      helpRow('company', '낮으면 프로젝트가 느려져요') +
      '</div>';
    // 회복을 돕는 시설 3개와 지금 레벨
    html += '<div class="sheet-section">회복을 돕는 시설</div><div class="help-list">';
    Object.keys(Co.RECOVERY_FACILITIES).forEach(function (id) {
      const f = E.FACILITIES[id];
      const lv = E.facilityLevel(state, id);
      html += '<div class="help-row"><canvas width="16" height="16" data-icon="' + id + '"></canvas><div><b>' + f.name + '</b>' +
        '<span>' + f.floor + '층 · ' + (lv > 0 ? 'Lv.' + lv : '아직 없음') + '</span></div></div>';
    });
    html += '</div><p class="sheet-note">레벨이 높을수록 덜 줄고 빨리 차요.</p>';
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
    els.sheetTitle.textContent = '프로젝트';
    els.sheetTabs.innerHTML = '';
    const full = pj.active.length >= Co.maxActive(state);
    let html = '';

    // 자동 수락 (중소기업부터): 한 번에 하나씩 알아서 맡아요
    if (Co.autoUnlocked(state)) {
      html += '<div class="auto-row"><span>자동 수락 <small>' +
        (pj.auto && pj.autoRest ? '쉬는 중 (컨디션 ' + Co.CFG.AUTO_RESUME + '%까지)' : '의뢰를 하나씩 받아요') + '</small></span>' +
        '<button type="button" class="toggle' + (pj.auto ? ' on' : '') + '" id="autoToggle" aria-pressed="' + pj.auto + '">' +
        (pj.auto ? '켜짐' : '꺼짐') + '</button></div>';
    } else {
      html += '<div class="auto-row locked"><span>🔒 자동 수락 <small>중소기업부터</small></span></div>';
    }

    // 최고 등급이면 평판 안내는 필요 없으니 숨김
    if (LL.Economy.getRankIndex(state) < LL.Economy.CONFIG.RANKS.length - 1) {
      html += '<p class="sheet-hint">끝내면 돈과 <b>평판</b>을 받아요. 평판이 쌓이면 회사 등급이 올라요.</p>';
    }

    // 진행 중: 이름 · 막대 하나 · 남은 날짜
    pj.active.forEach(function (p) {
      const oc = Co.outsourceCost(state, p);
      const outsLeft = Co.CFG.OUTSOURCE_MAX - (p.outs || 0);
      const outBtn = outsLeft > 0
        ? '<button type="button" class="proj-boost" data-outsource="' + p.id + '"' + (Co.canOutsource(state, p) ? '' : ' disabled') + '>외주 +25% · ' + fmt(oc) + '</button>'
        : '<span class="proj-meta">외주 끝</span>';
      const pct = Math.floor(Math.min(1, p.done / p.work) * 100);
      const late = Co.estimateDays(state, p) > p.left;
      html += '<div class="proj-card active">' +
        '<div class="proj-top"><div class="proj-title">' + kindChip(p) + escapeHtml(p.title) + (p.auto ? ' <small class="auto-mark">자동</small>' : '') + '</div>' +
        '<span class="' + (late ? 'proj-warn' : 'proj-meta') + '">' + p.left + '주 남음</span></div>' +
        '<div class="proj-one"><span class="track"><div class="fill" style="width:' + pct + '%"></div></span><b>' + pct + '%</b></div>' +
        '<div class="proj-top"><div class="proj-meta">보상 <b>' + fmt(p.reward) + '</b> · 평판 <b>+' + p.rep + '</b></div>' +
        '<button type="button" class="proj-quit" data-abandon="' + p.id + '">포기</button></div>' +
        '<div class="proj-top">' + outBtn + (outsLeft > 0 ? '<span class="proj-meta">' + outsLeft + '번 남음</span>' : '') + '</div>' +
        '</div>';
    });

    // 의뢰: 이름 · 보상 · 수락
    if (pj.active.length && pj.offers.length) html += '<div class="sheet-section">의뢰</div>';
    pj.offers.forEach(function (o) {
      const btn = '<button type="button" class="proj-btn" data-accept="' + o.id + '"' + (full ? ' disabled' : '') + '>수락</button>';
      html += '<div class="proj-card">' +
        '<div class="proj-top"><div class="proj-title">' + kindChip(o) + escapeHtml(o.title) + '</div>' + btn + '</div>' +
        '<div class="proj-stats">' +
          '<div><span>보상</span><b class="g">' + fmt(Co.rewardFor(state, o)) + '</b></div>' +
          '<div><span>평판</span><b class="g">+' + Co.repFor(state, o) + '</b></div>' +
          '<div><span>기간 · 기한</span><b>' + o.weeks + '주 · ' + o.deadline + '주</b></div>' +
        '</div>' +
        '</div>';
    });
    if (!pj.active.length && !pj.offers.length) html += '<p class="sheet-note">새 의뢰까지 ' + pj.nextOfferIn + '주</p>';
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
    const tabs = [['company', '회사']].concat(state.hospital ? [['hospital', '병원']] : [], [['records', '기록']]);
    if (sheet.tab === 'hospital' && !state.hospital) sheet.tab = 'company';
    els.sheetTitle.textContent = { company: '회사', hospital: '병원', records: '기록' }[sheet.tab];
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
      html += '<div class="rank-card"><div class="rank-name">' + HR[hri].name + ' · ' + h.wards + '병동</div>' +
        '<div class="proj-team"><span>' + (hn ? hn.name + '까지 신뢰도 ' + Math.floor(h.trust) + '/' + hn.trust : '최고 등급') + '</span>' +
          '<span class="cond-bar"><div style="width:' + Math.min(100, hratio * 100).toFixed(1) + '%;background:#e8705f"></div></span></div>' +
        '<div class="proj-meta">병원 수익 +' + Math.round(hri * Hc.RANK_BONUS * 100) + '% · ' +
          (nextWardRank === undefined ? '병동 모두 열 수 있음' : (h.wards + 1) + '병동: ' + HR[nextWardRank].name + (hri >= nextWardRank ? ' ✓' : ' 필요')) + '</div>' +
        '<div class="proj-meta">신뢰도가 오르는 곳: <b>응급 환자</b> 직접 치료(100%) · <b>응급팀</b> 자동 치료(70%) · <b>외래 진료</b> 매주 +' + LL.Hospital.fmtTrust(LL.Hospital.outpatientPerWeek(state)) + '</div>' +
        '<div class="proj-meta">응급팀 Lv.' + (h.team || 0) + ' · ' + LL.Hospital.teamText(h.team || 0) + ((h.team || 0) > 0 ? ' (신뢰도·돈 70%)' : '') + '</div>' +
        '<div class="proj-meta">한 번의 병원 수익 <b>+' + fmt(E.hospitalIncome(state)) + '</b> · 치료한 환자 ' + (h.treated || 0) + '명</div></div>';
      html += '<div class="mini-stats">' +
        '<div class="mini-stat"><span>의사</span><b>' + h.doctors + '명</b></div>' +
        '<div class="mini-stat"><span>간호사</span><b>' + h.nurses + '/' + h.doctors * Hc.NURSES_PER_WARD + '명</b></div>' +
        '<div class="mini-stat"><span>진료 장비</span><b>Lv.' + h.equip + '</b></div>' +
        '<div class="mini-stat"><span>간호 교육</span><b>Lv.' + h.care + '</b></div>' +
        '</div>';
      html += '<p class="sheet-note">의사 1명 +' + fmt(Hc.DOCTOR_INCOME + Hc.EQUIP_BONUS * h.equip) + ' · 간호사 1명 +' +
        fmt(Hc.NURSE_INCOME + Hc.CARE_BONUS * h.care) + ' (한 번에)</p>';
      els.sheetBody.innerHTML = html;
      return;
    }
    if (sheet.tab === 'records') {
      // 통계 4칸
      const st = state.stats;
      html += '<div class="mini-stats">' +
        '<div class="mini-stat"><span>총 번 돈</span><b>' + fmt(st.earned) + '</b></div>' +
        '<div class="mini-stat"><span>총 고용</span><b>' + st.hired + '명</b></div>' +
        '<div class="mini-stat"><span>프로젝트 성공</span><b>' + state.completedProjects + '개</b></div>' +
        '<div class="mini-stat"><span>프로젝트 실패</span><b>' + st.failed + '개</b></div>' +
        '<div class="mini-stat"><span>💎 보석</span><b>' + state.gems + '개</b></div>' +
        '<div class="mini-stat"><span>펫 뽑기</span><b>' + (state.zooPulls || 0) + '번</b></div>' +
        '<div class="mini-stat"><span>창립</span><b>' + Co.foundedText(state) + '째</b></div>' +
        '<div class="mini-stat"><span>다음 기념일</span><b>' + annivText(state) + '</b></div>' +
        (state.hall ? '<div class="mini-stat"><span>시청</span><b>' + state.hall.term + '대 시장 임기 중</b></div>' +
          '<div class="mini-stat"><span>해결한 민원</span><b>' + state.hall.solved + '개</b></div>' : '') +
        (state.tower ? '<div class="mini-stat"><span>본사 타워</span><b>' + (LL.Tower.complete(state) ? '완공' : '공사 ' + LL.Tower.stepDone(state) + '/' + LL.Tower.TOTAL) + '</b></div>' : '') +
        '<div class="mini-stat"><span>켜 둔 시간</span><b>' + playTimeText(st.playSec) + '</b></div>' +
        '</div>';
      if (LL.Tower.complete(state)) html += '<button type="button" class="menu-btn primary replay-btn" data-replay-ending>🎆 엔딩 다시 보기</button>';
      // 업적 목록
      const got = Co.ACHIEVEMENTS.filter(function (a) { return state.achievements[a.id]; }).length;
      html += '<div class="sheet-section">업적 ' + got + '/' + Co.ACHIEVEMENTS.length + '</div><div class="ach-list">';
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
    html += '<div class="rank-card">' +
      '<div class="rank-name">' + ranks[ri].name + '</div>' +
      '<div class="proj-team"><span>' + (next ? next.name + '까지 ' + state.reputation + '/' + next.rep : '최고 등급') + '</span>' +
        '<span class="cond-bar"><div style="width:' + Math.min(100, ratio * 100).toFixed(1) + '%;background:#d39a2c"></div></span></div>' +
      '<div class="proj-meta">수익 +' + Math.round(ri * E.CONFIG.RANK_INCOME_BONUS * 100) + '% · ' + rankFloorText(state) + '</div>' +
      '<div class="proj-meta">평판은 <b>프로젝트</b>를 끝내면 올라요</div>' +
      '</div>';
    // 이번 결산 기간 요약 2칸
    html += '<div class="mini-stats">' +
      '<div class="mini-stat"><span>이번 반기 매출</span><b>' + fmt(state.monthStats.revenue) + '</b></div>' +
      '<div class="mini-stat"><span>이번 반기 프로젝트</span><b>' + state.monthStats.projects + '개</b></div>' +
      '</div>';
    // 직원 레벨: 레벨별 인원
    const byLv = [0, 0, 0, 0, 0];
    for (let i = 0; i < state.employees; i++) byLv[E.staffLevel(state.staffXp[i] || 0) - 1] += 1;
    html += '<div class="sheet-section">직원 레벨 <small>수익 +' + E.staffLevelBonus(state) + ' · 게임을 켜 둔 동안만 올라요</small></div><div class="lv-row">';
    for (let lv = 5; lv >= 1; lv--) {
      html += '<div class="lv-chip' + (byLv[lv - 1] ? '' : ' empty') + '"><span>Lv.' + lv + '</span><b>' + byLv[lv - 1] + '</b></div>';
    }
    html += '</div>';
    // 수익 계산은 궁금한 사람만 펼쳐 보기
    html += '<details class="more"><summary>수익 계산 자세히</summary><div class="stat-list">';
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
    if (!next) return '모두 지났어요';
    const leftMonths = Math.ceil((next * Co.CFG.WEEKS_PER_MONTH * 12 - state.days) / Co.CFG.WEEKS_PER_MONTH);
    return next + '주년 · ' + (leftMonths >= 12 ? Math.floor(leftMonths / 12) + '년' : leftMonths + '달') + ' 남음';
  }
  function rankFloorText(state) {
    const E = LL.Economy;
    const nextFloor = state.floors + 1;
    if (nextFloor > E.CONFIG.MAX_FLOORS) return '모든 층 열림';
    const need = E.CONFIG.FLOOR_RANKS[nextFloor];
    return nextFloor + '층: ' + E.CONFIG.RANKS[need].name + (E.getRankIndex(state) >= need ? ' ✓' : ' 필요');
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
    c.textContent = '컨디션 ' + Math.round(state.condition) + '%';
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
    const twText = towerTile ? (!state.tower ? '착공 전' : (LL.Tower.complete(state) ? '완공' : LL.Tower.stepDone(state) + '/' + LL.Tower.TOTAL)) : '';
    const key = twText + '|' + pj.active.length + '|' + pj.offers.length + '|' + state.reputation + '|' + Co.maxActive(state) + '|' + tileZone + '|' +
      state.gems + '|' + (state.hospital ? state.hospital.doctors : 0) + '|' + LL.Zoo.unlocked(state) + '|' + marketTile + '|' + deals + '|' + hallTile + '|' + hallDone + '|' + hallPick;
    if (key === tileKey) return;
    tileKey = key;
    const badge = $('projectBadge');
    const canStart = pj.active.length < Co.maxActive(state) && pj.offers.length > 0;
    // 새 의뢰를 받을 수 있으면 "의뢰 2", 진행 중이면 "진행 중", 아니면 비움
    badge.textContent = canStart ? '의뢰 ' + pj.offers.length : (pj.active.length ? '진행 중' : '');
    badge.className = 'btn-status ' + (canStart ? 'badge' : 'done');
    // 4번째 타일: 오피스 → 회사 / 병원 → 병원 / 시장 → 시장(가판대 창)
    const t = tileZone === 'hospital' && state.hospital
      ? ['hospital', '병원', LL.Economy.CONFIG.HOSPITAL.RANKS[LL.Economy.getHospitalRankIndex(state)].name]
      : marketTile ? ['market', '시장', deals > 0 ? deals + '개' : '장보기']
      : hallTile ? ['hall', '시청', hallPick ? '정책!' : (hallDone > 0 ? '해결 ' + hallDone : '민원')]
      : towerTile ? ['tower', '공사', twText]
      : ['company', '회사', LL.Economy.getRank(state).name];
    $('companyBadge').className = 'btn-status ' + ((marketTile && deals > 0) || (hallTile && (hallDone > 0 || hallPick)) ? 'badge' : 'done');
    $('btn-company').classList.toggle('has-dot', (marketTile && LL.Market.hasDeal(state)) || (hallTile && LL.CityHall.needsAttention(state)));
    const zb = $('zooBadge');
    zb.textContent = LL.Zoo.unlocked(state) ? '💎 ' + state.gems : '🔒 대기업';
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
      title: st.label + ' 결산',
      html: '<p class="settle-line">매출 ' + fmt(st.revenue) + ' · 프로젝트 ' + st.projects + '개 · 평판 +' + st.rep +
        (st.gems ? ' · 💎+' + st.gems : '') + '</p>' +
        (st.bonus > 0 ? '<div class="reward">+' + fmt(st.bonus) + '</div>' : ''),
      buttons: [{ label: st.bonus > 0 ? '보너스 받기' : '확인', cls: 'primary', onClick: onClaim }]
    });
  }

  // ---------- 회사 등급 상승 ----------
  function showRankUp(state, rankIndex) {
    const E = LL.Economy;
    const perks = ['수익 +' + Math.round(rankIndex * E.CONFIG.RANK_INCOME_BONUS * 100) + '%'];
    if (rankIndex === 2) perks.push('프로젝트 2개 동시 진행');
    if (rankIndex === LL.Zoo.CFG.UNLOCK_RANK) perks.push('동물원 개장! (펫 뽑기)');
    if (rankIndex === LL.Cafe.CFG.UNLOCK_RANK) perks.push('카페거리 개업 가능! (마을 지도)');
    if (rankIndex === E.CONFIG.HOSPITAL.OPEN_RANK) perks.push('병원 개업 가능');
    Object.keys(E.CONFIG.FLOOR_RANKS).forEach(function (f) {
      if (E.CONFIG.FLOOR_RANKS[f] === rankIndex && Number(f) > 1) perks.push(f + '층 확장 가능');
    });
    showModal({
      title: '회사 등급 상승!',
      html: '<div class="reward">' + E.CONFIG.RANKS[rankIndex].name + '</div>' +
        '<p>' + perks.map(escapeHtml).join('<br>') + '</p>',
      buttons: [{ label: '좋아요', cls: 'primary' }]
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
    els.sheetTitle.textContent = '동물원';
    els.sheetTabs.innerHTML = [['pets', '펫'], ['deco', '꾸미기']].map(function (t) {
      return '<button type="button" role="tab" class="sheet-tab' + (sheet.tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] +
        '" aria-selected="' + (sheet.tab === t[0]) + '">' + t[1] + '</button>';
    }).join('');
    let html = '<div class="zoo-head"><canvas width="16" height="16" data-icon="gem"></canvas><b>' + state.gems + '</b>' +
      '<span>업적·결산으로 모아요</span></div>';
    if (sheet.tab === 'deco') {
      els.sheetBody.innerHTML = html + petDecoHtml(state);
      drawSheetIcons();
      return;
    }
    html += '<div class="zoo-pulls">';
    if (!state.zooFreeUsed) html += '<button type="button" class="proj-btn zoo-free" data-pull="free">무료 뽑기!</button>';
    html += '<button type="button" class="proj-btn" data-pull="gem"' + (state.gems >= Z.CFG.GEM_COST ? '' : ' disabled') + '>💎 ' + Z.CFG.GEM_COST + ' 뽑기</button>' +
      '<button type="button" class="proj-btn" data-pull="money"' + (state.money >= mc ? '' : ' disabled') + '><canvas width="16" height="16" data-icon="coin"></canvas>' + fmt(mc) + ' 뽑기</button></div>';
    const G = Z.GRADES, pl = Z.pityLeft(state);
    html += '<p class="sheet-hint">' + Z.GRADE_IDS.map(function (g) { return g + ' ' + Math.round(G[g].chance * 100) + '%'; }).join(' · ') +
      ' · <b>' + (pl <= 1 ? '다음 뽑기는 S 확정!' : 'S 확정까지 ' + pl + '번') + '</b><br>같은 펫이 나오면 강화 +1 · 낮은 등급일수록 크게 세져요</p>';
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
        (lv ? (on ? '<em>함께하는 중</em>' : '<button type="button" class="pet-equip" data-equip="' + p.id + '">데려가기</button>') : '') +
        '</div>';
    });
    html += '</div>';
    // 도감 세트: 같은 효과 3마리를 모으면 (데리고 다니지 않아도) 효과
    html += '<div class="sheet-section">도감 세트 · 갖고만 있어도 효과</div><div class="set-list">';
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
        '<em>' + (done ? '완성!' : owned + '/' + members.length) + '</em>' +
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
    let html = '<p class="deco-notice">🎀 꾸미기는 모습만 바뀌어요. 펫 효과(능력치)는 그대로예요.</p>' +
      '<div class="sheet-section">펫 꾸미기 ' + petN + '/' + M.PET_DECOS.length + ' <small>' +
      (pet ? '누르면 ' + escapeHtml(pet.name) + '에게 씌워요 · 다시 누르면 벗어요' : '[펫] 탭에서 펫을 데려가면 씌울 수 있어요') + '</small></div>';
    if (pet) {
      const worn = M.wornBy(state, state.pet);
      html += '<div class="mk-pet"><canvas width="16" height="16" data-icon="' + petIcon(state, state.pet) + '"></canvas><b>' + escapeHtml(pet.name) + '</b>' +
        '<span>' + (worn ? escapeHtml(M.findPetDeco(worn).name) + ' 쓰는 중' : '아무것도 안 씀') + '</span></div>';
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
      ? '꾸미기는 전통시장 장날에 펫 잡화점에서 💎로 사요<br>다른 펫을 꾸미려면 [펫] 탭에서 그 펫을 데려가요'
      : '전통시장을 지으면 장날에 펫 잡화점에서 꾸미기를 살 수 있어요') + '</p>';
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
    els.sheetTitle.textContent = '시청';
    els.sheetTabs.innerHTML = [['petitions', '민원'], ['policy', '정책']].map(function (t) {
      const dot = t[0] === 'petitions' ? Hl.doneCount(state) > 0 : h.offer.length > 0;
      return '<button type="button" role="tab" class="sheet-tab' + (sheet.tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] +
        '" aria-selected="' + (sheet.tab === t[0]) + '">' + t[1] + (dot ? '<span class="dot"></span>' : '') + '</button>';
    }).join('');
    let html = '';
    if (sheet.tab === 'petitions') {
      // 주민 만족도 막대
      html += '<div class="rank-card hall-happy"><div class="rank-name">주민 만족도 ' + h.happy + '%</div>' +
        '<div class="hall-bar"><i style="width:' + h.happy + '%"></i></div>' +
        '<p class="hall-note">' + (h.happy >= 100 ? '모두가 행복해요! 위 탭 [타워]에서 본사 타워를 지어요'
          : '민원 하나 해결 = +' + Hl.CFG.HAPPY_PER + '% · 100%가 되면 본사 타워를 착공할 수 있어요') + '</p></div>';
      html += '<div class="sheet-section">민원 게시판 <small>' + h.petitions.length + '장 · 해결하면 💎' + Hl.CFG.REWARD_GEMS + ' · ' + fmt(Hl.rewardMoney(state)) + '</small></div>';
      if (!h.petitions.length) html += '<p class="sheet-hint">지금은 들어온 민원이 없어요</p>';
      h.petitions.forEach(function (p, i) {
        const t = Hl.findPetition(p.id), done = prog[i] >= p.need;
        const numText = p.id === 'earn' ? fmt(prog[i]) + ' / ' + fmt(p.need) : prog[i] + ' / ' + p.need + t.unit;
        html += '<div class="mk-row hall-pet' + (done ? ' done' : '') + '"><canvas width="16" height="16" data-icon="' + (done ? 'hall' : 'note') + '"></canvas>' +
          '<div class="mk-info"><b>' + escapeHtml(t.text) + '</b><span>' + escapeHtml(t.who) + ' · ' + numText + '</span>' +
          '<div class="hall-bar small"><i style="width:' + Math.round(prog[i] / p.need * 100) + '%"></i></div></div>' +
          (done ? '<button type="button" class="proj-btn" data-hall-solve="' + i + '">해결</button>' : '<em>진행 중</em>') + '</div>';
      });
      html += '<p class="sheet-hint">민원은 게시판에 붙은 뒤부터 세요 · 해결하면 새 민원이 붙어요</p>';
    } else {
      html += '<div class="zoo-head"><canvas width="16" height="16" data-icon="hall"></canvas><b>' + h.term + '대 시장</b>' +
        '<span>임기 끝까지 ' + Math.max(1, h.termLeft) + '주</span></div>';
      if (h.offer.length) {
        html += '<div class="sheet-section">이번 임기 정책 고르기 <small>' + h.offer.length + '장 중 하나 · 이번 임기 내내 효과</small></div>';
        h.offer.forEach(function (id) {
          const pol = Hl.findPolicy(id);
          html += '<div class="mk-row hall-card"><canvas width="16" height="16" data-icon="hall"></canvas>' +
            '<div class="mk-info"><b>' + escapeHtml(pol.name) + '</b><span>' + escapeHtml(Hl.policyText(state, pol)) + '</span></div>' +
            '<button type="button" class="proj-btn" data-hall-pick="' + id + '">고르기</button></div>';
        });
        html += '<p class="sheet-hint">고르기 전까지는 정책 효과가 없어요</p>';
      } else {
        const pol = Hl.findPolicy(h.policy);
        html += '<div class="sheet-section">지금 정책</div>';
        html += pol ? '<div class="mk-row hall-card on"><canvas width="16" height="16" data-icon="hall"></canvas>' +
          '<div class="mk-info"><b>' + escapeHtml(pol.name) + '</b><span>' + escapeHtml(Hl.policyText(state, pol)) + '</span></div><em>시행 중</em></div>'
          : '<p class="sheet-hint">고른 정책이 없어요</p>';
        html += '<p class="sheet-hint">임기가 끝나면 새 정책 카드가 나와요 · 같은 정책은 두 임기 연달아 나오지 않아요</p>';
      }
      if (Hl.prBonus(state) > 0) html += '<p class="sheet-hint">홍보과 덕분에 정책 효과 +' + Math.round(Hl.prBonus(state) * 100) + '%</p>';
    }
    els.sheetBody.innerHTML = html;
    drawSheetIcons();
  }

  // 켜 둔 시간 "3시간 12분"
  function playTimeText(sec) {
    const m = Math.floor((sec || 0) / 60);
    return m < 60 ? m + '분' : Math.floor(m / 60) + '시간 ' + (m % 60) + '분';
  }
  //   본사 타워 창 (4번째 타일 "공사"): 공사 단계 14개 · 수익 보너스 · 완공 뒤 엔딩 다시 보기
  function renderTowerSheet(state) {
    const T = LL.Tower, E = LL.Economy;
    const n = T.stepDone(state), main = E.getTowerMainItem(state);
    const key = 'tw|' + n + '|' + compactNumbers + '|' + main.cost + '|' + main.status;
    if (key === sheetKey) return;
    sheetKey = key;
    els.sheetTitle.textContent = '본사 타워';
    els.sheetTabs.innerHTML = '';
    let html = '<div class="rank-card"><div class="rank-name">' + (T.complete(state) ? '완공! 🎆' : '공사 ' + n + ' / ' + T.TOTAL) + '</div>' +
      '<div class="hall-bar"><i style="width:' + Math.round(n / T.TOTAL * 100) + '%"></i></div>' +
      '<p class="hall-note">골조 ' + T.floors(state) + '/' + T.CFG.FLOORS + '층 · 모든 수익 +' + Math.round(T.incomeBonus(state) * 100) + '%' +
      (T.complete(state) ? '' : ' · 완공하면 엔딩') + '</p></div>';
    html += '<div class="sheet-section">공사 단계 <small>큰 노란 버튼으로 하나씩</small></div><div class="tw-steps">';
    T.STEPS.forEach(function (st, i) {
      const state0 = i < n ? 'done' : (i === n ? 'now' : 'wait');
      const right = state0 === 'done' ? '✓' : state0 === 'now' ? (main.status === 'locked' ? '🔒' : fmt(main.cost)) : '';
      html += '<div class="tw-step ' + state0 + '"><b>' + (i + 1) + '. ' + escapeHtml(st.name) + (st.kind === 'top' ? ' 🎆' : '') + '</b><span>' + right + '</span></div>';
    });
    html += '</div>';
    if (!state.tower && !T.unlocked(state)) html += '<p class="sheet-hint">시청 주민 만족도가 100%가 되면 착공할 수 있어요</p>';
    if (T.complete(state)) html += '<button type="button" class="menu-btn primary replay-btn" data-replay-ending>🎆 엔딩 다시 보기</button>';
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
    const html = '<canvas class="end-art" id="endArt" width="120" height="46"></canvas>' +
      '<h2 class="end-title">THE END</h2>' +
      '<p class="end-lead">1층 작은 사무실에서 시작한 회사가<br>마을에서 가장 높은 <b>본사 타워</b>를 세웠어요.</p>' +
      '<div class="end-heroes">' +
      hero('완공까지', '창립 ' + Co.foundedText({ days: rec.days }), '켜 둔 시간 ' + playTimeText(rec.playSec) + (rec.playFull ? '' : ' (v2.0부터)')) +
      hero('총 번 돈', fmt(rec.earned), '직원 ' + rec.employees + '명과 함께') +
      '</div>' +
      '<div class="mini-stats end-stats">' +
      of('펫', rec.pets, Z ? Z.PET_IDS.length : 12) +
      of('펫 꾸미기', rec.petDecos, Mk ? Mk.PET_DECOS.length : 12) +
      of('마을 장식', rec.townDecos, Mk ? Mk.TOWN_DECOS.length : 12) +
      stat('민원 해결', rec.solved + '건') +
      stat('시청', rec.terms + '대 시장') +
      of('업적', rec.ach || 0, Co.ACHIEVEMENTS.length) +
      '</div>' +
      '<p class="end-meta">' + (rec.startedAt > 0 ? d2(rec.startedAt) + ' 시작 · ' + d2(rec.at) + ' 완공 (' + realDays + '일째)' : d2(rec.at) + ' 완공') + '</p>' +
      '<p class="end-thanks"><b>함께해 주셔서 고마워요!</b><br><span class="muted">엔딩 뒤에도 마을은 그대로 돌아가요. ' +
      (allFull ? '모을 수 있는 건 전부 모았어요. 대단해요!' : '남은 꾸미기와 업적도 마저 모아 보세요.') +
      (replay ? '' : '<br>이 장면은 회사 → 기록에서 다시 볼 수 있어요.') + '</span></p>';
    showModal({ html: html, buttons: [{ label: '계속 플레이하기', cls: 'primary', onClick: onClose }] });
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
    els.sheetTitle.textContent = '전통시장';
    const petN = M.ownedPetDecos(state).length, townN = M.ownedTownDecos(state).length;
    els.sheetTabs.innerHTML = [['stalls', '장터'], ['deco', '광장']].map(function (t) {
      const dot = t[0] === 'stalls' && M.hasDeal(state);
      return '<button type="button" role="tab" class="sheet-tab' + (sheet.tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] +
        '" aria-selected="' + (sheet.tab === t[0]) + '">' + t[1] + (dot ? '<span class="dot"></span>' : '') + '</button>';
    }).join('');
    let html = '<div class="zoo-head"><canvas width="16" height="16" data-icon="gem"></canvas><b>' + state.gems + '</b>' +
      '<span>다음 장날까지 ' + Math.max(1, m.nextDayIn) + '주</span></div>';
    if (sheet.tab === 'stalls') {
      // 환전 가판대
      html += '<div class="sheet-section">환전 가판대 <small>돈으로 💎 사기 · 남은 ' + m.stock.ex + '묶음</small></div>';
      html += '<div class="mk-row"><canvas width="16" height="16" data-icon="gem"></canvas>' +
        '<div class="mk-info"><b>💎 ' + M.CFG.EX_GEMS + '개 묶음</b><span>장날마다 ' + M.exPacks(state) + '묶음</span></div>' +
        (m.stock.ex > 0
          ? '<button type="button" class="proj-btn" data-mk="ex"' + (state.money >= exCost ? '' : ' disabled') + '><canvas width="16" height="16" data-icon="coin"></canvas>' + fmt(exCost) + '</button>'
          : '<em>다 팔림</em>') + '</div>';
      // 펫 잡화점
      const petLeft = M.PET_DECOS.length - petN;
      html += '<div class="sheet-section">펫 잡화점 <small>💎로 사기 · 모은 꾸미기 ' + petN + '/' + M.PET_DECOS.length + '</small></div>';
      html += '<p class="deco-notice">🎀 꾸미기는 모습만 바뀌어요. 펫 효과(능력치)는 그대로예요.</p>';
      if (!m.stock.pet.length) html += '<p class="sheet-hint">' + (petLeft ? '오늘 물건은 다 팔렸어요. 다음 장날에 와요' : '펫 꾸미기를 모두 모았어요! 완판 🎉') + '</p>';
      m.stock.pet.forEach(function (id) {
        const d = M.findPetDeco(id);
        html += '<div class="mk-row"><canvas width="16" height="16" data-icon="' + (state.pet ? 'pet_' + state.pet + '@' + id : 'deco_' + id) + '"></canvas>' +
          '<div class="mk-info"><b>' + escapeHtml(d.name) + '</b><span>' + M.SLOT_NAMES[d.slot] + '에 씌워요</span></div>' +
          '<button type="button" class="proj-btn" data-mk="pet" data-id="' + id + '"' + (state.gems >= d.gems ? '' : ' disabled') + '>💎 ' + d.gems + '</button></div>';
      });
      // 마을 장식점
      const townLeft = M.TOWN_DECOS.length - townN;
      html += '<div class="sheet-section">마을 장식점 <small>마을 지도 광장에 놓여요 · ' + townN + '/' + M.TOWN_DECOS.length + '</small></div>';
      // 산 장식은 창을 닫지 않고 광장에 놓임. 다 산 뒤 한 번에 보러 가기
      if (townN) html += '<button type="button" class="proj-btn mk-see" data-town-see="">🗺 광장 보러 가기 (' + M.placedTownDecos(state).length + '/' + M.TOWN_DECOS.length + ')</button>';
      if (!m.stock.town.length) html += '<p class="sheet-hint">' + (townLeft ? '오늘 물건은 다 팔렸어요. 다음 장날에 와요' : '마을 장식을 모두 놓았어요! 완판 🎉') + '</p>';
      m.stock.town.forEach(function (id) {
        const d = M.findTownDeco(id), c = M.townDecoCost(state, id);
        html += '<div class="mk-row"><canvas width="16" height="16" data-icon="town_' + id + '"></canvas>' +
          '<div class="mk-info"><b>' + escapeHtml(d.name) + '</b><span>마을 장식</span></div>' +
          '<button type="button" class="proj-btn" data-mk="town" data-id="' + id + '"' + (state.money >= c ? '' : ' disabled') + '><canvas width="16" height="16" data-icon="coin"></canvas>' + fmt(c) + '</button></div>';
      });
      html += '<p class="sheet-hint">팔리지 않은 물건은 다음 장날에 바뀌어요 · 장은 켜 둔 동안만 서요</p>';
    } else {
      // 펫 꾸미기 씌우기는 동물원 창 [꾸미기]에서 (여기서는 바로 가는 버튼만)
      html += '<button type="button" class="proj-btn mk-see" data-zoo-deco="">🐾 펫 꾸미기는 동물원에서 (' + petN + '/' + M.PET_DECOS.length + ')</button>';
      // 마을 장식: 누르면 광장에 놓기 / 치우기. 12개를 다 놓으면 광장 아치와 꼬마전구가 켜짐
      const placedN = M.placedTownDecos(state).length;
      html += '<div class="sheet-section">마을 광장 ' + placedN + '/' + M.TOWN_DECOS.length + ' <small>누르면 놓기 · 치우기 · 다 놓으면 광장 완성!</small></div>';
      html += '<button type="button" class="proj-btn mk-see" data-town-see="">🗺 광장 보러 가기</button><div class="deco-grid">';
      M.TOWN_DECOS.forEach(function (d) {
        const own = !!state.townDeco[d.id], on = own && M.isPlaced(state, d.id);
        html += '<button type="button" class="deco-chip' + (own ? '' : ' unknown') + (on ? ' on' : '') + '"' + (own ? ' data-town-toggle="' + d.id + '"' : ' disabled') + '>' +
          (own ? '<canvas width="16" height="16" data-icon="town_' + d.id + '"></canvas>' : '<i>?</i>') +
          '<span>' + (own ? escapeHtml(d.name) : '???') + '</span>' + (own ? '<small>' + (on ? '놓음' : '치움') + '</small>' : '') + '</button>';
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
    let html = '<p class="sheet-hint">✓ = 가지고 있음 · 노란 칸 = 가진 것</p>';
    html += '<div class="sheet-section">펫 꾸미기 12 (💎)</div><div class="deco-grid">';
    M.PET_DECOS.forEach(function (d) { html += row('deco_' + d.id, d.name, M.SLOT_NAMES[d.slot] + ' · 💎' + d.gems, !!state.petDeco.owned[d.id]); });
    html += '</div><div class="sheet-section">마을 장식 12 (돈 × 배율)</div><div class="deco-grid">';
    M.TOWN_DECOS.forEach(function (d) { html += row('town_' + d.id, d.name, '×' + d.mult, !!state.townDeco[d.id]); });
    html += '</div>';
    showModal({
      title: '꾸미기 목록 (개발용)',
      html: '<div class="dev-deco">' + html + '</div>',
      buttons: [
        { label: '모두 받기 (시험용)', cls: 'primary', onClick: onGiveAll },
        { label: '닫기' }
      ]
    });
    els.modal.querySelectorAll('canvas[data-icon]').forEach(function (cv) { LL.Office.drawIcon(cv, cv.getAttribute('data-icon')); });
  }

  // 뽑기 결과 창
  function showPetResult(state, res, onEquip) {
    const Z = LL.Zoo, p = res.pet, g = Z.GRADES[p.grade];
    const line = res.maxed ? '이미 +5라 💎 10개로 돌려받았어요' : (res.isNew ? '새 펫!' : '강화 성공! ' + p.name + ' ' + Z.starText(res.level));
    showModal({
      title: p.grade + '등급 · ' + p.name + (Z.stars(state.pets[p.id]) ? ' ' + Z.starText(state.pets[p.id]) : ''),
      html: '<div class="pet-result" style="border-color:' + g.color + '"><canvas width="16" height="16" id="petResultIcon"></canvas></div>' +
        '<p class="settle-line"><b>' + line + '</b><br>' + Z.effectText(p.id, state.pets[p.id]) + '</p>' +
        (res.newSets || []).map(function (set) {
          return '<p class="set-new">🎉 도감 세트 완성! <b>' + set.name + '</b> · ' + Z.setText(set) + '</p>';
        }).join(''),
      buttons: state.pet === p.id ? [{ label: '확인', cls: 'primary' }]
        : [{ label: '데려가기', cls: 'primary', onClick: onEquip }, { label: '확인' }]
    });
    LL.Office.drawIcon($('petResultIcon'), 'pet_' + p.id);
  }

  // ---------- 새 소식 창 (메뉴 → 새 소식) ----------
  function renderNews() {
    if (sheetKey === 'news') return;
    sheetKey = 'news';
    els.sheetTitle.textContent = '새 소식';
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
      title: '저장 코드',
      html: '<p class="event-text">코드를 보관해 두면<br>다른 기기에서 이어 할 수 있어요.</p>' +
        '<textarea class="save-code" id="saveCodeBox" readonly></textarea>',
      buttons: [
        { label: '복사하기', cls: 'primary', keepOpen: true, onClick: function () {
          const box = $('saveCodeBox');
          box.select();
          const done = function () { toast('저장 코드를 복사했어요', 'ok'); };
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, function () { document.execCommand('copy'); done(); });
          else { document.execCommand('copy'); done(); }
        } },
        { label: '닫기' }
      ]
    });
    $('saveCodeBox').value = code;
  }
  function showImport(onSubmit) {
    showModal({
      title: '저장 코드 불러오기',
      html: '<p class="event-text">저장 코드를 붙여 넣으세요.<br><b>지금 진행은 백업해 둬요.</b></p>' +
        '<textarea class="save-code" id="importBox" placeholder="LL1. 로 시작하는 코드"></textarea>',
      buttons: [
        { label: '불러오기', cls: 'primary', keepOpen: true, onClick: function () { onSubmit($('importBox').value); } },
        { label: '취소' }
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
      html: '<p class="event-text"><b>' + lv.name + '</b> · 기다리는 환자 ' + waiting + '/' + Hs.CFG.QUEUE_MAX + '명' +
        (waiting >= Hs.CFG.QUEUE_MAX ? '<br>줄이 꽉 차서 새 환자가 오지 않아요' : '') +
        (ok ? '' : '<br><span class="need-red">' + Hs.needText(state, c) + '</span>') + '</p>',
      buttons: [
        { label: '치료하기', sub: effectHtml('신뢰도 +' + lv.trust + ' · 돈 +' + fmt(Hs.moneyFor(state, c))), cls: 'primary event-choice', disabled: !ok, onClick: onTreat },
        { label: '다른 병원으로 보내기', sub: effectHtml('신뢰도 +' + Hs.CFG.TRANSFER_TRUST + ' · 돈 +' + fmt(Hs.transferMoney(state))), cls: 'event-choice', onClick: onTransfer },
        { label: '나중에', cls: 'event-later' }
      ]
    });
  }
  function showHospitalRankUp(state, idx) {
    const Hc = LL.Economy.CONFIG.HOSPITAL;
    const perks = ['병원 수익 +' + Math.round(idx * Hc.RANK_BONUS * 100) + '%'];
    Object.keys(Hc.WARD_RANKS).forEach(function (w) { if (Hc.WARD_RANKS[w] === idx) perks.push(w + '병동 열기 가능'); });
    showModal({
      title: '병원 등급 상승!',
      html: '<div class="reward">' + Hc.RANKS[idx].name + '</div><p>' + perks.join('<br>') + '</p>',
      buttons: [{ label: '좋아요', cls: 'primary' }]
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
    const label = '🚑 응급 환자' + (n > 1 ? ' ' + n : '');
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
    btns.push({ label: '나중에 정하기 · ' + state.event.left + '주 남음', cls: 'event-later' });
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
    const TABS = [['audio', '오디오'], ['game', '게임'], ['save', '저장']];
    let html = '<div class="sheet-tabs settings-tabs" role="tablist">' + TABS.map(function (t) {
      return '<button type="button" role="tab" class="sheet-tab' + (settingsTab === t[0] ? ' active' : '') + '" data-stab="' + t[0] +
        '" aria-selected="' + (settingsTab === t[0]) + '">' + t[1] + '</button>';
    }).join('') + '</div><div class="setting-list compact">';
    if (settingsTab === 'audio') {
      html += toggleRow('setSound', '효과음 전체', st.sound) +
        '<label class="setting-row" for="setVolume"><span>볼륨</span>' +
          '<input type="range" id="setVolume" min="0" max="100" step="5" value="' + Math.round(st.volume * 100) + '">' +
          '<b id="setVolumeText">' + Math.round(st.volume * 100) + '%</b></label>' +
        toggleRow('setIncomeSound', '수익 소리', st.incomeSound) +
        toggleRow('setAlertOnly', '이벤트·응급 소리만', st.alertOnly);
    } else if (settingsTab === 'game') {
      html += toggleRow('setSettlement', '결산 팝업', st.settlementPopup) +
        '<button type="button" class="menu-btn setting-act danger" data-act="newGame">새로 하기</button>' +
        '<p class="setting-note">Little Loop ' + escapeHtml(info.version) + '</p>';
    } else {
      html += '<div class="setting-row"><span>마지막 저장</span><b id="lastSavedText">' + agoText(info.lastSaved) + '</b></div>' +
        '<button type="button" class="menu-btn setting-act" data-act="saveNow">지금 저장</button>' +
        '<button type="button" class="menu-btn setting-act" data-act="export">저장 코드 복사</button>' +
        '<button type="button" class="menu-btn setting-act" data-act="import">저장 코드 불러오기</button>' +
        '<p class="setting-note">자동 저장돼요.<br>기기를 옮길 땐 저장 코드를 쓰세요.</p>';
    }
    html += '</div>';
    showModal({ title: '설정', html: html, buttons: [{ label: '닫기', cls: 'primary' }] });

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
    function bindToggle(id, key) {
      const b = $(id);
      if (!b) return;
      b.addEventListener('click', function () {
        st[key] = !st[key];
        b.textContent = st[key] ? '켜짐' : '꺼짐';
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
    if (!t) return '아직 없음';
    const sec = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (sec < 5) return '방금';
    if (sec < 60) return sec + '초 전';
    if (sec < 3600) return Math.floor(sec / 60) + '분 전';
    return Math.floor(sec / 3600) + '시간 전';
  }
  function toggleRow(id, label, on) {
    return '<div class="setting-row"><span>' + label + '</span>' +
      '<button type="button" class="toggle' + (on ? ' on' : '') + '" id="' + id + '" aria-pressed="' + on + '">' +
      (on ? '켜짐' : '꺼짐') + '</button></div>';
  }

  LL.UI = {
    fmt: fmt,
    setCompactNumbers: setCompactNumbers,
    showSettings: showSettings,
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
