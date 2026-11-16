/* =========================================================
   sound.js — 효과음
   소리 파일 없이 Web Audio로 직접 8비트 느낌의 소리를 만듭니다.
   브라우저 정책상 사용자가 한 번 클릭한 뒤부터 소리가 납니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  let ac = null;        // AudioContext (첫 재생 때 만듦)
  let master = null;    // 전체 볼륨 조절용
  let enabled = true;
  let volume = 0.6;     // 0 ~ 1

  // 오디오 준비 (지원하지 않는 브라우저면 null)
  function ensure() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = volume;
      master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  // 음 하나 재생
  //   freq: 높이(Hz), start: 몇 초 뒤, dur: 길이(초), type: 파형, vol: 크기, slideTo: 끝 음높이
  function tone(freq, start, dur, type, vol, slideTo) {
    const t0 = ac.currentTime + start;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.linearRampToValueAtTime(slideTo, t0 + dur);
    // 짧게 커졌다가 부드럽게 작아지는 모양 (딱딱 끊기는 잡음 방지)
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol || 0.15, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // 여러 음을 차례로 (arpeggio)
  function seq(freqs, step, type, vol) {
    freqs.forEach(function (f, i) { tone(f, i * step, step * 1.6, type, vol); });
  }

  // 효과음 목록 (GDD 8장: 클릭, 돈 획득, 고용, 업그레이드, 해금, 돈 부족)
  const SOUNDS = {
    click: function () { tone(740, 0, 0.05, 'square', 0.08); },
    coin: function () { tone(988, 0, 0.06, 'square', 0.07); tone(1319, 0.06, 0.12, 'square', 0.07); },
    hire: function () { seq([523, 659, 784], 0.07, 'triangle', 0.18); },
    upgrade: function () { tone(440, 0, 0.16, 'square', 0.08, 880); tone(1047, 0.15, 0.14, 'triangle', 0.14); },
    unlock: function () { seq([523, 659, 784, 1047], 0.08, 'triangle', 0.18); },
    expand: function () { seq([392, 523, 659, 784, 1047], 0.09, 'square', 0.08); tone(1047, 0.45, 0.4, 'triangle', 0.15); },
    error: function () { tone(220, 0, 0.09, 'square', 0.09); tone(165, 0.1, 0.14, 'square', 0.09); },
    reward: function () { seq([784, 988, 1175, 1568], 0.06, 'square', 0.07); },
    // 이벤트 카드 도착: "딩-동, 딩-동" 초인종 (다른 소리와 겹치지 않게 부드러운 사인파)
    event: function () {
      tone(1319, 0, 0.35, 'sine', 0.22); tone(988, 0.22, 0.5, 'sine', 0.22);
      tone(1319, 0.7, 0.35, 'sine', 0.18); tone(988, 0.92, 0.6, 'sine', 0.18);
    },
    // 폭죽: "휘이—" 올라가는 소리 뒤에 "펑" (낮은 음 + 반짝이는 높은 음)
    firework: function () {
      tone(500, 0, 0.45, 'triangle', 0.07, 1400);
      tone(110, 0.45, 0.35, 'square', 0.12, 50);
      tone(1760, 0.5, 0.12, 'square', 0.05); tone(2093, 0.6, 0.12, 'square', 0.04); tone(1568, 0.7, 0.16, 'square', 0.04);
    },
    // 기차 경적: "빠-앙" 두 음을 함께
    horn: function () { tone(311, 0, 0.7, 'sawtooth', 0.06); tone(392, 0, 0.7, 'sawtooth', 0.05); },
    // 엔딩: 타워 창이 한 층씩 켜짐 (k = 층, 올라갈수록 높은 음)
    lightUp: function (k) { tone([392, 440, 494, 523, 587, 659, 740, 784, 880, 988][Math.max(0, Math.min(9, k || 0))], 0, 0.14, 'triangle', 0.13); },
    // 엔딩 팡파르
    fanfare: function () {
      seq([523, 659, 784], 0.12, 'square', 0.08);
      tone(1047, 0.4, 0.5, 'square', 0.08); tone(784, 0.4, 0.5, 'triangle', 0.12);
      tone(880, 0.95, 0.14, 'square', 0.07); tone(988, 1.1, 0.14, 'square', 0.07); tone(1047, 1.25, 0.9, 'triangle', 0.16);
    },
    // 응급 환자 도착: 짧은 사이렌 (위아래로 두 번)
    siren: function () {
      tone(660, 0, 0.28, 'triangle', 0.16, 990); tone(990, 0.28, 0.28, 'triangle', 0.16, 660);
      tone(660, 0.56, 0.28, 'triangle', 0.16, 990); tone(990, 0.84, 0.3, 'triangle', 0.14, 660);
    }
  };

  // 소리 종류별 켜기/끄기 (설정 → 오디오)
  //   ui: 버튼·구매  income: 수익  crit: 대박  auto: 진행(프로젝트 완료·레벨 업 등)  alert: 이벤트·응급 알림
  const cats = { ui: true, income: true, crit: true, auto: true, alert: true };
  function setCategories(o) {
    Object.keys(cats).forEach(function (k) { if (typeof o[k] === 'boolean') cats[k] = o[k]; });
  }

  // name: 소리 이름, cat: 종류 (안 쓰면 'ui'), arg: 소리에 넘길 값 (lightUp의 층)
  function play(name, cat, arg) {
    if (!enabled || volume <= 0 || !SOUNDS[name]) return;
    if (cats[cat || 'ui'] === false) return;
    try {
      if (!ensure()) return;
      SOUNDS[name](arg);
    } catch (e) { /* 소리 실패는 게임에 영향 없음 */ }
  }

  function setEnabled(on) { enabled = !!on; }
  function setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (master) master.gain.value = volume;
  }

  // 화면을 처음 누를 때 멈춰 있던 오디오를 깨움 (자동 이어하기 후 소리가 안 나는 문제 방지)
  document.addEventListener('pointerdown', function () {
    if (ac && ac.state === 'suspended') ac.resume();
  });

  LL.Sound = { play: play, setEnabled: setEnabled, setVolume: setVolume, setCategories: setCategories };
})(window.LL);
