// Funn: broen mellom analyse og leveranse.
import { hentDb } from './db-client'
import { hentAktivAnalyseId } from '../core/analyse-kontekst'
import type { Funn, FunnPrioritet } from '../domain/types'
import { tolkTiltak } from '../domain/tiltak'

interface FunnRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  prosjekt_id: string
  tittel: string
  innsikt: string
  kategori: string
  prioritet: string
  anbefalinger: string
  analyse_id: string
}

function tilFunn(r: FunnRad): Funn {
  return {
    id: r.id,
    opprettet: r.opprettet,
    endret: r.endret,
    opphav: r.opphav as Funn['opphav'],
    slettet: Boolean(r.slettet),
    prosjektId: r.prosjekt_id,
    tittel: r.tittel,
    innsikt: r.innsikt,
    kategori: r.kategori,
    prioritet: r.prioritet as FunnPrioritet,
    anbefalinger: tolkTiltak(r.anbefalinger),
    analyseId: r.analyse_id,
  }
}

/** Funnene i en analyseversjon (som standard den som er åpen). Funn hører til én versjon. */
export async function hentFunn(prosjektId: string, analyseId: string = hentAktivAnalyseId()): Promise<Funn[]> {
  const rader = await hentDb().select<FunnRad>(
    'SELECT * FROM funn WHERE prosjekt_id = ? AND analyse_id = ? AND slettet = 0 ORDER BY opprettet DESC',
    [prosjektId, analyseId],
  )
  return rader.map(tilFunn)
}

export interface TemaKort {
  id: string
  navn: string
  /** Analyseversjonen temaet hører til. */
  analyseId?: string
  analyseNavn?: string
}

export async function hentTemaerPerFunn(funnIder: string[]): Promise<Map<string, TemaKort[]>> {
  const kart = new Map<string, TemaKort[]>()
  if (funnIder.length === 0) return kart
  const db = hentDb()
  const plassholdere = funnIder.map(() => '?').join(', ')
  const rader = await db.select<{ funn_id: string; tema_id: string; navn: string; analyse_id: string | null; analyse_navn: string | null }>(
    `SELECT ft.funn_id AS funn_id, tm.id AS tema_id, tm.navn AS navn, tm.analyse_id AS analyse_id, an.navn AS analyse_navn
     FROM funn_tema ft
     JOIN tema tm ON tm.id = ft.tema_id AND tm.slettet = 0
     LEFT JOIN analyse an ON an.id = tm.analyse_id
     WHERE ft.funn_id IN (${plassholdere})`,
    funnIder,
  )
  for (const r of rader) {
    const liste = kart.get(r.funn_id) ?? []
    liste.push({ id: r.tema_id, navn: r.navn, analyseId: r.analyse_id ?? undefined, analyseNavn: r.analyse_navn ?? undefined })
    kart.set(r.funn_id, liste)
  }
  return kart
}

export async function hentTemaIderForFunn(funnId: string): Promise<string[]> {
  const rader = await hentDb().select<{ tema_id: string }>('SELECT tema_id FROM funn_tema WHERE funn_id = ?', [funnId])
  return rader.map((r) => r.tema_id)
}

export async function hentSitatIderForFunn(funnId: string): Promise<string[]> {
  const rader = await hentDb().select<{ sitat_id: string }>('SELECT sitat_id FROM funn_sitat WHERE funn_id = ?', [funnId])
  return rader.map((r) => r.sitat_id)
}

/** Sitat-ID-ene som er koblet til hvert funn. */
export async function hentSitatIderPerFunn(funnIder: string[]): Promise<Map<string, string[]>> {
  const kart = new Map<string, string[]>()
  if (funnIder.length === 0) return kart
  const rader = await hentDb().select<{ funn_id: string; sitat_id: string }>(
    `SELECT funn_id, sitat_id FROM funn_sitat WHERE funn_id IN (${funnIder.map(() => '?').join(',')})`,
    funnIder,
  )
  for (const r of rader) kart.set(r.funn_id, [...(kart.get(r.funn_id) ?? []), r.sitat_id])
  return kart
}

/** Antall unike deltakere bak et funn, via sitatene som er knyttet til det. */
export async function hentDeltakerAntallPerFunn(funnIder: string[]): Promise<Map<string, number>> {
  const kart = new Map<string, number>()
  if (funnIder.length === 0) return kart
  const db = hentDb()
  const plassholdere = funnIder.map(() => '?').join(', ')
  const rader = await db.select<{ funn_id: string; antall: number }>(
    `SELECT fs.funn_id AS funn_id, COUNT(DISTINCT si.deltaker_id) AS antall
     FROM funn_sitat fs
     JOIN sitat si ON si.id = fs.sitat_id AND si.slettet = 0
     WHERE fs.funn_id IN (${plassholdere})
     GROUP BY fs.funn_id`,
    funnIder,
  )
  for (const r of rader) kart.set(r.funn_id, r.antall)
  return kart
}
