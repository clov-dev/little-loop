/* =========================================================
   tablock.js — 한 번에 한 탭에서만 게임이 돌아가게 하기
   같은 게임을 탭 두 개로 열면 수익이 두 번 계산되고
   서로의 저장을 덮어쓰는 문제가 생깁니다.
   그래서 localStorage에 "지금 게임을 돌리는 탭"을 적어 둡니다(잠금).
   - 게임 중인 탭은 1초마다 잠금 시간을 새로 고칩니다(heartbeat).
   - 6초 넘게 갱신되지 않은 잠금은 닫힌 탭의 것으로 보고 무시합니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  const KEY = 'littleLoop.lock';
  const STALE_MS = 6000;

  // 탭마다 다른 id. sessionStorage는 같은 탭에서 새로고침해도 유지됩니다.
  let tabId = Math.random().toString(36).slice(2);
  try {
    const saved = sessionStorage.getItem('littleLoop.tabId');
    if (saved) tabId = saved;
    else sessionStorage.setItem('littleLoop.tabId', tabId);
  } catch (e) { /* 저장소가 막혀 있으면 새 id 사용 */ }

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }
  function isFresh(lock) { return lock && lock.id && Date.now() - lock.ts < STALE_MS; }

  // 다른 탭이 지금 게임을 돌리고 있는지
  function otherTabActive() {
    const lock = read();
    return !!(isFresh(lock) && lock.id !== tabId);
  }

  // 이 탭이 게임을 맡음
  function claim() {
    try { localStorage.setItem(KEY, JSON.stringify({ id: tabId, ts: Date.now() })); } catch (e) { /* 무시 */ }
  }

  // 1초마다 호출: 아직 이 탭이 주인이면 시간을 갱신하고 true
  // 다른 탭이 가져갔으면 false
  function heartbeat() {
    const lock = read();
    if (isFresh(lock) && lock.id !== tabId) return false;
    claim();
    return true;
  }

  // 탭을 닫을 때 잠금을 풀어 다른 탭이 바로 시작할 수 있게 함
  function release() {
    const lock = read();
    if (lock && lock.id === tabId) {
      try { localStorage.removeItem(KEY); } catch (e) { /* 무시 */ }
    }
  }

  // 다른 탭이 잠금을 가져가는 순간 알려 줌 (storage 이벤트는 다른 탭에서만 발생)
  function onTakenOver(callback) {
    window.addEventListener('storage', function (e) {
      if (e.key !== KEY) return;
      const lock = read();
      if (lock && lock.id !== tabId) callback();
    });
  }

  LL.TabLock = {
    otherTabActive: otherTabActive,
    claim: claim,
    heartbeat: heartbeat,
    release: release,
    onTakenOver: onTakenOver
  };
})(window.LL);
