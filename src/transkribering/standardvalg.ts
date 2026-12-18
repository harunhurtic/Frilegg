// Innstillinger for lokal transkribering som huskes på denne maskinen:
// standard språk og modellstørrelse. Brukes som startverdi når en mediefil
// skal transkriberes.
import { MODELLSTORRELSER, TRANSKRIBERINGSSPRAK, type Modellstorrelse, type Transkriberingssprak } from './modellregister'

const NOKKEL = 'frilegg:transkribering-standard-v2'
// Eldre lagring: «Automatisk» var tidligere et mulig standardvalg; nå er norsk (bokmål) standard med mindre man velger noe annet.
const GAMMEL_NOKKEL = 'frilegg:transkribering-standard'

export interface Transkriberingsstandard {
  sprak: Transkriberingssprak
  storrelse: Modellstorrelse
}

export const FABRIKKSTANDARD: Transkriberingsstandard = { sprak: 'bokmaal', storrelse: 'small' }

export function hentTranskriberingsstandard(): Transkriberingsstandard {
  try {
    const lagret = localStorage.getItem(NOKKEL)
    const rå = JSON.parse(lagret ?? localStorage.getItem(GAMMEL_NOKKEL) ?? '{}') as Partial<Transkriberingsstandard>
    if (!lagret && rå.sprak === 'automatisk') rå.sprak = 'bokmaal'
    return {
      sprak: TRANSKRIBERINGSSPRAK.includes(rå.sprak as Transkriberingssprak) ? (rå.sprak as Transkriberingssprak) : FABRIKKSTANDARD.sprak,
      storrelse: MODELLSTORRELSER.includes(rå.storrelse as Modellstorrelse) ? (rå.storrelse as Modellstorrelse) : FABRIKKSTANDARD.storrelse,
    }
  } catch {
    return FABRIKKSTANDARD
  }
}

export function lagreTranskriberingsstandard(valg: Transkriberingsstandard): void {
  localStorage.setItem(NOKKEL, JSON.stringify(valg))
}
