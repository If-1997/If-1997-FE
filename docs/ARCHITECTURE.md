# IF: 1997 프론트엔드 아키텍처

이 문서는 FE 이슈 #9에서 정리한 React·TypeScript 코드의 배치 기준이다. 화면을 찾을 때는 `src/App.tsx`에서 경로를 확인하고, 동작을 바꿀 때는 해당 기능의 폴더부터 확인한다.

## 1. 화면 진입점

| 경로 | 파일 | 역할 |
| --- | --- | --- |
| `/` | `pages/TitleScreen.tsx` | 첫 입력을 받아 메인 메뉴로 이동 |
| `/enter`, `/join/:code` | `pages/MainMenu.tsx` | 인증 상태, 초대 코드와 메뉴 선택에 맞춰 패널을 조합 |
| `/solo` | `pages/SoloEntry.tsx` | 새 게임, 이어 하기, 참여 중인 대기실 확인 |
| `/multi` | `pages/Multiplayer.tsx` | 현재 방과 내 좌석을 조회하고 진행 중인 판에 입장 |
| `/solo/preview` | `features/game/SoloChoice.tsx` | 개발 환경에서만 이어 하기 화면 미리보기 |

`ComputerRoom`은 타이틀·메뉴·초대 경로가 공유하는 레이아웃이다. 두 게임 모드는 모두 `pages/GameScreen.tsx`를 사용한다. 이 화면은 세션을 열고 화면을 떠날 때 세션을 정리하며, 시장 화면과 장 마감 결과를 조합한다.

## 2. 코드를 놓는 기준

| 위치 | 담당 코드 |
| --- | --- |
| `pages` | 라우트 진입, 화면 조합, 이동과 화면 생명주기 |
| `features/auth` | 로그인·손님·현재 사용자 조회, 회원 정보, 계정 연결과 통합, 닉네임 |
| `features/lobby` | 방 생성·초대·참가·좌석 확인·퇴장·시작·포기와 대기실 UI |
| `features/game` | 공통 게임 세션, 상태 복원, 준비·배속, 게임 타입, 혼자 하기 선택과 로딩 |
| `features/market` | 기업 목록, 종목판, 차트, 뉴스·삐삐·자산 패널과 참여자 표시 |
| `features/trade` | 주문 입력, 수량·수수료 미리보기, 매수·매도와 긴급 매도 요청 |
| `features/chat` | 대기실과 거래 화면에서 공유하는 채팅 입력과 대화 목록 |
| `features/records` | 장 마감, 회원 통계 조회와 손님 기록 보관 |
| `features/settings` | 화면 크기·전체 화면·언어·음량 설정 패널 |
| `api` | HTTP 요청과 공통 오류 처리, WebSocket 연결 및 STOMP 구독·전송·종료 |
| `components`, `hooks`, `utils` | 공통 UI, 설정·사운드 등 공통 훅, 표시 형식과 키보드 처리 |
| `assets` | 정적 이미지, 폰트와 음향 |

### 의존 규칙

1. `App`과 `pages`가 기능을 조합한다. 기능 코드는 페이지를 가져오지 않는다. 화면 이동은 라우터나 콜백으로 처리한다.
2. 다른 기능의 코드가 필요하면 제공하는 쪽의 API 함수, 타입 또는 재사용 가능한 컴포넌트를 가져온다. 예를 들어 `gameSession.ts`는 방을 만들 때 `roomApi.ts`를, 주문할 때 `tradeApi.ts`를 호출한다. 모듈 간 순환 참조는 만들지 않는다.
3. `api`, `components`, `hooks`, `utils`는 기능과 페이지에 의존하지 않는다. 공통 HTTP 함수는 `api/client.ts`에, 서비스별 URL과 요청 본문은 각 기능에 둔다. 컴포넌트는 API 함수와 공통 오류 타입을 사용한다.
4. CSS는 관련 컴포넌트 옆에 둔다. 채팅과 대기실 CSS는 시장 화면의 세부 규칙보다 먼저 적용되도록 `App.tsx`에서 순서를 지정한다. 설정 상태는 기존 Zustand 저장소인 `hooks/useMenuSettings.ts`에서 공유한다. 한 화면만 쓰는 입력값과 모달 상태는 해당 컴포넌트가 관리한다.

## 3. 실시간 상태와 주문

