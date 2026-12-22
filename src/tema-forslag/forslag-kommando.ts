// Lager en ny analyseversjon med de foreslåtte temaene i én kommando (som kan angres som én handling). Kodene og transkripsjonen røres ikke:
// bare temaene, og hvilken kode som ligger i hvilket tema, hører til den nye versjonen. Koder uten tema får plass på lerretet som vanlig.
import { naTidsstempel, type Kommando } from '../core/commands'
import { settKodeTema } from '../core/analyse-sql'
import type { Setning } from '../data/db-client'
import type { Temaforslag } from './forslag'

const BREDDE = 420
const KOLONNER = 3
const TOPP = 150
const PER_KODE = 40
const LUFT = 80

/** Plassering på lerretet: tre temaer per rad, med høyde etter hvor mange koder det største i raden har. */
export function plasserTemaer(antallKoderPerTema: number[]): { x: number; y: number }[] {
  const ut: { x: number; y: number }[] = []
  let y = 0
  for (let start = 0; start < antallKoderPerTema.length; start += KOLONNER) {
    const rad = antallKoderPerTema.slice(start, start + KOLONNER)
    rad.forEach((_, k) => ut.push({ x: k * BREDDE, y }))
    y += TOPP + Math.max(...rad) * PER_KODE + LUFT
  }
  return ut
}

export function byggForeslaTemaerKommando(prosjektId: string, navn: string, beskrivelse: string, forslag: Temaforslag): { kommando: Kommando; analyseId: string } {
  const na = naTidsstempel()
  const analyseId = crypto.randomUUID()
  const plasser = plasserTemaer(forslag.temaer.map((t) => t.kodeIder.length))
  const gjor: Setning[] = [
    {
      sql: "INSERT INTO analyse (id, opprettet, endret, opphav, slettet, prosjekt_id, navn, beskrivelse) VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?)",
      parametre: [analyseId, na, na, prosjektId, navn, beskrivelse],
    },
  ]
  forslag.temaer.forEach((t, i) => {
    const temaId = crypto.randomUUID()
    gjor.push({
      sql: `INSERT INTO tema (id, opprettet, endret, opphav, slettet, prosjekt_id, overordnet_tema_id, navn, beskrivelse, status, posisjon_x, posisjon_y, analyse_id)
            VALUES (?, ?, ?, 'menneske', 0, ?, NULL, ?, '', 'initielt', ?, ?, ?)`,
      parametre: [temaId, na, na, prosjektId, t.navn, plasser[i].x, plasser[i].y, analyseId],
    })
    for (const kodeId of t.kodeIder) gjor.push(settKodeTema(analyseId, kodeId, temaId))
  })
  return {
    analyseId,
    kommando: {
      etikett: `Foreslå temaer «${navn}» (${forslag.temaer.length} temaer)`,
      prosjektId,
      gjor: () => gjor,
      angre: () => [
        { sql: 'DELETE FROM analyse_kode WHERE analyse_id = ?', parametre: [analyseId] },
        { sql: 'DELETE FROM tema WHERE analyse_id = ?', parametre: [analyseId] },
        { sql: 'DELETE FROM analyse WHERE id = ?', parametre: [analyseId] },
      ],
    },
  }
}
