// Tolker hjulhendelser til lerretshandlinger, for to måter å navigere på:
// - «styreflate» (touchpad): to-fingers rulling flytter lerretet, klyping
//   (som nettleseren sender som ctrl + hjul) zoomer.
// - «mus»: hjulet zoomer, og lerretet flyttes ved å dra (mellomknapp, hånd-
//   verktøyet eller mellomrom + dra).
// Funksjonen er ren og testet; selve lyttingen skjer i useKamera.ts.
import type { Punkt } from './kamera'

export type NavModus = 'styreflate' | 'mus'

export type NavHandling = { type: 'panorer'; dx: number; dy: number } | { type: 'zoom'; faktor: number; skjermPunkt: Punkt }

export interface HjulInput {
  deltaX: number
  deltaY: number
  deltaMode: number
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  /** Markørposisjon relativt til lerretets øvre venstre hjørne. */
  punkt: Punkt
}

const SIDEHOYDE_PIKSLER = 600

function begrens(v: number, min: number, maks: number): number {
  return Math.min(maks, Math.max(min, v))
}

function normaliser(v: number, deltaMode: number): number {
  if (deltaMode === 1) return v * 16
  if (deltaMode === 2) return v * SIDEHOYDE_PIKSLER
  return v
}

export function tolkHjul(e: HjulInput, modus: NavModus): NavHandling {
  const dx = normaliser(e.deltaX, e.deltaMode)
  const dy = normaliser(e.deltaY, e.deltaMode)

  if (e.ctrlKey || e.metaKey) {
    return { type: 'zoom', faktor: Math.exp(-begrens(dy, -40, 40) * 0.012), skjermPunkt: e.punkt }
  }
  if (modus === 'mus') {
    if (e.shiftKey) return { type: 'panorer', dx: -(dx || dy), dy: 0 }
    return { type: 'zoom', faktor: Math.exp(-begrens(dy, -100, 100) * 0.0015), skjermPunkt: e.punkt }
  }
  if (e.shiftKey && dx === 0) return { type: 'panorer', dx: -dy, dy: 0 }
  return { type: 'panorer', dx: -dx, dy: -dy }
}
