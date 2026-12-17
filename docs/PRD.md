### 혼자 하기 명예의 전당 (F10b-2)

기존 GET `/api/leaderboard`에 아래 두 조회 옵션을 추가합니다. view가 없으면 기존 mode·limit 목록 응답을 유지합니다.

- `?mode=SINGLE&view=hall&period=MONTH&month=2026-12` — 누구나 조회합니다. period는 MONTH(기본), YEAR, ALL입니다. month는 한국 시간 기준 YYYY-MM이며 생략하면 현재 월입니다. YEAR는 해당 연도, ALL은 현 밸런스 전체입니다. 미래 월은 거절합니다.
- 응답은 `{period, month, currentMonth, participants, entries, mine, topPercent, member}`입니다. 기간 내 회원별 최종 자산 최고 기록을 50명까지 내려주며 화면에 10명씩 표시합니다. 각 행은 `{rank, nickname, bestAsset, returnRate, achievedAt}`입니다. 동점이면 먼저 달성한 순서, 같은 시각이면 원래 회원 번호 순서입니다. 달성일은 종료 시각(epoch 밀리초)입니다. 회원 본인의 mine은 50위 밖도 포함하고 topPercent는 순위 / 참여 회원 수 × 100을 소수 한 자리로 반올림합니다. 본인 기록이 없으면 둘 다 null입니다.
- `?mode=SINGLE&view=result&gameId=...` — 회원 본인의 완료 판만 조회합니다. 응답은 `{month, monthly, yearly, allTime, monthlyRise, personalBest}`입니다. 각 순위는 종료 당시 기간별 개인 최고 기록 기준 `{rank, participants}`입니다. 이번 판을 빼고 비교했을 때 월간 순위가 오른 만큼만 표시하며 처음 진입하면 0입니다. 기존 역대 최고 금액을 초과한 경우에만 경신으로 판정합니다. 저장 대기 중이거나 조회 가능한 본인 기록이 없으면 204입니다.
- 두 조회 모두 현 밸런스에서 시작해 완료한 혼자 하기 회원 기록만 사용합니다. 통합된 계정은 하나로 합치며 손님 기록은 포함하지 않습니다. 사용자별 응답은 캐시하지 않습니다.

### 함께 하기 정원과 대기실 준비 (F3-2, F4-1)

- `POST /api/rooms`에서 MULTI 회원은 `{mode:"MULTI", maxPlayers:5}`처럼 방장 포함 2~10명 중 정수 정원을 반드시 선택합니다. 기본값은 없습니다. SINGLE은 기존대로 mode만 보내며 정원은 1명입니다.
- `POST /api/rooms/{roomId}/capacity`에 `{maxPlayers:6}`을 보냅니다. 함께 하기 대기실의 방장만 현재 인원 이상으로 변경할 수 있습니다. 정원을 줄여도 좌석 번호(0~9)는 유지됩니다. 만석이면 신규 입장만 ROOM_FULL로 거절합니다.
- `POST /api/rooms/{roomId}/ready`에 `{requestId, ready}`를 보냅니다. 함께 하기 대기실에서 본인의 준비 완료(true) 또는 취소(false)를 지정합니다. requestId는 방 조회에서 내 좌석에 발급한 readyRequestId(1~64자)입니다. 처리와 연결 해제 시 새 ID를 발급하고, 이전 ID는 재전송해도 상태를 바꾸지 않습니다. 새 참가자는 WebSocket 연결 후에만 준비할 수 있고 연결이 끊기면 준비를 해제합니다. 게임 중 거래 종료와 별개입니다.
- 중복 닉네임 표시용 `game_players.nickname`은 원래 12자와 `#10`을 모두 저장하도록 varchar(15)로 넓힙니다. 회원 닉네임 제한은 그대로입니다.
- 두 변경은 성공 시 204입니다. 잘못된 값·혼자 하기는 INVALID_REQUEST(400), 비방장의 정원 변경은 NOT_HOST(403), 게임 시작 후 변경은 GAME_ALREADY_STARTED(409)입니다. 변경 시 방에 LOBBY_CHANGED를 보내고 참가자는 방 정보를 다시 조회합니다.
- 방 조회와 게임 상태의 room에 maxPlayers, 각 참가자에 ready와 readyRequestId를 추가합니다. 초대 미리보기에도 방별 maxPlayers를 반환합니다.
- `POST /api/rooms/{roomId}/start`는 방장 전용입니다. 함께 하기는 2명 이상이며 방장 포함 현재 참가자 전원이 연결되고 준비된 경우에만 시작합니다. 미준비 시 PLAYERS_NOT_READY(409)로 거절합니다. 빈자리는 무관하며 전원이 준비해도 자동으로 시작하지 않습니다.