- `api/websocket.ts`가 방 공개 알림과 내 개인 알림을 구독한다. `features/game/gameSession.ts`가 순번과 주차를 확인하고 누락 시 `gameApi.ts`를 통해 서버 상태를 다시 읽는다. 대기실은 같은 연결 모듈을 사용해 별도로 방 상태를 구독한다.
- 주봉과 주간 자산이 서로 다른 순서로 도착할 수 있다. 개인 자산은 해당 주봉이 공개될 때 표시한다. 뉴스 대기와 배속 적용 여부는 게임 모드에 맞춘다.
- 주문 입력 화면은 가능 수량과 예상 금액을 보여 준다. 체결, 잔고, 평가액, 총자산과 순위는 서버 결과를 사용한다. 복구 중에는 주문을 받지 않으며, 먼저 시작한 조회가 늦게 끝나도 최신 잔고를 덮지 않는다.
- `GameScreen`을 떠나면 세션의 `stop()`으로 구독과 타이머를 정리한다. 화면을 닫는 동작과 서버에 퇴장·포기를 요청하는 동작은 구분한다.

### 대기실에서 결산까지

- `LobbyPanel`은 사용자별로 `lobbyEntry`를 둔다. 게임 화면 진입 시 내 정보의 사용자 유형·ID와 방 ID가 모두 일치하면 전달된 좌석을 재사용하고, 새로고침 시 같은 방에서 겹친 좌석 요청을 공유한다. 시작 응답·알림·방 조회 중 먼저 온 한 경로만 게임으로 이동한다.
- `reconnectTimer`는 구독별 재시도 예약을 하나로 제한한다. 대기실은 2초 후, 멀티 게임은 700ms부터 간격을 두 배씩 늘려 최대 네 번 재시도한다.
- `gameSession`은 복구 중에도 현재 판의 종료를 처리한다. 첫 상태가 도착하기 전이면 `GameScreen`이 결산을 바로 열고, 최종 금액은 결과 API에서 받는다. 멀티 종료 후 방이 사라져 상태 복구가 불가능하면 같은 판의 결산을 확인한다. 복구 요청과 종료 알림이 겹칠 때는 결산 창에서 조회 요청을 재사용한다. `weeklyAssets`는 해당 주봉이 도착할 때까지 개인 자산을 보류한다.
- `MarketBoard`에서 배경 변화는 `useMarketScene`, 지갑 표시는 `MarketWallet`이 담당한다.

## 4. 전체 파일 트리

`src/`와 `tests/`의 소스·스타일·리소스·테스트를 모두 표시했다. 루트 설정과 빌드 산출물은 제외했다.

