// Et uendelig lerret i stil med Miro og FigJam: flytt med to fingre på
// styreflaten (eller dra/hånd-verktøyet med mus), zoom med klyping eller
// hjulet, og marker flere objekter ved å dra et rektangel. Flytende
// verktøy ligger utenfor dette laget (se TemaLerret.tsx) og påvirker ikke
// kameraet. Selve kamera- og hjulmatematikken er i kamera.ts/navigasjon.ts.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { boksFraPunkter, panorer, skjermTilLerret, zoomRundt, STANDARD_KAMERA, type Boks, type Kamera, type Punkt } from './kamera'
import { tolkHjul, type NavModus } from './navigasjon'

export type Verktoy = 'velg' | 'hand'

export interface LerretHandtak {
  visning(): { bredde: number; hoyde: number }
}

interface LerretProps {
  kamera: Kamera
  onKamera: (oppdater: (k: Kamera) => Kamera) => void
  navModus: NavModus
  verktoy: Verktoy
  /** Kryss-markør når et objekt skal plasseres med neste klikk. */
  plasserer?: boolean
  etikett: string
  beskrivelseId?: string
  onMarkering: (boks: Boks, tillegg: boolean) => void
  /** Underveis i en markering (null når en ny begynner), slik at rekkefølgen objektene ble dratt over kan huskes. */
  onMarkeringUnderveis?: (boks: Boks | null) => void
  onBakgrunnKlikk: (lerretPunkt: Punkt) => void
  onBakgrunnDobbeltklikk: (lerretPunkt: Punkt) => void
  onTilpass: () => void
  /** Meldes når lerretets størrelse endres (til minikart og «tilpass til innhold»). */
  onVisning?: (bredde: number, hoyde: number) => void
  children: ReactNode
}

const MARKERING_TERSKEL = 4

function erSkrivefelt(el: EventTarget | null): boolean {
  return el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
}

