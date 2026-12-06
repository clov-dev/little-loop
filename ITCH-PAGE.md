# Little Loop · itch.io 페이지 정리

itch.io 프로젝트 페이지에 그대로 옮겨 쓸 수 있게 정리한 문서입니다.

## 1. 업로드 설정

### butler로 올리기 (2026-12-06부터)

- 이 폴더에서 `.\itch-upload.ps1` 한 줄이면 `little-loop` 폴더를 그대로 `clov04/little-loop:html5` 채널에 올림 (zip 필요 없음, 바뀐 부분만 보내서 빠름)
- 버전 이름은 `js/news.js`의 `GAME_VERSION`에서 앞의 v를 뗀 값 (v2.1 → 2.1)
- butler는 `C:\Users\mobu\.local\bin\butler.exe` (itch.io 공식 배포, itch corp. 서명 확인). 로그인 정보는 `C:\Users\mobu\.config\itch\butler_creds` — 다른 컴퓨터에서는 `butler login`을 한 번 해야 함
- 올린 뒤 상태 보기: `butler status clov04/little-loop:html5`
- 웹 대시보드에서 zip을 따로 올리면 업로드가 두 개가 되니, 올릴 때는 butler만 씀 (zip은 `Little-Loop-itch.zip`, 손으로 올려야 할 때만)

| 항목 | 값 |
|---|---|
| Kind of project | HTML |
| 업로드 파일 | butler `html5` 채널 (위 참고). 손으로 올릴 때는 `Little-Loop-itch.zip` → "This file will be played in the browser" 체크 |
| Embed options → Viewport dimensions | **450 × 800** (세로 9:16) |
| Mobile friendly | 체크, Orientation: **Portrait** |
| Fullscreen button | 체크 |
| Automatically start on page load | 끄기 (소리가 갑자기 나지 않게) |
| Classification | Games |
| Release status | In development (테스트 중) |
| Pricing | No payments (학습·포트폴리오용, 수익화하지 않음) |
| Genre | Simulation |
| Tags | `idle`, `incremental`, `pixel-art`, `management`, `cozy`, `clicker`, `mobile`, `korean` |
| Cover image | `itch-cover.html`을 브라우저로 열고 "PNG로 저장" → 630×500 PNG |
| Screenshots | `itch-스크린샷` 폴더의 이미지 (세로 450×800) |

## 2. 짧은 소개 (Short description, 한 줄)

> 작은 회사에서 시작해 카페·병원·동물원·아파트·기차역이 있는 나만의 마을을 키우는 픽셀 방치형 게임

English: *A cozy pixel idle game — grow a tiny office into a whole little town.*

## 3. 본문 (한국어)

**Little Loop**는 작은 사무실에서 시작하는 세로형 픽셀 방치형 게임이에요.
8초마다 직원들이 돈을 벌어 오고, 그 돈으로 직원을 뽑고 사무실을 키워요.

### 이렇게 놀아요
- 🧑‍💼 **직원 고용과 업그레이드** — 책상·탕비실·서버실 같은 시설로 수익을 올리고 5층까지 확장해요.
- 📋 **프로젝트** — 단기·보통·장기 의뢰를 끝내면 돈과 평판! 평판이 쌓이면 회사 등급이 올라요.
- ☕ **카페거리** — 소기업이 되면 카페를 열어요. 원두·디저트·브런치 메뉴를 키우면 마을 전체가 빨라져요.
- 🏥 **병원** — 대기업이 되면 병원을 열어요. 의사와 간호사를 뽑고, 응급 환자를 치료해 신뢰도를 쌓아요.
- 🐾 **동물원과 펫** — 업적으로 모은 💎로 띠 동물 펫 12종을 뽑아요. 한 마리를 데리고 다니면 수익·오프라인 보상이 올라요. 같은 효과의 펫 3마리를 모으면 도감 세트 효과도 생겨요.
- 🏠 **아파트** — 건물주가 되어 세대를 채우면 4주마다 월세가 한 번에 들어와요. 꺼 둔 동안에도 쌓여요.
- 🚆 **센트럴 역** — 기차가 들어오면 러시아워! 잠깐 동안 수익이 2배가 되고, 관광객이 💎을 주기도 해요.
- 🏮 **전통시장** — 장날마다 가판대가 바뀌어요. 돈으로 💎를 사고, 펫에게 씌울 모자·리본을 사고(씌우기는 동물원에서), 마을 광장을 분수·벚나무로 꾸며요.
- 🗺 **마을 지도** — 회사가 커질수록 마을이 함께 자라요.
- ✉ **이벤트 카드** — 가끔 오는 선택지 카드로 회사의 운명을 골라요.

### 자리를 비워도
- 게임을 꺼 둔 동안에도 최대 24시간까지 돈이 쌓여요. (평소 수익의 최대 90%. 러시아워·대박·직원 경험치는 켜 둔 동안만)

### 저장
- 진행은 **이 브라우저에 자동 저장**돼요. 브라우저 데이터를 지우면 사라질 수 있어요.
- 메뉴 → 설정 → **"저장 코드 복사"**로 백업하고, 다른 기기에서 **"저장 코드 불러오기"**로 이어 할 수 있어요.

### 조작
- 마우스 클릭 또는 터치만으로 플레이해요. 휴대폰 세로 화면에 맞춰져 있어요.

## 4. Description (English)

**Little Loop** is a cozy, portrait-mode pixel idle game.
Every 8 seconds your staff bring in money — hire more people, upgrade the office and watch it grow.
Playable in **English and Korean**: tap the 🌐 globe button on the title screen. (Also in Menu and Settings → Game.)

- **Hire & upgrade** — desks, pantry, server room and more, up to five floors.
- **Projects** — finish short, normal or long contracts for money and reputation to rank up your company.
- **Café street** — open a café and level up coffee, desserts and brunch to speed up the whole town.
- **Hospital** — open a hospital, hire doctors and nurses, treat emergency patients to earn trust.
- **Zoo & pets** — spend gems from achievements on 12 zodiac pets. Bring one along for bonuses, and collect sets of three for extra perks.
- **Apartments** — become a landlord: fill the units and collect rent every month, even while you are away.
- **Central station** — when a train arrives it is rush hour: income doubles for a while, and tourists sometimes leave gems.
- **Town map** — your little town grows with your company, row by row.
- **Event cards** — make small choices that shape your company.

Progress is saved in your browser. Use *Settings → Copy save code* to back it up. (The game text is in Korean.)

## 5. 확인할 것 (업로드 전)

- [ ] ZIP 맨 위에 `index.html`이 있는지 (폴더 안에 들어가 있으면 안 됨)
- [ ] itch 미리보기에서 시작 화면 → 이어하기 → 고용이 되는지
- [ ] 휴대폰으로 itch 페이지를 열어 전체 화면 버튼과 터치가 되는지
- [ ] 개발용 도구가 메뉴에 보이지 않는지 (itch 주소에서는 자동으로 숨겨짐)
