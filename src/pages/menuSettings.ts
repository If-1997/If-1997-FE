import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const useMenuSettings = create(
  persist(
    () => ({ english: false, scale: 100, music: 35, effects: 40, chartGrid: false }),
    { name: 'if1997-menu-settings' },
  ),
)