export const Lerret = forwardRef<LerretHandtak, LerretProps>(function Lerret(
  { kamera, onKamera, navModus, verktoy, plasserer, etikett, beskrivelseId, onMarkering, onMarkeringUnderveis, onBakgrunnKlikk, onBakgrunnDobbeltklikk, onTilpass, onVisning, children },
  ref,
) {
  const flateRef = useRef<HTMLDivElement>(null)
  const kameraRef = useRef(kamera)
  const navModusRef = useRef(navModus)
  useEffect(() => {
    kameraRef.current = kamera
    navModusRef.current = navModus
  })
  useEffect(() => {
    const el = flateRef.current
    if (!el || !onVisning) return
    const obs = new ResizeObserver(() => onVisning(el.clientWidth, el.clientHeight))
    obs.observe(el)
    onVisning(el.clientWidth, el.clientHeight)
    return () => obs.disconnect()
  }, [onVisning])
  const [mellomrom, setMellomrom] = useState(false)
  const [markering, setMarkering] = useState<{ fra: Punkt; til: Punkt } | null>(null)
  const [drar, setDrar] = useState(false)
  const pekere = useRef(new Map<number, Punkt>())
  const dragState = useRef<
    | { type: 'pan'; start: Punkt; kamera: Kamera }
    | { type: 'markering'; start: Punkt; flyttet: boolean; shift: boolean }
    | { type: 'pinch'; avstand: number; kamera: Kamera; midte: Punkt }
    | null
  >(null)

  useImperativeHandle(ref, () => ({
    visning() {
      const r = flateRef.current?.getBoundingClientRect()
      return { bredde: r?.width ?? 0, hoyde: r?.height ?? 0 }
    },
  }))

  const relativ = useCallback((klientX: number, klientY: number): Punkt => {
    const r = flateRef.current?.getBoundingClientRect()
    return { x: klientX - (r?.left ?? 0), y: klientY - (r?.top ?? 0) }
  }, [])

  // Hjul og klyping: må være en ikke-passiv lytter for å kunne stoppe sidens egen rulling/zoom.
  useEffect(() => {
    const el = flateRef.current
    if (!el) return
    function hjul(e: WheelEvent) {
      e.preventDefault()
      const handling = tolkHjul(
        { deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, punkt: relativ(e.clientX, e.clientY) },
        navModusRef.current,
      )
      if (handling.type === 'panorer') onKamera((k) => panorer(k, handling.dx, handling.dy))
      else onKamera((k) => zoomRundt(k, handling.skjermPunkt, k.zoom * handling.faktor))
    }
    // Safari sender egne gesture-hendelser for klyping i stedet for ctrl + hjul.
    let gestStart = 1
    let gestKamera: Kamera = STANDARD_KAMERA
    function gestStartFn(e: Event) {
      e.preventDefault()
      gestStart = 1
      gestKamera = kameraRef.current
    }
    function gestEndre(e: Event) {
      e.preventDefault()
      const g = e as Event & { scale: number; clientX: number; clientY: number }
      const punkt = relativ(g.clientX, g.clientY)
      onKamera(() => zoomRundt(gestKamera, punkt, gestKamera.zoom * (g.scale / gestStart)))
    }
    el.addEventListener('wheel', hjul, { passive: false })
    el.addEventListener('gesturestart', gestStartFn)
    el.addEventListener('gesturechange', gestEndre)
    return () => {
      el.removeEventListener('wheel', hjul)
      el.removeEventListener('gesturestart', gestStartFn)
      el.removeEventListener('gesturechange', gestEndre)
    }
  }, [onKamera, relativ])

  // Mellomrom holdt nede gir midlertidig hånd-verktøy (som i Miro/FigJam).
  useEffect(() => {
    function ned(e: globalThis.KeyboardEvent) {
      if (e.code === 'Space' && !erSkrivefelt(e.target) && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        setMellomrom(true)
      }
    }
    function opp(e: globalThis.KeyboardEvent) {
      if (e.code === 'Space') setMellomrom(false)
    }
    window.addEventListener('keydown', ned)
    window.addEventListener('keyup', opp)
    return () => {
      window.removeEventListener('keydown', ned)
      window.removeEventListener('keyup', opp)
    }
  }, [])

  function erBakgrunn(e: { target: EventTarget | null }): boolean {
    return !(e.target as HTMLElement).closest('[data-node]')
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!erBakgrunn(e)) return
    flateRef.current?.focus({ preventScroll: true })
    const p = relativ(e.clientX, e.clientY)
    pekere.current.set(e.pointerId, p)
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Pekeren finnes ikke (f.eks. en hendelse laget av gjennomgangen): da fungerer det uten fangst.
    }

    if (e.pointerType === 'touch' && pekere.current.size === 2) {
      const [a, b] = [...pekere.current.values()]
      dragState.current = { type: 'pinch', avstand: Math.hypot(a.x - b.x, a.y - b.y), kamera: kameraRef.current, midte: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
      setMarkering(null)
      return
    }
    const panorerer = e.button === 1 || verktoy === 'hand' || mellomrom || e.pointerType === 'touch'
    if (panorerer && (e.button === 0 || e.button === 1)) {
      e.preventDefault()
      dragState.current = { type: 'pan', start: p, kamera: kameraRef.current }
      setDrar(true)
    } else if (e.button === 0) {
      dragState.current = { type: 'markering', start: p, flyttet: false, shift: e.shiftKey || e.metaKey || e.ctrlKey }
      onMarkeringUnderveis?.(null)
    }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const state = dragState.current
    if (!state) return
    const p = relativ(e.clientX, e.clientY)
    pekere.current.set(e.pointerId, p)
    if (state.type === 'pan') {
      onKamera(() => ({ ...state.kamera, x: state.kamera.x + (p.x - state.start.x), y: state.kamera.y + (p.y - state.start.y) }))
    } else if (state.type === 'pinch' && pekere.current.size >= 2) {
      const [a, b] = [...pekere.current.values()]
      const avstand = Math.hypot(a.x - b.x, a.y - b.y)
      const midte = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const zoomet = zoomRundt(state.kamera, state.midte, state.kamera.zoom * (avstand / Math.max(state.avstand, 1)))
      onKamera(() => ({ ...zoomet, x: zoomet.x + (midte.x - state.midte.x), y: zoomet.y + (midte.y - state.midte.y) }))
    } else if (state.type === 'markering') {
      if (!state.flyttet && Math.hypot(p.x - state.start.x, p.y - state.start.y) > MARKERING_TERSKEL) state.flyttet = true
      if (state.flyttet) {
        setMarkering({ fra: state.start, til: p })
        onMarkeringUnderveis?.(boksFraPunkter(skjermTilLerret(kameraRef.current, state.start), skjermTilLerret(kameraRef.current, p)))
      }
    }
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const state = dragState.current
    pekere.current.delete(e.pointerId)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (!state) return
    if (state.type === 'pinch') {
      if (pekere.current.size < 2) dragState.current = null
      return
    }
    dragState.current = null
    setDrar(false)
    if (state.type === 'markering') {
      const p = relativ(e.clientX, e.clientY)
      if (state.flyttet) {
        const a = skjermTilLerret(kameraRef.current, state.start)
        const b = skjermTilLerret(kameraRef.current, p)
        onMarkering(boksFraPunkter(a, b), state.shift)
      } else {
        onBakgrunnKlikk(skjermTilLerret(kameraRef.current, p))
      }
      setMarkering(null)
    }
  }

  function onDoubleClick(e: MouseEvent<HTMLDivElement>) {
    if (!erBakgrunn(e)) return
    onBakgrunnDobbeltklikk(skjermTilLerret(kameraRef.current, relativ(e.clientX, e.clientY)))
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return
    const v = flateRef.current?.getBoundingClientRect()
    const midte = { x: (v?.width ?? 0) / 2, y: (v?.height ?? 0) / 2 }
    const steg = e.shiftKey ? 240 : 60
    switch (e.key) {
      case '+':
      case '=':
        onKamera((k) => zoomRundt(k, midte, k.zoom * 1.2))
        break
      case '-':
        onKamera((k) => zoomRundt(k, midte, k.zoom / 1.2))
        break
      case '0':
        onKamera((k) => zoomRundt(k, midte, 1))
        break
      case '1':
        onTilpass()
        break
      case 'ArrowLeft':
        onKamera((k) => panorer(k, steg, 0))
        break
      case 'ArrowRight':
        onKamera((k) => panorer(k, -steg, 0))
        break
      case 'ArrowUp':
        onKamera((k) => panorer(k, 0, steg))
        break
      case 'ArrowDown':
        onKamera((k) => panorer(k, 0, -steg))
        break
      default:
        return
    }
    e.preventDefault()
  }

  const stil = {
    '--kamera-x': `${kamera.x}px`,
    '--kamera-y': `${kamera.y}px`,
    '--kamera-zoom': kamera.zoom,
  } as CSSProperties

  const pekerKlasse = drar ? 'lerret--drar' : verktoy === 'hand' || mellomrom ? 'lerret--hand' : plasserer ? 'lerret--plasserer' : ''
  const rektangel = markering ? boksFraPunkter(markering.fra, markering.til) : null

  return (
    <>
      <div
        ref={flateRef}
        className={`lerret ${pekerKlasse}`}
        style={stil}
        role="region"
        aria-label={etikett}
        aria-describedby={beskrivelseId}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onKeyDown={onKeyDown}
      >
        <div className="lerret__verden" style={{ transform: `translate(${kamera.x}px, ${kamera.y}px) scale(${kamera.zoom})` }}>
          {children}
        </div>
        {rektangel && (
          <div className="lerret__markering" style={{ left: rektangel.x, top: rektangel.y, width: rektangel.bredde, height: rektangel.hoyde }} aria-hidden="true" />
        )}
      </div>
    </>
  )
})
