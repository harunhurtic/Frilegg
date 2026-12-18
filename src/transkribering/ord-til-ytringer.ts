// Grupperer Whisper sin flate ord-for-ord-tidskodeliste til ytringer,
// i samme mellomformat (TolketTranskripsjon) som import-tolkerne for
// vtt/srt/docx/json produserer (src/import/typer.ts) — slik gjenbrukes hele
// resten av importflyten uendret for lokalt transkriberte filer.
//
// Lokal transkribering gir ingen talergjenkjenning (utsatt), så `taler` er
// alltid null her.
//
// Whisper sin pipeline (transformers.js) gir ikke noen per-ord
// modellkonfidens via det offentlige API-et (kun tidskoder).
// `sikkerhet` er derfor en fast, dokumentert
// plassholderverdi over usikkerhetsterskelen i editoren
// (src/editor/ytring-operasjoner.ts), ikke en reell per-ord-score.
import type { TolketOrd, TolketTranskripsjon, TolketYtring } from '../import/typer'

export const MASKINTRANSKRIBERING_SIKKERHET = 0.75

const MAKS_PAUSE_SEKUND = 2
const MAKS_YTRING_SEKUND = 25
const SETNINGSSLUTT = /[.!?]["')\]]?$/

export interface TranskribertOrd {
  tekst: string
  start: number
  slutt: number
}

export function grupperOrdTilYtringer(ord: TranskribertOrd[], sikkerhet = MASKINTRANSKRIBERING_SIKKERHET): TolketTranskripsjon {
  const ytringer: TolketYtring[] = []
  let gjeldende: TolketOrd[] = []

  function avslutt() {
    if (gjeldende.length === 0) return
    const tekst = gjeldende
      .map((o) => o.ord)
      .join(' ')
      .replace(/\s+([.,!?;:])/g, '$1')
    ytringer.push({
      taler: null,
      start: gjeldende[0].start,
      slutt: gjeldende[gjeldende.length - 1].slutt,
      tekst,
      ord: gjeldende,
    })
    gjeldende = []
  }

  for (const o of ord) {
    const tekst = o.tekst.trim()
    if (!tekst) continue
    const forrige = gjeldende[gjeldende.length - 1]
    if (forrige) {
      const pause = o.start - forrige.slutt
      const varighet = o.slutt - gjeldende[0].start
      if (pause > MAKS_PAUSE_SEKUND || varighet > MAKS_YTRING_SEKUND) avslutt()
    }
    gjeldende.push({ ord: tekst, start: o.start, slutt: o.slutt, sikkerhet })
    if (SETNINGSSLUTT.test(tekst) && gjeldende.length >= 4) avslutt()
  }
  avslutt()

  return { talere: [], ytringer, advarsler: [], harTidskoder: true }
}
