### 혼자 하기 명예의 전당 (F10b-2)

기존 GET `/api/leaderboard`에 아래 두 조회 옵션을 추가합니다. view가 없으면 기존 mode·limit 목록 응답을 유지합니다.

- `?mode=SINGLE&view=hall&period=MONTH&month=2026-12` — 누구나 조회합니다. period는 MONTH(기본), YEAR, ALL입니다. month는 한국 시간 기준 YYYY-MM이며 생략하면 현재 월입니다. YEAR는 해당 연도, ALL은 현 밸런스 전체입니다. 미래 월은 거절합니다.
- 응답은 `{period, month, currentMonth, participants, entries, mine, topPercent, member}`입니다. 기간 내 회원별 최종 자산 최고 기록을 50명까지 내려주며 화면에 10명씩 표시합니다. 각 행은 `{rank, nickname, bestAsset, returnRate, achievedAt}`입니다. 동점이면 먼저 달성한 순서, 같은 시각이면 원래 회원 번호 순서입니다. 달성일은 종료 시각(epoch 밀리초)입니다. 회원 본인의 mine은 50위 밖도 포함하고 topPercent는 순위 / 참여 회원 수 × 100을 소수 한 자리로 반올림합니다. 본인 기록이 없으면 둘 다 null입니다.
- `?mode=SINGLE&view=result&gameId=...` — 회원 본인의 완료 판만 조회합니다. 응답은 `{month, monthly, yearly, allTime, monthlyRise, personalBest}`입니다. 각 순위는 종료 당시 기간별 개인 최고 기록 기준 `{rank, participants}`입니다. 이번 판을 빼고 비교했을 때 월간 순위가 오른 만큼만 표시하며 처음 진입하면 0입니다. 기존 역대 최고 금액을 초과한 경우에만 경신으로 판정합니다. 저장 대기 중이거나 조회 가능한 본인 기록이 없으면 204입니다.
- 두 조회 모두 현 밸런스에서 시작해 완료한 혼자 하기 회원 기록만 사용합니다. 통합된 계정은 하나로 합치며 손님 기록은 포함하지 않습니다. 사용자별 응답은 캐시하지 않습니다.
