import { hentDb, type Setning } from './db-client'

export interface EndringsloggRad {
  id: string
  tidspunkt: string
  etikett: string
  /** Endringen er angret (med Angre eller «Last inn herfra»). */
  angret: boolean
}

/**
 * Endringer i prosjektet, nyeste først. `endringslogg` lagrer ikke hvilket objekt en kommando gjaldt,
 * bare en beskrivende etikett og SQL for å gjøre og angre endringen, så dette er prosjektets fulle historikk.
 */
export async function hentEndringer(prosjektId: string, antall = 200): Promise<EndringsloggRad[]> {
  const rader = await hentDb().select<{ id: string; tidspunkt: string; etikett: string; angret: number }>(
    'SELECT id, tidspunkt, etikett, angret FROM endringslogg WHERE prosjekt_id = ? ORDER BY tidspunkt DESC, rowid DESC LIMIT ?',
    [prosjektId, antall],
  )
  return rader.map((r) => ({ id: r.id, tidspunkt: r.tidspunkt, etikett: r.etikett, angret: Boolean(r.angret) }))
}

/** Hvor mange endringer (som ikke er angret) som er gjort fra og med denne endringen. */
export async function tellEndringerFra(prosjektId: string, loggId: string): Promise<number> {
  const [rad] = await hentDb().select<{ n: number }>(
    `SELECT COUNT(*) AS n FROM endringslogg
     WHERE prosjekt_id = ? AND angret = 0 AND (tidspunkt > (SELECT tidspunkt FROM endringslogg WHERE id = ?)
       OR (tidspunkt = (SELECT tidspunkt FROM endringslogg WHERE id = ?) AND rowid >= (SELECT rowid FROM endringslogg WHERE id = ?)))`,
    [prosjektId, loggId, loggId, loggId],
  )
  return rad?.n ?? 0
}

/**
 * «Last inn herfra»: setter prosjektet tilbake til rett før denne endringen ved å angre den og alle
 * endringene etter, nyeste først. Det kan ikke reverseres.
 */
export async function lastInnHerfra(prosjektId: string, loggId: string): Promise<number> {
  const db = hentDb()
  const rader = await db.select<{ id: string; angre_sql: string }>(
    `SELECT id, angre_sql FROM endringslogg
     WHERE prosjekt_id = ? AND angret = 0 AND (tidspunkt > (SELECT tidspunkt FROM endringslogg WHERE id = ?)
       OR (tidspunkt = (SELECT tidspunkt FROM endringslogg WHERE id = ?) AND rowid >= (SELECT rowid FROM endringslogg WHERE id = ?)))
     ORDER BY tidspunkt DESC, rowid DESC`,
    [prosjektId, loggId, loggId, loggId],
  )
  const setninger: Setning[] = []
  for (const rad of rader) {
    setninger.push(...(JSON.parse(rad.angre_sql) as Setning[]))
    setninger.push({ sql: 'UPDATE endringslogg SET angret = 1 WHERE id = ?', parametre: [rad.id] })
  }
  if (setninger.length > 0) await db.batch(setninger)
  return rader.length
}
