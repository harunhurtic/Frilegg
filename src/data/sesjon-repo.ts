import { hentDb } from './db-client'
import { samleTagger, type Tagg } from '../domain/tagger'
import type { Medie, Sesjon, SesjonStatus, Transkripsjon, TranskripsjonKilde, Ytring } from '../domain/types'

interface SesjonRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  prosjekt_id: string
  dato: string
  moderator: string
  guide: string
  status: string
}

function tilSesjon(rad: SesjonRad): Sesjon {
  return {
    id: rad.id,
    opprettet: rad.opprettet,
    endret: rad.endret,
    opphav: rad.opphav as Sesjon['opphav'],
    slettet: Boolean(rad.slettet),
    prosjektId: rad.prosjekt_id,
    deltakerIder: [],
    dato: rad.dato,
    moderator: rad.moderator,
    guide: rad.guide,
    status: rad.status as SesjonStatus,
  }
}

export interface SesjonMedDeltaker extends Sesjon {
  deltakerKoder: string[]
  /** Deltakerne i sesjonen (for å sette gruppe), og gruppen de er plassert i. */
  deltakere: { id: string; attributter: Record<string, string | number | boolean> }[]
  gruppe: string | null
  /** Taggene (navn og verdi) til deltakerne i sesjonen. */
  tagger: Tagg[]
  antallYtringer: number
  kilde: TranskripsjonKilde
  /** Typen opptak som er lagt til (video eller lyd), eller null uten opptak. */
  medieType: Medie['type'] | null
  /** Hvor opptaket ligger i lagringen (null uten opptak). */
  medieFilsti: string | null
}

export async function hentSesjoner(prosjektId: string): Promise<SesjonMedDeltaker[]> {
  const db = hentDb()
  const rader = await db.select<SesjonRad>(
    'SELECT * FROM sesjon WHERE prosjekt_id = ? AND slettet = 0 ORDER BY opprettet DESC, rowid DESC',
    [prosjektId],
  )
  const resultat: SesjonMedDeltaker[] = []
  for (const rad of rader) {
    const deltakere = await db.select<{ id: string; kode: string; attributter: string }>(
      `SELECT d.id, d.kode, d.attributter FROM deltaker d
       JOIN sesjon_deltaker sd ON sd.deltaker_id = d.id
       WHERE sd.sesjon_id = ?`,
      [rad.id],
    )
    const [{ antall } = { antall: 0 }] = await db.select<{ antall: number }>(
      `SELECT COUNT(*) AS antall FROM ytring y
       JOIN transkripsjon t ON t.id = y.transkripsjon_id
       WHERE t.sesjon_id = ? AND y.slettet = 0`,
      [rad.id],
    )
    const [kildeRad] = await db.select<{ kilde: string }>('SELECT kilde FROM transkripsjon WHERE sesjon_id = ? AND slettet = 0 LIMIT 1', [rad.id])
    const [medieRad] = await db.select<{ type: string; filsti: string }>('SELECT type, filsti FROM medie WHERE sesjon_id = ? AND slettet = 0 LIMIT 1', [rad.id])
    resultat.push({
      ...tilSesjon(rad),
      deltakerKoder: deltakere.map((d) => d.kode),
      deltakere: deltakere.map((d) => ({ id: d.id, attributter: JSON.parse(d.attributter) })),
      gruppe: deltakere.map((d) => JSON.parse(d.attributter).gruppe).find((g) => typeof g === 'string' && g !== '') ?? null,
      tagger: samleTagger(deltakere.map((d) => ({ attributter: JSON.parse(d.attributter) }))),
      antallYtringer: antall,
      kilde: (kildeRad?.kilde ?? 'opplastet') as TranskripsjonKilde,
      medieType: medieRad ? (medieRad.type as Medie['type']) : null,
      medieFilsti: medieRad?.filsti ?? null,
    })
  }
  return resultat
}

interface YtringRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  transkripsjon_id: string
  taler: string
  start_sekund: number
  slutt_sekund: number
  tekst: string
  ord_tidskoder: string | null
  markert_usikker: number
  tid_satt: number
}

function tilYtring(r: YtringRad): Ytring {
  return {
    id: r.id,
    opprettet: r.opprettet,
    endret: r.endret,
    opphav: r.opphav as Ytring['opphav'],
    slettet: Boolean(r.slettet),
    transkripsjonId: r.transkripsjon_id,
    taler: r.taler,
    startSekund: r.start_sekund,
    sluttSekund: r.slutt_sekund,
    tekst: r.tekst,
    ordTidskoder: r.ord_tidskoder ? JSON.parse(r.ord_tidskoder) : null,
    markertUsikker: Boolean(r.markert_usikker),
    tidSatt: r.tid_satt !== 0,
  }
}

export async function hentYtringerForSesjon(sesjonId: string): Promise<Ytring[]> {
  const db = hentDb()
  const rader = await db.select<YtringRad>(
    `SELECT y.* FROM ytring y
     JOIN transkripsjon t ON t.id = y.transkripsjon_id
     WHERE t.sesjon_id = ? AND y.slettet = 0
     ORDER BY y.start_sekund`,
    [sesjonId],
  )
  return rader.map(tilYtring)
}

interface TranskripsjonRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  sesjon_id: string
  medie_id: string
  versjon: number
  kilde: string | null
}

export async function hentTranskripsjonForSesjon(sesjonId: string): Promise<Transkripsjon | null> {
  const db = hentDb()
  const [rad] = await db.select<TranskripsjonRad>(
    'SELECT * FROM transkripsjon WHERE sesjon_id = ? AND slettet = 0 LIMIT 1',
    [sesjonId],
  )
  if (!rad) return null
  return {
    id: rad.id,
    opprettet: rad.opprettet,
    endret: rad.endret,
    opphav: rad.opphav as Transkripsjon['opphav'],
    slettet: Boolean(rad.slettet),
    sesjonId: rad.sesjon_id,
    medieId: rad.medie_id,
    versjon: rad.versjon,
    kilde: (rad.kilde ?? 'opplastet') as TranskripsjonKilde,
  }
}

interface MedieRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  sesjon_id: string
  filsti: string
  varighet_sekunder: number
  hash: string
  type: string
}

export async function hentMedieForSesjon(sesjonId: string): Promise<Medie | null> {
  const db = hentDb()
  const [rad] = await db.select<MedieRad>(
    'SELECT * FROM medie WHERE sesjon_id = ? AND slettet = 0 LIMIT 1',
    [sesjonId],
  )
  if (!rad) return null
  return {
    id: rad.id,
    opprettet: rad.opprettet,
    endret: rad.endret,
    opphav: rad.opphav as Medie['opphav'],
    slettet: Boolean(rad.slettet),
    sesjonId: rad.sesjon_id,
    filsti: rad.filsti,
    varighetSekunder: rad.varighet_sekunder,
    hash: rad.hash,
    type: rad.type as Medie['type'],
  }
}

/** Har prosjektet minst ett intervju med video eller lyd? Styrer navnet på første fane (Transkribering eller Data). */
export async function harProsjektMedie(prosjektId: string): Promise<boolean> {
  const [rad] = await hentDb().select<{ antall: number }>(
    'SELECT COUNT(*) AS antall FROM medie m JOIN sesjon s ON s.id = m.sesjon_id WHERE s.prosjekt_id = ? AND s.slettet = 0 AND m.slettet = 0',
    [prosjektId],
  )
  return (rad?.antall ?? 0) > 0
}
