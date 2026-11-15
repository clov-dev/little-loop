/* =========================================================
   office.js — 픽셀 오피스 그리기
   외부 이미지 없이 180 x 192 픽셀 canvas에 사각형을 찍어
   오피스를 그립니다. CSS로 확대할 때 'pixelated'를 써서
   픽셀이 또렷하게 보입니다.
   게임 상태(직원 수, 업그레이드, 시설)에 따라 매 프레임 다시 그립니다.
   ========================================================= */
window.LL = window.LL || {};

(function (LL) {
  'use strict';

  const W = 180;
  const H = 192;

  // ---------- 팔레트: 모든 그림이 이 색만 사용 ----------
  const P = {
    ol: '#3b2a20',
    wall: '#f1e0bf', wallDark: '#e2c99c', ceiling: '#d8b989',
    floor: '#d9a066', floorLine: '#c2864f', floorDark: '#b97d47',
    woodLight: '#d6a167', wood: '#b67a45', woodDark: '#8a5a34', woodHi: '#e6bd88',
    woodUpTop: '#e3b57c', woodUp: '#9c6338',
    teal: '#4f8783', tealLight: '#6fa39b', tealDark: '#3a6563',
    olive: '#7e8b3d', oliveLight: '#9aa65a',
    leaf: '#6f9a45', leafLight: '#8db85a', leafDark: '#4a7232',
    yellow: '#f2c14e', yellowLight: '#fbe08a', yellowDark: '#d39a2c',
    cream: '#fbf1dc', paper: '#fffaf0', gray: '#b9b2a6', grayDark: '#8d8579',
    sky: '#a9d0e0', skyLight: '#cfe6ee', bld: '#8ea3c0', bldDark: '#7489a8', bldWin: '#c9d6e6',
    monitor: '#2d2b30', screen: '#4f8f8c', screenLight: '#86c8b9', screenUp: '#3f7f95',
    skin: '#f4cfa6', blush: '#eaa38a', red: '#c0573e', blue: '#5c84b1',
    rug: '#b3a873', rugDark: '#9c9160',
    tileA: '#efe3c8', tileB: '#cfdccb', carpet: '#8f9a5a', carpetDark: '#7d884b',
    box: '#c9a06a', boxDark: '#a77f4c', lockedFloor: '#7a6555', dark: '#2a1f19'
  };

  // 직원 6명의 생김새 (머리색, 머리 모양, 옷)
  const STAFF = [
    { hair: '#3a2a22', style: 'short', shirt: '#f4efe6', tie: '#3e5f8a' },
    { hair: '#8a5a3b', style: 'long', shirt: '#f4efe6', tie: '#4f8783' },
    { hair: '#2e2420', style: 'glasses', shirt: '#f4efe6', tie: '#3e5f8a' },
    { hair: '#9c6236', style: 'short', shirt: '#4a4448', tie: '#2d2b30', collar: '#f4efe6' },
    { hair: '#5b3a29', style: 'bun', shirt: '#7e8b3d', collar: '#e9e2cf' },
    { hair: '#b07a45', style: 'bob', shirt: '#4f8783', collar: '#e9e2cf' }
  ];

  // 책상 6자리 위치 (x = 책상 왼쪽, y = 책상 윗면)
  const DESK_SLOTS = [
    { x: 23, y: 63 }, { x: 111, y: 63 },
    { x: 23, y: 93 }, { x: 111, y: 93 },
    { x: 23, y: 123 }, { x: 111, y: 123 }
  ];

  let ctx = null;
  const particles = []; // 동전·반짝이 효과

  // ---------- 기본 그리기 도우미 ----------
  // 사각형 하나 찍기 (좌표는 정수로 맞춰 픽셀이 번지지 않게)
  function r(x, y, w, h, c) {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  // 외곽선이 있는 상자
  function box(x, y, w, h, fill, line) {
    r(x, y, w, h, line || P.ol);
    r(x + 1, y + 1, w - 2, h - 2, fill);
  }
  // 픽셀 원 (가로줄을 쌓아서 그림)
  function disc(cx, cy, rad, color) {
    for (let dy = -rad; dy < rad; dy++) {
      const yy = dy + 0.5;
      const half = Math.round(Math.sqrt(rad * rad - yy * yy));
      r(cx - half, cy + dy, half * 2, 1, color);
    }
  }

  // ---------- 벽과 창문 ----------
  // 층마다 벽 색을 조금씩 다르게 해서 어느 층인지 구분
  const WALL_TINTS = ['#f1e0bf', '#eee2c6', '#ebe3cd', '#e9e1d3', '#ece0d0'];

  function drawWall(now, floor) {
    r(0, 0, W, 48, WALL_TINTS[(floor || 0) % WALL_TINTS.length]);
    r(0, 0, W, 5, P.ceiling);
    r(0, 5, W, 1, P.wallDark);
    r(0, 39, W, 5, P.wallDark);       // 벽 아래 판넬
    r(0, 44, W, 3, P.woodDark);       // 걸레받이
    r(0, 47, W, 1, P.ol);
    // 천장 조명
    [30, 90, 150].forEach(function (x) {
      r(x - 7, 5, 14, 2, P.ol);
      r(x - 6, 5, 12, 1, P.yellowLight);
    });
    drawWindow(floor);
    drawBoard();
    drawClock(now);
    drawShelf();
    drawCooler();
    drawBigPlant(2, 47);
  }

  function drawWindow(floor) {
    const wx = 57, wy = 8, ww = 66, wh = 31;
    r(wx, wy, ww, wh, P.ol);
    r(wx + 1, wy + 1, ww - 2, wh - 2, P.woodDark);
    const ix = wx + 3, iy = wy + 3, iw = ww - 6, ih = wh - 6;
    r(ix, iy, iw, ih, P.sky);
    r(ix, iy, iw, 7, P.skyLight);
    // 높은 층일수록 바깥 건물이 아래로 내려가 하늘이 더 많이 보임
    const drop = Math.min((floor || 0) * 4, 16);
    ctx.save();
    ctx.beginPath();
    ctx.rect(ix, iy, iw, ih);
    ctx.clip();
    ctx.translate(0, drop);
    // 구름
    r(ix + 6, iy + 8, 9, 2, P.paper); r(ix + 8, iy + 7, 5, 1, P.paper);
    r(ix + 40, iy + 6, 10, 2, P.paper); r(ix + 42, iy + 5, 5, 1, P.paper);
    // 건물들 [x, 너비, 높이]
    const blds = [[0, 7, 12], [6, 6, 16], [13, 8, 10], [20, 7, 18], [28, 6, 13], [34, 9, 15], [42, 6, 19], [48, 8, 12], [55, 5, 16]];
    blds.forEach(function (b, k) {
      const bx = ix + b[0], bw = b[1], bh = b[2];
      r(bx, iy + ih - bh, bw, bh, k % 2 ? P.bld : P.bldDark);
      for (let yy = iy + ih - bh + 2; yy < iy + ih - 4; yy += 3) {
        for (let xx = bx + 1; xx < bx + bw - 1; xx += 2) r(xx, yy, 1, 1, P.bldWin);
      }
    });
    // 나무
    for (let x = 0; x < iw; x += 5) {
      const th = 3 + ((x * 7) % 4);
      r(ix + x, iy + ih - th, Math.min(6, iw - x), th, (x % 10) ? P.leaf : P.leafLight);
    }
    ctx.restore();
    // 창틀 기둥
    r(ix + 19, iy, 2, ih, P.woodDark);
    r(ix + 39, iy, 2, ih, P.woodDark);
    // 블라인드
    r(ix, iy, iw, 4, P.cream);
    r(ix, iy + 1, iw, 1, P.wallDark);
    r(ix, iy + 3, iw, 1, P.wallDark);
    r(ix, iy + 4, iw, 1, P.ol);
    // 창턱
    r(wx - 2, wy + wh - 1, ww + 4, 4, P.ol);
    r(wx - 1, wy + wh, ww + 2, 2, P.woodLight);
  }

  // 게시판
  function drawBoard() {
    box(24, 11, 23, 18, '#c99a63');
    r(26, 13, 8, 10, P.paper);
    r(27, 15, 6, 1, P.gray); r(27, 17, 5, 1, P.gray); r(27, 19, 6, 1, P.gray);
    r(36, 13, 8, 6, P.yellowLight);
    r(37, 21, 7, 5, P.paper);
    r(29, 13, 2, 1, P.red); r(39, 13, 1, 1, P.teal); r(40, 21, 1, 1, P.red);
  }

  // 실제 시간을 보여 주는 벽시계
  function drawClock(now) {
    const cx = 147, cy = 14;
    disc(cx, cy, 7, P.ol);
    disc(cx, cy, 6, P.cream);
    r(cx - 1, cy - 6, 2, 1, P.grayDark); r(cx - 1, cy + 5, 2, 1, P.grayDark);
    r(cx - 6, cy - 1, 1, 2, P.grayDark); r(cx + 5, cy - 1, 1, 2, P.grayDark);
    const d = new Date(now);
    const hourA = ((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2;
    const minA = d.getMinutes() / 60 * Math.PI * 2;
    hand(cx, cy, hourA, 3);
    hand(cx, cy, minA, 5);
    r(cx - 1, cy - 1, 2, 2, P.red);
  }
  function hand(cx, cy, a, len) {
    for (let i = 0; i <= len; i++) {
      r(cx - 1 + Math.round(Math.sin(a) * i), cy - 1 - Math.round(Math.cos(a) * i), 1, 1, P.ol);
    }
  }

  // 책장
  function drawShelf() {
    const x = 126, y = 22, w = 18, h = 26;
    box(x, y, w, h, P.wood);
    const colors = [P.teal, P.red, P.yellow, P.olive, P.blue, P.cream, P.tealDark];
    for (let row = 0; row < 3; row++) {
      const sy = y + 1 + row * 8;
      r(x + 1, sy + 7, w - 2, 1, P.woodDark);
      for (let bx = x + 2, k = row; bx < x + w - 3; bx += 3, k++) {
        const bh = 5 + ((k * 3) % 2);
        r(bx, sy + 7 - bh, 2, bh, colors[k % colors.length]);
      }
    }
    // 위에 놓인 화분과 늘어진 덩굴
    box(130, 17, 7, 6, P.paper);
    r(129, 13, 4, 4, P.leaf); r(133, 12, 4, 5, P.leafLight); r(136, 14, 3, 3, P.leaf);
    r(138, 17, 1, 4, P.leafDark); r(139, 20, 2, 2, P.leaf); r(140, 23, 1, 4, P.leafDark); r(140, 27, 2, 2, P.leaf);
  }

  // 정수기
  function drawCooler() {
    box(152, 23, 10, 9, '#8fc3e3');
    r(154, 25, 1, 4, '#cfe8f5');
    box(150, 31, 14, 17, P.paper);
    r(153, 35, 2, 2, P.blue); r(159, 35, 2, 2, P.red);
    r(152, 39, 10, 1, P.gray);
    r(152, 44, 10, 1, P.gray);
  }

  // 큰 잎 화분 (왼쪽 벽)
  function drawBigPlant(x, bottom) {
    box(x + 1, bottom - 10, 12, 11, P.paper);
    r(x + 2, bottom - 9, 10, 1, P.gray);
    r(x + 6, bottom - 26, 1, 16, P.leafDark);
    [[x + 3, bottom - 30], [x - 1, bottom - 24], [x + 8, bottom - 25], [x + 1, bottom - 18], [x + 8, bottom - 17]]
      .forEach(function (p) { leaf(p[0], p[1]); });
  }
  function leaf(x, y) {
    r(x, y + 1, 7, 4, P.ol);
    r(x + 1, y, 5, 6, P.ol);
    r(x + 1, y + 1, 5, 4, P.leaf);
    r(x + 2, y + 1, 2, 1, P.leafLight);
    r(x + 3, y + 3, 2, 1, P.leafDark);
  }
  function smallPlant(x, y) { // y = 화분 아래
    box(x, y - 5, 6, 5, P.paper);
    r(x - 1, y - 9, 3, 4, P.leaf); r(x + 2, y - 10, 3, 5, P.leafLight); r(x + 4, y - 8, 3, 3, P.leaf);
    r(x + 2, y - 6, 1, 1, P.leafDark);
  }

  // ---------- 바닥 ----------
  function drawFloor() {
    r(0, 48, W, H - 48, P.floor);
    for (let y = 48, row = 0; y < H; y += 8, row++) {
      r(0, y, W, 1, P.floorLine);
      const off = (row * 17) % 36;
      for (let x = off; x < W; x += 36) r(x, y + 1, 1, 7, P.floorLine);
      r((off + 14) % W, y + 4, 5, 1, P.floorDark);
    }
  }

  // 은은한 조명 (따뜻한 빛 웅덩이)
  function drawLighting() {
    ctx.globalAlpha = 0.07;
    [30, 90, 150].forEach(function (x) {
      disc(x, 80, 34, '#fff3c4');
      disc(x, 80, 22, '#fff3c4');
    });
    ctx.globalAlpha = 0.1;
    r(0, 0, 3, H, P.dark); r(W - 3, 0, 3, H, P.dark);
    ctx.globalAlpha = 1;
  }

  // ---------- 직원 / 책상 ----------
  function drawRug(slot) {
    r(slot.x - 3, slot.y - 14, 52, 33, P.rugDark);
    r(slot.x - 2, slot.y - 13, 50, 31, P.rug);
  }

  // 다음 직원이 앉을 빈자리 (점선 표시)
  function drawEmptySlot(slot, now) {
    ctx.globalAlpha = 0.45 + 0.2 * Math.sin(now / 350);
    const x = slot.x, y = slot.y - 12, w = 46, h = 28;
    for (let i = 0; i < w; i += 4) { r(x + i, y, 2, 1, P.cream); r(x + i, y + h - 1, 2, 1, P.cream); }
    for (let i = 0; i < h; i += 4) { r(x, y + i, 1, 2, P.cream); r(x + w - 1, y + i, 1, 2, P.cream); }
    const cx = x + w / 2, cy = y + h / 2;
    r(cx - 1, cy - 4, 2, 8, P.cream);
    r(cx - 4, cy - 1, 8, 2, P.cream);
    ctx.globalAlpha = 1;
  }

  // 직군별 의자 색: 개발 teal / 디자인 노랑 / 영업 빨강
  const ROLE_CHAIR = {
    dev: ['#4f8783', '#6fa39b'],
    design: ['#d39a2c', '#f2c14e'],
    sales: ['#b5533c', '#d9735a']
  };

  function drawEmployee(cx, top, v, role) {
    drawPerson(cx, top, STAFF[v % STAFF.length], ROLE_CHAIR[role] || ROLE_CHAIR.dev);
  }
  // s: 생김새 { hair, style, shirt, tie, collar, cap(간호사 모자), coat(의사 가운) }
  function drawPerson(cx, top, s, chair) {
    // 의자 등받이 (직군 색)
    r(cx - 7, top - 14, 14, 15, P.ol);
    r(cx - 6, top - 13, 12, 14, chair[0]);
    r(cx - 6, top - 13, 12, 2, chair[1]);
    // 몸통
    r(cx - 6, top - 7, 12, 8, P.ol);
    r(cx - 5, top - 6, 10, 7, s.shirt);
    if (s.collar) r(cx - 2, top - 6, 4, 2, s.collar);
    if (s.tie) r(cx - 1, top - 6, 2, 5, s.tie);
    // 긴 머리는 얼굴 뒤로 먼저
    if (s.style === 'long') {
      r(cx - 6, top - 15, 12, 10, P.ol);
      r(cx - 5, top - 14, 10, 8, s.hair);
    }
    if (s.style === 'bun') {
      r(cx - 2, top - 21, 4, 4, P.ol);
      r(cx - 1, top - 20, 2, 2, s.hair);
    }
    // 얼굴
    r(cx - 5, top - 17, 10, 11, P.ol);
    r(cx - 4, top - 16, 8, 9, P.skin);
    // 머리카락
    r(cx - 4, top - 16, 8, 3, s.hair);
    r(cx - 4, top - 13, 1, 2, s.hair);
    r(cx + 3, top - 13, 1, 1, s.hair);
    if (s.style === 'bob' || s.style === 'long') {
      r(cx - 4, top - 13, 1, 4, s.hair);
      r(cx + 3, top - 13, 1, 4, s.hair);
    }
    // 눈과 볼
    r(cx - 3, top - 11, 1, 2, P.ol);
    r(cx + 2, top - 11, 1, 2, P.ol);
    r(cx - 4, top - 9, 1, 1, P.blush);
    r(cx + 3, top - 9, 1, 1, P.blush);
    if (s.style === 'glasses') {
      r(cx - 4, top - 12, 3, 1, P.ol); r(cx - 4, top - 9, 3, 1, P.ol);
      r(cx + 1, top - 12, 3, 1, P.ol); r(cx + 1, top - 9, 3, 1, P.ol);
      r(cx - 1, top - 11, 2, 1, P.ol);
    }
    // 간호사 모자 (흰 모자 + 빨간 십자)
    if (s.cap) {
      r(cx - 4, top - 19, 8, 3, P.ol);
      r(cx - 3, top - 18, 6, 2, P.paper);
      r(cx, top - 18, 1, 2, P.red); r(cx - 1, top - 18, 3, 1, P.red);
    }
    // 의사 가운 (흰 옷깃) + 청진기
    if (s.coat) {
      r(cx - 5, top - 6, 2, 6, P.paper); r(cx + 3, top - 6, 2, 6, P.paper);
      r(cx - 3, top - 6, 1, 3, P.ol); r(cx + 2, top - 6, 1, 3, P.ol);
      r(cx - 2, top - 3, 4, 1, P.ol); r(cx + 1, top - 3, 2, 2, P.grayDark);
    }
    // 팔 (책상 위에 올린 손)
    r(cx - 7, top - 1, 4, 2, P.ol); r(cx - 6, top - 1, 2, 1, P.skin);
    r(cx + 3, top - 1, 4, 2, P.ol); r(cx + 4, top - 1, 2, 1, P.skin);
  }

  // level: 책상 레벨 0~5
  //   1+ 넓은 모니터·스탠드·화분 / 2+ 키보드 / 3+ 호두나무 앞판
  //   4+ 금색 명패 / 5 금색 테두리와 트로피
  function drawDesk(x, y, level) {
    const up = level >= 1;
    // 윗판
    r(x, y - 1, 46, 7, P.ol);
    r(x + 1, y, 44, 5, up ? P.woodUpTop : P.woodLight);
    r(x + 1, y, 44, 1, level >= 5 ? P.yellow : P.woodHi);
    // 앞판
    r(x + 2, y + 6, 42, 10, P.ol);
    r(x + 3, y + 6, 40, 9, level >= 3 ? '#7a4f30' : (up ? P.woodUp : P.wood));
    r(x + 16, y + 6, 1, 9, P.ol);
    r(x + 29, y + 6, 1, 9, P.ol);
    r(x + 7, y + 9, 5, 1, P.woodDark); r(x + 20, y + 9, 5, 1, P.woodDark); r(x + 34, y + 9, 5, 1, P.woodDark);
    if (up) r(x + 3, y + 13, 40, 1, P.yellowDark); // 업그레이드: 황동 장식선
    if (level >= 4) { r(x + 18, y + 10, 10, 3, P.ol); r(x + 19, y + 11, 8, 1, P.yellow); } // 명패
    r(x + 3, y + 16, 40, 1, P.floorDark);          // 그림자
  }

  function drawDeskItems(x, y, level, v, now) {
    const up = level >= 1;
    const blink = Math.floor(now / 600 + v) % 3; // 모니터 화면이 살짝 바뀜
    if (!up) {
      // 기본: 작은 모니터, 서류, 머그
      r(x + 5, y - 10, 14, 10, P.ol);
      r(x + 6, y - 9, 12, 7, P.screen);
      r(x + 7, y - 8, 4 + blink * 2, 1, P.screenLight);
      r(x + 7, y - 6, 8 - blink, 1, P.screenLight);
      r(x + 10, y - 1, 4, 2, P.ol);
      box(x + 37, y - 3, 7, 4, P.paper);
      box(x + 20, y - 3, 4, 4, P.paper);
    } else {
      // 업그레이드: 넓은 모니터, 스탠드, 화분, 머그
      r(x + 3, y - 13, 20, 12, P.ol);
      r(x + 4, y - 12, 18, 9, P.screenUp);
      r(x + 5, y - 11, 5 + blink, 1, P.yellowLight);
      r(x + 5, y - 9, 10, 1, P.screenLight);
      r(x + 7, y - 7, 6 + blink * 2, 1, P.tealLight);
      r(x + 5, y - 5, 4, 1, P.screenLight);
      r(x + 11, y - 1, 4, 2, P.ol);
      // 스탠드 조명과 빛
      ctx.globalAlpha = 0.22;
      r(x + 35, y - 9, 10, 9, P.yellowLight);
      ctx.globalAlpha = 1;
      r(x + 42, y - 11, 1, 11, P.ol);
      r(x + 37, y - 13, 6, 3, P.ol);
      r(x + 38, y - 12, 4, 1, P.yellow);
      if (level >= 5) {
        // 트로피
        r(x + 1, y - 9, 7, 5, P.ol); r(x + 2, y - 8, 5, 3, P.yellow);
        r(x + 3, y - 4, 3, 3, P.ol); r(x + 2, y - 2, 5, 2, P.ol);
        r(x + 3, y - 8, 1, 2, P.yellowLight);
      } else {
        smallPlant(x + 1, y + 1);
      }
      if (level >= 2) { r(x + 6, y + 1, 14, 2, P.ol); r(x + 7, y + 1, 12, 1, P.gray); } // 키보드
      box(x + 23, y - 3, 4, 4, P.cream);
    }
  }

  // tired: 컨디션이 낮으면 땀방울 표시
  //   staffLv: 그 직원의 레벨 (2 이상이면 머리 왼쪽 위에 노란 점)
  function drawWorkstation(slot, i, level, now, role, tired, staffLv) {
    const ex = slot.x + 30;
    drawEmployee(ex, slot.y, i, role);
    // 레벨 별: 머리 위에 노란 점 (Lv.2 = 1개 … Lv.5 = 4개)
    const pips = (staffLv || 1) - 1;
    const px = ex - Math.floor((pips * 4 - 1) / 2);
    for (let k = 0; k < pips; k++) {
      r(px + k * 4 - 1, slot.y - 21, 5, 5, P.ol);
      r(px + k * 4, slot.y - 20, 3, 3, '#f2c14e');
    }
    if (tired) {
      const bob = Math.floor(now / 400 + i) % 2;
      r(ex + 5, slot.y - 17 + bob, 2, 3, P.ol);
      r(ex + 5, slot.y - 16 + bob, 1, 2, '#8fc3e3');
    }
    drawDesk(slot.x, slot.y, level);
    drawDeskItems(slot.x, slot.y, level, i, now);
  }

  // ---------- 시설 방 ----------
  // 층마다 아래쪽에 시설 2개 (왼쪽 slot 0, 오른쪽 slot 1)
  function drawRooms(s, now, floor) {
    // 칸막이
    r(0, 141, W, 1, P.ol);
    r(0, 142, W, 3, P.wallDark);
    r(0, 145, W, 1, P.ol);
    r(88, 141, 4, H - 141, P.ol);
    r(89, 142, 2, H - 142, P.woodDark);
    const E = LL.Economy;
    E.facilitiesOnFloor(floor + 1).forEach(function (id, slot) {
      const x0 = slot === 0 ? 0 : 92;
      const lv = E.facilityLevel(s, id);
      if (lv <= 0) { drawLocked(x0, 146, 88, 46); return; }
      // 탕비실·회의실은 원래 화면 좌표로 그려져 있음
      if (id === 'pantry') { drawPantry(now, lv); return; }
      if (id === 'meeting') { drawMeeting(now, lv); return; }
      // 나머지 방은 "방 안 좌표"(x 0~88)로 그리고 위치만 옮김
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, 146, 88, 46);
      ctx.clip();
      ctx.translate(x0, 0);
      ROOMS[id](now, lv);
      ctx.restore();
    });
  }

  // level: 1 기본 / 2 러그·에스프레소 머신·화분 / 3 조명·케이크·액자
  function drawPantry(now, level) {
    // 타일 바닥
    for (let ty = 146; ty < H; ty += 6) {
      for (let tx = 0; tx < 88; tx += 6) r(tx, ty, 6, 6, ((tx + ty) / 6) % 2 ? P.tileA : P.tileB);
    }
    if (level >= 2) { disc(32, 179, 14, '#d9b77a'); disc(32, 179, 13, '#e8c98e'); } // 둥근 러그
    // 조리대
    r(1, 152, 56, 5, P.ol); r(2, 153, 54, 3, '#e7dccb');
    r(2, 157, 54, 12, P.ol); r(3, 157, 52, 11, P.wood);
    r(20, 157, 1, 11, P.ol); r(38, 157, 1, 11, P.ol);
    r(16, 161, 2, 2, P.woodDark); r(23, 161, 2, 2, P.woodDark); r(34, 161, 2, 2, P.woodDark); r(41, 161, 2, 2, P.woodDark);
    // 커피머신 (Lv.2부터 금색 에스프레소 머신)
    box(6, 146, 10, 7, level >= 2 ? P.yellowDark : P.monitor, P.ol);
    r(8, 147, 2, 1, P.red);
    r(10, 150, 3, 2, P.paper);
    if (level >= 2) r(7, 147, 1, 5, P.yellowLight);
    // 전자레인지
    box(21, 147, 12, 6, P.paper);
    r(22, 148, 7, 4, P.grayDark);
    r(30, 149, 2, 1, P.ol);
    // 과일 바구니
    r(40, 150, 9, 3, P.ol); r(41, 150, 7, 2, P.boxDark);
    r(41, 148, 2, 2, P.red); r(44, 148, 2, 2, P.yellow); r(46, 149, 2, 1, P.leaf);
    // 냉장고
    box(61, 147, 17, 30, '#eef0ea');
    r(62, 158, 15, 1, P.gray);
    r(75, 151, 1, 4, P.grayDark); r(75, 161, 1, 6, P.grayDark);
    r(64, 150, 2, 2, P.yellow); r(67, 152, 2, 2, P.teal);
    if (level >= 3) { box(64, 162, 9, 7, P.woodLight); r(66, 164, 5, 3, P.sky); } // 냉장고 액자
    // 둥근 테이블 + 김이 나는 머그
    disc(32, 178, 8, P.ol); disc(32, 178, 7, P.woodLight);
    r(28, 174, 3, 3, P.paper); r(34, 178, 3, 3, P.paper);
    const st = Math.floor(now / 300) % 3;
    r(29, 171 - st, 1, 2, P.gray); r(35, 175 - ((st + 1) % 3), 1, 2, P.gray);
    // 의자(스툴)
    disc(17, 180, 4, P.ol); disc(17, 180, 3, P.teal);
    disc(47, 180, 4, P.ol); disc(47, 180, 3, P.teal);
    smallPlant(80, 190);
    if (level >= 2) smallPlant(3, 190);
    if (level >= 3) {
      // 케이크 한 조각과 테이블 위 조명
      r(29, 180, 6, 4, P.ol); r(30, 181, 4, 2, P.paper); r(31, 180, 2, 1, P.red);
      r(32, 146, 1, 20, P.ol);
      r(29, 165, 7, 3, P.ol); r(30, 166, 5, 1, P.yellow);
      ctx.globalAlpha = 0.18; disc(32, 176, 12, P.yellowLight); ctx.globalAlpha = 1;
    }
  }

  // level: 1 화이트보드 / 2 대형 화면 / 3 금색 테두리 카펫·트로피 장식장
  function drawMeeting(now, level) {
    // 카펫 (Lv.3은 금색 테두리)
    r(92, 146, 88, 46, P.carpet);
    const edge = level >= 3 ? P.yellowDark : P.carpetDark;
    r(95, 149, 82, 1, edge); r(95, 188, 82, 1, edge);
    r(95, 149, 1, 40, edge); r(176, 149, 1, 40, edge);
    if (level >= 2) {
      // 대형 화면: 실시간 그래프처럼 막대가 바뀜
      r(110, 146, 44, 13, P.ol);
      r(111, 147, 42, 10, '#23413f');
      const t = Math.floor(now / 400);
      for (let k = 0; k < 7; k++) {
        const h = 2 + ((k * 5 + t) % 6);
        r(113 + k * 5, 156 - h, 3, h, k % 2 ? P.screenLight : P.yellow);
      }
      r(130, 159, 4, 2, P.ol);
    } else {
      // 화이트보드
      r(110, 146, 44, 13, P.ol);
      r(111, 147, 42, 10, P.paper);
      r(114, 152, 3, 4, P.teal); r(118, 150, 3, 6, P.olive); r(122, 148, 3, 8, P.yellowDark);
      r(128, 149, 11, 1, P.blue); r(128, 151, 15, 1, P.grayDark); r(128, 153, 9, 1, P.grayDark);
      r(146, 148, 5, 4, P.yellowLight);
    }
    // 뒤쪽 의자
    [122, 136, 150].forEach(function (cx) { box(cx - 4, 160, 9, 8, P.teal); });
    // 테이블
    r(113, 166, 48, 12, P.ol);
    r(114, 167, 46, 8, P.woodLight);
    r(114, 175, 46, 2, P.wood);
    // 테이블 위 물건: 노트북, 서류, 머그
    r(119, 168, 9, 5, P.ol); r(120, 169, 7, 3, '#cfe3e0');
    box(140, 169, 7, 5, P.paper);
    box(152, 169, 4, 4, P.cream);
    // 노트북 화면 깜빡임
    if (Math.floor(now / 500) % 2) r(121, 170, 3, 1, P.teal);
    // 앞쪽 의자
    [122, 136, 150].forEach(function (cx) { box(cx - 4, 179, 9, 8, P.tealDark); });
    smallPlant(166, 162);
    smallPlant(97, 190);
    if (level >= 3) {
      // 트로피 장식장
      box(96, 148, 11, 18, P.woodDark);
      r(97, 156, 9, 1, P.ol);
      r(99, 151, 5, 4, P.yellow); r(101, 155, 1, 1, P.yellowDark);
      r(98, 159, 3, 5, P.blue); r(102, 160, 3, 4, P.red);
    }
  }

  // ---------- 2~5층 시설 방 (방 안 좌표: x 0~88, y 146~192) ----------
  // level이 오를수록 소품이 하나씩 늘어납니다.

  // 2층 왼쪽: 휴게 라운지 (오프라인 보상)
  function roomLounge(now, lv) {
    r(0, 146, 88, 46, '#cdb98c');
    r(3, 149, 82, 1, '#b9a374'); r(3, 188, 82, 1, '#b9a374');
    if (lv >= 2) { disc(28, 180, 13, '#b9a374'); disc(28, 180, 12, '#dcc79a'); } // 러그
    box(8, 156, 40, 9, P.teal);
    box(8, 163, 40, 9, P.tealLight);
    box(5, 158, 5, 14, P.teal); box(46, 158, 5, 14, P.teal);
    r(20, 157, 7, 5, P.yellowLight); // 쿠션
    box(16, 176, 24, 8, P.woodLight);
    box(20, 174, 5, 4, P.paper);
    if (lv >= 2) {
      // 스탠드 조명
      ctx.globalAlpha = 0.18; disc(62, 158, 11, P.yellowLight); ctx.globalAlpha = 1;
      r(62, 150, 1, 28, P.ol);
      r(58, 148, 9, 4, P.ol); r(59, 149, 7, 2, P.yellowLight);
    }
    if (lv >= 3) {
      // 잡지꽂이
      box(70, 164, 14, 16, P.wood);
      r(72, 166, 2, 6, P.red); r(75, 166, 2, 6, P.blue); r(78, 166, 2, 6, P.yellow); r(81, 167, 1, 5, P.teal);
    }
    smallPlant(78, 190);
    if (lv >= 2) smallPlant(3, 190);
  }

  // 2층 오른쪽: 서버실 (수익 주기 단축)
  function roomServer(now, lv) {
    r(0, 146, 88, 46, '#3f4a52');
    for (let y = 146; y < 192; y += 8) r(0, y, 88, 1, '#4c5862');
    for (let x = 0; x < 88; x += 8) r(x, 146, 1, 46, '#4c5862');
    const tick = Math.floor(now / 250);
    const racks = 2 + lv; // Lv.1 3대 → Lv.3 5대
    for (let k = 0; k < racks; k++) {
      const x = 6 + k * 16;
      box(x, 147, 13, 31, '#2d2b30');
      for (let row = 0; row < 7; row++) {
        r(x + 2, 150 + row * 4, 8, 2, '#46424a');
        const on = (row * 3 + k * 5 + tick) % 4;
        r(x + 10, 150 + row * 4, 1, 1, on === 0 ? P.leafLight : (on === 1 ? P.yellow : '#3a7f6f'));
      }
    }
    r(0, 182, 88, 2, '#2a3238');
    if (lv >= 3) { ctx.globalAlpha = 0.12; r(0, 146, 88, 46, '#7fd0ff'); ctx.globalAlpha = 1; }
  }

  // 3층 왼쪽: 교육실 (고용비 할인)
  function roomTraining(now, lv) {
    r(0, 146, 88, 46, '#e6dcc4');
    box(20, 146, 50, 13, P.paper);
    r(24, 149, 20, 1, P.blue); r(24, 152, 28, 1, P.grayDark); r(24, 155, 16, 1, P.grayDark);
    r(56, 151, 3, 5, P.teal); r(60, 149, 3, 7, P.yellowDark); r(64, 152, 3, 4, P.olive);
    box(6, 150, 10, 11, P.woodDark); // 강사 단상
    const cols = 2 + lv;             // Lv.1 3열 → Lv.3 5열
    for (let row = 0; row < 2; row++) {
      for (let c = 0; c < cols; c++) {
        const x = 8 + c * 15, y = 165 + row * 12;
        box(x, y, 12, 5, P.woodLight);
        r(x + 4, y + 5, 4, 3, P.teal);
      }
    }
  }

  // 3층 오른쪽: 디자인 스튜디오 (대박 확률)
  function roomStudio(now, lv) {
    r(0, 146, 88, 46, '#efe6d4');
    r(20, 184, 2, 2, P.red); r(50, 188, 2, 1, P.teal); r(70, 182, 1, 2, P.yellow); // 물감 자국
    const swatch = [P.red, P.yellow, P.teal, P.blue, P.olive, P.leafLight];
    swatch.forEach(function (c, k) { r(4 + k * 6, 147, 5, 4, c); });
    // 이젤과 캔버스
    r(14, 160, 1, 24, P.woodDark); r(26, 160, 1, 24, P.woodDark);
    box(10, 155, 20, 16, P.paper);
    r(12, 158, 6, 5, P.teal); r(18, 160, 9, 6, P.yellow); r(14, 166, 11, 2, P.red);
    // 큰 작업대와 태블릿
    if (lv >= 2) { ctx.globalAlpha = 0.18; disc(60, 168, 12, P.yellowLight); ctx.globalAlpha = 1; }
    box(40, 166, 42, 10, P.woodLight);
    r(46, 168, 13, 6, P.ol); r(47, 169, 11, 4, '#9fd3d0');
    r(61, 170, 7, 1, P.ol);
    r(71, 168, 3, 3, P.red); r(75, 168, 3, 3, P.blue);
    if (lv >= 3) { box(60, 147, 22, 11, P.yellowDark); r(62, 149, 18, 7, P.sky); r(66, 152, 6, 4, P.leaf); }
    smallPlant(3, 190);
  }

  // 4층 왼쪽: 헬스장 (직원당 고정 수익)
  function roomGym(now, lv) {
    r(0, 146, 88, 46, '#5f7466');
    box(4, 176, 30, 12, '#7e9b86'); // 매트
    // 러닝머신 (벨트가 움직임)
    box(6, 150, 26, 15, P.gray);
    r(8, 160, 22, 3, P.ol);
    const t = Math.floor(now / 120) % 4;
    for (let x = 8 + t; x < 30; x += 4) r(x, 161, 1, 1, P.grayDark);
    box(26, 147, 7, 6, P.ol);
    r(28, 149, 3, 1, P.leafLight);
    // 아령 거치대
    box(40, 152, 22, 10, P.woodDark);
    for (let k = 0; k < 4; k++) { r(42 + k * 5, 155, 4, 2, P.ol); r(42 + k * 5, 155, 1, 2, P.grayDark); }
    if (lv >= 2) { r(74, 146, 1, 6, P.ol); box(70, 152, 9, 16, P.red); r(72, 154, 2, 10, '#d9735a'); } // 샌드백
    if (lv >= 3) {
      // 벤치프레스
      box(42, 174, 26, 5, P.teal);
      r(38, 169, 34, 1, P.ol);
      r(38, 166, 3, 7, P.ol); r(69, 166, 3, 7, P.ol);
    }
  }

  // 4층 오른쪽: 영업팀 (수익 +%)
  function roomSales(now, lv) {
    r(0, 146, 88, 46, '#a9b3c0');
    // 세계 지도
    box(4, 146, 42, 13, P.blue);
    r(8, 149, 8, 4, P.leaf); r(18, 150, 6, 6, P.leaf); r(28, 148, 10, 5, P.leaf); r(38, 153, 5, 3, P.leaf);
    if (Math.floor(now / 400) % 2) { r(12, 150, 1, 1, P.red); r(32, 149, 1, 1, P.red); }
    // 실적 그래프 (오르는 선)
    box(52, 146, 32, 13, P.paper);
    const pts = [[55, 155], [61, 153], [67, 154], [73, 150], [80, 148]];
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1];
      for (let x = a[0]; x <= b[0]; x++) r(x, Math.round(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])), 1, 1, '#4f8a3a');
    }
    // 전화 책상 (레벨마다 하나씩 늘어남)
    const ring = Math.floor(now / 300) % 3;
    for (let k = 0; k < 1 + lv; k++) {
      const x = 4 + k * 21;
      box(x, 168, 18, 6, P.woodLight);
      r(x + 2, 165, 5, 3, P.ol); r(x + 3, 166, 3, 1, k === ring ? P.yellow : P.grayDark);
      r(x + 7, 174, 5, 4, P.tealDark);
    }
  }

  // 5층 왼쪽: 옥상 정원 (최종 수익 배율)
  function roomGarden(now, lv) {
    r(0, 146, 88, 46, '#7fae55');
    for (let k = 0; k < 18; k++) r((k * 23) % 86, 147 + (k * 11) % 44, 2, 1, '#6a9a47');
    r(36, 146, 16, 46, '#d8c7a0'); // 산책길
    // 꽃밭
    [4, 56].forEach(function (x) {
      box(x, 149, 28, 10, P.woodDark);
      for (let k = 0; k < 6; k++) r(x + 3 + k * 4, 151 + (k % 2) * 3, 2, 2, k % 3 === 0 ? P.red : (k % 3 === 1 ? P.yellow : P.paper));
    });
    // 벤치
    box(6, 172, 24, 5, P.woodLight);
    r(8, 177, 2, 4, P.ol); r(26, 177, 2, 4, P.ol);
    // 화분 나무
    box(62, 178, 12, 10, P.boxDark);
    disc(68, 171, 9, P.leafDark); disc(68, 170, 8, P.leaf); r(65, 166, 3, 2, P.leafLight);
    if (lv >= 2) { box(6, 182, 24, 8, P.woodDark); for (let k = 0; k < 5; k++) r(9 + k * 4, 184, 2, 2, k % 2 ? P.yellow : P.red); }
    if (lv >= 3) {
      // 분수
      disc(44, 178, 8, P.ol); disc(44, 178, 7, P.gray); disc(44, 178, 5, P.sky);
      const h = Math.floor(now / 200) % 3;
      r(43, 170 - h, 2, 6 + h, '#cfe8f5');
    }
  }

  // 5층 오른쪽: 임원실 (대박 배율)
  function roomExec(now, lv) {
    r(0, 146, 88, 46, '#8a3b33');
    r(3, 149, 82, 1, P.yellowDark); r(3, 188, 82, 1, P.yellowDark);
    r(3, 149, 1, 40, P.yellowDark); r(84, 149, 1, 40, P.yellowDark);
    // 책장
    box(5, 146, 14, 24, P.woodDark);
    for (let row = 0; row < 3; row++) {
      r(6, 153 + row * 7, 12, 1, P.ol);
      for (let k = 0; k < 4; k++) r(7 + k * 3, 148 + row * 7, 2, 5, [P.red, P.blue, P.yellow, P.teal][(k + row) % 4]);
    }
    // 그림 액자
    box(60, 147, 22, 11, P.yellowDark);
    r(62, 149, 18, 7, '#7a9cc0'); r(64, 153, 6, 3, P.leafDark); r(70, 151, 6, 5, P.grayDark);
    // 가죽 의자와 큰 책상
    box(42, 153, 14, 13, '#2d2b30'); r(43, 154, 12, 2, '#4a4448');
    box(30, 164, 40, 11, '#5a3826');
    r(31, 165, 38, 2, '#7a4f30');
    r(46, 168, 8, 2, P.yellow); // 금색 명패
    r(34, 165, 7, 4, P.ol); r(35, 165, 5, 2, '#cfe3e0');
    if (lv >= 2) { r(77, 180, 2, 7, P.woodDark); disc(78, 176, 5, P.ol); disc(78, 176, 4, P.blue); r(76, 174, 3, 2, P.leaf); } // 지구본
    if (lv >= 3) { r(62, 160, 5, 4, P.yellow); r(63, 164, 3, 2, P.yellowDark); } // 트로피
  }

  const ROOMS = {
    lounge: roomLounge, server: roomServer, training: roomTraining, studio: roomStudio,
    gym: roomGym, sales: roomSales, garden: roomGarden, exec: roomExec
  };

  // 잠긴 방: 어두운 바닥, 상자, 출입 금지 테이프, 자물쇠
  function drawLocked(x0, y0, w, h) {
    r(x0, y0, w, h, P.lockedFloor);
    crate(x0 + 6, y0 + 22, 15, 12);
    crate(x0 + 14, y0 + 31, 13, 11);
    crate(x0 + w - 24, y0 + 18, 17, 13);
    ctx.globalAlpha = 0.35;
    r(x0, y0, w, h, P.dark);
    ctx.globalAlpha = 1;
    // 출입 금지 테이프
    const ty = y0 + 5;
    r(x0, ty, w, 6, P.ol);
    for (let x = x0; x < x0 + w; x += 8) {
      r(x, ty + 1, 4, 4, P.yellow);
      r(x + 4, ty + 1, 4, 4, P.dark);
    }
    drawLock(x0 + w / 2, y0 + 27);
  }
  function crate(x, y, w, h) {
    box(x, y, w, h, P.box);
    r(x + 1, y + Math.floor(h / 2), w - 2, 1, P.boxDark);
    r(x + Math.floor(w / 2), y + 1, 1, h - 2, P.boxDark);
  }
  function drawLock(cx, cy) {
    // 고리
    r(cx - 5, cy - 11, 10, 9, P.ol);
    r(cx - 4, cy - 10, 8, 8, P.grayDark);
    r(cx - 2, cy - 8, 4, 6, P.ol);
    r(cx - 1, cy - 7, 2, 5, P.lockedFloor);
    // 몸통
    r(cx - 6, cy - 3, 12, 10, P.ol);
    r(cx - 5, cy - 2, 10, 8, P.yellow);
    r(cx - 5, cy - 2, 10, 1, P.yellowLight);
    r(cx - 5, cy + 5, 10, 1, P.yellowDark);
    r(cx - 1, cy, 2, 3, P.ol);
  }

  // ---------- 효과 (동전, 반짝이) ----------
  function slotHead(i) {
    const s = DESK_SLOTS[i];
    return { x: s.x + 30, y: s.y - 22 };
  }

  // 수익이 들어올 때: 직원과 시설 위로 동전이 떠오름
  // 이 층에 앉아 있는 직원 수 (층마다 최대 6명)
  function countOnFloor(state, floor) {
    return Math.max(0, Math.min(DESK_SLOTS.length, state.employees - floor * DESK_SLOTS.length));
  }

  function spawnIncome(state, floor) {
    const n = countOnFloor(state, floor);
    for (let i = 0; i < n; i++) {
      const p = slotHead(i);
      particles.push({ kind: 'coin', x: p.x, y: p.y, t: -i * 0.06, life: 1.1 });
    }
    LL.Economy.facilitiesOnFloor(floor + 1).forEach(function (id, slot) {
      if (LL.Economy.facilityLevel(state, id) > 0) {
        particles.push({ kind: 'coin', x: slot === 0 ? 44 : 136, y: 166, t: -0.2 - slot * 0.05, life: 1.1 });
      }
    });
  }

  function sparkleAt(x, y, n) {
    for (let k = 0; k < n; k++) {
      particles.push({
        kind: 'spark', x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * 30, vy: -Math.random() * 30 - 8, t: -Math.random() * 0.2, life: 0.9
      });
    }
  }

  // 구매 직후 해당 위치를 반짝이게
  function celebrate(id, state, floor) {
    if (id === 'hire') {
      const s = DESK_SLOTS[(state.employees - 1) % DESK_SLOTS.length];
      sparkleAt(s.x + 23, s.y - 4, 16);
    } else if (id === 'expand') {
      sparkleAt(90, 90, 36);
    } else if (id === 'desk') {
      const n = countOnFloor(state, floor || 0);
      for (let i = 0; i < n; i++) sparkleAt(DESK_SLOTS[i].x + 23, DESK_SLOTS[i].y, 6);
    } else if (LL.Economy.FACILITIES[id]) {
      sparkleAt(LL.Economy.FACILITIES[id].slot === 0 ? 44 : 136, 168, 22);
    } else if (id === 'offline') {
      sparkleAt(90, 90, 30);
    }
  }

  function drawParticles(dt) {
    for (let k = particles.length - 1; k >= 0; k--) {
      const p = particles[k];
      p.t += dt;
      if (p.t > p.life) { particles.splice(k, 1); continue; }
      if (p.t < 0) continue;
      const f = p.t / p.life;
      ctx.globalAlpha = f < 0.7 ? 1 : (1 - f) / 0.3;
      if (p.kind === 'coin') {
        const y = p.y - 14 * (1 - (1 - f) * (1 - f));
        disc(p.x, y, 3, P.ol);
        disc(p.x, y, 2, P.yellow);
        r(p.x - 1, y - 2, 1, 1, P.yellowLight);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 40 * dt;
        r(p.x - 1, p.y, 3, 1, P.yellowLight);
        r(p.x, p.y - 1, 1, 3, P.paper);
      }
    }
    ctx.globalAlpha = 1;
  }

  function clearParticles() { particles.length = 0; }

  // ==========================================================
  //  병원 (새 구역): 병동 하나 = 의사 자리(왼쪽 위) + 간호사 자리 5개
  //  오피스와 같은 6칸 배치를 써서 그림 틀을 그대로 재사용
  // ==========================================================
  const HP = {
    wall: '#dcefe9', wallTop: '#c3e0d8', wallDark: '#b4d4cb', panel: '#9ccabd',
    tileA: '#f3f7f4', tileB: '#e3ede9', tileLine: '#d2e0db',
    mint: '#7cc0ad', mintDark: '#4f9a87', pink: '#e79ab0', pinkLight: '#f6d0dc',
    white: '#fbfbf7', coat: '#f4f4ee', curtain: '#a9d3e8', curtainDark: '#7fb5d1', ecg: '#7fe0a0'
  };
  // 의사 생김새 5명 (병동마다 1명), 간호사 생김새 5명
  const DOCTORS = [
    { hair: '#3a2a22', style: 'short', shirt: HP.coat, collar: '#9fc7e0', tie: '#3e5f8a', coat: true },
    { hair: '#8a5a3b', style: 'long', shirt: HP.coat, collar: '#9fc7e0', coat: true },
    { hair: '#d8d2c8', style: 'glasses', shirt: HP.coat, collar: '#9fc7e0', tie: '#7e3b3b', coat: true },
    { hair: '#2e2420', style: 'bob', shirt: HP.coat, collar: '#9fc7e0', coat: true },
    { hair: '#5b3a29', style: 'short', shirt: HP.coat, collar: '#9fc7e0', tie: '#4f8783', coat: true }
  ];
  const NURSES = [
    { hair: '#3a2a22', style: 'bun', shirt: HP.pink, collar: HP.pinkLight, cap: true },
    { hair: '#9c6236', style: 'bob', shirt: HP.mint, collar: '#c9ebe0', cap: true },
    { hair: '#2e2420', style: 'short', shirt: HP.pink, collar: HP.pinkLight, cap: true },
    { hair: '#b07a45', style: 'bun', shirt: HP.mint, collar: '#c9ebe0', cap: true },
    { hair: '#5b3a29', style: 'bob', shirt: HP.pink, collar: HP.pinkLight, cap: true }
  ];
  const MED_CHAIR = [HP.mintDark, HP.mint];

  function drawHospitalWall(now, ward) {
    r(0, 0, W, 48, HP.wall);
    r(0, 0, W, 5, HP.wallTop);
    r(0, 5, W, 1, HP.wallDark);
    r(0, 36, W, 8, HP.panel);         // 아래 판넬 (민트)
    r(0, 36, W, 1, HP.mintDark);
    r(0, 44, W, 3, HP.mintDark);
    r(0, 47, W, 1, P.ol);
    [30, 90, 150].forEach(function (x) { r(x - 7, 5, 14, 2, P.ol); r(x - 6, 5, 12, 1, P.paper); });
    // 가운데: 빨간 십자 간판 + 병동 번호 점
    box(76, 9, 28, 22, P.paper);
    r(87, 12, 6, 16, P.red); r(82, 17, 16, 6, P.red);
    for (let k = 0; k <= ward; k++) r(80 + k * 5, 33, 3, 2, P.ol);
    // 왼쪽: 인체 포스터
    box(22, 10, 18, 22, P.paper);
    disc(31, 15, 3, HP.pink); r(29, 18, 5, 8, HP.pink); r(26, 19, 3, 1, HP.pink); r(34, 19, 3, 1, HP.pink);
    r(29, 26, 2, 4, HP.pink); r(32, 26, 2, 4, HP.pink);
    // 오른쪽: 약장 (유리 선반과 약병). 시계와 겹치지 않게 왼쪽으로 14칸 옮겨 그림
    ctx.save();
    ctx.translate(-15, 0);
    box(124, 9, 30, 27, HP.white);
    r(125, 18, 28, 1, P.ol); r(125, 27, 28, 1, P.ol); r(138, 10, 1, 25, P.grayDark);
    [[127, 13, P.red], [131, 14, HP.mint], [141, 13, P.yellow], [146, 14, P.blue],
     [128, 22, P.blue], [133, 22, P.yellow], [142, 21, HP.pink], [148, 22, HP.mint],
     [127, 31, HP.mint], [132, 30, P.red], [143, 31, P.blue]].forEach(function (b) { box(b[0], b[1], 4, 5, b[2]); });
    ctx.restore();
    // 시계와 화분
    drawClock(now);
    drawBigPlant(2, 47);
    // 링거대
    r(166, 10, 1, 37, P.grayDark); r(162, 10, 9, 1, P.grayDark);
    box(163, 11, 5, 8, '#cfe8f2'); r(165, 19, 1, 6, P.gray);
  }

  function drawHospitalFloor() {
    r(0, 48, W, H - 48, HP.tileA);
    for (let y = 48, row = 0; y < 141; y += 8, row++) {
      for (let x = (row % 2) * 8; x < W; x += 16) r(x, y, 8, 8, HP.tileB);
    }
    for (let y = 48; y < 141; y += 8) r(0, y, W, 1, HP.tileLine);
  }

  // 의사 책상: 심전도 모니터. equip 레벨이 오르면 장비가 늘어남
  //   1+ 큰 모니터 / 3+ 엑스레이 판독등 / 5 금색 테두리
  function drawDoctorDesk(x, y, level, now) {
    r(x, y - 1, 46, 7, P.ol);
    r(x + 1, y, 44, 5, HP.white);
    r(x + 1, y, 44, 1, level >= 5 ? P.yellow : P.paper);
    r(x + 2, y + 6, 42, 10, P.ol);
    r(x + 3, y + 6, 40, 9, HP.mintDark);
    r(x + 22, y + 6, 1, 9, P.ol);
    r(x + 3, y + 16, 40, 1, HP.tileLine);
    // 심전도 모니터 (선이 움직임)
    const big = level >= 1;
    const mw = big ? 20 : 14;
    r(x + 4, y - 12, mw, 11, P.ol);
    r(x + 5, y - 11, mw - 2, 8, '#1d2a2a');
    const t = Math.floor(now / 120) % (mw - 2);
    for (let k = 0; k < mw - 2; k++) {
      const peak = ((k + t) % 9 === 0) ? -3 : (((k + t) % 9 === 1) ? 2 : 0);
      r(x + 5 + k, y - 7 + peak, 1, 1, HP.ecg);
    }
    r(x + 4 + Math.floor(mw / 2) - 1, y - 1, 3, 1, P.ol);
    // 엑스레이 판독등
    if (level >= 3) {
      box(x + 28, y - 14, 14, 11, '#dfeef5');
      r(x + 33, y - 12, 4, 7, '#9fb6c2'); r(x + 31, y - 10, 8, 1, '#9fb6c2');
    } else {
      box(x + 30, y - 4, 9, 4, P.paper); // 진료 기록
    }
    box(x + 24, y - 3, 4, 4, P.cream);
  }

  // 간호사 책상: 차트·약 쟁반. care 레벨이 오르면 꽃·링거
  function drawNurseDesk(x, y, level, v) {
    r(x, y - 1, 46, 7, P.ol);
    r(x + 1, y, 44, 5, HP.white);
    r(x + 1, y, 44, 1, level >= 5 ? P.yellow : P.paper);
    r(x + 2, y + 6, 42, 10, P.ol);
    r(x + 3, y + 6, 40, 9, v % 2 ? HP.pink : HP.mint);
    r(x + 3, y + 9, 40, 1, P.paper);
    r(x + 3, y + 16, 40, 1, HP.tileLine);
    // 차트 (클립보드)
    box(x + 5, y - 8, 9, 9, P.paper);
    r(x + 7, y - 9, 5, 2, P.ol);
    r(x + 7, y - 5, 5, 1, P.gray); r(x + 7, y - 3, 4, 1, P.gray);
    // 약 쟁반
    r(x + 33, y - 2, 11, 3, P.ol); r(x + 34, y - 2, 9, 2, P.gray);
    disc(x + 36, y - 3, 1, P.red); disc(x + 40, y - 3, 1, P.blue);
    if (level >= 1) smallPlant(x + 19, y + 1);
    if (level >= 3) { r(x + 26, y - 14, 1, 14, P.grayDark); box(x + 24, y - 14, 5, 6, '#cfe8f2'); }
  }

  // 심전도 선: 평평 → 작은 언덕 → 위로 뾰족 → 아래로 살짝 → 평평. 왼쪽으로 흘러감
  //   x, y: 화면 안쪽 왼쪽 위, w·h: 크기
  //   올라갈 때 2칸, 내려올 때 3칸에 나눠 그려서 "△" 봉우리처럼 보이게 (한 칸에 몰면 + 모양이 됨)
  const ECG = [0, 0, -1, -1, 0, 0, -2, -5, -1, 1, 2, 0, 0, 0, 0, 0];
  function drawEcg(x, y, w, h, now) {
    const base = y + h - 3;
    const shift = Math.floor(now / 90);
    let prev = null;
    for (let i = 0; i < w; i++) {
      const off = ECG[(i + shift) % ECG.length];
      const py = base + off;
      // 앞 점과 높이가 다르면 세로로 이어 줌 (뾰족한 선이 끊기지 않게)
      if (prev !== null && prev !== py) r(x + i, Math.min(prev, py), 1, Math.abs(prev - py) + 1, HP.ecg);
      else r(x + i, py, 1, 1, HP.ecg);
      prev = py;
    }
  }

  // 아래쪽 두 방: 왼쪽 대기실(의자와 환자), 오른쪽 병실(침대와 모니터)
  function drawHospitalRooms(now, ward) {
    r(0, 141, W, 1, P.ol);
    r(0, 142, W, 3, HP.wallDark);
    r(0, 145, W, 1, P.ol);
    r(88, 141, 4, H - 141, P.ol);
    r(89, 142, 2, H - 142, HP.mintDark);
    // 대기실
    r(0, 146, 88, 46, HP.tileB);
    r(0, 146, 88, 12, HP.wall);
    r(0, 157, 88, 1, HP.wallDark);
    for (let k = 0; k < 3; k++) {
      const bx = 8 + k * 26;
      // 의자
      r(bx, 170, 20, 3, P.ol); r(bx + 1, 170, 18, 2, P.blue);
      r(bx, 162, 20, 9, P.ol); r(bx + 1, 163, 18, 7, '#7da3c8');
      r(bx + 2, 173, 2, 8, P.ol); r(bx + 16, 173, 2, 8, P.ol);
      // 기다리는 환자 (번갈아 고개를 끄덕임)
      if ((k + ward) % 3 !== 2) {
        const bob = Math.floor(now / 700 + k) % 2;
        const cx = bx + 10, top = 170 + bob;
        r(cx - 5, top - 8, 10, 8, P.ol); r(cx - 4, top - 7, 8, 7, [P.olive, P.red, P.teal][k]);
        r(cx - 4, top - 17, 8, 9, P.ol); r(cx - 3, top - 16, 6, 7, P.skin);
        r(cx - 3, top - 16, 6, 2, ['#3a2a22', '#9c6236', '#d8d2c8'][k]);
        r(cx - 2, top - 12, 1, 1, P.ol); r(cx + 1, top - 12, 1, 1, P.ol);
      }
    }
    // 병실
    ctx.save();
    ctx.translate(92, 0);
    r(0, 146, 88, 46, HP.tileA);
    r(0, 146, 88, 12, HP.wall);
    r(0, 157, 88, 1, HP.wallDark);
    // 커튼
    r(4, 147, 3, 40, HP.curtainDark); r(7, 147, 6, 40, HP.curtain);
    for (let y = 150; y < 186; y += 6) r(8, y, 4, 1, HP.curtainDark);
    // 침대와 환자
    r(20, 170, 50, 4, P.ol); r(21, 168, 48, 4, HP.white);
    r(20, 160, 3, 22, P.ol); r(67, 164, 3, 18, P.ol);
    r(24, 164, 10, 5, P.ol); r(25, 165, 8, 3, P.paper);              // 베개
    r(27, 160, 7, 6, P.ol); r(28, 161, 5, 4, P.skin);                // 얼굴
    r(28, 161, 5, 1, '#5b3a29');
    r(33, 165, 34, 6, P.ol); r(34, 165, 32, 4, HP.curtain);          // 이불
    r(34, 167, 32, 1, HP.curtainDark);
    // 심박 모니터
    box(72, 150, 13, 10, '#1d2a2a');
    drawEcg(73, 151, 11, 8, now);
    r(78, 160, 1, 10, P.grayDark);
    ctx.restore();
  }

  // 병원 한 병동 그리기. ward: 0 = 1병동
  function renderHospital(state, now, dt, ward) {
    if (!ctx) return;
    ward = ward || 0;
    const E = LL.Economy;
    const h = state.hospital;
    const hasDoc = E.wardDoctor(state, ward);
    const nurses = E.wardNurses(state, ward);
    drawHospitalWall(now, ward);
    drawHospitalFloor();
    // 다음 사람이 앉을 빈자리: 의사 없으면 의사 자리, 있으면 다음 간호사 자리
    const nextSlot = !hasDoc ? 0 : (nurses < 5 ? nurses + 1 : -1);
    const isNextWard = h && ((!hasDoc && h.doctors === ward) || (hasDoc && h.nurses >= ward * 5 && h.nurses < (ward + 1) * 5));
    if (nextSlot >= 0 && isNextWard) drawEmptySlot(DESK_SLOTS[nextSlot], now);
    if (hasDoc) {
      const sl = DESK_SLOTS[0];
      drawPerson(sl.x + 30, sl.y, DOCTORS[ward % DOCTORS.length], MED_CHAIR);
      drawDoctorDesk(sl.x, sl.y, h.equip, now);
    }
    for (let i = 0; i < nurses; i++) {
      const sl = DESK_SLOTS[i + 1];
      drawPerson(sl.x + 30, sl.y, NURSES[(i + ward) % NURSES.length], [HP.pink, HP.pinkLight]);
      drawNurseDesk(sl.x, sl.y, h.care, i + ward);
    }
    drawHospitalRooms(now, ward);
    drawParticles(dt);
  }

  // 병원 수익이 들어올 때: 보고 있는 병동의 의사·간호사 위로 동전
  function spawnHospitalIncome(state, ward) {
    const E = LL.Economy;
    const n = (E.wardDoctor(state, ward) ? 1 : 0) + E.wardNurses(state, ward);
    for (let i = 0; i < n; i++) {
      const p = slotHead(E.wardDoctor(state, ward) ? i : i + 1);
      particles.push({ kind: 'coin', x: p.x, y: p.y, t: -i * 0.06, life: 1.1 });
    }
  }
  // 병원 구매 직후 반짝이
  function celebrateHospital(id, state, ward) {
    const h = state.hospital;
    if (!h) return;
    if (id === 'doctor') sparkleAt(DESK_SLOTS[0].x + 23, DESK_SLOTS[0].y - 4, 18);
    else if (id === 'nurse') {
      const s = DESK_SLOTS[(h.nurses - 1) % 5 + 1];
      sparkleAt(s.x + 23, s.y - 4, 16);
    } else if (id === 'equip') sparkleAt(DESK_SLOTS[0].x + 23, DESK_SLOTS[0].y, 16);
    else if (id === 'care') {
      for (let i = 0; i < LL.Economy.wardNurses(state, ward); i++) sparkleAt(DESK_SLOTS[i + 1].x + 23, DESK_SLOTS[i + 1].y, 6);
    } else sparkleAt(90, 90, 36);
  }

  // ==========================================================
  //  동물원 (새 구역): 펫 12종 우리. 가진 펫만 보이고, 데리고 다니는 펫은 노란 테두리
  // ==========================================================
  // 동물 한 마리를 16×14 칸 안에 그림 (x, y = 왼쪽 위)
  //   네발 동물 공통 틀: 몸통 · 머리(오른쪽) · 다리 4개
  function quad(x, y, body, belly, head) {
    r(x + 2, y + 5, 11, 7, P.ol); r(x + 3, y + 6, 9, 5, body);
    r(x + 4, y + 9, 7, 2, belly || body);
    r(x + 3, y + 11, 2, 3, P.ol); r(x + 6, y + 11, 2, 3, P.ol);
    r(x + 9, y + 11, 2, 3, P.ol); r(x + 11, y + 11, 2, 3, P.ol);
    r(x + 9, y + 1, 7, 7, P.ol); r(x + 10, y + 2, 5, 5, head || body);
    r(x + 13, y + 4, 1, 1, P.ol); // 눈
  }
  function drawAnimal(id, x, y) {
    switch (id) {
      case 'rat':
        r(x + 3, y + 7, 9, 5, P.ol); r(x + 4, y + 8, 7, 3, '#a9a39a');
        r(x + 10, y + 5, 5, 6, P.ol); r(x + 11, y + 6, 3, 4, '#a9a39a');
        r(x + 9, y + 3, 4, 4, P.ol); r(x + 10, y + 4, 2, 2, '#e7a3a3');
        r(x + 15, y + 8, 1, 1, '#e7a3a3'); r(x + 13, y + 7, 1, 1, P.ol);
        r(x, y + 9, 3, 1, '#e7a3a3'); r(x, y + 8, 1, 1, '#e7a3a3');
        r(x + 5, y + 12, 2, 1, P.ol); r(x + 9, y + 12, 2, 1, P.ol);
        break;
      case 'ox':
        quad(x, y, '#8a5a3b', '#b0815a', '#8a5a3b');
        r(x + 9, y, 2, 2, P.cream); r(x + 14, y, 2, 2, P.cream);
        r(x + 12, y + 5, 4, 2, '#e7b3a3');
        r(x, y + 6, 2, 1, P.ol); r(x, y + 7, 1, 2, '#3b2a20');
        break;
      case 'tiger':
        quad(x, y, '#e08a2e', P.cream, '#e08a2e');
        r(x + 5, y + 6, 1, 3, P.ol); r(x + 8, y + 6, 1, 3, P.ol); r(x + 11, y + 2, 1, 2, P.ol);
        r(x + 12, y + 5, 3, 2, P.cream);
        r(x + 9, y, 2, 2, P.ol); r(x + 14, y, 2, 2, P.ol);
        r(x, y + 6, 3, 1, P.ol); r(x, y + 5, 1, 1, '#e08a2e');
        break;
      case 'rabbit':
        r(x + 3, y + 8, 9, 6, P.ol); r(x + 4, y + 9, 7, 4, P.paper);
        r(x + 8, y + 4, 7, 6, P.ol); r(x + 9, y + 5, 5, 4, P.paper);
        r(x + 9, y, 2, 5, P.ol); r(x + 12, y, 2, 5, P.ol);
        r(x + 9, y + 1, 1, 3, '#e7a3a3'); r(x + 12, y + 1, 1, 3, '#e7a3a3');
        r(x + 12, y + 6, 1, 1, P.ol); r(x + 14, y + 8, 1, 1, '#e7a3a3');
        disc(x + 3, y + 11, 2, P.paper);
        break;
      case 'dragon':
        quad(x, y, '#5fa04e', '#f2c14e', '#5fa04e');
        r(x + 4, y + 4, 2, 2, P.yellow); r(x + 7, y + 4, 2, 2, P.yellow);
        r(x + 9, y, 1, 2, P.yellow); r(x + 14, y, 1, 2, P.yellow);
        r(x, y + 6, 3, 2, P.ol); r(x, y + 6, 2, 1, '#5fa04e');
        r(x + 15, y + 6, 1, 1, P.red);
        break;
      case 'snake':
        r(x + 1, y + 10, 12, 3, P.ol); r(x + 2, y + 11, 10, 1, '#6f9a45');
        r(x + 10, y + 6, 3, 6, P.ol); r(x + 11, y + 7, 1, 4, '#6f9a45');
        r(x + 4, y + 6, 8, 3, P.ol); r(x + 5, y + 7, 6, 1, '#6f9a45');
        r(x + 3, y + 2, 3, 6, P.ol); r(x + 4, y + 3, 1, 4, '#6f9a45');
        r(x + 3, y + 1, 7, 4, P.ol); r(x + 4, y + 2, 5, 2, '#8db85a');
        r(x + 7, y + 2, 1, 1, P.ol); r(x + 10, y + 3, 2, 1, P.red);
        break;
      case 'horse':
        quad(x, y, '#b67a45', '#c8935e', '#b67a45');
        r(x + 8, y, 3, 9, P.ol); r(x + 9, y + 1, 2, 8, '#4a2f20');     // 길게 늘어진 갈기
        r(x + 13, y + 5, 3, 3, P.ol); r(x + 14, y + 5, 2, 2, '#8a5a34'); // 길쭉한 주둥이
        r(x + 11, y, 2, 2, P.ol);                                       // 쫑긋한 귀
        r(x, y + 5, 3, 7, P.ol); r(x + 1, y + 6, 1, 5, '#4a2f20');      // 긴 꼬리
        break;
      case 'sheep':
        disc(x + 7, y + 8, 5, P.ol); disc(x + 7, y + 8, 4, P.paper);
        disc(x + 4, y + 7, 3, P.paper); disc(x + 10, y + 7, 3, P.paper);
        r(x + 10, y + 3, 5, 6, P.ol); r(x + 11, y + 4, 3, 4, '#4a4448');
        r(x + 13, y + 5, 1, 1, P.paper);
        r(x + 4, y + 12, 2, 2, P.ol); r(x + 9, y + 12, 2, 2, P.ol);
        break;
      case 'monkey':
        r(x + 4, y + 6, 8, 8, P.ol); r(x + 5, y + 7, 6, 6, '#8a5a3b');
        r(x + 6, y + 9, 4, 3, '#e3c09a');
        r(x + 4, y, 8, 7, P.ol); r(x + 5, y + 1, 6, 5, '#8a5a3b');
        r(x + 6, y + 2, 4, 4, '#e3c09a');
        r(x + 7, y + 3, 1, 1, P.ol); r(x + 9, y + 3, 1, 1, P.ol);
        r(x + 2, y + 2, 3, 3, P.ol); r(x + 11, y + 2, 3, 3, P.ol);
        r(x + 12, y + 9, 3, 1, P.ol); r(x + 14, y + 6, 1, 4, P.ol);
        break;
      case 'rooster':
        r(x + 3, y + 5, 9, 7, P.ol); r(x + 4, y + 6, 7, 5, P.paper);
        r(x + 9, y + 1, 6, 6, P.ol); r(x + 10, y + 2, 4, 4, P.paper);
        r(x + 10, y, 4, 1, P.red); r(x + 15, y + 3, 1, 2, P.yellow);
        r(x + 13, y + 5, 1, 2, P.red); r(x + 12, y + 3, 1, 1, P.ol);
        r(x, y + 2, 4, 5, P.ol); r(x + 1, y + 3, 2, 3, '#3e5f8a');
        r(x + 6, y + 12, 1, 2, P.yellowDark); r(x + 9, y + 12, 1, 2, P.yellowDark);
        break;
      case 'dog':
        quad(x, y, '#d6a167', P.cream, '#d6a167');
        r(x + 9, y + 2, 2, 5, '#8a5a34');
        r(x + 15, y + 5, 1, 1, P.ol);
        r(x, y + 3, 2, 3, P.ol); r(x + 1, y + 2, 1, 2, '#d6a167');
        break;
      case 'pig':
        quad(x, y, '#f0a7b0', '#f6c4ca', '#f0a7b0');
        r(x + 13, y + 4, 3, 3, P.ol); r(x + 14, y + 5, 1, 1, '#d97b8a');
        r(x + 10, y, 2, 2, '#d97b8a');
        r(x, y + 6, 2, 1, '#d97b8a'); r(x + 1, y + 5, 1, 1, '#d97b8a');
        break;
    }
  }

  // 동물원 입구 (위쪽 띠)
  function drawZooTop(now) {
    r(0, 0, W, 48, P.skyLight);
    r(0, 0, W, 14, P.sky);
    // 구름
    const cx = (Math.floor(now / 120) % (W + 30)) - 15;
    r(cx, 8, 12, 3, P.paper); r(cx + 3, 6, 6, 2, P.paper);
    // 나무들
    [10, 40, 140, 168].forEach(function (x, k) {
      disc(x, 30, 9, P.leafDark); disc(x, 29, 8, k % 2 ? P.leaf : P.leafLight);
      r(x - 1, 36, 3, 10, P.woodDark);
    });
    // 입구 아치와 간판
    r(56, 14, 6, 34, P.ol); r(57, 15, 4, 33, P.wood);
    r(118, 14, 6, 34, P.ol); r(119, 15, 4, 33, P.wood);
    box(52, 8, 76, 14, P.yellow);
    r(53, 9, 74, 2, P.yellowLight);
    // 간판 위 발바닥 무늬
    [70, 90, 110].forEach(function (px) {
      disc(px, 16, 3, P.woodDark);
      r(px - 4, 10, 2, 2, P.woodDark); r(px - 1, 9, 2, 2, P.woodDark); r(px + 2, 10, 2, 2, P.woodDark);
    });
    r(0, 46, W, 2, P.leafDark);
  }

  // 우리 12칸 (3줄 × 4칸) 위치
  function penRect(i) {
    const c = i % 3, row = Math.floor(i / 3);
    return { x: 17 + c * 50, y: 52 + row * 35, w: 46, h: 34 };
  }

  // 동물 한 마리를 16×16 작은 캔버스에 한 번만 그려 두고 다시 씀
  const petSprites = {};
  function petSprite(id) {
    if (petSprites[id]) return petSprites[id];
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const prev = ctx;
    ctx = c.getContext('2d');
    drawAnimal(id, 0, 0);
    ctx = prev;
    petSprites[id] = c;
    return c;
  }

  function renderZoo(state, now, dt) {
    if (!ctx) return;
    const Z = LL.Zoo;
    drawZooTop(now);
    r(0, 48, W, H - 48, '#9cc46a');
    for (let y = 52; y < H; y += 9) for (let x = (y % 18) ? 3 : 8; x < W; x += 11) r(x, y, 1, 2, '#86b157');
    Z.PETS.forEach(function (p, i) {
      const pr = penRect(i);
      const lv = state.pets[p.id] || 0;
      const g = Z.GRADES[p.grade];
      // 울타리
      r(pr.x, pr.y, pr.w, pr.h, P.ol);
      r(pr.x + 1, pr.y + 1, pr.w - 2, pr.h - 2, lv ? '#b9d98a' : '#7d9a5a');
      for (let fx = pr.x + 2; fx < pr.x + pr.w - 1; fx += 5) r(fx, pr.y + 1, 2, 4, P.woodLight);
      r(pr.x + 1, pr.y + 3, pr.w - 2, 1, P.woodDark);
      // 등급 표시 (오른쪽 위 작은 칸)
      r(pr.x + pr.w - 9, pr.y + 6, 7, 7, P.ol); r(pr.x + pr.w - 8, pr.y + 7, 5, 5, g.color);
      if (lv) {
        // 동물 (1.5배 크기로, 살짝 들썩임). 미리 그려 둔 16칸 그림을 번지지 않게 키워서 찍음
        const bob = Math.floor(now / 450 + i) % 2;
        ctx.drawImage(petSprite(p.id), pr.x + Math.floor(pr.w / 2) - 12, pr.y + 6 + bob, 24, 24);
        // 레벨 점
        for (let k = 0; k < lv; k++) { r(pr.x + 3 + k * 4, pr.y + pr.h - 5, 3, 3, P.ol); r(pr.x + 4 + k * 4, pr.y + pr.h - 4, 1, 1, P.yellow); }
      } else {
        // 아직 없는 펫: 물음표 팻말
        box(pr.x + 20, pr.y + 9, 14, 13, P.woodLight);
        r(pr.x + 25, pr.y + 11, 4, 1, P.ol); r(pr.x + 28, pr.y + 12, 1, 3, P.ol);
        r(pr.x + 26, pr.y + 15, 2, 2, P.ol); r(pr.x + 26, pr.y + 19, 2, 1, P.ol);
        r(pr.x + 26, pr.y + 22, 2, 6, P.woodDark);
      }
      // 데리고 다니는 펫: 노란 테두리 깜빡임
      if (state.pet === p.id) {
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now / 250);
        r(pr.x - 1, pr.y - 1, pr.w + 2, 2, P.yellow); r(pr.x - 1, pr.y + pr.h - 1, pr.w + 2, 2, P.yellow);
        r(pr.x - 1, pr.y - 1, 2, pr.h + 2, P.yellow); r(pr.x + pr.w - 1, pr.y - 1, 2, pr.h + 2, P.yellow);
        ctx.globalAlpha = 1;
      }
    });
    drawParticles(dt);
  }
  // 뽑은 펫 우리를 반짝이게
  function celebratePet(id) {
    const i = LL.Zoo.PET_IDS.indexOf(id);
    if (i < 0) return;
    const pr = penRect(i);
    sparkleAt(pr.x + pr.w / 2, pr.y + pr.h / 2, 24);
  }

  // ==========================================================
  //  카페거리: 붉은 벽돌 가게 + 카운터 · 원두 자루 · 디저트 진열장 · 테라스
  //    원두 로스팅 레벨 = 원두 자루 수, 디저트 레벨 = 케이크 수,
  //    브런치 레벨 = 테라스 손님 테이블 수 (기본 1개)
  // ==========================================================
  const BRICK = '#b5563f', BRICK_DARK = '#93412f';
  function drawCafeTop(now) {
    r(0, 0, W, 14, P.sky);
    r(0, 14, W, 34, BRICK);
    for (let y = 18, row = 0; y < 48; y += 5, row++) {
      r(0, y, W, 1, BRICK_DARK);
      for (let x = (row % 2) * 6; x < W; x += 12) r(x, y - 4, 1, 4, BRICK_DARK);
    }
    // 간판: 커피잔
    box(64, 3, 52, 15, P.cream);
    r(65, 4, 50, 2, P.paper);
    box(83, 8, 11, 8, P.paper); r(94, 10, 3, 4, P.ol); r(95, 11, 1, 2, P.paper);
    r(85, 9, 7, 2, P.woodDark);
    // 김 (모락모락)
    const k = Math.floor(now / 400) % 3;
    r(86 + k % 2, 5 - (k === 2 ? 1 : 0), 1, 2, P.grayDark); r(89 - k % 2, 4, 1, 2, P.grayDark);
    // 줄무늬 차양
    r(0, 38, W, 9, P.ol);
    for (let x = 0; x < W; x += 12) { r(x, 39, 6, 6, P.red); r(x + 6, 39, 6, 6, P.cream); }
    for (let x = 0; x < W; x += 6) r(x + 1, 45, 4, 2, x % 12 ? P.cream : P.red);
  }
  // 테라스 테이블 위치 (3칸 × 2줄)
  const CAFE_TABLES = [{ x: 32, y: 148 }, { x: 90, y: 148 }, { x: 148, y: 148 }, { x: 32, y: 182 }, { x: 90, y: 182 }, { x: 148, y: 182 }];
  function renderCafe(state, now, dt) {
    if (!ctx) return;
    const Cf = LL.Cafe;
    drawCafeTop(now);
    // 바닥: 크림색 체크 타일
    r(0, 48, W, H - 48, P.tileA);
    for (let y = 48, row = 0; y < 112; y += 8, row++) for (let x = (row % 2) * 8; x < W; x += 16) r(x, y, 8, 8, '#e6d6b4');
    // 테라스 (아래쪽): 나무 바닥
    r(0, 112, W, H - 112, P.floor);
    for (let y = 116; y < H; y += 7) r(0, y, W, 1, P.floorLine);
    r(0, 110, W, 3, P.woodDark);
    // 바리스타 (카운터 뒤)
    drawPerson(58, 66, STAFF[3 % STAFF.length], [P.tealDark, P.teal]);
    // 카운터
    box(6, 62, 96, 20, P.wood);
    r(7, 63, 94, 3, P.woodHi);
    r(7, 72, 94, 1, P.woodDark);
    // 에스프레소 머신 + 김
    box(12, 48, 20, 15, P.grayDark);
    r(13, 49, 18, 3, P.gray);
    r(18, 55, 2, 4, P.ol); r(24, 55, 2, 4, P.ol);
    box(17, 58, 5, 4, P.paper);
    const st = Math.floor(now / 300) % 4;
    ctx.globalAlpha = 0.7;
    r(19, 44 - st, 2, 3, P.paper); r(22, 42 - (st + 2) % 4, 2, 3, P.paper);
    ctx.globalAlpha = 1;
    // 원두 자루 (원두 로스팅 레벨만큼)
    const roast = Cf.level(state, 'roast');
    r(108, 80, 66, 2, P.woodDark);
    for (let k = 0; k < Cf.CFG.MAX_LEVEL; k++) {
      const x = 109 + k * 13, y = 64;
      if (k < roast) {
        box(x, y, 11, 16, '#c9a06a');
        r(x + 1, y + 1, 9, 3, '#a77f4c');
        r(x + 4, y + 7, 3, 4, P.woodDark); r(x + 5, y + 8, 1, 2, '#c9a06a');
      } else {
        r(x + 2, y + 13, 7, 3, '#d9c7a3'); // 빈 자리
      }
    }
    // 디저트 진열장 (디저트 레벨만큼 케이크)
    const dessert = Cf.level(state, 'dessert');
    box(6, 86, 96, 22, P.skyLight);
    r(7, 87, 94, 2, P.paper);
    r(7, 100, 94, 1, P.grayDark);
    r(6, 106, 96, 3, P.woodDark);
    for (let k = 0; k < dessert; k++) {
      const x = 12 + k * 18, y = 92;
      r(x, y + 2, 12, 6, P.ol); r(x + 1, y + 3, 10, 4, P.cream);
      r(x + 1, y + 3, 10, 2, k % 2 ? '#f0a7b0' : '#8a5a34');
      r(x + 5, y, 2, 2, P.red);
    }
    if (!dessert) { r(40, 95, 28, 1, P.gray); }
    // 화분 장식
    smallPlant(112, 106); smallPlant(166, 106);
    // 테라스: 기본 1테이블 + 브런치 레벨만큼
    const tables = Math.min(CAFE_TABLES.length, 1 + Cf.level(state, 'brunch'));
    CAFE_TABLES.forEach(function (t, i) {
      if (i >= tables) return;
      // 파라솔
      r(t.x - 1, t.y - 30, 2, 22, P.grayDark);
      r(t.x - 13, t.y - 34, 26, 5, P.ol);
      for (let px = t.x - 12; px < t.x + 12; px += 6) r(px, t.y - 33, 3, 3, i % 2 ? P.yellow : P.red), r(px + 3, t.y - 33, 3, 3, P.cream);
      // 손님 (살짝 들썩임)
      const bob = Math.floor(now / 700 + i) % 2;
      drawPerson(t.x - 12, t.y - 4 - bob, STAFF[(i + 1) % STAFF.length], [P.woodDark, P.wood]);
      // 테이블과 커피잔
      box(t.x - 8, t.y - 8, 18, 4, P.woodLight);
      r(t.x, t.y - 4, 2, 4, P.woodDark);
      box(t.x + 2, t.y - 12, 5, 4, P.paper);
    });
    drawParticles(dt);
  }
  // 마을 지도의 카페 (벽돌 가게 + 차양 + 테라스 파라솔). 땅 폭 52칸에 맞춤
  function drawTownCafe(l, state, now) {
    r(l.x, l.y + l.h - 14, l.w, 14, P.floor);
    for (let x = l.x; x < l.x + l.w; x += 6) r(x, l.y + l.h - 14, 1, 14, P.floorLine);
    const bx = l.x + 2, by = l.y + 10, bw = 28, bh = 36;
    r(bx - 1, by - 1, bw + 2, bh + 1, P.ol);
    r(bx, by, bw, bh, BRICK);
    for (let y = by + 4; y < by + bh; y += 5) r(bx, y, bw, 1, BRICK_DARK);
    // 차양
    r(bx - 2, by + 12, bw + 4, 6, P.ol);
    for (let x = bx - 1; x < bx + bw + 1; x += 6) { r(x, by + 13, 3, 4, P.red); r(x + 3, by + 13, 3, 4, P.cream); }
    // 간판 · 창문 · 문
    box(bx + 3, by + 2, 22, 8, P.cream); r(bx + 11, by + 4, 5, 4, P.woodDark);
    box(bx + 3, by + 22, 12, 10, P.yellowLight);
    r(bx + 18, by + 24, 9, 12, P.ol); r(bx + 19, by + 25, 7, 11, P.woodDark);
    // 테라스 파라솔과 손님 수 (브런치 레벨)
    const px = l.x + 42;
    r(px, l.y + 22, 1, 22, P.grayDark);
    r(px - 9, l.y + 19, 19, 4, P.ol);
    for (let x = px - 8; x < px + 9; x += 6) { r(x, l.y + 20, 3, 2, P.yellow); r(x + 3, l.y + 20, 3, 2, P.cream); }
    box(px - 6, l.y + 40, 13, 3, P.woodLight);
    // 김 나는 커피
    const k = Math.floor(now / 400) % 2;
    box(px + 1, l.y + 36, 4, 4, P.paper);
    r(px + 2 + k, l.y + 32, 1, 3, P.grayDark);
  }
  // 카페 구매 직후 반짝임
  function celebrateCafe(id) {
    if (id === 'cafeRoast') sparkleAt(140, 72, 22);
    else if (id === 'cafeDessert') sparkleAt(54, 96, 22);
    else if (id === 'cafeBrunch') sparkleAt(90, 150, 26);
    else sparkleAt(90, 90, 40);
  }

  // ==========================================================
  //  아파트: 층마다 4세대. 입주한 세대는 불 켜진 창과 입주민, 빈 세대는 "임대" 종이
  //    리모델링 레벨 = 벽 색과 장식, 관리사무소 레벨 = 왼쪽 아래 작은 경비실
  // ==========================================================
  const APT_WALLS = ['#cfc3ad', '#e3c9a8', '#e8b99a', '#d9a5a0', '#c9a3b8', '#b7a6cf'];
  const APT_CURTAINS = ['#f0a7b0', '#8db85a', '#6fa39b', '#f2c14e', '#9b6bc9', '#5c84b1'];
  function renderApt(state, now, dt) {
    if (!ctx) return;
    const A = LL.Apartment, a = state.apt || A.newApt();
    // 하늘 · 구름 · 바닥
    r(0, 0, W, H, P.skyLight);
    r(0, 0, W, 24, P.sky);
    const cx0 = (Math.floor(now / 150) % (W + 30)) - 15;
    r(cx0, 12, 14, 3, P.paper); r(cx0 + 4, 10, 6, 2, P.paper);
    disc(16, 178, 20, '#86b157'); disc(166, 180, 22, '#86b157');
    r(0, 176, W, 16, '#d6cdb9'); r(0, 176, W, 1, P.grayDark);
    for (let x = 4; x < W; x += 12) r(x, 183, 6, 1, '#bfb49c');
    // 아직 안 지었으면 공사장만 (아래 큰 버튼 "아파트 짓기")
    if (!state.apt) { drawConstruction({ x: 64, y: 116, w: 52, h: 60 }, now); drawParticles(dt); return; }
    // 건물
    const FH = 26, bx = 32, bw = 116, bottom = 176;
    const top = bottom - a.floors * FH - 8;
    const wall = APT_WALLS[Math.min(APT_WALLS.length - 1, a.remodel)];
    r(bx - 1, top - 1, bw + 2, bottom - top + 1, P.ol);
    r(bx, top, bw, bottom - top, wall);
    r(bx, top, bw, 6, P.grayDark); r(bx - 3, top - 2, bw + 6, 3, P.ol); // 옥상 난간
    // 리모델링: 세로 장식 띠
    if (a.remodel >= 2) { r(bx + 2, top + 6, 3, bottom - top - 6, P.paper); r(bx + bw - 5, top + 6, 3, bottom - top - 6, P.paper); }
    for (let f = 0; f < a.floors; f++) {
      const fy = bottom - (f + 1) * FH;
      r(bx, fy + FH - 1, bw, 1, P.ol);
      for (let u = 0; u < A.CFG.UNITS_PER_FLOOR; u++) {
        const idx = f * A.CFG.UNITS_PER_FLOOR + u;
        const wx = bx + 8 + u * 27, wy = fy + 4;
        r(wx - 1, wy - 1, 22, 16, P.ol);
        if (idx < a.units) {
          r(wx, wy, 20, 14, P.yellowLight);
          // 커튼
          const cc = APT_CURTAINS[idx % APT_CURTAINS.length];
          r(wx, wy, 4, 14, cc); r(wx + 16, wy, 4, 14, cc);
          // 입주민 (살짝 움직임)
          const hx = wx + 8 + (Math.floor(now / 900 + idx) % 3 === 0 ? 2 : 0);
          disc(hx + 2, wy + 6, 3, P.skin); r(hx - 1, wy + 3, 6, 2, STAFF[idx % STAFF.length].hair);
          r(hx - 1, wy + 9, 6, 5, STAFF[idx % STAFF.length].shirt);
        } else {
          r(wx, wy, 20, 14, '#6f7d8c');
          r(wx + 1, wy + 1, 18, 2, '#8796a6');
          // 빈 세대: 임대 종이
          box(wx + 6, wy + 4, 8, 7, P.paper); r(wx + 8, wy + 6, 4, 1, P.red); r(wx + 8, wy + 8, 4, 1, P.red);
        }
        // 발코니 난간
        r(wx - 2, wy + 15, 24, 2, P.grayDark);
        for (let k = 0; k < 24; k += 4) r(wx - 2 + k, wy + 17, 1, 3, P.grayDark);
        if (idx < a.units && idx % 3 === 1) { r(wx + 15, wy + 11, 4, 4, P.leaf); r(wx + 16, wy + 14, 2, 1, P.woodDark); }
      }
    }
    // 1층 입구
    r(bx + bw / 2 - 8, bottom - 10, 16, 10, P.ol); r(bx + bw / 2 - 7, bottom - 9, 14, 9, P.skyLight);
    r(bx + bw / 2, bottom - 9, 1, 9, P.ol);
    // 다음 층 공사 중이면 비계(철골) 표시
    if (a.floors < A.CFG.MAX_FLOORS && a.units >= A.maxUnits(state)) {
      const sy = top - FH;
      for (let x = bx; x <= bx + bw; x += 29) r(x, sy, 2, FH, P.yellowDark);
      r(bx, sy, bw + 2, 2, P.yellowDark); r(bx, sy + FH / 2, bw + 2, 1, P.yellowDark);
    }
    // 관리사무소 (왼쪽 아래 경비실). 레벨만큼 깃발 칸
    if (a.manage > 0) {
      box(4, 154, 24, 22, P.paper);
      r(4, 152, 24, 4, P.teal);
      box(8, 160, 10, 8, P.skyLight);
      for (let k = 0; k < a.manage; k++) r(6 + k * 4, 148, 2, 4, P.red);
    }
    // 우편함 (오른쪽 아래)
    box(154, 160, 18, 14, P.blue);
    for (let k = 0; k < 3; k++) r(156 + k * 5, 163, 3, 1, P.ol);
    drawParticles(dt);
  }
  // 아파트 구매·월세 반짝임
  function celebrateApt(id) {
    if (id === 'rent') { for (let k = 0; k < 6; k++) particles.push({ kind: 'coin', x: 50 + k * 16, y: 110, t: -k * 0.08, life: 1.2 }); return; }
    sparkleAt(90, id === 'aptFloor' ? 60 : 120, id === 'aptOpen' ? 40 : 24);
  }

  // ==========================================================
  //  센트럴 역: 역 건물(시계탑) · 승강장 · 선로. 러시아워 동안 기차가 서 있음
  //    노선 레벨 = 행선지 표지판 수, 플랫폼 레벨 = 지붕 길이, 관광 안내소 = 💎 안내소
  // ==========================================================
  function drawClock(cx, cy, rad, now) {
    disc(cx, cy, rad + 1, P.ol); disc(cx, cy, rad, P.paper);
    const a1 = now / 4000, a2 = now / 600;
    for (let k = 1; k < rad - 1; k++) r(cx + Math.round(Math.sin(a1) * k * 0.6), cy - Math.round(Math.cos(a1) * k * 0.6), 1, 1, P.ol);
    for (let k = 1; k < rad; k++) r(cx + Math.round(Math.sin(a2) * k), cy - Math.round(Math.cos(a2) * k), 1, 1, P.red);
  }
  function drawTrain(x, y, now) {
    // 기관차 + 객차 2량 (오른쪽을 봄)
    for (let c = 0; c < 3; c++) {
      const cx = x + c * 48;
      box(cx, y, 46, 22, c === 2 ? P.red : P.teal);
      r(cx + 1, y + 1, 44, 3, c === 2 ? '#d97a62' : P.tealLight);
      for (let w = 0; w < 4; w++) box(cx + 4 + w * 10, y + 6, 8, 7, P.yellowLight);
      disc(cx + 10, y + 23, 3, P.ol); disc(cx + 36, y + 23, 3, P.ol);
    }
    // 기관차 앞 굴뚝 김
    const k = Math.floor(now / 250) % 3;
    ctx.globalAlpha = 0.7;
    r(x + 130, y - 6 - k, 5, 4, P.paper); r(x + 126, y - 11 - k, 4, 3, P.paper);
    ctx.globalAlpha = 1;
  }
  function renderStation(state, now, dt) {
    if (!ctx) return;
    const St = LL.Station, st = state.station;
    // 하늘 · 구름
    r(0, 0, W, H, P.skyLight);
    r(0, 0, W, 20, P.sky);
    const cx0 = (Math.floor(now / 160) % (W + 30)) - 15;
    r(cx0, 10, 14, 3, P.paper); r(cx0 + 4, 8, 6, 2, P.paper);
    // 아래 승강장 · 선로 · 위 승강장
    r(0, 112, W, 18, '#bfb49c'); r(0, 112, W, 2, P.ol); r(0, 127, W, 3, P.yellow);
    r(0, 130, W, 32, '#8d8579');
    for (let x = 2; x < W; x += 8) r(x, 136, 4, 22, P.woodDark);
    r(0, 139, W, 2, P.grayDark); r(0, 152, W, 2, P.grayDark);
    r(0, 162, W, 30, '#bfb49c'); r(0, 162, W, 3, P.yellow);
    if (!st) { drawConstruction({ x: 64, y: 52, w: 52, h: 60 }, now); drawParticles(dt); return; }
    // 역 건물 + 시계탑
    box(18, 46, 144, 66, P.cream);
    r(19, 47, 142, 6, BRICK); r(19, 53, 142, 2, BRICK_DARK);
    box(76, 16, 28, 34, P.cream); r(77, 17, 26, 4, BRICK);
    r(72, 12, 36, 5, P.ol); r(73, 13, 34, 3, BRICK_DARK);
    drawClock(90, 34, 9, now);
    // 아치 창 · 문
    for (let k = 0; k < 4; k++) { const wx = 26 + k * 34; if (k === 2) continue; box(wx, 64, 18, 22, P.skyLight); r(wx + 1, 64, 16, 3, P.paper); }
    box(80, 70, 20, 42, P.woodDark); r(89, 72, 2, 40, P.ol);
    // 행선지 표지판 (노선 레벨 + 1개)
    for (let k = 0; k <= St.level(state, 'lines'); k++) { box(20 + k * 26, 96, 22, 8, P.blue); r(23 + k * 26, 99, 16, 2, P.paper); }
    // 승강장 지붕 (플랫폼 레벨만큼 길어짐)
    const roofW = 60 + St.level(state, 'platform') * 22;
    r(W - roofW, 112, roofW, 3, P.ol);
    for (let x = W - roofW + 4; x < W; x += 22) r(x, 115, 2, 12, P.grayDark);
    // 관광 안내소 (레벨 1부터)
    if (St.level(state, 'tour') > 0) { box(4, 166, 26, 20, P.paper); r(4, 164, 26, 4, P.yellowDark); r(12, 172, 10, 8, '#6fc3e3'); }
    // 기차: 러시아워 동안 정차, 다음 기차가 1주 남으면 들어오는 중
    if (st.rushLeft > 0) drawTrain(12, 128, now);
    else if (st.nextTrainIn <= 1) drawTrain(W - ((now / 12) % (W + 150)), 128, now);
    // 기다리는 사람들 (아래 승강장)
    for (let k = 0; k < 3 + St.level(state, 'tour'); k++) {
      const px = 40 + k * 16, bob = Math.floor(now / 700 + k) % 2;
      const sp = STAFF[(k + 2) % STAFF.length];
      disc(px + 3, 170 - bob, 3, P.skin); r(px, 167 - bob, 6, 2, sp.hair); r(px, 173 - bob, 6, 8, sp.shirt);
    }
    drawParticles(dt);
  }
  function celebrateStation() { sparkleAt(90, 100, 30); }

  // ==========================================================
  //  펫 꾸미기: 펫 그림 위에 씌우는 작은 소품 (능력치 없음)
  //    펫마다 머리(h) · 목(n) · 얼굴(f) · 등(b) 기준점이 다름 (그림 왼쪽 위 기준)
  //    기준점이 없는 펫은 네 발 동물(quad) 기본값
  // ==========================================================
  const DECO_ANCHOR_QUAD = { hat: [12, 1], neck: [11, 8], face: [13, 4], back: [6, 5] };
  const DECO_ANCHORS = {
    rat:     { hat: [11, 4], neck: [11, 11], face: [13, 7], back: [6, 7] },
    rabbit:  { hat: [11, 4], neck: [11, 10], face: [12, 6], back: [6, 8] },
    snake:   { hat: [6, 1],  neck: [6, 6],   face: [7, 2],  back: [8, 6] },
    sheep:   { hat: [12, 3], neck: [11, 9],  face: [13, 5], back: [6, 4] },
    monkey:  { hat: [8, 0],  neck: [8, 7],   face: [9, 3],  back: [8, 8] },
    rooster: { hat: [12, 1], neck: [11, 7],  face: [12, 3], back: [6, 5] }
  };
  // 소품 하나 그리기. (ax, ay) = 기준점 (머리는 머리 꼭대기, 목은 목, 얼굴은 눈, 등은 등 위)
  function drawDecoItem(id, ax, ay) {
    switch (id) {
      case 'straw':   // 밀짚모자
        r(ax - 5, ay - 1, 11, 2, P.ol); r(ax - 4, ay - 1, 9, 1, '#e8c46a');
        r(ax - 3, ay - 4, 7, 3, P.ol); r(ax - 2, ay - 3, 5, 2, '#e8c46a'); r(ax - 2, ay - 2, 5, 1, P.red);
        break;
      case 'beanie':  // 털모자
        r(ax - 3, ay - 4, 7, 5, P.ol); r(ax - 2, ay - 3, 5, 3, P.blue); r(ax - 2, ay - 1, 5, 1, '#8fb0d6');
        r(ax - 1, ay - 6, 3, 2, P.ol); r(ax, ay - 6, 1, 1, P.paper);
        break;
      case 'party':   // 파티 모자 (고깔)
        r(ax - 1, ay - 7, 2, 2, P.yellow);
        r(ax - 1, ay - 5, 3, 2, P.ol); r(ax, ay - 5, 1, 2, '#e0607e');
        r(ax - 2, ay - 3, 5, 2, P.ol); r(ax - 1, ay - 3, 3, 2, '#e0607e'); r(ax - 1, ay - 2, 3, 1, P.yellowLight);
        r(ax - 3, ay - 1, 7, 2, P.ol); r(ax - 2, ay - 1, 5, 1, '#e0607e');
        break;
      case 'crown':   // 왕관
        r(ax - 4, ay - 3, 9, 4, P.ol); r(ax - 3, ay - 2, 7, 2, P.yellow);
        r(ax - 4, ay - 5, 1, 2, P.ol); r(ax, ay - 5, 1, 2, P.ol); r(ax + 4, ay - 5, 1, 2, P.ol);
        r(ax - 3, ay - 4, 1, 1, P.yellow); r(ax, ay - 4, 1, 1, P.yellow); r(ax + 3, ay - 4, 1, 1, P.yellow);
        r(ax, ay - 2, 1, 1, P.red);
        break;
      case 'ribbon':  // 리본
        r(ax - 3, ay - 1, 3, 3, P.ol); r(ax + 1, ay - 1, 3, 3, P.ol);
        r(ax - 2, ay, 1, 1, '#f08aa5'); r(ax + 2, ay, 1, 1, '#f08aa5'); r(ax, ay, 1, 1, '#c0405e');
        break;
      case 'scarf':   // 목도리
        r(ax - 3, ay - 1, 7, 2, P.red); r(ax - 1, ay - 1, 1, 2, P.paper); r(ax + 2, ay - 1, 1, 2, P.paper);
        r(ax - 3, ay + 1, 2, 3, P.red); r(ax - 3, ay + 2, 2, 1, P.paper);
        break;
      case 'bell':    // 방울
        r(ax - 3, ay - 1, 7, 1, P.red);
        r(ax - 1, ay, 3, 3, P.ol); r(ax, ay, 1, 2, P.yellow); r(ax, ay + 2, 1, 1, P.yellowDark);
        break;
      case 'bowtie':  // 나비넥타이
        r(ax - 3, ay - 1, 3, 3, P.ol); r(ax + 1, ay - 1, 3, 3, P.ol);
        r(ax - 2, ay, 1, 1, P.blue); r(ax + 2, ay, 1, 1, P.blue); r(ax, ay, 1, 1, P.ol);
        break;
      case 'glasses': // 동그란 안경 (옆에서 본 모습: 알 하나 + 다리)
        r(ax - 1, ay - 1, 3, 3, P.ol); r(ax, ay, 1, 1, '#cfe6ee'); r(ax - 4, ay, 3, 1, P.ol);
        break;
      case 'shades':  // 선글라스
        r(ax - 1, ay - 1, 3, 2, P.dark); r(ax + 1, ay - 1, 1, 1, '#7a8796'); r(ax - 4, ay - 1, 3, 1, P.dark);
        break;
      case 'cape':    // 작은 망토
        r(ax - 3, ay - 1, 7, 3, P.ol); r(ax - 2, ay, 5, 1, '#9b6bc9');
        r(ax - 4, ay + 2, 3, 3, P.ol); r(ax - 3, ay + 2, 1, 2, '#9b6bc9');
        r(ax + 1, ay - 1, 1, 1, P.yellow);
        break;
      case 'mask':    // 마스크 (눈 아래 코·입을 덮고, 끈은 귀 쪽으로)
        r(ax - 1, ay + 1, 4, 3, P.ol); r(ax, ay + 1, 3, 2, P.paper); r(ax + 1, ay + 2, 1, 1, '#cfe6ee');
        r(ax - 4, ay + 1, 3, 1, P.ol);
        break;
    }
  }
  function decoAnchor(petId, slot) { return (DECO_ANCHORS[petId] || DECO_ANCHOR_QUAD)[slot]; }
  // 펫 그림 + 쓰고 있는 꾸미기 (decoId가 없으면 펫만)
  function drawAnimalWithDeco(petId, decoId, x, y) {
    drawAnimal(petId, x, y);
    const d = decoId && LL.Market ? LL.Market.findPetDeco(decoId) : null;
    if (!d) return;
    const a = decoAnchor(petId, d.slot);
    drawDecoItem(decoId, x + a[0], y + a[1]);
  }
  // 소품만 아이콘으로 (16칸 가운데)
  const DECO_ICON_AT = { hat: [8, 11], neck: [8, 7], face: [9, 8], back: [8, 10] };
  const DECO_ICON_2X = { hat: [4, 7], neck: [4, 3], face: [5, 4], back: [5, 5] }; // 2배로 그릴 때 기준점 (8칸 기준)

  // ==========================================================
  //  마을 장식 12개: (cx, by) = 아래 가운데. 높이 16칸 안
  // ==========================================================
  function drawTownDeco(id, cx, by, now) {
    switch (id) {
      case 'bench':
        r(cx - 7, by - 9, 14, 2, P.ol); r(cx - 6, by - 9, 12, 1, P.woodLight);
        r(cx - 7, by - 5, 14, 2, P.ol); r(cx - 6, by - 5, 12, 1, P.wood);
        r(cx - 6, by - 7, 1, 2, P.ol); r(cx + 5, by - 7, 1, 2, P.ol);
        r(cx - 6, by - 3, 1, 3, P.ol); r(cx + 5, by - 3, 1, 3, P.ol);
        break;
      case 'lamp': {
        const on = Math.floor(now / 900) % 6 !== 0;
        r(cx - 1, by - 11, 2, 11, '#4a4448'); r(cx - 2, by - 2, 4, 2, '#4a4448');
        box(cx - 3, by - 15, 6, 4, on ? P.yellowLight : P.cream);
        break;
      }
      case 'flowers': {
        const cols = [P.red, P.yellow, '#f08aa5', '#9b6bc9', P.paper];
        box(cx - 7, by - 4, 14, 4, P.woodDark);
        r(cx - 6, by - 5, 12, 1, P.leaf);
        for (let k = 0; k < 4; k++) { r(cx - 5 + k * 3, by - 7, 2, 2, cols[k]); r(cx - 5 + k * 3, by - 5, 1, 1, P.leafDark); }
        break;
      }
      case 'bikes':
        r(cx - 7, by - 2, 14, 1, P.grayDark);
        for (let b = 0; b < 2; b++) {
          const x0 = cx - 7 + b * 7, col = b ? P.blue : P.red;
          r(x0, by - 5, 3, 3, P.ol); r(x0 + 1, by - 4, 1, 1, P.paper);
          r(x0 + 4, by - 5, 3, 3, P.ol); r(x0 + 5, by - 4, 1, 1, P.paper);
          r(x0 + 1, by - 7, 5, 1, col); r(x0 + 2, by - 6, 3, 1, col); r(x0 + 4, by - 8, 2, 1, P.ol);
        }
        break;
      case 'busstop':
        r(cx - 7, by - 14, 14, 2, P.ol); r(cx - 6, by - 14, 12, 1, P.teal);
        r(cx - 7, by - 12, 1, 12, P.ol); r(cx + 5, by - 12, 1, 12, P.ol);
        r(cx - 6, by - 12, 6, 7, '#cfe6ee');
        r(cx - 5, by - 4, 9, 1, P.wood);
        r(cx + 6, by - 16, 3, 3, P.blue); r(cx + 7, by - 13, 1, 13, P.ol);
        break;
      case 'balloon': {
        const sw = Math.floor(now / 500) % 2;
        box(cx - 6, by - 5, 12, 4, P.yellow); r(cx - 5, by - 1, 2, 1, P.ol); r(cx + 3, by - 1, 2, 1, P.ol);
        r(cx - 3, by - 10, 1, 5, P.ol); r(cx, by - 12, 1, 7, P.ol); r(cx + 3, by - 10, 1, 5, P.ol);
        disc(cx - 3 - sw, by - 12, 2, P.red); disc(cx + sw, by - 14, 2, P.blue); disc(cx + 3 - sw, by - 12, 2, '#8db85a');
        break;
      }
      case 'banner':
        r(cx - 7, by - 15, 1, 15, P.woodDark); r(cx + 6, by - 15, 1, 15, P.woodDark);
        box(cx - 6, by - 14, 12, 7, P.paper);
        r(cx - 4, by - 12, 8, 1, P.red); r(cx - 3, by - 10, 6, 1, P.red);
        break;
      case 'cherry':
        r(cx - 1, by - 6, 2, 6, P.woodDark);
        disc(cx, by - 10, 5, P.ol); disc(cx, by - 10, 4, '#f4b6c8');
        disc(cx - 2, by - 11, 2, '#f7d4dd'); disc(cx + 2, by - 9, 2, '#e996b0');
        r(cx + 4, by - 3 - Math.floor(now / 400) % 3, 1, 1, '#f4b6c8');
        break;
      case 'snowman':
        disc(cx, by - 4, 4, P.ol); disc(cx, by - 4, 3, P.paper);
        disc(cx, by - 10, 3, P.ol); disc(cx, by - 10, 2, P.paper);
        r(cx - 1, by - 11, 1, 1, P.ol); r(cx + 1, by - 11, 1, 1, P.ol); r(cx, by - 10, 2, 1, '#e08a2e');
        r(cx - 3, by - 7, 6, 1, P.red);
        r(cx - 3, by - 14, 6, 1, P.dark); r(cx - 2, by - 16, 4, 2, P.dark);
        break;
      case 'fountain': {
        const k = Math.floor(now / 250) % 3;
        box(cx - 7, by - 5, 14, 5, P.gray); r(cx - 6, by - 4, 12, 2, '#6fc3e3');
        r(cx - 1, by - 10, 2, 6, P.grayDark); r(cx - 3, by - 11, 6, 1, P.grayDark);
        r(cx - 1, by - 14 + k, 2, 3, '#a8dcef'); r(cx - 4, by - 9 + k, 1, 2, '#a8dcef'); r(cx + 3, by - 9 + (2 - k), 1, 2, '#a8dcef');
        break;
      }
      case 'statue':
        box(cx - 4, by - 5, 8, 5, P.gray);
        r(cx - 2, by - 12, 4, 7, '#8a9a7a'); disc(cx, by - 13, 2, '#8a9a7a');
        r(cx + 2, by - 15, 1, 5, '#8a9a7a'); r(cx - 3, by - 10, 1, 3, '#8a9a7a');
        break;
      case 'clock':
        box(cx - 3, by - 15, 7, 15, P.cream);
        r(cx - 4, by - 16, 9, 2, BRICK_DARK);
        disc(cx + 1, by - 10, 2, P.ol); r(cx + 1, by - 11, 1, 1, P.paper);
        r(cx, by - 4, 2, 4, P.woodDark);
        break;
    }
  }
  // ==========================================================
  //  마을 지도 맨 아래 광장 (시장을 지으면 생김): 장식이 놓이는 작은 공원
  //    왼쪽 = 정류장 모퉁이 · 가운데 = 분수 광장 · 오른쪽 = 축제 모퉁이
  //    장식마다 자리가 정해져 있고, 없는 자리는 흐린 점선으로 비어 보임 (모을수록 공원이 완성)
  //    놓은 장식 수만큼 산책하는 사람이 늘고, 12개를 다 놓으면 광장 아치와 꼬마전구가 켜짐
  //    시장 창 [꾸미기]에서 장식을 눌러 놓기 / 치우기
  // ==========================================================
  const PLAZA_TOP = 274, PLAZA_H = 60;
  const PLAZA_SQ = { x0: 52, x1: 128, y0: PLAZA_TOP + 8, y1: PLAZA_TOP + 56 }; // 가운데 돌 광장
  const PLAZA_SPOTS = {
    busstop: { cx: 18, by: PLAZA_TOP + 24 }, lamp: { cx: 40, by: PLAZA_TOP + 22 },
    bikes: { cx: 21, by: PLAZA_TOP + 52 },   cherry: { cx: 42, by: PLAZA_TOP + 54 },
    clock: { cx: 66, by: PLAZA_TOP + 26 },   statue: { cx: 114, by: PLAZA_TOP + 26 },
    fountain: { cx: 90, by: PLAZA_TOP + 42 }, flowers: { cx: 66, by: PLAZA_TOP + 50 },
    bench: { cx: 114, by: PLAZA_TOP + 50 },
    banner: { cx: 146, by: PLAZA_TOP + 22 }, balloon: { cx: 168, by: PLAZA_TOP + 24 },
    snowman: { cx: 152, by: PLAZA_TOP + 52 }
  };
  function plazaPlaced(state, id) { return !!(LL.Market && LL.Market.isPlaced(state, id)); }
  // 산 장식을 바로 보여 주기: 지도를 광장까지 내리고 그 자리를 반짝이게 (game.js가 마을로 옮긴 뒤 부름)
  function focusTownDeco(state, id) {
    townScroll = townMaxScroll(state);
    const p = PLAZA_SPOTS[id];
    if (!p) return;
    particles.length = 0;
    sparkleAt(p.cx, p.by - 8, 22);
  }
  function drawPlaza(state, now) {
    const T = PLAZA_TOP, S = PLAZA_SQ;
    // 잔디 · 위쪽 보도 · 보도에서 광장으로 들어가는 길
    r(0, T, W, PLAZA_H, '#9cc46a');
    for (let y = T + 8; y < T + PLAZA_H; y += 7) for (let x = (y % 14) ? 3 : 8; x < W; x += 11) r(x, y, 1, 2, '#86b157');
    r(0, T, W, 6, '#d6cdb9'); r(0, T + 6, W, 1, '#c9b894');
    r(84, T + 6, 12, 2, '#e3d6bc');
    // 가운데 돌 광장 (네모 + 타일 줄)
    r(S.x0, S.y0, S.x1 - S.x0, S.y1 - S.y0, '#c9b894');
    r(S.x0 + 1, S.y0 + 1, S.x1 - S.x0 - 2, S.y1 - S.y0 - 2, '#e3d6bc');
    for (let y = S.y0 + 5; y < S.y1 - 2; y += 6) for (let x = S.x0 + ((y % 12) ? 3 : 7); x < S.x1 - 4; x += 9) r(x, y, 4, 1, '#d2c3a4');
    // 분수 자리 둥근 돌
    disc(90, T + 39, 11, '#d2c3a4');
    // 양쪽 모퉁이 흙길
    r(4, T + 30, 44, 3, '#c9a87a'); r(132, T + 30, 44, 3, '#c9a87a');
    const M = LL.Market;
    let placed = 0;
    // 뒤쪽(위)부터 그려야 앞의 장식이 뒤를 가림
    Object.keys(PLAZA_SPOTS).sort(function (a, b) { return PLAZA_SPOTS[a].by - PLAZA_SPOTS[b].by; }).forEach(function (id) {
      const p = PLAZA_SPOTS[id];
      if (plazaPlaced(state, id)) { drawTownDeco(id, p.cx, p.by, now); placed += 1; return; }
      // 빈 자리: 흐린 점선 네모 (뭐가 들어올지 자리만 보임)
      ctx.globalAlpha = 0.45;
      for (let k = 0; k < 12; k += 2) { r(p.cx - 6 + k, p.by - 1, 1, 1, P.ol); r(p.cx - 6 + k, p.by - 8, 1, 1, P.ol); }
      for (let k = 0; k < 8; k += 2) { r(p.cx - 6, p.by - 8 + k, 1, 1, P.ol); r(p.cx + 5, p.by - 8 + k, 1, 1, P.ol); }
      ctx.globalAlpha = 1;
    });
    // 산책하는 사람: 놓은 장식 6개마다 한 명 (최대 2명). 분수 위·아래 길에서 양쪽 장식 사이만 오감
    const walkers = Math.min(2, Math.floor(placed / 6));
    for (let k = 0; k < walkers; k++) {
      const sp = STAFF[(k * 2 + 1) % STAFF.length];
      const span = 30, sx = ((now / (90 + k * 25)) + k * 23) % (span * 2);
      const px = Math.round(74 + (sx < span ? sx : span * 2 - sx)), py = T + [12, 45][k];
      const step = Math.floor(now / 220 + k) % 2;
      disc(px + 2, py, 2, P.skin); r(px, py - 2, 4, 1, sp.hair);
      r(px, py + 2, 5, 5, P.ol); r(px + 1, py + 3, 3, 3, sp.shirt);
      r(px + 1, py + 7, 1, 2 - step, P.ol); r(px + 3, py + 7, 1, 1 + step, P.ol);
    }
    // 12개를 다 놓으면: 광장 입구 아치 + 꼬마전구
    if (placed >= M.TOWN_DECOS.length) {
      r(S.x0 + 4, T + 1, 2, 10, P.woodDark); r(S.x1 - 6, T + 1, 2, 10, P.woodDark);
      box(S.x0 + 14, T - 1, S.x1 - S.x0 - 28, 6, P.yellow);
      for (let k = 0; k < 5; k++) r(S.x0 + 20 + k * 9, T + 1, 5, 1, P.red);
      for (let x = S.x0 + 6; x < S.x1 - 6; x += 5) {
        const on = (Math.floor(now / 350) + x) % 3 !== 0;
        r(x, T + 8 + Math.round(Math.sin((x - S.x0) / 10) * 1.5), 1, 1, on ? P.yellowLight : P.yellowDark);
      }
    }
  }

  // ==========================================================
  //  전통시장: 천막 가판대 3곳 (환전 · 펫 잡화점 · 마을 장식점) + 등불 줄 + 장 보는 사람들
  //    가판대 위에 오늘 진열된 물건이 보이고, 다 팔리면 빈 가판대
  // ==========================================================
  const AWNINGS = [[P.red, P.paper], [P.blue, P.paper], [P.leaf, P.paper]];
  function drawAwning(x, y, w, cols) {
    r(x - 1, y - 1, w + 2, 9, P.ol);
    for (let k = 0; k < w; k += 6) r(x + k, y, Math.min(6, w - k), 6, (k / 6) % 2 ? cols[1] : cols[0]);
    // 물결 끝단
    for (let k = 0; k < w; k += 6) r(x + k + 1, y + 6, 4, 2, (k / 6) % 2 ? cols[1] : cols[0]);
  }
  function drawLantern(x, y, now, k) {
    const glow = (Math.floor(now / 400) + k) % 4 !== 0;
    r(x, y, 1, 2, P.ol);
    r(x - 2, y + 2, 5, 6, P.ol); r(x - 1, y + 3, 3, 4, glow ? '#e8573e' : P.red); r(x, y + 4, 1, 1, P.yellowLight);
    r(x - 1, y + 8, 3, 1, P.yellowDark);
  }
  function renderMarket(state, now, dt) {
    if (!ctx) return;
    const M = LL.Market, m = state.market;
    // 하늘 · 뒤쪽 건물
    r(0, 0, W, H, P.skyLight);
    r(0, 0, W, 16, P.sky);
    const cx0 = (Math.floor(now / 170) % (W + 30)) - 15;
    r(cx0, 8, 14, 3, P.paper); r(cx0 + 4, 6, 6, 2, P.paper);
    box(4, 24, 40, 44, '#d8c3a5'); box(48, 32, 34, 36, '#c9b08e'); box(98, 20, 38, 48, '#d8c3a5'); box(140, 30, 38, 38, '#c9b08e');
    for (let k = 0; k < 4; k++) { r(10 + k * 9, 30, 5, 5, P.skyLight); r(104 + k * 8, 26, 4, 5, P.skyLight); r(146 + k * 8, 36, 4, 4, P.skyLight); }
    // 바닥 (돌길)
    r(0, 112, W, H - 112, '#d8c9a8');
    for (let y = 118; y < H; y += 8) for (let x = (y % 16) ? 0 : 6; x < W; x += 12) r(x, y, 8, 1, '#c4b38f');
    // 짓기 전: 빈 장터 (등불·가판대 없이 뒤쪽 건물과 돌길만)
    if (!m) { drawParticles(dt); return; }
    // 홍보 현수막 (레벨 1부터): 위쪽에 큰 띠
    if (M.level(state, 'banner') > 0) {
      box(30, 4, 120, 10, P.paper);
      r(36, 7, 108, 1, P.red); r(44, 10, 92, 1, P.red);
      if (M.level(state, 'banner') > 1) { r(30, 14, 1, 6, P.ol); r(149, 14, 1, 6, P.ol); }
    }
    // 등불 줄 (가판대 위를 가로지름)
    for (let x = 0; x < W; x++) r(x, 52 + Math.round(Math.sin(x / 28) * 3), 1, 1, P.ol);
    for (let k = 0; k < 8; k++) { const lx = 10 + k * 23; drawLantern(lx, 52 + Math.round(Math.sin(lx / 28) * 3), now, k); }
    // 가판대 3곳
    const ST = [{ x: 4, icon: 'gem' }, { x: 63, icon: 'pet' }, { x: 122, icon: 'town' }];
    ST.forEach(function (st, i) {
      const x = st.x, w = 54;
      // 상인 (가판대 뒤)
      const sp = STAFF[(i * 2 + 1) % STAFF.length], bob = Math.floor(now / 800 + i) % 2;
      disc(x + 27, 84 - bob, 4, P.ol); disc(x + 27, 84 - bob, 3, P.skin); r(x + 24, 80 - bob, 7, 2, sp.hair);
      r(x + 22, 88 - bob, 10, 8, P.ol); r(x + 23, 89 - bob, 8, 7, sp.shirt);
      // 기둥 · 천막
      r(x + 1, 70, 2, 42, P.woodDark); r(x + w - 3, 70, 2, 42, P.woodDark);
      drawAwning(x, 66, w, AWNINGS[i]);
      // 진열대
      box(x, 96, w, 16, P.woodLight); r(x + 1, 97, w - 2, 2, P.woodHi); r(x + 1, 104, w - 2, 1, P.wood);
    });
    // 환전: 남은 💎 묶음만큼 보석 상자
    for (let k = 0; k < m.stock.ex; k++) {
      const gx = 12 + k * 14;
      box(gx, 89, 10, 7, P.woodDark);
      r(gx + 2, 87, 2, 2, '#6fc3e3'); r(gx + 5, 86, 2, 3, '#a8dcef'); r(gx + 7, 88, 1, 1, '#6fc3e3');
      if ((Math.floor(now / 300) + k) % 5 === 0) r(gx + 5, 84, 1, 1, P.paper);
    }
    if (m.stock.ex <= 0) { box(16, 88, 30, 8, P.paper); r(20, 91, 22, 1, P.grayDark); }
    // 펫 잡화점: 진열된 꾸미기
    m.stock.pet.forEach(function (id, k) {
      const d = M.findPetDeco(id), at = DECO_ICON_AT[d.slot];
      drawDecoItem(id, 63 + 6 + k * 12 + (at[0] - 8), 92 + (at[1] - 11));
    });
    // 마을 장식점: 진열된 장식 (3개까지 그림)
    m.stock.town.slice(0, 3).forEach(function (id, k) { drawTownDeco(id, 122 + [10, 44, 27][k], 96, now); }); // 상인 양옆부터
    // 장 보는 사람들: 돌길을 오감
    for (let k = 0; k < 5; k++) {
      const sp = STAFF[k % STAFF.length];
      const span = W + 20, sx = ((now / (60 + k * 13)) + k * 41) % span;
      const px = Math.round(k % 2 ? span - sx - 10 : sx - 10), py = 128 + (k % 3) * 18;
      const step = Math.floor(now / 200 + k) % 2;
      disc(px + 3, py, 3, P.ol); disc(px + 3, py, 2, P.skin); r(px + 1, py - 3, 5, 2, sp.hair);
      r(px, py + 3, 7, 8, P.ol); r(px + 1, py + 4, 5, 6, sp.shirt);
      r(px + 1, py + 11, 2, 3 - step, P.ol); r(px + 4, py + 11, 2, 2 + step, P.ol);
      if (k === 1) { r(px + 6, py + 6, 4, 4, P.ol); r(px + 7, py + 7, 2, 2, P.woodLight); } // 장바구니
    }
    drawParticles(dt);
  }
  function celebrateMarket() { sparkleAt(90, 92, 24); }
  // 마을 지도의 시장: 천막 두 개 + 등불
  function drawTownMarket(l, state, now) {
    r(l.x, l.y, l.w, l.h, '#d8c9a8');
    for (let y = l.y + 4; y < l.y + l.h; y += 8) for (let x = l.x + ((y % 16) ? 1 : 5); x < l.x + l.w; x += 10) r(x, y, 6, 1, '#c4b38f');
    for (let x = l.x; x < l.x + l.w; x++) r(x, l.y + 12 + Math.round(Math.sin((x - l.x) / 9) * 2), 1, 1, P.ol);
    for (let k = 0; k < 4; k++) { const lx = l.x + 6 + k * 13; drawLantern(lx, l.y + 12 + Math.round(Math.sin((lx - l.x) / 9) * 2), now, k); }
    [[l.x + 3, AWNINGS[0]], [l.x + 27, AWNINGS[1]]].forEach(function (t) {
      r(t[0] + 1, l.y + 30, 1, 18, P.woodDark); r(t[0] + 20, l.y + 30, 1, 18, P.woodDark);
      drawAwning(t[0], l.y + 26, 22, t[1]);
      box(t[0], l.y + 42, 22, 8, P.woodLight);
    });
    // 오늘 💎이 남아 있으면 반짝
    if (state.market.stock.ex > 0 && Math.floor(now / 300) % 3) { r(l.x + 10, l.y + 39, 2, 3, '#6fc3e3'); r(l.x + 13, l.y + 40, 2, 2, '#a8dcef'); }
    const sp = STAFF[3], bob = Math.floor(now / 600) % 2;
    disc(l.x + 26, l.y + 52 - bob, 2, P.skin); r(l.x + 24, l.y + 54 - bob, 4, 5, sp.shirt);
  }

  // ==========================================================
  //  마을 지도: 3칸 폭, 줄이 늘어나면 아래로 자람 (위아래로 밀어서 봄)
  //    1줄: 오피스 · 카페 · 병원 / 2줄: 동물원 · 아파트 · 역
  //    3줄 (역을 지으면 열림): 전통시장 · 준비 중(다음 구역 자리) · 빈 땅
  //    시장을 지으면 맨 아래에 광장 (마을 장식이 놓임)
  //  건물을 누르면 그 구역으로 들어가요 (누른 위치는 townHit으로 확인)
  //  구역을 더 넣을 때: 여기 한 줄 + 아래 renderTown에 그림 + townRows 조건
  // ==========================================================
  const TOWN_LOTS = [
    { id: 'office',   row: 1, x: 3,   y: 46,  w: 52, h: 62 },
    { id: 'cafe',     row: 1, x: 64,  y: 46,  w: 52, h: 62 },
    { id: 'hospital', row: 1, x: 125, y: 46,  w: 52, h: 62 },
    { id: 'zoo',      row: 2, x: 3,   y: 128, w: 52, h: 60 },
    { id: 'apt',      row: 2, x: 64,  y: 128, w: 52, h: 60 },
    { id: 'station',  row: 2, x: 125, y: 128, w: 52, h: 60 },
    { id: 'market',   row: 3, x: 3,   y: 210, w: 52, h: 60 },
    { id: 'empty1',   row: 3, x: 64,  y: 210, w: 52, h: 60 },
    { id: 'empty2',   row: 3, x: 125, y: 210, w: 52, h: 60 },
    { id: 'plaza',    row: 4, x: 0,   y: 274, w: 180, h: 60 }   // 광장 (시장을 지으면). 누르면 시장 창 [꾸미기]
  ];
  // 보이는 줄 수: 역을 지으면 3줄
  function townRows(state) { return state && state.station ? 3 : 2; }
  function townLots(state) { const n = townRows(state); return TOWN_LOTS.filter(function (l) { return l.id === 'plaza' ? !!(state && state.market) : l.row <= n; }); }
  // 지도 전체 높이와 스크롤 (그림 좌표)
  let townScroll = 0;
  // 시장을 지으면 맨 아래 광장(PLAZA_H)만큼 더 길어짐
  function townHeight(state) { return townRows(state) >= 3 ? (state.market ? PLAZA_TOP + PLAZA_H : 274) : H; }
  function townMaxScroll(state) { return Math.max(0, townHeight(state) - H); }
  function scrollTown(state, dy) {
    townScroll = Math.max(0, Math.min(townMaxScroll(state), townScroll + dy));
    return townScroll;
  }
  // 그릴 때는 정수 칸으로 (소수 칸만큼 옮기면 캔버스가 픽셀을 뭉개서 끌 때 흐려 보임)
  function getTownScroll() { return Math.round(townScroll); }
  function townHit(cx, cy, state) {
    const y = cy + townScroll;
    const lot = townLots(state).find(function (l) { return cx >= l.x && cx < l.x + l.w && y >= l.y && y < l.y + l.h; });
    return lot ? lot.id : null;
  }
  // 빈 땅 (다음다음 구역 자리): 잔디 · 울타리 · 팻말
  function drawEmptyLot(l) {
    r(l.x, l.y, l.w, l.h, '#b5d488');
    for (let x = l.x + 2; x < l.x + l.w - 2; x += 6) r(x, l.y + l.h - 12, 2, 8, P.woodLight);
    r(l.x + 2, l.y + l.h - 9, l.w - 4, 1, P.woodDark);
    box(l.x + l.w / 2 - 8, l.y + 18, 16, 12, P.woodLight);
    r(l.x + l.w / 2 - 1, l.y + 30, 2, 10, P.woodDark);
    r(l.x + l.w / 2 - 2, l.y + 21, 4, 1, P.ol); r(l.x + l.w / 2 + 1, l.y + 22, 1, 3, P.ol); r(l.x + l.w / 2 - 1, l.y + 26, 2, 1, P.ol);
  }
  // 마을 지도의 역: 작은 역 건물(시계탑) + 선로, 러시아워면 기차
  function drawTownStation(l, state, now) {
    r(l.x, l.y + l.h - 14, l.w, 14, '#8d8579');
    r(l.x, l.y + l.h - 10, l.w, 1, P.grayDark); r(l.x, l.y + l.h - 5, l.w, 1, P.grayDark);
    box(l.x + 6, l.y + 22, 40, 24, P.cream); r(l.x + 7, l.y + 23, 38, 3, BRICK);
    box(l.x + 20, l.y + 8, 12, 16, P.cream); r(l.x + 19, l.y + 6, 14, 3, BRICK_DARK);
    drawClock(l.x + 26, l.y + 16, 4, now);
    box(l.x + 22, l.y + 34, 8, 12, P.woodDark);
    if (state.station.rushLeft > 0) {
      box(l.x + 2, l.y + l.h - 16, 22, 9, P.teal); box(l.x + 24, l.y + l.h - 16, 22, 9, P.red);
      for (let k = 0; k < 4; k++) r(l.x + 5 + k * 10, l.y + l.h - 14, 5, 3, P.yellowLight);
    }
  }

  // 층이 있는 건물 (층마다 창문 줄 하나)
  function building(cx, bottom, stories, wall, wallDark, roof, now, lit) {
    const w = 40, sh = 10, h = stories * sh + 6;
    const x = cx - w / 2, y = bottom - h;
    r(x - 1, y - 1, w + 2, h + 1, P.ol);
    r(x, y, w, h, wall);
    r(x, y, w, 4, roof);                        // 지붕 띠
    for (let k = 0; k < stories; k++) {
      const wy = bottom - (k + 1) * sh + 2;
      r(x, wy + sh - 3, w, 1, wallDark);        // 층 구분선
      for (let c = 0; c < 4; c++) {
        const on = lit && ((k * 4 + c + Math.floor(now / 1500)) % 5 !== 0);
        r(x + 4 + c * 9, wy, 5, 5, P.ol);
        r(x + 5 + c * 9, wy + 1, 3, 3, on ? P.yellowLight : P.skyLight);
      }
    }
    r(cx - 4, bottom - 7, 8, 7, P.ol); r(cx - 3, bottom - 6, 6, 6, P.woodDark); // 문
    return { x: x, y: y, w: w };
  }

  function renderTown(state, now, dt) {
    if (!ctx) return;
    // 지도가 화면보다 길면 위아래로 밀어서 봄 (townScroll만큼 위로 올려 그림)
    townScroll = Math.max(0, Math.min(townMaxScroll(state), townScroll));
    const TH = townHeight(state);
    r(0, 0, W, H, '#9cc46a');
    ctx.save();
    ctx.translate(0, -Math.round(townScroll)); // 정수 칸만큼만 (흐려지지 않게)
    // 하늘과 언덕
    r(0, 0, W, 44, P.skyLight);
    r(0, 0, W, 14, P.sky);
    disc(30, 46, 22, '#86b157'); disc(150, 48, 26, '#86b157'); disc(95, 50, 20, '#9cc46a');
    const cx0 = (Math.floor(now / 140) % (W + 30)) - 15;
    r(cx0, 10, 12, 3, P.paper); r(cx0 + 3, 8, 6, 2, P.paper);
    // 잔디
    r(0, 40, W, TH - 40, '#9cc46a');
    for (let y = 44; y < TH; y += 9) for (let x = (y % 18) ? 3 : 8; x < W; x += 11) r(x, y, 1, 2, '#86b157');
    // 길: 가로 (줄 사이마다) · 세로 2줄 (3칸 사이)
    const roadsY = townRows(state) >= 3 ? [111, 193] : [111];
    roadsY.forEach(function (ry) {
      r(0, ry, W, 15, '#d6cdb9'); r(0, ry + 2, W, 11, P.grayDark);
      for (let x = 2; x < W; x += 10) r(x, ry + 7, 5, 1, P.cream);
    });
    [55, 116].forEach(function (rx) {
      r(rx, 40, 9, TH - 40, '#d6cdb9'); r(rx + 1, 40, 7, TH - 40, P.grayDark);
      for (let y = 44; y < TH; y += 10) r(rx + 4, y, 1, 5, P.cream);
      roadsY.forEach(function (ry) { r(rx + 1, ry + 2, 7, 11, P.grayDark); });
    });

    const lots = {};
    townLots(state).forEach(function (l) { lots[l.id] = l; });
    // 오피스: 층 수만큼 높아짐
    const lo = lots.office;
    r(lo.x, lo.y + lo.h - 6, lo.w, 6, '#d6cdb9');
    building(lo.x + lo.w / 2, lo.y + lo.h - 6, state.floors, '#d9a066', '#b97d47', P.woodDark, now, true);
    // 병원: 병동 수만큼 높아짐 (열기 전에는 잠긴 땅)
    const lh = lots.hospital, h = state.hospital;
    if (h) {
      r(lh.x, lh.y + lh.h - 6, lh.w, 6, '#d6cdb9');
      const b = building(lh.x + lh.w / 2, lh.y + lh.h - 6, h.wards, P.paper, '#c3e0d8', '#7cc0ad', now, true);
      box(lh.x + lh.w / 2 - 5, b.y - 9, 10, 9, P.paper);
      r(lh.x + lh.w / 2 - 1, b.y - 7, 2, 6, P.red); r(lh.x + lh.w / 2 - 3, b.y - 5, 6, 2, P.red);
      // 응급 환자가 있으면 구급차
      if (h.queue && h.queue.length) {
        const ax = lh.x + 4, ay = lh.y + lh.h - 13;
        box(ax, ay, 14, 7, P.paper); r(ax + 9, ay + 1, 4, 3, P.skyLight); r(ax + 3, ay + 2, 3, 3, P.red);
        r(ax + 2, ay + 7, 3, 2, P.ol); r(ax + 9, ay + 7, 3, 2, P.ol);
        if (Math.floor(now / 300) % 2) r(ax + 5, ay - 2, 3, 2, P.red);
      }
    } else drawLocked(lh.x, lh.y, lh.w, lh.h);
    // 동물원: 대기업이면 열림
    const lz = lots.zoo;
    if (LL.Zoo.unlocked(state)) {
      r(lz.x, lz.y, lz.w, lz.h, '#b9d98a');
      for (let fx = lz.x; fx < lz.x + lz.w; fx += 5) { r(fx, lz.y + 2, 2, 6, P.woodLight); r(fx, lz.y + lz.h - 8, 2, 6, P.woodLight); }
      r(lz.x, lz.y + 4, lz.w, 1, P.woodDark); r(lz.x, lz.y + lz.h - 6, lz.w, 1, P.woodDark);
      disc(lz.x + 10, lz.y + 20, 7, P.leafDark); disc(lz.x + 10, lz.y + 19, 6, P.leaf); r(lz.x + 9, lz.y + 26, 2, 5, P.woodDark);
      disc(lz.x + lz.w - 9, lz.y + 22, 6, P.leafDark); disc(lz.x + lz.w - 9, lz.y + 21, 5, P.leafLight); r(lz.x + lz.w - 10, lz.y + 27, 2, 4, P.woodDark);
      // 가진 펫 몇 마리가 우리 안에 보임
      const owned = LL.Zoo.PET_IDS.filter(function (id) { return state.pets[id]; }).slice(0, 3);
      owned.forEach(function (id, k) {
        const bob = Math.floor(now / 500 + k) % 2;
        drawAnimal(id, lz.x + 6 + k * 13, lz.y + 30 + (k % 2) * 6 + bob);
      });
      if (!owned.length) { box(lz.x + 19, lz.y + 24, 14, 12, P.woodLight); r(lz.x + 25, lz.y + 27, 2, 4, P.ol); r(lz.x + 25, lz.y + 32, 2, 1, P.ol); }
    } else drawLocked(lz.x, lz.y, lz.w, lz.h);
    // 카페거리: 개업하면 벽돌 가게, 열 수 있으면 공사장(곧 개업), 아니면 잠김
    const ls = lots.cafe;
    if (state.cafe) drawTownCafe(ls, state, now);
    else if (LL.Cafe.unlocked(state)) drawConstruction(ls, now);
    else drawLocked(ls.x, ls.y, ls.w, ls.h);
    // 아파트: 지으면 층 수만큼 높아지는 아파트, 지을 수 있으면 공사장, 아니면 잠김
    const la = lots.apt;
    if (state.apt) drawTownApt(la, state, now);
    else if (LL.Apartment && LL.Apartment.unlocked(state)) drawConstruction(la, now);
    else drawLocked(la.x, la.y, la.w, la.h);
    // 센트럴 역: 지으면 역 건물, 지을 수 있으면 공사장, 아니면 잠김
    const lt = lots.station;
    if (state.station) drawTownStation(lt, state, now);
    else if (LL.Station && LL.Station.unlocked(state)) drawConstruction(lt, now);
    else drawLocked(lt.x, lt.y, lt.w, lt.h);
    // 3줄: 전통시장 · 준비 중(다음 구역 자리) · 빈 땅
    if (lots.market) {
      const lm = lots.market;
      if (state.market) drawTownMarket(lm, state, now);
      else if (LL.Market.unlocked(state)) drawConstruction(lm, now);
      else drawLocked(lm.x, lm.y, lm.w, lm.h);
      drawConstruction(lots.empty1, now);
      drawEmptyLot(lots.empty2);
    }
    // 시장을 지으면 맨 아래 광장 (마을 장식)
    if (state.market) drawPlaza(state, now);
    drawParticles(dt);
    ctx.restore();
  }
  // 공사장 (크레인 · 상자 · 줄무늬 바리케이드). 땅 폭 52칸
  function drawConstruction(ls, now) {
    r(ls.x, ls.y, ls.w, ls.h, '#c9a87a');
    for (let k = 0; k < 5; k++) r(ls.x + 4 + k * 9, ls.y + 40, 6, 1, '#a88a60');
    crate(ls.x + 5, ls.y + 34, 14, 11); crate(ls.x + 12, ls.y + 26, 12, 9);
    // 크레인
    r(ls.x + 38, ls.y + 8, 3, 42, P.yellowDark); r(ls.x + 20, ls.y + 8, 28, 3, P.yellowDark);
    const sway = Math.floor(now / 600) % 2;
    r(ls.x + 24 + sway, ls.y + 11, 1, 12, P.ol); box(ls.x + 21 + sway, ls.y + 23, 7, 5, P.box);
    // 줄무늬 바리케이드
    r(ls.x + 3, ls.y + ls.h - 9, ls.w - 6, 5, P.ol);
    for (let x = ls.x + 4; x < ls.x + ls.w - 4; x += 6) { r(x, ls.y + ls.h - 8, 3, 3, P.yellow); r(x + 3, ls.y + ls.h - 8, 3, 3, P.dark); }
  }
  // 마을 지도의 아파트: 층 수만큼 높아지고, 입주한 세대만 창에 불이 켜짐
  function drawTownApt(l, state, now) {
    const A = LL.Apartment, a = state.apt;
    r(l.x, l.y + l.h - 6, l.w, 6, '#d6cdb9');
    const bottom = l.y + l.h - 6, sh = 9, w = 36, x = l.x + (l.w - w) / 2;
    const y = bottom - a.floors * sh - 4;
    r(x - 1, y - 1, w + 2, bottom - y + 1, P.ol);
    r(x, y, w, bottom - y, APT_WALLS[Math.min(APT_WALLS.length - 1, a.remodel)]);
    r(x, y, w, 3, P.grayDark);
    for (let f = 0; f < a.floors; f++) {
      const wy = bottom - (f + 1) * sh + 2;
      r(x, wy + sh - 3, w, 1, P.ol);
      for (let u = 0; u < A.CFG.UNITS_PER_FLOOR; u++) {
        const on = f * A.CFG.UNITS_PER_FLOOR + u < a.units;
        r(x + 3 + u * 8, wy, 5, 4, P.ol);
        r(x + 4 + u * 8, wy + 1, 3, 2, on ? P.yellowLight : '#6f7d8c');
      }
    }
    r(l.x + l.w / 2 - 3, bottom - 5, 6, 5, P.ol);
  }
  // 마을에서 수익이 들어올 때: 오피스·병원 건물 위로 동전
  function spawnTownIncome(state) {
    const lo = TOWN_LOTS[0], lh = TOWN_LOTS[2];
    particles.push({ kind: 'coin', x: lo.x + lo.w / 2, y: 70, t: 0, life: 1.1 });
    if (state.hospital) particles.push({ kind: 'coin', x: lh.x + lh.w / 2, y: 70, t: -0.1, life: 1.1 });
  }

  // ==========================================================
  //  데리고 다니는 펫: 보고 있는 구역 바닥을 돌아다님
  //    area: 펫이 다닐 수 있는 칸 (그림 왼쪽 위 좌표 기준)
  // ==========================================================
  const PET_AREAS = {
    office:   [{ x0: 70, x1: 94, y0: 58, y1: 124 }],
    hospital: [{ x0: 70, x1: 94, y0: 58, y1: 124 }],
    cafe:     [{ x0: 110, x1: 160, y0: 84, y1: 96 }],     // 카페에서는 카운터 옆 빈자리
    apt:      [{ x0: 30, x1: 140, y0: 162, y1: 166 }],    // 아파트에서는 앞 보도를 산책
    station:  [{ x0: 20, x1: 150, y0: 168, y1: 174 }],    // 역에서는 아래 승강장
    market:   [{ x0: 20, x1: 150, y0: 166, y1: 176 }],    // 시장에서는 돌길
    town:     [{ x0: 18, x1: 146, y0: 108, y1: 108 }]   // 마을에서는 가로 길을 따라 산책
  };
  const walker = { zone: '', x: 0, y: 0, tx: 0, ty: 0, wait: 0, flip: false };
  function pickPetTarget(zone) {
    const list = PET_AREAS[zone];
    const a = list[Math.floor(Math.random() * list.length)];
    walker.tx = a.x0 + Math.random() * (a.x1 - a.x0);
    walker.ty = a.y0 + Math.random() * (a.y1 - a.y0);
  }
  function drawPet(state, zone, now, dt) {
    if (!ctx || !state.pet || !state.pets || !state.pets[state.pet] || !PET_AREAS[zone]) return;
    if (walker.zone !== zone) {
      walker.zone = zone;
      const a = PET_AREAS[zone][0];
      walker.x = walker.tx = Math.round(a.x0 + (a.x1 - a.x0) / 2);
      walker.y = walker.ty = Math.round(a.y0 + (a.y1 - a.y0) / 2);
      walker.wait = 1;
    }
    const dx = walker.tx - walker.x, dy = walker.ty - walker.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    let moving = false;
    if (dist < 0.6) {
      walker.wait -= dt;
      if (walker.wait <= 0) { pickPetTarget(zone); walker.wait = 1 + Math.random() * 2; }
    } else {
      const step = Math.min(dist, 14 * dt);
      walker.x += dx / dist * step; walker.y += dy / dist * step;
      if (Math.abs(dx) > 0.3) walker.flip = dx < 0;
      moving = true;
    }
    const hop = moving ? (Math.floor(now / 160) % 2) : 0;
    const oy = zone === 'town' ? Math.round(townScroll) : 0; // 마을 지도를 밀어 봤으면 그만큼 위로
    const x = Math.round(walker.x), y = Math.round(walker.y) - hop - oy;
    // 그림자
    ctx.globalAlpha = 0.25; r(x + 3, Math.round(walker.y) - oy + 13, 11, 2, P.dark); ctx.globalAlpha = 1;
    ctx.save();
    const deco = LL.Market ? LL.Market.wornBy(state, state.pet) : '';
    if (walker.flip) { ctx.translate(x + 16, y); ctx.scale(-1, 1); drawAnimalWithDeco(state.pet, deco, 0, 0); }
    else drawAnimalWithDeco(state.pet, deco, x, y);
    ctx.restore();
  }

  // ---------- 한 프레임 전체 그리기 ----------
  // floor: 지금 보고 있는 층 (0 = 1층)
  function render(state, now, dt, floor) {
    if (!ctx) return;
    floor = floor || 0;
    const n = countOnFloor(state, floor);
    const hasRoom = state.employees < state.floors * DESK_SLOTS.length;
    drawWall(now, floor);
    drawFloor();
    drawLighting();
    // 러그 → 빈자리 → 책상(뒷줄부터) 순서로 그려야 겹침이 자연스럽습니다
    for (let i = 0; i < n; i++) drawRug(DESK_SLOTS[i]);
    // 다음 직원이 이 층에 앉을 차례일 때만 빈자리 표시
    if (hasRoom && n < DESK_SLOTS.length && state.employees >= floor * DESK_SLOTS.length) {
      drawEmptySlot(DESK_SLOTS[n], now);
    }
    // 층마다 직원 생김새가 겹치지 않도록 순서를 2칸씩 밀어 줌
    const tired = state.condition < 30;
    for (let i = 0; i < n; i++) {
      const idx = floor * DESK_SLOTS.length + i;
      const role = state.staffRoles ? state.staffRoles[idx] : 'dev';
      const lv = LL.Economy.staffLevel((state.staffXp && state.staffXp[idx]) || 0);
      drawWorkstation(DESK_SLOTS[i], i + floor * 2, state.deskLevel, now, role, tired, lv);
    }
    drawRooms(state, now, floor);
    drawParticles(dt);
  }

  // ---------- 시작 화면 그림 (180×320, 노을 진 마을) ----------
  //   위쪽 하늘에는 제목 글자가 HTML로 올라가므로 비워 둠
  //   별·창문 불빛이 반짝이고, 직원과 펫이 길을 걷고, 차가 지나감
  const TITLE_SKY = [
    ['#2b2350', 0], ['#3a2c5f', 46], ['#4d3670', 92], ['#6e4277', 128], ['#9a5279', 156],
    ['#c9677a', 178], ['#e8876f', 196], ['#f4ad6b', 210], ['#f7cf7a', 222]
  ];
  // 별 자리 (매번 같은 자리에 오도록 계산으로 만듦)
  const TITLE_STARS = [];
  for (let i = 0; i < 46; i++) {
    TITLE_STARS.push({ x: Math.floor((Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 176) + 2,
      y: Math.floor((Math.sin(i * 78.233) * 12543.123 % 1 + 1) % 1 * 150) + 4, big: i % 9 === 0 });
  }
  // 길을 걷는 사람들: x 위치, 방향, 생김새, 속도
  const titleWalkers = [
    { x: 20, dir: 1, look: 0, speed: 9 },
    { x: 120, dir: -1, look: 4, speed: 7 },
    { x: 70, dir: 1, look: 5, speed: 8, pet: 'dog' }
  ];
  function titleWalker(x, foot, look, step, dir) {
    const s = STAFF[look];
    // 다리 (번갈아 앞뒤로)
    r(x - 3, foot - 5, 2, 5, P.ol); r(x + 1, foot - 5, 2, 5, P.ol);
    if (step) { r(x - 4, foot - 1, 2, 1, P.ol); r(x + 2, foot - 2, 2, 1, P.ol); }
    else { r(x - 2, foot - 2, 2, 1, P.ol); r(x + 1, foot - 1, 2, 1, P.ol); }
    // 몸통
    r(x - 4, foot - 11, 8, 7, P.ol); r(x - 3, foot - 10, 6, 5, s.shirt);
    if (s.tie) r(x - 1 + dir, foot - 10, 1, 4, s.tie);
    // 머리
    r(x - 4, foot - 18, 8, 8, P.ol); r(x - 3, foot - 17, 6, 6, P.skin);
    r(x - 3, foot - 17, 6, 2, s.hair);
    if (s.style === 'long' || s.style === 'bob') r(x - 3 - (dir > 0 ? 0 : -5), foot - 15, 1, 3, s.hair);
    r(x + (dir > 0 ? 1 : -2), foot - 14, 1, 1, P.ol); // 눈 (걷는 쪽을 봄)
  }
  function renderTitle(canvas, now, dt) {
    const prev = ctx;
    ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const TW = 180, TH = 320;
    // 1) 하늘: 위는 밤, 아래로 갈수록 노을. 경계는 체크무늬로 섞음
    TITLE_SKY.forEach(function (b, i) {
      const end = i + 1 < TITLE_SKY.length ? TITLE_SKY[i + 1][1] : 252;
      r(0, b[1], TW, end - b[1], b[0]);
      if (i + 1 < TITLE_SKY.length) for (let x = 0; x < TW; x += 4) r(x + (i % 2) * 2, end - 1, 2, 1, b[0]);
    });
    // 2) 별 (몇 개씩 번갈아 반짝)
    TITLE_STARS.forEach(function (st, i) {
      if ((i + Math.floor(now / 450)) % 6 === 0) return;
      r(st.x, st.y, 1, 1, st.y < 90 ? P.cream : '#f6c9b8');
      if (st.big && (i + Math.floor(now / 700)) % 3 === 0) { r(st.x - 1, st.y, 3, 1, P.yellowLight); r(st.x, st.y - 1, 1, 3, P.yellowLight); }
    });
    // 3) 달
    disc(150, 150, 9, '#f6c98a'); disc(150, 150, 8, P.yellowLight); disc(147, 147, 2, '#f6dc94'); disc(153, 153, 1, '#f6dc94');
    // 4) 먼 빌딩 실루엣
    const far = [[0, 22, 40], [20, 16, 28], [34, 20, 50], [52, 14, 34], [64, 22, 44], [84, 18, 30], [100, 24, 52], [122, 16, 36], [136, 22, 46], [156, 26, 38]];
    far.forEach(function (f, i) {
      const top = 252 - f[2] - 6;
      r(f[0], top, f[1], 252 - top, '#5a3f6b');
      for (let wy = top + 4; wy < 246; wy += 7) for (let wx = f[0] + 3; wx < f[0] + f[1] - 3; wx += 5) {
        if ((wx * 7 + wy * 3 + i + Math.floor(now / 2000)) % 5 === 0) r(wx, wy, 2, 2, '#f7cf7a');
      }
    });
    // 5) 우리 마을: 왼쪽 오피스(5층) · 가운데 동물원 · 오른쪽 병원
    const ob = building(30, 252, 5, '#d9a066', '#b97d47', P.woodDark, now, true);
    box(ob.x + 12, ob.y - 8, 16, 7, P.yellow);                       // 옥상 간판
    r(ob.x + 15, ob.y - 6, 2, 3, P.ol); r(ob.x + 15, ob.y - 4, 4, 1, P.ol); r(ob.x + 21, ob.y - 6, 2, 3, P.ol); r(ob.x + 21, ob.y - 4, 4, 1, P.ol);
    const hb = building(150, 252, 3, P.paper, '#c3e0d8', '#7cc0ad', now, true);
    box(150 - 5, hb.y - 9, 10, 9, P.paper);
    r(150 - 1, hb.y - 7, 2, 6, P.red); r(150 - 3, hb.y - 5, 6, 2, P.red);
    // 동물원 마당
    r(52, 232, 76, 20, P.ol); r(53, 233, 74, 19, '#9cc46a');
    for (let fx = 53; fx < 127; fx += 5) r(fx, 233, 2, 5, P.woodLight);
    r(53, 235, 74, 1, P.woodDark);
    disc(64, 222, 9, P.leafDark); disc(64, 221, 8, P.leaf); disc(61, 218, 3, P.leafLight); r(63, 229, 3, 6, P.woodDark);
    disc(118, 224, 7, P.leafDark); disc(118, 223, 6, P.leafLight); r(117, 229, 3, 5, P.woodDark);
    const bob = Math.floor(now / 500) % 2;
    drawAnimal('rabbit', 74, 237 + bob);
    drawAnimal('tiger', 90, 237 + (1 - bob));
    drawAnimal('sheep', 106, 237 + bob);
    // 6) 인도와 가로등
    r(0, 252, TW, 1, P.ol); r(0, 253, TW, 10, '#d6cdb9');
    for (let x = 0; x < TW; x += 12) r(x, 257, 1, 6, '#c4b9a3');
    [10, 90, 170].forEach(function (lx) {
      ctx.globalAlpha = 0.25 + 0.05 * (Math.floor(now / 600) % 2);
      disc(lx, 226, 9, P.yellowLight);
      ctx.globalAlpha = 1;
      r(lx - 1, 226, 2, 36, P.ol);
      box(lx - 3, 222, 6, 5, P.yellowLight);
    });
    // 7) 걷는 사람과 펫 (화면 밖으로 나가면 반대편에서 다시 들어옴)
    titleWalkers.forEach(function (w) {
      w.x += w.dir * w.speed * dt;
      if (w.x > TW + 12) w.x = -12;
      if (w.x < -12) w.x = TW + 12;
      const step = Math.floor(now / 220 + w.speed) % 2;
      titleWalker(Math.round(w.x), 262, w.look, step, w.dir);
      if (w.pet) {
        const px = Math.round(w.x - w.dir * 14);
        drawAnimal(w.pet, px - 8, 249 + step);
      }
    });
    // 8) 찻길과 지나가는 차
    r(0, 263, TW, 1, P.ol); r(0, 264, TW, 28, '#5b5260');
    for (let x = 4; x < TW; x += 16) r(x, 277, 8, 2, '#f2e3b8');
    const carX = Math.round((now / 35) % (TW + 60)) - 30;
    box(carX, 269, 22, 8, P.red); r(carX + 4, 266, 12, 4, P.ol); r(carX + 5, 267, 10, 3, P.skyLight);
    r(carX + 3, 276, 4, 3, P.ol); r(carX + 15, 276, 4, 3, P.ol); r(carX + 21, 271, 1, 2, P.yellowLight);
    const busX = TW + 40 - Math.round((now / 55) % (TW + 90));
    box(busX, 280, 34, 10, P.yellow); for (let k = 0; k < 4; k++) r(busX + 3 + k * 8, 282, 5, 3, P.skyLight);
    r(busX + 4, 289, 5, 3, P.ol); r(busX + 25, 289, 5, 3, P.ol);
    // 9) 앞쪽 풀밭과 꽃
    r(0, 292, TW, 1, P.ol); r(0, 293, TW, TH - 293, '#7fae55');
    for (let y = 297; y < TH; y += 7) for (let x = (y % 14) ? 3 : 9; x < TW; x += 12) r(x, y, 1, 2, '#6a9a45');
    [[14, 300, P.red], [40, 310, P.yellow], [150, 304, '#e79ab0'], [168, 314, P.yellow], [128, 312, P.cream]].forEach(function (f) {
      r(f[0], f[1], 3, 3, f[2]); r(f[0] + 1, f[1] + 1, 1, 1, P.yellowLight);
    });
    ctx = prev;
  }

  function init(canvas) {
    ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
  }

  // ---------- UI용 16x16 픽셀 아이콘 ----------
  function drawIcon(canvas, name) {
    const prev = ctx;
    ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 16, 16);
    function person(cx, color) {
      disc(cx, 5, 3, P.ol); disc(cx, 5, 2, color);
      r(cx - 4, 9, 8, 6, P.ol); r(cx - 3, 10, 6, 5, color);
    }
    if (name === 'coin') {
      disc(8, 8, 7, P.ol); disc(8, 8, 6, P.yellow);
      disc(8, 8, 4, P.yellowDark); disc(8, 8, 3, P.yellow);
      r(4, 4, 2, 2, P.yellowLight); r(7, 6, 2, 4, P.yellowDark);
    } else if (name === 'staff') {
      person(11, P.tealLight);
      person(6, P.tealDark);
    } else if (name === 'gear') {
      r(6, 0, 4, 16, P.ol); r(0, 6, 16, 4, P.ol);
      r(2, 2, 3, 3, P.ol); r(11, 2, 3, 3, P.ol); r(2, 11, 3, 3, P.ol); r(11, 11, 3, 3, P.ol);
      disc(8, 8, 6, P.ol);
      r(7, 1, 2, 3, P.cream); r(7, 12, 2, 3, P.cream); r(1, 7, 3, 2, P.cream); r(12, 7, 3, 2, P.cream);
      disc(8, 8, 5, P.cream);
      disc(8, 8, 2, P.ol);
    } else if (name === 'hire') {
      person(6, '#6b4a33');
      r(9, 5, 7, 5, P.ol); r(11, 3, 3, 9, P.ol);
      r(10, 6, 5, 3, '#4f8a3a'); r(12, 4, 1, 7, '#4f8a3a');
      r(10, 7, 5, 1, '#4f8a3a'); r(11, 4, 1, 7, '#4f8a3a'); r(13, 4, 1, 7, '#4f8a3a');
    } else if (name === 'expand') {
      r(1, 4, 10, 12, P.ol); r(2, 5, 8, 11, P.cream);
      r(3, 6, 2, 2, P.blue); r(7, 6, 2, 2, P.blue);
      r(3, 9, 2, 2, P.blue); r(7, 9, 2, 2, P.blue);
      r(5, 12, 2, 4, P.woodDark);
      r(13, 1, 1, 1, '#4f8a3a'); r(12, 2, 3, 1, '#4f8a3a'); r(11, 3, 5, 1, '#4f8a3a');
      r(12, 4, 3, 9, '#4f8a3a');
    } else if (name === 'desk') {
      r(1, 2, 9, 7, P.ol); r(2, 3, 7, 4, P.screen); r(4, 9, 3, 1, P.ol);
      r(0, 10, 12, 3, P.ol); r(1, 11, 10, 1, P.woodLight);
      r(1, 13, 2, 3, P.ol); r(9, 13, 2, 3, P.ol);
      r(13, 2, 1, 1, '#4f8a3a'); r(12, 3, 3, 1, '#4f8a3a'); r(11, 4, 5, 1, '#4f8a3a');
      r(12, 5, 3, 8, '#4f8a3a');
    } else if (name === 'pantry') {
      r(4, 1, 1, 3, P.grayDark); r(7, 0, 1, 3, P.grayDark); r(10, 1, 1, 3, P.grayDark);
      r(2, 5, 11, 9, P.ol); r(3, 6, 9, 7, P.paper); r(3, 6, 9, 2, P.woodDark);
      r(12, 7, 3, 5, P.ol); r(12, 8, 2, 3, P.paper);
      r(0, 14, 15, 2, P.ol); r(1, 14, 13, 1, P.gray);
    } else if (name === 'meeting') {
      r(1, 1, 14, 10, P.ol); r(2, 2, 12, 8, P.paper);
      r(4, 6, 2, 3, P.teal); r(7, 4, 2, 5, P.olive); r(10, 3, 2, 6, P.yellowDark);
      r(4, 11, 1, 5, P.ol); r(11, 11, 1, 5, P.ol);
    } else if (name === 'lounge') {
      r(1, 5, 14, 7, P.ol); r(2, 6, 12, 3, P.teal); r(2, 9, 12, 2, P.tealLight);
      r(0, 7, 3, 7, P.ol); r(13, 7, 3, 7, P.ol); r(1, 8, 1, 5, P.teal); r(14, 8, 1, 5, P.teal);
      r(5, 7, 3, 2, P.yellowLight);
    } else if (name === 'server') {
      r(3, 0, 10, 16, P.ol);
      for (let k = 0; k < 4; k++) { r(4, 1 + k * 4, 8, 3, '#46424a'); r(10, 2 + k * 4, 1, 1, k % 2 ? P.leafLight : P.yellow); }
    } else if (name === 'training') {
      r(1, 3, 14, 11, P.ol); r(2, 4, 5, 9, P.paper); r(9, 4, 5, 9, P.paper); r(7, 4, 2, 10, P.woodDark);
      r(3, 6, 3, 1, P.gray); r(3, 8, 3, 1, P.gray); r(10, 6, 3, 1, P.gray); r(10, 8, 3, 1, P.gray);
    } else if (name === 'studio') {
      disc(8, 8, 7, P.ol); disc(8, 8, 6, P.woodLight);
      r(4, 4, 2, 2, P.red); r(8, 3, 2, 2, P.yellow); r(11, 5, 2, 2, P.teal); r(4, 8, 2, 2, P.blue);
      disc(10, 11, 2, P.ol);
    } else if (name === 'gym') {
      r(0, 4, 4, 8, P.ol); r(12, 4, 4, 8, P.ol); r(4, 7, 8, 2, P.ol);
      r(1, 5, 2, 6, P.grayDark); r(13, 5, 2, 6, P.grayDark);
    } else if (name === 'sales') {
      r(1, 15, 14, 1, P.ol);
      r(2, 10, 3, 5, P.teal); r(6, 7, 3, 8, P.olive); r(10, 3, 3, 12, P.yellowDark);
      r(10, 1, 3, 1, '#4f8a3a'); r(11, 0, 1, 1, '#4f8a3a');
    } else if (name === 'garden') {
      disc(8, 6, 6, P.ol); disc(8, 6, 5, P.leaf); r(6, 3, 2, 2, P.leafLight);
      r(7, 11, 2, 3, P.woodDark); r(4, 13, 8, 3, P.ol); r(5, 13, 6, 2, P.boxDark);
    } else if (name === 'exec') {
      r(1, 5, 14, 9, P.ol); r(2, 6, 12, 7, P.yellow);
      r(1, 2, 3, 3, P.ol); r(6, 1, 4, 4, P.ol); r(12, 2, 3, 3, P.ol);
      r(2, 3, 1, 3, P.yellow); r(7, 2, 2, 4, P.yellow); r(13, 3, 1, 3, P.yellow);
      r(4, 9, 2, 2, P.red); r(10, 9, 2, 2, P.blue);
    } else if (name === 'upgrade') {
      r(4, 8, 8, 8, P.ol); r(5, 9, 6, 6, '#4f8a3a');
      r(7, 0, 2, 2, P.ol); r(5, 2, 6, 2, P.ol); r(3, 4, 10, 2, P.ol); r(1, 6, 14, 2, P.ol);
      r(7, 1, 2, 1, '#6fae4f'); r(6, 3, 4, 1, '#6fae4f'); r(4, 5, 8, 1, '#6fae4f'); r(2, 7, 12, 1, '#6fae4f');
    } else if (name === 'company') {
      r(2, 2, 12, 14, P.ol); r(3, 3, 10, 13, P.cream);
      for (let row = 0; row < 3; row++) for (let c = 0; c < 2; c++) r(4 + c * 5, 4 + row * 3, 3, 2, P.blue);
      r(7, 13, 2, 3, P.woodDark);
    } else if (name === 'projects') {
      // 클립보드
      r(2, 2, 12, 14, P.ol); r(3, 3, 10, 12, P.paper);
      r(5, 1, 6, 3, P.ol); r(6, 2, 4, 1, P.gray);
      r(4, 6, 2, 2, '#4f8a3a'); r(7, 6, 5, 1, P.grayDark);
      r(4, 9, 2, 2, '#4f8a3a'); r(7, 9, 5, 1, P.grayDark);
      r(4, 12, 2, 2, P.yellowDark); r(7, 12, 4, 1, P.grayDark);
    } else if (name === 'hospital') {
      r(1, 3, 14, 13, P.ol); r(2, 4, 12, 12, P.paper);
      r(7, 5, 2, 6, P.red); r(5, 7, 6, 2, P.red);
      r(3, 12, 3, 2, '#7cc0ad'); r(10, 12, 3, 2, '#7cc0ad'); r(7, 12, 2, 4, P.woodDark);
    } else if (name === 'doctor') {
      disc(8, 4, 4, P.ol); disc(8, 4, 3, P.skin); r(5, 1, 6, 2, '#3a2a22');
      r(2, 8, 12, 8, P.ol); r(3, 9, 10, 7, '#fbfbf7'); r(7, 9, 2, 3, '#9fc7e0');
      r(5, 9, 1, 4, P.ol); r(10, 9, 1, 4, P.ol); r(5, 13, 6, 1, P.ol);
    } else if (name === 'nurse') {
      disc(8, 5, 4, P.ol); disc(8, 5, 3, P.skin);
      r(4, 1, 8, 3, P.ol); r(5, 1, 6, 2, P.paper); r(7, 1, 2, 2, P.red);
      r(2, 9, 12, 7, P.ol); r(3, 10, 10, 6, '#e79ab0');
    } else if (name === 'equip') {
      r(1, 2, 14, 10, P.ol); r(2, 3, 12, 8, '#1d2a2a');
      r(3, 7, 3, 1, '#7fe0a0'); r(6, 4, 1, 3, '#7fe0a0'); r(7, 7, 1, 2, '#7fe0a0'); r(8, 7, 5, 1, '#7fe0a0');
      r(6, 12, 4, 2, P.ol); r(4, 14, 8, 2, P.ol);
    } else if (name === 'care') {
      r(3, 1, 10, 14, P.ol); r(4, 2, 8, 12, P.paper);
      r(6, 0, 4, 3, P.ol); r(7, 1, 2, 1, P.gray);
      r(7, 5, 2, 6, P.red); r(5, 7, 6, 2, P.red);
    } else if (name.indexOf('pet_') === 0) {
      // "pet_용" 또는 꾸미기를 쓴 "pet_용@crown"
      const parts = name.slice(4).split('@');
      drawAnimalWithDeco(parts[0], parts[1] || '', 0, 2);
    } else if (name.indexOf('deco_') === 0) {
      const d = LL.Market && LL.Market.findPetDeco(name.slice(5));
      // 소품만 보일 때는 너무 작아서 2배로 그림
      if (d) { const a2 = DECO_ICON_2X[d.slot]; ctx.save(); ctx.scale(2, 2); drawDecoItem(d.id, a2[0], a2[1]); ctx.restore(); }
    } else if (name.indexOf('town_') === 0) {
      drawTownDeco(name.slice(5), 8, 16, 0);
    } else if (name === 'market') {
      r(2, 4, 1, 12, P.woodDark); r(13, 4, 1, 12, P.woodDark);
      r(0, 1, 16, 7, P.ol);
      for (let k = 0; k < 16; k += 4) r(k + 1, 2, 3, 4, (k / 4) % 2 ? P.paper : P.red);
      r(1, 6, 14, 1, P.red);
      box(1, 10, 14, 6, P.woodLight); r(5, 8, 2, 2, '#6fc3e3'); r(9, 8, 2, 2, P.yellow);
    } else if (name === 'zoo') {
      drawAnimal('dog', 0, 2);
    } else if (name === 'town') {
      r(0, 11, 16, 5, '#9cc46a'); r(0, 13, 16, 1, P.grayDark);
      r(1, 4, 7, 9, P.ol); r(2, 5, 5, 8, '#d9a066'); r(3, 7, 1, 1, P.yellowLight); r(5, 7, 1, 1, P.yellowLight); r(3, 10, 1, 1, P.yellowLight);
      r(9, 2, 6, 11, P.ol); r(10, 3, 4, 10, P.paper); r(11, 4, 2, 4, P.red); r(10, 5, 4, 2, P.red);
    } else if (name === 'gem') {
      r(4, 2, 8, 1, P.ol); r(2, 3, 12, 1, P.ol); r(1, 4, 14, 2, P.ol);
      r(2, 6, 12, 1, P.ol); r(3, 7, 10, 2, P.ol); r(5, 9, 6, 2, P.ol); r(7, 11, 2, 2, P.ol);
      r(5, 3, 6, 1, '#bfe6f5'); r(2, 4, 12, 2, '#6fc3e3'); r(3, 6, 10, 1, '#4fa8d0');
      r(4, 7, 8, 2, '#4fa8d0'); r(6, 9, 4, 2, '#3a8fb7'); r(4, 4, 2, 1, P.paper);
    } else if (name === 'lock') {
      r(4, 1, 8, 7, P.ol); r(5, 2, 6, 6, P.grayDark); r(6, 3, 4, 5, P.ol);
      r(2, 7, 12, 9, P.ol); r(3, 8, 10, 7, P.yellow); r(7, 10, 2, 3, P.ol);
    } else if (name === 'station') {
      // 기차 앞모습
      r(3, 1, 10, 12, P.ol); r(4, 2, 8, 10, P.teal); r(5, 3, 6, 4, P.skyLight);
      r(5, 9, 2, 2, P.yellowLight); r(9, 9, 2, 2, P.yellowLight);
      r(2, 13, 4, 2, P.ol); r(10, 13, 4, 2, P.ol); r(1, 15, 14, 1, P.grayDark);
    } else if (name === 'apt') {
      // 작은 아파트 한 동
      r(2, 1, 12, 15, P.ol); r(3, 2, 10, 14, '#e3c9a8'); r(3, 2, 10, 2, P.grayDark);
      for (let y = 5; y < 14; y += 4) { r(4, y, 3, 2, P.yellowLight); r(9, y, 3, 2, y === 9 ? '#6f7d8c' : P.yellowLight); }
      r(7, 13, 2, 3, P.woodDark);
    } else if (name === 'cafe') {
      // 커피잔과 김
      r(5, 0, 1, 3, P.grayDark); r(8, 1, 1, 3, P.grayDark);
      r(2, 5, 10, 9, P.ol); r(3, 6, 8, 7, P.paper); r(3, 6, 8, 2, P.woodDark);
      r(12, 7, 3, 5, P.ol); r(12, 8, 2, 3, P.paper);
      r(1, 14, 14, 2, P.ol);
    } else if (name === 'roast') {
      // 원두 한 알
      disc(8, 8, 7, P.ol); disc(8, 8, 6, '#8a5a34'); disc(7, 7, 3, '#a8703f');
      r(8, 3, 1, 3, P.ol); r(7, 6, 1, 4, P.ol); r(8, 10, 1, 3, P.ol);
    } else if (name === 'dessert') {
      // 조각 케이크
      r(7, 1, 2, 2, P.red);
      r(2, 4, 12, 11, P.ol); r(3, 5, 10, 3, '#f0a7b0'); r(3, 8, 10, 6, P.cream); r(3, 10, 10, 1, '#f0a7b0');
    } else if (name === 'brunch') {
      // 접시 위 달걀 프라이
      disc(8, 9, 7, P.ol); disc(8, 9, 6, P.paper);
      disc(7, 8, 4, P.cream); disc(8, 8, 2, P.yellow);
      r(12, 3, 1, 5, P.grayDark); r(13, 3, 1, 5, P.grayDark);
    } else if (name === 'logo') {
      // 시작 화면 로고: 작은 책상과 직원
      disc(8, 4, 4, P.ol); disc(8, 4, 3, P.skin); r(5, 1, 6, 2, '#3a2a22');
      r(6, 4, 1, 1, P.ol); r(9, 4, 1, 1, P.ol);
      r(3, 8, 10, 4, P.ol); r(4, 9, 8, 3, P.teal);
      r(0, 11, 16, 5, P.ol); r(1, 12, 14, 2, P.woodLight); r(1, 14, 14, 1, P.wood);
    }
    ctx = prev;
  }

  LL.Office = {
    W: W, H: H,
    renderTitle: renderTitle, init: init,
    render: render,
    renderHospital: renderHospital,
    renderZoo: renderZoo,
    renderCafe: renderCafe,
    renderApt: renderApt,
    renderStation: renderStation,
    celebrateStation: celebrateStation,
    renderMarket: renderMarket,
    focusTownDeco: focusTownDeco,
    celebrateMarket: celebrateMarket,
    townLots: townLots,
    scrollTown: scrollTown,
    getTownScroll: getTownScroll,
    townMaxScroll: townMaxScroll,
    celebrateApt: celebrateApt,
    celebrateCafe: celebrateCafe,
    renderTown: renderTown,
    spawnTownIncome: spawnTownIncome,
    townHit: townHit,
    TOWN_LOTS: TOWN_LOTS,
    drawPet: drawPet,
    celebratePet: celebratePet,
    spawnHospitalIncome: spawnHospitalIncome,
    celebrateHospital: celebrateHospital,
    spawnIncome: spawnIncome,
    celebrate: celebrate,
    clearParticles: clearParticles,
    countOnFloor: countOnFloor,
    drawIcon: drawIcon
  };
})(window.LL);
