// Sitater: et kodet segment løftet fram som evidens.
// Original tekst, tidskode og rensket versjon er egne felt på
// `sitat`-tabellen; taler, tidskoder og avspillingskilde
// hentes via segmentets ytring/transkripsjon/sesjon.
import { hentDb } from './db-client'
import { taggerSomKart } from '../domain/tagger'
import { hentAktivAnalyseId } from '../core/analyse-kontekst'
import type { Sitat } from '../domain/types'

interface SitatRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  segment_id: string
  tekst: string
  renske_tekst: string
  deltaker_id: string
  stjernemerket: number
}

function tilSitat(r: SitatRad): Sitat {
  return {
    id: r.id,
    opprettet: r.opprettet,
    endret: r.endret,
    opphav: r.opphav as Sitat['opphav'],
    slettet: Boolean(r.slettet),
    segmentId: r.segment_id,
    tekst: r.tekst,
    renskeTekst: r.renske_tekst,
    deltakerId: r.deltaker_id,
    stjernemerket: Boolean(r.stjernemerket),
  }
}

export interface SitatMedKontekst extends Sitat {
  startSekund: number
  sluttSekund: number
  taler: string
  deltakerKode: string | null
  /** Gruppen deltakeren er plassert i. */
  gruppe: string | null
  /** Taggene til deltakeren (navn → verdi). */
  tagger: Record<string, string>
  sesjonId: string
  temaer: { id: string; navn: string }[]
  /** Usann når utsagnet ikke har fått et tidspunkt (tekst uten tidskoder). */
  harTid: boolean
}

interface SitatKontekstRad extends SitatRad {
  start_sekund: number
  slutt_sekund: number
  taler: string
  deltaker_kode: string | null
  gruppe: string | null
  attributter: string | null
  sesjon_id: string
  tid_satt: number
}

async function hentTemaerForSitater(sitatIder: string[]): Promise<Map<string, { id: string; navn: string }[]>> {
  const kart = new Map<string, { id: string; navn: string }[]>()
  if (sitatIder.length === 0) return kart
  const db = hentDb()
  const plassholdere = sitatIder.map(() => '?').join(', ')
  // Et sitat hører til temaene det er knyttet til for hånd, og til temaene kodene i sitatet ligger i (i valgt analyse).
  const rader = await db.select<{ sitat_id: string; tema_id: string; navn: string }>(
    `SELECT st.sitat_id AS sitat_id, tm.id AS tema_id, tm.navn AS navn
     FROM sitat_tema st
     JOIN tema tm ON tm.id = st.tema_id AND tm.slettet = 0 AND tm.analyse_id = ?
     WHERE st.sitat_id IN (${plassholdere})
     UNION
     SELECT si.id AS sitat_id, tm.id AS tema_id, tm.navn AS navn
     FROM sitat si
     JOIN segment_kode sk ON sk.segment_id = si.segment_id
     JOIN analyse_kode ak ON ak.kode_id = sk.kode_id AND ak.analyse_id = ?
     JOIN tema tm ON tm.id = ak.tema_id AND tm.slettet = 0 AND tm.analyse_id = ?
     WHERE si.id IN (${plassholdere})`,
    [hentAktivAnalyseId(), ...sitatIder, hentAktivAnalyseId(), hentAktivAnalyseId(), ...sitatIder],
  )
  for (const r of rader) {
    const liste = kart.get(r.sitat_id) ?? []
    liste.push({ id: r.tema_id, navn: r.navn })
    kart.set(r.sitat_id, liste)
  }
  return kart
}

