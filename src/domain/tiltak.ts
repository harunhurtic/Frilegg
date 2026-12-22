// Tiltak under et funn lagres som JSON. Eldre prosjekter har bare tekst per tiltak; den leses som tittel uten beskrivelse.
import type { Tiltak } from './types'

export function tolkTiltak(json: string): Tiltak[] {
  let rad: unknown
  try {
    rad = JSON.parse(json)
  } catch {
    return []
  }
  if (!Array.isArray(rad)) return []
  return rad.flatMap((x): Tiltak[] => {
    if (typeof x === 'string') return x.trim() ? [{ tittel: x.trim(), beskrivelse: '' }] : []
    if (x && typeof x === 'object') {
      const o = x as { tittel?: unknown; beskrivelse?: unknown }
      const tittel = typeof o.tittel === 'string' ? o.tittel.trim() : ''
      const beskrivelse = typeof o.beskrivelse === 'string' ? o.beskrivelse.trim() : ''
      return tittel || beskrivelse ? [{ tittel: tittel || beskrivelse, beskrivelse: tittel ? beskrivelse : '' }] : []
    }
    return []
  })
}

/** Tiltaket som én linje i rapporten: «Tittel: beskrivelse». */
export function tiltakTekst(t: Tiltak): string {
  return t.beskrivelse ? `${t.tittel}: ${t.beskrivelse}` : t.tittel
}
