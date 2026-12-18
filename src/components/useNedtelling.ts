// Nedtelling for varsler: tiden går bare mens ingen holder musen over varselet eller har fokus i det, og fortsetter der den stoppet
// (den starter ikke på nytt). Stolpen nederst i varselet bruker `stolpestil`, så den står stille og går videre i takt med tiden.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'

export function useNedtelling(varighetMs: number, onFerdig: () => void, nokkel: string = '') {
  const [hover, setHover] = useState(false)
  const [fokus, setFokus] = useState(false)
  const pauset = hover || fokus
  const rest = useRef(varighetMs)
  const forrigeNokkel = useRef(nokkel)

  useEffect(() => {
    // Et nytt varsel (ny tekst) i samme komponent starter på nytt.
    if (forrigeNokkel.current !== nokkel) {
      forrigeNokkel.current = nokkel
      rest.current = varighetMs
    }
    if (pauset) return
    const startet = Date.now()
    const timer = window.setTimeout(onFerdig, rest.current)
    return () => {
      window.clearTimeout(timer)
      rest.current = Math.max(0, rest.current - (Date.now() - startet))
    }
  }, [pauset, onFerdig, varighetMs, nokkel])

  const stolpestil: CSSProperties = { animationDuration: `${varighetMs}ms`, animationPlayState: pauset ? 'paused' : 'running' }
  const hendelser = {
    onMouseEnter: useCallback(() => setHover(true), []),
    onMouseLeave: useCallback(() => setHover(false), []),
    onFocus: useCallback(() => setFokus(true), []),
    onBlur: useCallback(() => setFokus(false), []),
  }
  return { hendelser, stolpestil, nokkel }
}
