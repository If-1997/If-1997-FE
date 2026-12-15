// 방 공개 이벤트와 개인 알림(소문·주간 자산)은 서로 다른 순번을 사용한다.
export type Envelope = { type: string, roomId: string, seq: number, serverTime: number, payload: unknown, personal: boolean }

export function roomEvents(roomId: string, receive: (event: Envelope) => void, disconnected: () => void) {
  const url = new URL('/ws', location.href)
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const socket = new WebSocket(url, 'v12.stomp')
  const lastSeq = new Map<string, number>()
  let pending = ''
  let heartbeat = 0
  let stopped = false
  let lastMessage = Date.now()
  const timeout = window.setTimeout(() => socket.close(), 10000)
  const ready = new Promise<void>((resolve, reject) => {
    socket.onopen = () => {
      socket.send('CONNECT\naccept-version:1.2\nhost:' + url.hostname + '\nheart-beat:10000,10000\n\n\0')
    }
    socket.onclose = () => {
      window.clearTimeout(timeout)
      window.clearInterval(heartbeat)
      if (!stopped) disconnected()
      reject(new Error('전산망 연결 종료'))
    }
    socket.onmessage = ({data}) => {
      lastMessage = Date.now()
      const frames = (pending + data).split('\0')
      pending = frames.pop()!.trimStart()
      for (const frame of frames) {
        const text = frame.trimStart().replaceAll('\r\n','\n')
        if (text.startsWith('CONNECTED\n')) {
          window.clearTimeout(timeout)
          const topics = ['/topic/rooms/' + roomId, '/user/queue/events']
          topics.forEach((topic, id) => {
            socket.send('SUBSCRIBE\nid:' + id + '\ndestination:' + topic + '\nack:auto\n\n\0')
          })
          heartbeat = window.setInterval(() => {
            if (Date.now() - lastMessage > 30000) socket.close()
            else if (socket.readyState === WebSocket.OPEN) socket.send('\n')
          }, 10000)
          resolve()
        } else if (text.startsWith('MESSAGE\n')) {
          const split = text.indexOf('\n\n')
          const subscription = text.slice(0,split).match(/^subscription:(.+)$/m)?.[1]
          if (!subscription) continue
          try {
            const event: Envelope = JSON.parse(text.slice(split+2))
            if (event.roomId !== roomId || event.seq <= (lastSeq.get(subscription) ?? -1)) continue
            lastSeq.set(subscription, event.seq)
            receive({...event, personal:subscription === '1'})
          } catch {
            socket.close()
          }
        } else if (text.startsWith('ERROR')) socket.close()
      }
    }
  })
  return {ready, close() { stopped = true; socket.close() }}
}
