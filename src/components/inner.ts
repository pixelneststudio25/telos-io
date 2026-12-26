import { createContext, useContext, useEffect } from 'react'

/** Inner screens report themselves here, so the bottom bar and Add button can get out of their way. */
export const InnerScreens = createContext<() => () => void>(() => () => {})

export function useInnerScreen() {
  const enter = useContext(InnerScreens)
  useEffect(() => enter(), [enter])
}
