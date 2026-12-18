import { hentDb } from './db-client'
import { taggerSomKart } from '../domain/tagger'

export interface KodeKort {
  id: string
  navn: string
  farge: string
  ikon: string | null
}

export interface SegmentMedKoder {
  id: string
  ytringIdStart: string
  tekstutdrag: string
  startSekund: number
  sluttSekund: number
  koder: KodeKort[]
}

interface SegmentRad {
  id: string
  ytring_id_start: string
  tekstutdrag: string
  start_sekund: number
  slutt_sekund: number
}

interface SegmentKodeRad {
  segment_id: string
  kode_id: string
  navn: string
  farge: string
  ikon: string | null
}

async function hentKoderForSegmenter(segmentIder: string[]): Promise<Map<string, KodeKort[]>> {
  const kart = new Map<string, KodeKort[]>()
  if (segmentIder.length === 0) return kart
  const db = hentDb()
  const plassholdere = segmentIder.map(() => '?').join(', ')
  const rader = await db.select<SegmentKodeRad>(
    `SELECT sk.segment_id AS segment_id, k.id AS kode_id, k.navn AS navn, k.farge AS farge, k.ikon AS ikon
     FROM segment_kode sk
     JOIN kode k ON k.id = sk.kode_id AND k.slettet = 0
     WHERE sk.segment_id IN (${plassholdere})`,
    segmentIder,
  )
  for (const r of rader) {
    const liste = kart.get(r.segment_id) ?? []
    liste.push({ id: r.kode_id, navn: r.navn, farge: r.farge, ikon: r.ikon })
    kart.set(r.segment_id, liste)
  }
  return kart
}

/** Segmenter og koder for én transkripsjon, brukt til kodetetthet i margen. */
export async function hentSegmenterMedKoderForTranskripsjon(transkripsjonId: string): Promise<SegmentMedKoder[]> {
  const db = hentDb()
  const rader = await db.select<SegmentRad>(
    'SELECT * FROM segment WHERE transkripsjon_id = ? AND slettet = 0',
    [transkripsjonId],
  )
  const koderPerSegment = await hentKoderForSegmenter(rader.map((r) => r.id))
  return rader.map((r) => ({
    id: r.id,
    ytringIdStart: r.ytring_id_start,
    tekstutdrag: r.tekstutdrag,
    startSekund: r.start_sekund,
    sluttSekund: r.slutt_sekund,
    koder: koderPerSegment.get(r.id) ?? [],
  }))
}

export interface SegmentFilter {
  kodeId?: string
  deltakerKode?: string
  sesjonId?: string
}

export interface SegmentMedKontekst extends SegmentMedKoder {
  /** Gruppen deltakeren er plassert i. */
  gruppe: string | null
  /** Taggene til deltakeren (navn → verdi). */
  tagger: Record<string, string>
  sesjonId: string
  deltakerKoder: string[]
  taler: string
}

interface SegmentKontekstRad extends SegmentRad {
  sesjon_id: string
  deltaker_koder: string | null
  gruppe: string | null
  attributter: string | null
  taler: string
}

/** Segmenter på tvers av hele prosjektet, filtrerbart på kode/deltaker/sesjon/attributt. */
export async function hentSegmenterForProsjekt(prosjektId: string, filter: SegmentFilter = {}): Promise<SegmentMedKontekst[]> {
  const db = hentDb()
  const betingelser: string[] = ['t.sesjon_id IS NOT NULL']
  const parametre: unknown[] = [prosjektId]

  if (filter.sesjonId) {
    betingelser.push('s.id = ?')
    parametre.push(filter.sesjonId)
  }
  if (filter.deltakerKode) {
    betingelser.push(
      `EXISTS (SELECT 1 FROM sesjon_deltaker sd2 JOIN deltaker d2 ON d2.id = sd2.deltaker_id WHERE sd2.sesjon_id = s.id AND d2.kode = ?)`,
    )
    parametre.push(filter.deltakerKode)
  }
  if (filter.kodeId) {
    betingelser.push('EXISTS (SELECT 1 FROM segment_kode sk2 WHERE sk2.segment_id = seg.id AND sk2.kode_id = ?)')
    parametre.push(filter.kodeId)
  }

  const rader = await db.select<SegmentKontekstRad>(
    `SELECT seg.*, s.id AS sesjon_id, y.taler AS taler,
       (SELECT GROUP_CONCAT(d.kode, ', ') FROM sesjon_deltaker sd JOIN deltaker d ON d.id = sd.deltaker_id WHERE sd.sesjon_id = s.id) AS deltaker_koder,
       (SELECT json_extract(d.attributter, '$.gruppe') FROM sesjon_deltaker sd JOIN deltaker d ON d.id = sd.deltaker_id WHERE sd.sesjon_id = s.id AND json_extract(d.attributter, '$.gruppe') IS NOT NULL LIMIT 1) AS gruppe,
       (SELECT d.attributter FROM sesjon_deltaker sd JOIN deltaker d ON d.id = sd.deltaker_id WHERE sd.sesjon_id = s.id LIMIT 1) AS attributter
     FROM segment seg
     JOIN ytring y ON y.id = seg.ytring_id_start
     JOIN transkripsjon t ON t.id = y.transkripsjon_id
     JOIN sesjon s ON s.id = t.sesjon_id AND s.prosjekt_id = ?
     WHERE seg.slettet = 0 AND ${betingelser.join(' AND ')}
     ORDER BY seg.opprettet DESC`,
    parametre,
  )
  const koderPerSegment = await hentKoderForSegmenter(rader.map((r) => r.id))
  return rader.map((r) => ({
    id: r.id,
    ytringIdStart: r.ytring_id_start,
    tekstutdrag: r.tekstutdrag,
    startSekund: r.start_sekund,
    sluttSekund: r.slutt_sekund,
    sesjonId: r.sesjon_id,
    deltakerKoder: r.deltaker_koder ? r.deltaker_koder.split(', ') : [],
    gruppe: r.gruppe || null,
    tagger: r.attributter ? taggerSomKart(JSON.parse(r.attributter)) : {},
    taler: r.taler,
    koder: koderPerSegment.get(r.id) ?? [],
  }))
}
