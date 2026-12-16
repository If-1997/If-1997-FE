// 첫 화면 원화의 기울어진 픽셀 글자를 작은 화면에서도 같은 비율로 표시한다.
const initials = [
  'M9 0h10v2h-1v1h-2v2h-1v1h-1v2h-1v2h-1v1h-1v2h-1v1h2v2h-1v1H0v-2h1v-1h3v-1h1v-2h1v-1h1V8h1V6h1V5h1V3H8V1h1Z',
  'M22 0h15v3h-1v2h-3V3h-6v2h-1v2h3V6h3v2h-1v2h-1v2h-2v-2h-5v2h-1v2h2v2h-1v1H13v-2h1v-1h3v-1h1v-2h1V9h1V7h1V5h1V3h-2V2h1V1h1Z',
].join(' ')
const nine = 'M8 0h7v1h1v1h1v4h-1v3h-1v2h-1v2h-1v1h-1v1h-1v1H9v1H0v-3h1v-1h3v1h3v-1h1v-2h1v-1H4V9H3V6h1V4h1V2h1V1h2ZM9 3v1H8v2H7v1h4V6h1V3Z'

export default function GameLogo({ short = false }: { short?: boolean }) {
  const width = short ? 37 : 103
  return (
    <svg className="game-logo" role="img" aria-label={short ? 'IF' : 'IF:1997'}
      viewBox={`0 0 ${width} 17`} style={{ width: width / 17 + 'em', height: '1em' }}
      fill="currentColor" shapeRendering="crispEdges">
      <path d={initials} />
      {!short && <>
        <path d="M38 5h4v3h-4z M34 11h4v3h-4z M51 0h4v2h-1v2h-1v2h-1v2h-1v2h-1v2h-1v2h2v2h-1v1H40v-2h1v-1h3v-1h1v-2h1V9h1V7h1V5h-3V3h2V2h2V1h2Z" />
        <path d={nine} transform="translate(52)" fillRule="evenodd" />
        <path d={nine} transform="translate(67.5)" fillRule="evenodd" />
        <path d="M89 0h14v1h-1v2h-1v2h-1v1h-1v1h-1v1h-1v2h-1v1h-1v1h-1v1h-1v1h2v2h-1v1H84v-2h1v-1h3v-1h1v-1h1v-2h1V9h1V8h1V6h1V5h1V4h1V3h-5v2h-5V3h1V1h2Z" />
      </>}
    </svg>
  )
}
