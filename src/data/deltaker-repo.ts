import { hentDb } from './db-client'
import type { Deltaker, Samtykkestatus } from '../domain/types'
import { hentTagger } from '../domain/tagger'

interface DeltakerRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  prosjekt_id: string
  kode: string
  attributter: string
  samtykkestatus: string
  sletteplan_dato: string | null
}

function tilDeltaker(rad: DeltakerRad): Deltaker {
  return {
    id: rad.id,
    opprettet: rad.opprettet,
    endret: rad.endret,
    opphav: rad.opphav as Deltaker['opphav'],
    slettet: Boolean(rad.slettet),
    prosjektId: rad.prosjekt_id,
    kode: rad.kode,
    attributter: JSON.parse(rad.attributter),
    samtykkestatus: rad.samtykkestatus as Samtykkestatus,
    sletteplanDato: rad.sletteplan_dato,
  }
}

export async function finnDeltakerVedKode(prosjektId: string, kode: string): Promise<Deltaker | undefined> {
  const rader = await hentDb().select<DeltakerRad>(
    'SELECT * FROM deltaker WHERE prosjekt_id = ? AND kode = ? AND slettet = 0',
    [prosjektId, kode],
  )
  return rader[0] ? tilDeltaker(rader[0]) : undefined
}

export async function hentDeltakere(prosjektId: string): Promise<Deltaker[]> {
  const rader = await hentDb().select<DeltakerRad>(
    'SELECT * FROM deltaker WHERE prosjekt_id = ? AND slettet = 0 ORDER BY kode',
    [prosjektId],
  )
  return rader.map(tilDeltaker)
}

/**
 * Første deltaker knyttet til en sesjon. Brukes til å sette `sitat.deltaker_id`
 * når et segment løftes til sitat. Det gir en begrensning ved
 * fokusgrupper med flere deltakere.
 */
export async function hentForsteDeltakerForSesjon(sesjonId: string): Promise<Deltaker | undefined> {
  const rader = await hentDb().select<DeltakerRad>(
    `SELECT d.* FROM deltaker d
     JOIN sesjon_deltaker sd ON sd.deltaker_id = d.id
     WHERE sd.sesjon_id = ? AND d.slettet = 0
     ORDER BY d.kode LIMIT 1`,
    [sesjonId],
  )
  return rader[0] ? tilDeltaker(rader[0]) : undefined
}

/** Gruppene (f.eks. «Brukere», «Ledere») deltakerne i prosjektet er plassert i. Lagres som attributten `gruppe`. */
export async function hentGrupper(prosjektId: string): Promise<string[]> {
  const rader = await hentDb().select<{ g: string | null }>(
    `SELECT DISTINCT json_extract(attributter, '$.gruppe') AS g FROM deltaker
     WHERE prosjekt_id = ? AND slettet = 0 AND json_extract(attributter, '$.gruppe') IS NOT NULL AND json_extract(attributter, '$.gruppe') != ''`,
    [prosjektId],
  )
  return rader.map((r) => r.g as string).sort((a, b) => a.localeCompare(b, 'nb'))
}

/** Navnene på taggene som finnes i prosjektet, med verdiene som er brukt (til forslag når man legger til en tagg). */
export async function hentTaggNavn(prosjektId: string): Promise<Map<string, string[]>> {
  const rader = await hentDb().select<{ attributter: string }>('SELECT attributter FROM deltaker WHERE prosjekt_id = ? AND slettet = 0', [prosjektId])
  const kart = new Map<string, Set<string>>()
  for (const r of rader) {
    for (const t of hentTagger(JSON.parse(r.attributter))) {
      const verdier = kart.get(t.navn) ?? new Set<string>()
      if (t.verdi) verdier.add(t.verdi)
      kart.set(t.navn, verdier)
    }
  }
  return new Map([...kart.entries()].sort(([a], [b]) => a.localeCompare(b, 'nb')).map(([navn, v]) => [navn, [...v].sort((a, b) => a.localeCompare(b, 'nb', { numeric: true }))]))
}
