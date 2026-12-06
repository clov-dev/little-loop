/* =========================================================
   tutorial.js — 처음 하는 사람을 위한 안내 + 한 번만 뜨는 도움말
   말풍선과 화살표로 눌러야 할 곳을 가리킵니다.
   - 안내(STEPS): 처음 시작하면 순서대로. 진행 단계는 state.tutorialStep에 저장
   - 도움말(TIPS): 안내가 끝난 뒤, 새 기능을 처음 만났을 때 한 번만 뜸. 본 것은 state.tips에 저장
     → 새 기능을 추가할 때는 TIPS에 한 줄만 더하면 예전 사람에게도 알려 줄 수 있어요
   메뉴 → "튜토리얼"을 누르면 안내를 처음부터 다시 볼 수 있어요 (다시 보기 모드).
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  // 안내 단계
  //   target: 가리킬 요소, below: 요소 아래쪽에 말풍선을 띄울지
  //   next: true면 "다음 ▸" 버튼이 보임 (읽기만 하면 되는 단계)
  //   done(state, ev): 이 단계가 끝났는지 (ev.paid: 이번 단계 중 수익이 들어왔는지, ev.ms: 말풍선이 보인 시간)
  const STEPS = [
    {
      target: '#btn-hire',
      text: LL.t('노란 버튼을 눌러 두 번째 직원을 고용해 보세요!'),
      done: function (s) { return s.employees >= 2; }
    },
    {
      target: '.income-panel', below: true,
      text: LL.t('막대가 다 차면 돈이 들어와요 (8초 = 1주).'),
      done: function (s, ev) { return ev.paid; }
    },
    {
      target: '#btn-upgrades',
      text: LL.t('여기서 책상을 업그레이드해 보세요!'),
      done: function (s) { return s.deskLevel >= 1; }
    },
    {
      target: '#goalText', next: true,
      text: LL.t('뭘 살지 모르겠으면 이 줄을 보세요.'),
      done: function (s, ev) { return ev.ms > 9000; }
    },
    {
      target: '#btn-projects',
      text: LL.t('의뢰를 수락해 보세요! 끝내면 돈과 평판을 받아요.'),
      done: function (s) { return s.projects.active.length > 0 || s.completedProjects > 0; }
    },
    {
      target: '#btn-company', next: true,
      text: LL.t('평판이 쌓이면 회사 등급이 올라요. 등급이 오르면 수익이 늘고 새 층이 열려요.'),
      done: function (s, ev) { return ev.ms > 12000; }
    },
    {
      target: '#stageInfo', below: true, next: true,
      text: LL.t('컨디션이 낮으면 프로젝트가 느려져요. 눌러서 확인해 보세요!'),
      done: function (s, ev) { return ev.ms > 10000; }
    },
    {
      target: '#officeCanvas', below: false, next: true,
      text: LL.t('머리 위 노란 점은 직원 레벨이에요. 게임을 켜 둔 동안 오르고, 오를수록 수익이 늘어요.'),
      done: function (s, ev) { return ev.ms > 12000; }
    },
    {
      target: '#menuBtn', below: true, next: true,
      text: LL.t('안내 끝! 다시 보려면 오른쪽 위 메뉴에서 튜토리얼을 눌러요.'),
      done: function (s, ev) { return ev.ms > 10000; }
    }
  ];
  const DONE = STEPS.length; // 이 값이면 안내 끝
  // 안내 내용이 바뀐 판. 저장 데이터의 판이 이보다 낮으면 migrate()로 단계 번호를 맞춤
  const VERSION = 3;

  // 한 번만 뜨는 도움말 (안내가 끝난 사람에게, 조건이 처음 맞았을 때)
  //   when(s): 보여 줄 때가 됐는지, done(s): 알아서 끝났는지 (없으면 "확인"을 눌러야 끝)
  const TIPS = [
    {
      id: 'event', target: '#eventBtn', below: true,
      text: LL.t('이벤트 카드 도착! 눌러서 하나를 골라요.'),
      when: function (s) { return !!s.event; },
      done: function (s) { return !s.event; }
    },
    // 새 구역: 열 수 있게 됐는데 아직 안 지었으면 한 번 알려 줌 (오랜만에 돌아온 사람 포함)
    {
      id: 'newCafe', target: '#zoneTabs', below: true,
      text: LL.t('☕ 카페거리를 열 수 있어요! 구역 탭에서 노란 N이 붙은 카페를 눌러요.'),
      when: function (s) { return LL.Cafe.unlocked(s) && !s.cafe; },
      done: function (s) { return !!s.cafe; }
    },
    {
      id: 'newApt', target: '#zoneTabs', below: true,
      text: LL.t('🏠 아파트를 지을 수 있어요! 세대를 채우면 4주마다 월세가 들어와요.'),
      when: function (s) { return LL.Apartment.unlocked(s) && !s.apt; },
      done: function (s) { return !!s.apt; }
    },
    {
      id: 'newStation', target: '#zoneTabs', below: true,
      text: LL.t('🚆 센트럴 역을 지을 수 있어요! 기차가 오면 잠깐 수익이 2배예요.'),
      when: function (s) { return LL.Station.unlocked(s) && !s.station; },
      done: function (s) { return !!s.station; }
    },
    {
      id: 'newMarket', target: '#zoneTabs', below: true,
      text: LL.t('🏮 전통시장을 지을 수 있어요! 장날마다 💎와 꾸미기를 팔아요.'),
      when: function (s) { return LL.Market.unlocked(s) && !s.market; },
      done: function (s) { return !!s.market; }
    },
    {
      id: 'newHall', target: '#zoneTabs', below: true,
      text: LL.t('🏛 시청을 지을 수 있어요! 임기마다 정책을 고르고, 주민 민원을 해결해 만족도를 올려요.'),
      when: function (s) { return LL.CityHall.unlocked(s) && !s.hall; },
      done: function (s) { return !!s.hall; }
    },
    {
      id: 'newTower', target: '#zoneTabs', below: true,
      text: LL.t('🏗 본사 타워를 착공할 수 있어요! 한 단계씩 지어 올리고, 완공하면 엔딩이에요.'),
      when: function (s) { return LL.Tower.unlocked(s) && !s.tower; },
      done: function (s) { return !!s.tower; }
    },
    {
      id: 'rankLock', target: '#btn-projects',
      text: LL.t('층을 늘리려면 회사 등급이 필요해요. 프로젝트를 끝내 평판을 모으세요!'),
      when: function (s) { const m = LL.Economy.getMainItem(s); return m.id === 'expand' && m.status === 'locked'; }
    },
    {
      id: 'hospOpen', target: '#btn-hire',
      text: LL.t('오피스를 다 채웠어요! 다음 구역은 병원이에요. (대기업 + 150만)'),
      when: function (s) { return LL.Economy.getMainItem(s).id === 'hospOpen'; }
    },
    {
      id: 'zoo', target: '#btn-zoo',
      text: LL.t('동물원이 열렸어요! 💎로 펫을 뽑아요. 첫 뽑기는 무료예요.'),
      when: function (s) { return LL.Zoo.unlocked(s); }
    },
    {
      id: 'hospital', target: '#zoneTabs',
      text: LL.t('병원 개업! 구역 탭으로 오피스와 병원을 오가요. 병동마다 의사 1명과 간호사 5명이 일해요.'),
      when: function (s) { return !!s.hospital; }
    },
    {
      id: 'town', target: '#mapBtn', alt: '#zoneTabs [data-zone="town"]', below: true,
      text: LL.t('🗺 마을 지도가 열렸어요! 건물을 누르면 그 구역으로 들어가요.'),
      when: function (s) { return s.floors >= 2; }
    },
    {
      id: 'emergency', target: '#emergBtn', below: true,
      text: LL.t('응급 환자가 왔어요! 치료하면 신뢰도가 오르고, 신뢰도가 쌓이면 새 병동이 열려요. 3명까지 기다려 줘요.'),
      when: function (s) { return !!(s.hospital && s.hospital.queue && s.hospital.queue.length); },
      done: function (s) { return !(s.hospital && s.hospital.queue && s.hospital.queue.length); }
    },
    {
      id: 'wardLock', target: '#btn-hire',
      text: LL.t('다음 병동은 병원 등급이 필요해요. 응급 환자 치료와 간호사의 외래 진료로 신뢰도를 모으세요!'),
      when: function (s) { const m = LL.Economy.getMainItem(s); return m.id === 'ward' && m.status === 'locked'; }
    },
    {
      id: 'auto', target: '#btn-projects',
      text: LL.t('이제 프로젝트 창에서 "자동 수락"을 켤 수 있어요. 두 번째 칸은 직접 골라요.'),
      when: function (s) { return LL.Company.autoUnlocked(s) && !s.projects.auto; },
      done: function (s) { return s.projects.auto; }
    },
    {
      id: 'outsource', target: '#btn-projects',
      text: LL.t('돈이 남으면 프로젝트 창의 "외주"로 프로젝트를 앞당길 수 있어요!'),
      when: function (s) {
        return s.projects.active.some(function (p) { return LL.Company.outsourceCost(s, p) * 3 <= s.money; });
      }
    }
  ];

  let els = null;
  let shownMs = 0;      // 이번 단계 말풍선이 실제로 화면에 보인 시간
  let lastFrame = 0;
  let shownStep = -1;
  let paidThisStep = false;
  let lastTarget = null;
  let replayStep = -1;  // 다시 보기 중인 단계 (-1이면 다시 보기 아님)
  let curState = null;
  let curTip = null;    // 지금 보여 주는 도움말
  let lastTip = null;   // 화면에 보였던 마지막 도움말
  let needSave = false; // 버튼으로 넘겼을 때 다음 프레임에 저장

  function init(onSkip) {
    els = {
      app: document.getElementById('app'),
      box: document.getElementById('tutor'),
      text: document.getElementById('tutorText'),
      arrow: document.getElementById('tutorArrow'),
      next: document.getElementById('tutorNext'),
      skip: document.getElementById('tutorSkip')
    };
    els.skip.addEventListener('click', function () {
      if (replayStep >= 0) { replayStep = -1; return; } // 다시 보기는 그냥 닫기
      onSkip();
    });
    els.next.addEventListener('click', function () {
      if (replayStep >= 0) { replayStep++; if (replayStep >= DONE) replayStep = -1; }
      else if (curState && curState.tutorialStep < DONE) { curState.tutorialStep++; needSave = true; }
      else if (curState && curTip) { curState.tips[curTip.id] = true; curTip = null; needSave = true; }
      if (LL.Sound) LL.Sound.play('click');
    });
  }

  // 예전 판의 단계 번호를 지금 판에 맞춤 (save.js가 불러올 때 사용)
  //   판 1 → 2: 직원 레벨·마무리 단계(6번부터)가 새로 생김 → 끝낸 사람은 6번부터
  //   판 2 → 3: 5번 자리에 회사 등급 단계가 끼어듦 → 5번 이후는 한 칸씩 밀림
  //            (예전에 끝낸 사람은 이 단계 대신 "rankLock" 도움말로 알게 됨)
  function migrate(step, version) {
    if (version < 2 && step >= 6) step = 6;
    if (version < 3 && step >= 5) step = step + 1;
    return Math.min(step, DONE);
  }

  // 메뉴에서 "튜토리얼"
  function startReplay() { replayStep = 0; shownStep = -1; }
  function isReplaying() { return replayStep >= 0; }

  // 수익이 들어올 때 game.js가 알려 줌
  function notifyPaid() { paidThisStep = true; }

  // 매 프레임 호출: 단계 완료 확인 + 말풍선 위치 갱신
  //   visible: 시작 화면·팝업이 없고 게임이 진행 중일 때만 true
  //   반환: 저장해야 하면 true
  function update(state, visible) {
    curState = state;
    let advanced = needSave;
    needSave = false;
    const step = state.tutorialStep;
    curTip = null;
    if (replayStep < 0 && step < DONE) {
      const now = Date.now();
      if (shownStep !== step) { shownStep = step; shownMs = 0; paidThisStep = false; }
      // 팝업·창이 떠 있는 동안은 시간을 세지 않음 (보지도 못하고 지나가지 않게)
      else if (visible && lastFrame) shownMs += Math.min(1000, now - lastFrame);
      lastFrame = now;
      if (visible && STEPS[step].done(state, { paid: paidThisStep, ms: shownMs })) {
        state.tutorialStep = step + 1;
        advanced = true;
      }
    } else if (replayStep < 0) {
      // 방금까지 보이던 도움말이 알아서 끝났으면 본 것으로 기록 (예: 이벤트 카드를 열어서 골랐을 때)
      if (lastTip && !state.tips[lastTip.id] && lastTip.done && lastTip.done(state)) {
        state.tips[lastTip.id] = true;
        advanced = true;
      }
      // 안내가 끝났으면 아직 안 본 도움말 중 조건이 맞는 첫 번째
      for (let i = 0; i < TIPS.length; i++) {
        const t = TIPS[i];
        if (!state.tips[t.id] && t.when(state)) { curTip = t; break; }
      }
      if (visible && curTip) lastTip = curTip;
    }
    draw(state, visible);
    return advanced;
  }

  function draw(state, visible) {
    const replay = replayStep >= 0;
    const step = replay ? replayStep : state.tutorialStep;
    // 지금 보여 줄 것: 다시 보기 단계 / 안내 단계 / 도움말
    const def = (replay || step < DONE) ? STEPS[step] : curTip;
    const show = visible && !!def;
    let target = show ? document.querySelector(def.target) : null;
    // 가리킬 곳이 숨겨져 있으면 대신 가리킬 곳(alt)을 씀 (예: 마을 버튼이 없으면 구역 탭의 마을)
    if (show && def.alt && !(target && target.offsetParent !== null)) target = document.querySelector(def.alt);
    const targetVisible = !!target && target.offsetParent !== null;
    els.box.hidden = !(show && targetVisible);
    // 가리키는 요소 테두리 깜빡임
    const mark = show && targetVisible ? target : null;
    if (lastTarget && lastTarget !== mark) lastTarget.classList.remove('tutor-target');
    if (mark) mark.classList.add('tutor-target');
    lastTarget = mark;
    if (!mark) return;

    const isTip = def === curTip;
    const label = isTip ? '💡 ' + def.text : (step + 1) + '/' + DONE + ' · ' + def.text;
    if (els.text.textContent !== label) els.text.textContent = label;
    // 다시 보기 중에는 모든 단계에 "다음" 버튼 (직접 해 보지 않아도 넘어가게)
    const nextLabel = isTip ? LL.t('확인') : (step === DONE - 1 ? LL.t('닫기') : LL.t('다음 ▸'));
    els.next.hidden = !(replay || def.next || isTip);
    if (els.next.textContent !== nextLabel) els.next.textContent = nextLabel;
    els.skip.hidden = isTip;
    const skipText = replay ? LL.t('그만 보기') : LL.t('안내 건너뛰기');
    if (els.skip.textContent !== skipText) els.skip.textContent = skipText;

    const app = els.app.getBoundingClientRect();
    const rc = target.getBoundingClientRect();
    const boxW = els.box.offsetWidth, boxH = els.box.offsetHeight;
    // 가운데 정렬, 화면 밖으로 나가지 않게
    let left = rc.left - app.left + rc.width / 2 - boxW / 2;
    left = Math.max(8, Math.min(app.width - boxW - 8, left));
    // 사무실 그림처럼 큰 요소는 아래쪽 안에 말풍선을 띄움
    const big = target.id === 'officeCanvas';
    let top;
    if (isTip) {
      // 한 번만 뜨는 도움말: 그림 맨 아래 가운데 (아래 버튼과 이름표를 가리지 않게). 가리키는 곳은 노란 점선으로만 표시
      const area = document.getElementById('officeArea').getBoundingClientRect();
      left = (app.width - boxW) / 2;
      top = area.bottom - app.top - boxH - 6;
    } else if (big) top = rc.top - app.top + rc.height * 0.45;
    else top = def.below ? rc.bottom - app.top + 4 : rc.top - app.top - boxH - 4;
    els.box.style.left = left + 'px';
    els.box.style.top = top + 'px';
    els.box.classList.toggle('below', !isTip && (!!def.below || big));
    els.box.classList.toggle('tip', isTip);
    els.arrow.style.visibility = big || isTip ? 'hidden' : '';
    // 화살표가 요소 가운데를 가리키도록
    els.arrow.style.left = (rc.left - app.left + rc.width / 2 - left) + 'px';
  }

  LL.Tutorial = {
    DONE: DONE, VERSION: VERSION, TIP_IDS: TIPS.map(function (t) { return t.id; }),
    init: init, update: update, notifyPaid: notifyPaid,
    migrate: migrate, startReplay: startReplay, isReplaying: isReplaying
  };
})(window.LL);
