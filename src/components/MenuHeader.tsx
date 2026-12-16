import GameLogo from './GameLogo'
import { useMusicControls } from '../hooks/useMenuMusic'

function MenuHeader({ children }: { children?: string }) {
  const music = useMusicControls()

  return (
    <header className="menu-heading">
      <h1 id="menu-heading"><span className="main-menu__trend" aria-hidden="true" />{children ?? <GameLogo />}</h1>
      {music.button}
    </header>
  )
}

export default MenuHeader