```text
If-1997-FE/
├── src/
│   ├── api/
│   │   ├── client.ts
│   │   ├── reconnect.ts
│   │   └── websocket.ts
│   ├── assets/
│   │   ├── audio/
│   │   │   ├── crt-power-on.wav
│   │   │   ├── opening-bell.m4a
│   │   │   └── river-walk.m4a
│   │   ├── fonts/
│   │   │   ├── if97-caption.woff
│   │   │   └── if97-menu.woff
│   │   └── images/
│   │       ├── title/
│   │       │   ├── coffee-steam.png
│   │       │   └── title-screen-computer.png
│   │       ├── market-news.webp
│   │       ├── market-pager.webp
│   │       ├── market-rail.png
│   │       ├── market-river.png
│   │       ├── market-sunset.png
│   │       └── seoul-night.png
│   ├── components/
│   │   ├── CompanyMark.tsx
│   │   ├── Fullscreen.css
│   │   ├── Fullscreen.tsx
│   │   ├── GameLogo.tsx
│   │   ├── HowToPlay.css
│   │   ├── HowToPlay.tsx
│   │   ├── MenuHeader.tsx
│   │   └── SeoulNight.tsx
│   ├── features/
│   │   ├── auth/
│   │   │   ├── AccountPanel.css
│   │   │   ├── AccountPanel.tsx
│   │   │   ├── authApi.ts
│   │   │   ├── memberApi.ts
│   │   │   ├── MemberPanel.css
│   │   │   ├── MemberPanel.tsx
│   │   │   └── NicknameField.tsx
│   │   ├── chat/
│   │   │   ├── RoomChat.css
│   │   │   └── RoomChat.tsx
│   │   ├── game/
│   │   │   ├── gameApi.ts
│   │   │   ├── gameSession.ts
│   │   │   ├── SoloChoice.css
│   │   │   ├── SoloChoice.tsx
│   │   │   ├── SoloLoading.css
│   │   │   ├── SoloLoading.tsx
│   │   │   ├── types.ts
│   │   │   └── weeklyAssets.ts
│   │   ├── lobby/
│   │   │   ├── CapacityPicker.tsx
│   │   │   ├── lobbyEntry.ts
│   │   │   ├── LobbyPanel.css
│   │   │   ├── LobbyPanel.tsx
│   │   │   └── roomApi.ts
│   │   ├── market/
│   │   │   ├── assetMilestone.ts
│   │   │   ├── chartRange.ts
│   │   │   ├── companies.ts
│   │   │   ├── MarketBoard.css
│   │   │   ├── MarketBoard.tsx
│   │   │   ├── MarketBulletins.css
│   │   │   ├── MarketBulletins.tsx
│   │   │   ├── marketScale.ts
│   │   │   ├── MarketWallet.tsx
│   │   │   ├── MilestoneBurst.css
│   │   │   ├── MilestoneBurst.tsx
│   │   │   ├── PriceChart.tsx
│   │   │   ├── TradingRoom.css
│   │   │   ├── TradingRoom.tsx
│   │   │   └── useMarketScene.ts
│   │   ├── records/
│   │   │   ├── awards.ts
│   │   │   ├── Bankruptcy.css
│   │   │   ├── Bankruptcy.tsx
│   │   │   ├── ClosingBell.css
│   │   │   ├── ClosingBell.tsx
│   │   │   ├── HallOfFame.css
│   │   │   ├── HallOfFame.tsx
│   │   │   ├── Podium.css
│   │   │   ├── Podium.tsx
│   │   │   ├── RankingStage.css
│   │   │   ├── RankingStage.tsx
│   │   │   ├── RecordsPanel.css
│   │   │   ├── RecordsPanel.tsx
│   │   │   ├── results.ts
│   │   │   ├── soloRanks.ts
│   │   │   ├── SoloSettlement.css
│   │   │   └── SoloSettlement.tsx
│   │   ├── settings/
│   │   │   ├── SettingsPanel.css
│   │   │   └── SettingsPanel.tsx
│   │   └── trade/
│   │       ├── EmergencySale.tsx
│   │       ├── OrderForm.tsx
│   │       ├── orderQuantity.ts
│   │       └── tradeApi.ts
│   ├── hooks/
│   │   ├── useFullscreen.ts
│   │   ├── useMarketText.ts
│   │   ├── useMenuMusic.tsx
│   │   ├── useMenuSettings.ts
│   │   └── useMenuSound.ts
│   ├── pages/
│   │   ├── ComputerRoom.tsx
│   │   ├── GameScreen.tsx
│   │   ├── MainMenu.css
│   │   ├── MainMenu.tsx
│   │   ├── Multiplayer.tsx
│   │   ├── SoloEntry.tsx
│   │   ├── TitleScreen.css
│   │   └── TitleScreen.tsx
│   ├── utils/
│   │   ├── format.ts
│   │   └── menuKeys.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
└── tests/
    ├── assetMilestone.test.mjs
    ├── assetReturn.test.mjs
    ├── awards.test.mjs
    ├── chartRange.test.mjs
    ├── featureApi.test.mjs
    ├── gameSession.test.mjs
    ├── lobby.test.mjs
    ├── marketScale.test.mjs
    ├── memberAccount.test.mjs
    ├── menuFont.test.mjs
    ├── orderQuantity.test.mjs
    ├── results.test.mjs
    └── soloRanks.test.mjs
```

## 5. 변경 후 확인

저장소 루트에서 실행한다. Node 테스트는 TypeScript 모듈을 직접 읽으므로 TypeScript 타입 제거를 지원하는 Node 환경을 사용한다. CI 기준은 Node 26이다.

```sh
npm run build
npm run lint
npm test
```

`featureApi.test.mjs`는 인증·방·주문 요청 형식을, `gameSession.test.mjs`는 이벤트 순서·재접속·거래 중 상태 복구를 검증한다. 서버 응답을 모의한 테스트이므로 실제 소셜 로그인이나 두 브라우저의 동시 플레이는 별도 확인이 필요하다.
