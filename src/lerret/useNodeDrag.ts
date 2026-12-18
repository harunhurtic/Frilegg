// Flytting av objekter på lerretet med pekerhendelser (mus, penn og berøring).
// Starter ikke før pekeren har beveget seg noen få piksler, slik at et vanlig
// klikk fortsatt bare markerer objektet. Hvis det dras et markert objekt,
// flyttes hele markeringen.
import { startTransition, useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Punkt } from './kamera'

export interface DragTilstand {
  ider: Set<string>
  dx: number
  dy: number
  /** Slippet er gjort; forskyvningen står til de nye plasseringene er lastet (unngår at objektene blinker tilbake). */
  ferdig?: boolean
}

export interface DragFerdig {
  nokkel: string
  ider: string[]
  flyttet: boolean
  dx: number
  dy: number
  tillegg: boolean
  slipp: Punkt
}

interface Opts {
  zoom: number
  valgte: Set<string>
  onTrykk: (nokkel: string, tillegg: boolean) => void
  onFerdig: (r: DragFerdig) => void
}

const TERSKEL = 4

export function useNodeDrag({ zoom, valgte, onTrykk, onFerdig }: Opts) {
  const [drag, setDrag] = useState<DragTilstand | null>(null)
  const zoomRef = useRef(zoom)
  const valgteRef = useRef(valgte)
  const onFerdigRef = useRef(onFerdig)
  const elementerRef = useRef<HTMLElement[]>([])
  const ryddTimer = useRef(0)
  useEffect(() => {
    zoomRef.current = zoom
    valgteRef.current = valgte
    onFerdigRef.current = onFerdig
  })

  /** Fjerner forskyvningen etter at de nye plasseringene er tegnet. */
  const ryddDrag = useCallback(() => {
    window.clearTimeout(ryddTimer.current)
    for (const el of elementerRef.current) {
      el.style.translate = ''
      el.style.zIndex = ''
    }
    elementerRef.current = []
    setDrag((d) => (d?.ferdig ? null : d))
  }, [])

  const onPointerDownNode = useCallback(
    (e: PointerEvent<HTMLElement>, nokkel: string) => {
      if (e.button !== 0) return
      if ((e.target as HTMLElement).closest('button, input, textarea, select, a, [data-ikke-dra]')) return
      e.stopPropagation()
      const tillegg = e.shiftKey || e.metaKey || e.ctrlKey
      const start = { x: e.clientX, y: e.clientY }
      const erValgt = valgteRef.current.has(nokkel)
      const ider = erValgt ? [...valgteRef.current] : [nokkel]
      if (!erValgt && !tillegg) onTrykk(nokkel, false)
      ryddDrag()
      let flyttet = false
      let dx = 0
      let dy = 0
      let ramme = 0

      // Selve flyttingen gjøres direkte på elementene (billig, jevn), mens resten av lerretet
      // (koblingslinjer og slippmål) oppdateres med lavere prioritet.
      function tegn() {
        ramme = 0
        for (const el of elementerRef.current) el.style.translate = `${dx}px ${dy}px`
        startTransition(() => setDrag({ ider: new Set(ider), dx, dy }))
      }

      function flytt(ev: globalThis.PointerEvent) {
        const avstand = Math.hypot(ev.clientX - start.x, ev.clientY - start.y)
        if (!flyttet && avstand > TERSKEL) {
          flyttet = true
          elementerRef.current = ider
            .map((id) => document.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`))
            .filter((el): el is HTMLElement => el !== null)
          // Det som dras, ligger over de andre kortene (også over kortet det slippes på).
          for (const el of elementerRef.current) el.style.zIndex = '10'
        }
        if (!flyttet) return
        dx = (ev.clientX - start.x) / zoomRef.current
        dy = (ev.clientY - start.y) / zoomRef.current
        if (!ramme) ramme = requestAnimationFrame(tegn)
      }
      function slipp(ev: globalThis.PointerEvent) {
        window.removeEventListener('pointermove', flytt)
        window.removeEventListener('pointerup', slipp)
        window.removeEventListener('pointercancel', slipp)
        if (ramme) cancelAnimationFrame(ramme)
        if (flyttet) {
          for (const el of elementerRef.current) el.style.translate = `${dx}px ${dy}px`
          setDrag({ ider: new Set(ider), dx, dy, ferdig: true })
          // Sikkerhetsnett om ingenting endres (f.eks. slipp utenfor).
          ryddTimer.current = window.setTimeout(ryddDrag, 1200)
        }
        onFerdigRef.current({ nokkel, ider, flyttet, dx, dy, tillegg, slipp: { x: ev.clientX, y: ev.clientY } })
      }
      window.addEventListener('pointermove', flytt)
      window.addEventListener('pointerup', slipp)
      window.addEventListener('pointercancel', slipp)
    },
    [onTrykk, ryddDrag],
  )

  return { drag, onPointerDownNode, ryddDrag }
}
