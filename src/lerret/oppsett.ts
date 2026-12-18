// Standardplassering av objekter som ennå ikke har en lagret posisjon.
import type { Punkt } from './kamera'

const KOLONNER = 3
const X_AVSTAND = 230
const Y_AVSTAND = 120

/** Rutenett til koder uten lagret posisjon, slik at de aldri legger seg oppå hverandre. */
export function standardKodePosisjon(indeks: number): Punkt {
  return { x: 40 + (indeks % KOLONNER) * X_AVSTAND, y: 40 + Math.floor(indeks / KOLONNER) * Y_AVSTAND }
}

/** Plassering for et nytt objekt: midt i visningen, forskjøvet litt slik at flere nye ikke dekker hverandre. */
export function nyttObjektPosisjon(midte: Punkt, antallFraFor: number): Punkt {
  const forskyvning = (antallFraFor % 6) * 24
  return { x: Math.round(midte.x - 110 + forskyvning), y: Math.round(midte.y - 60 + forskyvning) }
}
