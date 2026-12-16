import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getIdentity, type Identity } from '../features/auth/authApi'
import { getRoom, mySeat } from '../features/lobby/roomApi'
import { useMenuSettings } from '../hooks/useMenuSettings'
import GameScreen, { GameStatus } from './GameScreen'

export function MultiGame() {
  const navigate = useNavigate()
  const scale = useMenuSettings(s => s.scale)
  const [game,setGame] = useState<{user:Identity,seat:number}>()
  const [failed,fail] = useState(false)
  const exit = () => navigate('/enter',{replace:true})
  useEffect(() => {
    let active = true
    async function restore() {
      const user = await getIdentity()
      if (!active) return
      if (user.mode === 'MULTI' && user.roomId && !user.gameId) return navigate('/enter?multi=1',{replace:true})
      if (!user.roomId || !user.gameId || user.mode !== 'MULTI') return navigate('/enter',{replace:true})
      const room = await getRoom(user.roomId)
      if (!active) return
      const seat = await mySeat(room)
      if (active) setGame({user,seat})
    }
    void restore().catch(() => { if (active) fail(true) })
    return () => { active = false }
  },[navigate])
  if (!game) return <main className="solo-loading"><GameStatus message={failed ? '게임 정보를 불러올 수 없습니다.' : '게임 정보를 확인하고 있습니다...'} onBack={exit} /></main>
  return <GameScreen {...game} scale={scale} onBack={exit} onReplay={exit} />
}
