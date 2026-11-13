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
    reward: function () { seq([784, 988, 1175, 1568], 0.06, 'square', 0.07); }
  };

  function play(name) {
    if (!enabled || volume <= 0 || !SOUNDS[name]) return;
    try {
      if (!ensure()) return;
      SOUNDS[name]();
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

  LL.Sound = { play: play, setEnabled: setEnabled, setVolume: setVolume };
})(window.LL);