export async function hentSitaterForProsjekt(prosjektId: string): Promise<SitatMedKontekst[]> {
  const db = hentDb()
  const rader = await db.select<SitatKontekstRad>(
    `SELECT si.*, seg.start_sekund AS start_sekund, seg.slutt_sekund AS slutt_sekund,
       y.taler AS taler, y.tid_satt AS tid_satt, d.kode AS deltaker_kode, json_extract(d.attributter, '$.gruppe') AS gruppe, d.attributter AS attributter, t.sesjon_id AS sesjon_id
     FROM sitat si
     JOIN segment seg ON seg.id = si.segment_id
     JOIN ytring y ON y.id = seg.ytring_id_start
     JOIN transkripsjon t ON t.id = seg.transkripsjon_id
     JOIN sesjon s ON s.id = t.sesjon_id AND s.prosjekt_id = ?
     LEFT JOIN deltaker d ON d.id = si.deltaker_id
     WHERE si.slettet = 0
     ORDER BY si.opprettet DESC`,
    [prosjektId],
  )
  const temaerPerSitat = await hentTemaerForSitater(rader.map((r) => r.id))
  return rader.map((r) => ({
    ...tilSitat(r),
    startSekund: r.start_sekund,
    sluttSekund: r.slutt_sekund,
    taler: r.taler,
    deltakerKode: r.deltaker_kode,
    gruppe: r.gruppe || null,
    tagger: r.attributter ? taggerSomKart(JSON.parse(r.attributter)) : {},
    sesjonId: r.sesjon_id,
    harTid: r.tid_satt !== 0,
    temaer: temaerPerSitat.get(r.id) ?? [],
  }))
}

/** Sitatene knyttet til et funn, med samme kontekst som hentSitaterForProsjekt. */
export async function hentSitaterForFunn(funnId: string): Promise<SitatMedKontekst[]> {
  const db = hentDb()
  const rader = await db.select<SitatKontekstRad>(
    `SELECT si.*, seg.start_sekund AS start_sekund, seg.slutt_sekund AS slutt_sekund,
       y.taler AS taler, y.tid_satt AS tid_satt, d.kode AS deltaker_kode, json_extract(d.attributter, '$.gruppe') AS gruppe, d.attributter AS attributter, t.sesjon_id AS sesjon_id
     FROM sitat si
     JOIN funn_sitat fsi ON fsi.sitat_id = si.id AND fsi.funn_id = ?
     JOIN segment seg ON seg.id = si.segment_id
     JOIN ytring y ON y.id = seg.ytring_id_start
     JOIN transkripsjon t ON t.id = seg.transkripsjon_id
     LEFT JOIN deltaker d ON d.id = si.deltaker_id
     WHERE si.slettet = 0
     ORDER BY si.opprettet`,
    [funnId],
  )
  const temaerPerSitat = await hentTemaerForSitater(rader.map((r) => r.id))
  return rader.map((r) => ({
    ...tilSitat(r),
    startSekund: r.start_sekund,
    sluttSekund: r.slutt_sekund,
    taler: r.taler,
    deltakerKode: r.deltaker_kode,
    gruppe: r.gruppe || null,
    tagger: r.attributter ? taggerSomKart(JSON.parse(r.attributter)) : {},
    sesjonId: r.sesjon_id,
    harTid: r.tid_satt !== 0,
    temaer: temaerPerSitat.get(r.id) ?? [],
  }))
}

export async function hentSitatForSegment(segmentId: string): Promise<Sitat | undefined> {
  const rader = await hentDb().select<SitatRad>('SELECT * FROM sitat WHERE segment_id = ? AND slettet = 0', [segmentId])
  return rader[0] ? tilSitat(rader[0]) : undefined
}

/** Sitat-id-er knyttet til et tema, brukt når temaer slås sammen. */
export async function hentSitatIderForTema(temaId: string): Promise<string[]> {
  const rader = await hentDb().select<{ sitat_id: string }>('SELECT sitat_id FROM sitat_tema WHERE tema_id = ?', [temaId])
  return rader.map((r) => r.sitat_id)
}

/** Id-ene til temaene (i alle analyseversjoner) et sitat er knyttet til. */
export async function hentTemaIderForSitat(sitatId: string): Promise<string[]> {
  const rader = await hentDb().select<{ tema_id: string }>('SELECT tema_id FROM sitat_tema WHERE sitat_id = ?', [sitatId])
  return rader.map((r) => r.tema_id)
}

/** Id-ene til segmentene (kodede sitater) som er fremhevet, i hele prosjektet. */
export async function hentFremhevedeSegmentIder(prosjektId: string): Promise<Set<string>> {
  const rader = await hentDb().select<{ segment_id: string }>(
    `SELECT si.segment_id AS segment_id FROM sitat si
     JOIN segment seg ON seg.id = si.segment_id
     JOIN transkripsjon t ON t.id = seg.transkripsjon_id
     JOIN sesjon s ON s.id = t.sesjon_id AND s.prosjekt_id = ?
     WHERE si.slettet = 0 AND si.stjernemerket = 1`,
    [prosjektId],
  )
  return new Set(rader.map((r) => r.segment_id))
}
