// Holder rede på hvor mye arbeid som er gjort i et prosjekt siden sist man tok sikkerhetskopi, og hva slags arbeid det var, så
// påminnelsen om å eksportere (useEksportPaaminnelse) kommer etter mye arbeid og ikke etter noen få endringer. Hver endring
// (kommando) gir poeng etter hva den rører: å legge til eller transkribere data veier tungt, å rette en tekst veier lite.
import type { Setning } from '../data/db-client'

export type Aktivitetsslag = 'data' | 'tekst' | 'koding' | 'lerret' | 'skriving' | 'annet'

export interface Aktivitet {
  poeng: number
  slag: Record<Aktivitetsslag, number>
}

export const AKTIVITET_HENDELSE = 'frilegg:aktivitet'
const nokkel = (prosjektId: string) => `frilegg:aktivitet:${prosjektId}`

const TOM: () => Aktivitet = () => ({ poeng: 0, slag: { data: 0, tekst: 0, koding: 0, lerret: 0, skriving: 0, annet: 0 } })

/** Hvilket slags arbeid og hvor mange poeng en tabell gir ved en endring; legge til eller fjerne hele data veier mest. */
function vektFor(verb: string, tabell: string): { slag: Aktivitetsslag; vekt: number } {
  const tung = verb !== 'UPDATE'
  switch (tabell) {
    case 'sesjon':
    case 'medie':
    case 'transkripsjon':
      return { slag: 'data', vekt: tung ? 12 : 0.5 }
    case 'ytring':
      return { slag: 'tekst', vekt: 1 }
    case 'segment':
    case 'segment_kode':
    case 'kode':
    case 'sitat':
      return { slag: 'koding', vekt: 2 }
    case 'tema':
    case 'analyse':
    case 'analyse_kode':
    case 'sitat_tema':
      return { slag: 'lerret', vekt: 1.5 }
    case 'memo':
    case 'kommentar':
    case 'funn':
    case 'funn_tema':
    case 'funn_sitat':
    case 'rapportkapittel':
    case 'rapportkapittel_funn':
      return { slag: 'skriving', vekt: 3 }
    case 'deltaker':
    case 'sesjon_deltaker':
      return { slag: 'annet', vekt: 0.5 }
    default:
      return { slag: 'annet', vekt: 1 }
  }
}

/** Poeng og slag for én endring (de tyngste setningene teller; mange tekstrader på en gang er en import eller transkribering). */
export function vurderEndring(setninger: Setning[]): { slag: Aktivitetsslag; vekt: number } {
  let best = { slag: 'annet' as Aktivitetsslag, vekt: 0 }
  let ytringsrader = 0
  for (const s of setninger) {
    const m = /^\s*(INSERT(?:\s+OR\s+\w+)?\s+INTO|UPDATE|DELETE\s+FROM)\s+"?(\w+)/i.exec(s.sql)
    if (!m) continue
    const verb = m[1].toUpperCase().startsWith('INSERT') ? 'INSERT' : m[1].toUpperCase().startsWith('DELETE') ? 'DELETE' : 'UPDATE'
    const tabell = m[2].toLowerCase()
    if (tabell === 'ytring' && verb !== 'UPDATE') ytringsrader++
    const v = vektFor(verb, tabell)
    if (v.vekt > best.vekt) best = v
  }
  // Mange nye tekstrader på en gang er en transkripsjon eller en import, ikke en liten rettelse.
  if (ytringsrader >= 30) return { slag: 'data', vekt: 12 }
  return best
}

export function hentAktivitet(prosjektId: string): Aktivitet {
  try {
    const lest = JSON.parse(localStorage.getItem(nokkel(prosjektId)) ?? 'null') as Aktivitet | null
    if (lest && typeof lest.poeng === 'number') return { ...TOM(), ...lest, slag: { ...TOM().slag, ...lest.slag } }
  } catch {
    // Ugyldig lagret verdi: begynn på nytt.
  }
  return TOM()
}

export function registrerAktivitet(prosjektId: string, setninger: Setning[]): void {
  const { slag, vekt } = vurderEndring(setninger)
  if (vekt <= 0) return
  const a = hentAktivitet(prosjektId)
  a.poeng += vekt
  a.slag[slag] += vekt
  try {
    localStorage.setItem(nokkel(prosjektId), JSON.stringify(a))
  } catch {
    // Ingen lagring tilgjengelig.
  }
  window.dispatchEvent(new CustomEvent(AKTIVITET_HENDELSE, { detail: prosjektId }))
}

export function nullstillAktivitet(prosjektId: string): void {
  try {
    localStorage.removeItem(nokkel(prosjektId))
  } catch {
    // Ingen lagring tilgjengelig.
  }
}

/** Hva det meste av arbeidet gikk ut på. */
export function dominerendeSlag(a: Aktivitet): Aktivitetsslag {
  return (Object.entries(a.slag) as [Aktivitetsslag, number][]).sort((x, y) => y[1] - x[1])[0][0]
}
