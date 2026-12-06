/* =========================================================
   i18n.js — 언어 (한국어 / English)
   - 맨 먼저 불러옵니다. 다른 파일은 화면 글을 LL.t('한국어 문장 {0}', [값])로 씁니다.
   - 한국어면 그 문장 그대로, 영어면 lang-en.js의 LL.EN에서 같은 한국어 문장을 찾아 바꿉니다.
     (영어가 없으면 한국어 그대로 → 개발 중에 빠진 번역은 콘솔에 한 번씩 알림)
   - {0}, {1} 자리에 값이 들어감. 영어에서는 순서를 바꿔 써도 됨
   - 언어는 설정(littleLoop.settings)의 lang에 저장. 바꾸면 새로고침해서 모든 글을 다시 만듦
     처음이면 브라우저 언어가 한국어일 때 한국어, 아니면 영어
   - index.html의 고정 글(버튼 이름 등)은 불러온 직후 translateDom()이 바꿈
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  const SETTINGS_KEY = 'littleLoop.settings';
  function savedLang() {
    try {
      const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
      if (raw && (raw.lang === 'ko' || raw.lang === 'en')) return raw.lang;
    } catch (e) { /* 기본값 */ }
    const nav = (navigator.language || 'ko').toLowerCase();
    return nav.indexOf('ko') === 0 ? 'ko' : 'en';
  }
  LL.lang = savedLang();
  LL.EN = LL.EN || {};
  const missing = {};

  // 화면 글 하나: 한국어 문장(키) → 지금 언어 문장, {0}{1}…에 값을 채움
  LL.t = function (ko, args) {
    let s = ko;
    if (LL.lang === 'en') {
      const en = LL.EN[ko];
      if (typeof en === 'string') s = en;
      else if (!missing[ko]) { missing[ko] = true; if (window.console) console.warn('[i18n] 영어 없음:', ko); }
    }
    if (args) s = s.replace(/\{(\d+)\}/g, function (m, i) { const v = args[Number(i)]; return v === undefined || v === null ? '' : String(v); });
    return s;
  };
  LL.isEn = function () { return LL.lang === 'en'; };

  // index.html의 고정 글: 글자 노드와 aria-label을 바꿈
  LL.translateDom = function (root) {
    if (LL.lang !== 'en') return;
    document.documentElement.lang = 'en';
    const KO = /[가-힣]/;
    const walker = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (n) {
      const raw = n.nodeValue, key = raw.trim();
      if (!key || !KO.test(key)) return;
      n.nodeValue = raw.replace(key, LL.t(key));
    });
    (root || document.body).querySelectorAll('[aria-label]').forEach(function (el) {
      const v = el.getAttribute('aria-label');
      if (KO.test(v)) el.setAttribute('aria-label', LL.t(v));
    });
  };
  // 빠진 번역 목록 (개발용: 콘솔에서 LL.missingKeys())
  LL.missingKeys = function () { return Object.keys(missing); };
})(window.LL);
