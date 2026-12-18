// Felles ramme for alle objekter på lerretet (kode, tema, notat): plassering,
// målt størrelse (til koblingslinjer, minikart og «tilpass til innhold») og
// tastaturflytting. Selve draingen styres av TemaLerret via onPointerDown.
import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

interface LerretNodeProps {
  nokkel: string
  type: 'kode' | 'tema' | 'notat'
  x: number
  y: number
  valgt: boolean
  fokusert?: boolean
  etikett: string
  className?: string
  onPointerDown: (e: PointerEvent<HTMLDivElement>, nokkel: string) => void
  onStorrelse: (nokkel: string, bredde: number, hoyde: number) => void
  onTastatur: (e: KeyboardEvent<HTMLDivElement>, nokkel: string) => void
  onDobbeltklikk?: () => void
  children: ReactNode
}

export function LerretNode({ nokkel, type, x, y, valgt, etikett, className, onPointerDown, onStorrelse, onTastatur, onDobbeltklikk, children }: LerretNodeProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new ResizeObserver(() => onStorrelse(nokkel, el.offsetWidth, el.offsetHeight))
    obs.observe(el)
    onStorrelse(nokkel, el.offsetWidth, el.offsetHeight)
    return () => obs.disconnect()
  }, [nokkel, onStorrelse])

  return (
    <div
      ref={ref}
      data-node={nokkel}
      data-node-type={type}
      className={`lerretnode lerretnode--${type}${valgt ? ' lerretnode--valgt' : ''}${className ? ` ${className}` : ''}`}
      style={{ left: x, top: y }}
      tabIndex={0}
      role="group"
      aria-label={valgt ? `${etikett} (valgt)` : etikett}
      onPointerDown={(e) => onPointerDown(e, nokkel)}
      onKeyDown={(e) => onTastatur(e, nokkel)}
      onDoubleClick={onDobbeltklikk}
    >
      {children}
    </div>
  )
}
