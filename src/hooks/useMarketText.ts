import { useMenuSettings } from './useMenuSettings'

// 게임 데이터(종목명, 뉴스, 소문)는 서버에서 받은 원문을 그대로 표시한다.
const labels: Record<string, string> = {
  '새 소문 도착':'New tip', '액정 대비 전환':'Toggle contrast', '다시 읽기':'Read again', '삐삐 끄기':'Power off',
  '수신된 소문이 없습니다.':'No messages yet.', '아직 발행된 기사가 없습니다.':'No stories yet.',
  '이전 기사':'Previous story', '다음 기사':'Next story', '신문 넘기기':'Turn page',
  '본문 보기':'Read story', '지면 보기':'Front page', 접기:'Fold', 초:'s', 제:'No. ', 호:'', 긴급속보:'EXTRA',
  '휠로 확대·축소, 드래그로 이동':'Scroll to zoom, drag to pan',
  '나가도 게임은 계속됩니다. 함께 하기에서 다시 들어올 수 있어요.':'The game continues. Rejoin from Multiplayer.',
  '게임을 준비하지 못했습니다. 다시 시작해 주세요.':'Could not start the game. Try again.',
  '올해의 뉴스':'Market news', '삐삐 · 비밀 소문':'Pager · Private tip', '내 자산':'Portfolio', '긴급 매도':'Panic sell',
  매수:'Buy', 매도:'Sell', 총자산:'Assets', 현금:'Cash', 마감:'Closed', '제한 없음':'No limit',
  '시작 자산 대비 수익률':'Return since start',
  종목명:'Stock', 현재가:'Last', 거래가:'Price', 업종:'Sector', '연초 대비':'YTD', '연간 등락':'Year',
  '부채 / 수출 비중':'Debt / Exports', '최근 52주':'52 weeks', '보유 수량':'Shares',
  전자:'Tech', 자동차:'Auto', 건설:'Building', 은행:'Bank', 통신:'Telecom', 유통:'Retail',
  화학:'Chemicals', 조선:'Shipbuilding', 증권:'Securities',
  낮음:'Low', 중간:'Mid', 높음:'High', 부채:'Debt', 수출:'Exports', 보유:'Held',
  '이전 종목':'Previous stock', '다음 종목':'Next stock', 이동평균:'MA',
  뉴스:'News', 삐삐:'Pager', '선 차트':'Line', '봉 차트':'Candles', '전체 종목':'All stocks',
  '차트 · 주문':'Chart / Trade', '차트 확대':'Chart', '뉴스 확인 중':'Reading news',
  '메인 메뉴':'Main menu', '거래 종료':'End turn', '준비 완료':'Ready', '거래 마감':'Market closed',
  지켜보기:'Week', 닫기:'Close', '보유 주식 평가액':'Stock value', '주문 수량':'Quantity',
  '종목 보기':'Market view', '목록':'List', '분할':' charts', '주문':'Trade',
  '매수 가능':'Can buy', '매도 가능':'Can sell', '최소':'Min', '최대':'Max', '수량 선택':'Quantity presets',
  '1주 빼기':'Subtract one share', '1주 더하기':'Add one share', '예상 수수료':'Est. fee',
  '예상 결제액':'Est. cost', '예상 수령액':'Est. proceeds', '매수 확인':'Confirm buy', '매도 확인':'Confirm sell',
  '시작가':'Start price', '거래 종료 후 주봉이 한 주씩 공개됩니다.':'Weekly charts begin after you end trading.',
  '첫 주봉 대기 중':'Waiting for the first week', '주봉 차트':'Weekly candles', '주간 종가 차트':'Weekly close',
  시:'Open', 고:'High', 저:'Low', 종:'Close', 최고:'High', 최저:'Low', '주 평균':'w MA',
  '진행 중인 게임을 나갈까요?':'Leave this game?', 계속하기:'Continue', 나가기:'Exit',
  '증권 전산망':'Securities Network', '시장 정보를 받고 있습니다...':'Loading market data...',
  '게임 정보를 확인하고 있습니다...':'Checking game...', '새 게임을 준비하고 있습니다...':'Preparing new game...',
  '게임이 종료되었습니다.':'Game closed.',
  '게임 정보를 불러올 수 없습니다.':'Game data unavailable.', '로그인 정보가 만료되었습니다.':'Session expired.',
  '접속 정보가 바뀌었습니다. 다시 입장해 주세요.':'Session changed. Please re-enter.',
  '이미 참여 중인 방이 있습니다.':'Already in a room.', '전산망에 연결할 수 없습니다.':'Connection failed.',
  '처리 중...':'Processing...', '주문 가능 현금이 부족합니다.':'Insufficient cash.',
  '보유 수량이 부족합니다.':'Insufficient shares.',
  '체결 여부를 확인하세요. 보유 수량과 현금을 다시 조회했습니다.':'Check your order. Cash and holdings have been refreshed.',
  '배속 변경 한도에 도달했습니다.':'Speed limit reached.', '준비 취소':'Unready',
  '배속을 확인할 수 없습니다. 다시 시도해 주세요.':'Speed unavailable. Please retry.',
  '주봉 처리 오류로 게임이 중단되었습니다.':'Game stopped due to a market error.',
  '잠시 후 다시 시도해 주세요.':'Please try again later.',
  년:'', 턴:'', 원:' KRW', 주:'w',
}
const translate = (text: string) => labels[text] ?? text
const original = (text: string) => text

export function useMarketText() {
  return useMenuSettings(state => state.english ? translate : original)
}
