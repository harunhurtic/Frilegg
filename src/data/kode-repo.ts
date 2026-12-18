import { hentDb } from './db-client'
import { hentAktivAnalyseId } from '../core/analyse-kontekst'
import type { Kode } from '../domain/types'

interface KodeRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  prosjekt_id: string
  tema_id: string | null
  navn: string
  definisjon: string
  inklusjonskriterier: string
  eksklusjonskriterier: string
  farge: string
  ikon: string | null
  eksempel: string
  posisjon_x: number | null
  posisjon_y: number | null
  /** Plassering i den åpne analysen (fra analyse_kode). */
  a_tema_id?: string | null
  a_x?: number | null
  a_y?: number | null
}

function tilKode(r: KodeRad): Kode {
  return {
    id: r.id,
    opprettet: r.opprettet,
    endret: r.endret,
    opphav: r.opphav as Kode['opphav'],
    slettet: Boolean(r.slettet),
    prosjektId: r.prosjekt_id,
    temaId: r.a_tema_id ?? null,
    navn: r.navn,
    definisjon: r.definisjon,
    inklusjonskriterier: r.inklusjonskriterier,
    eksklusjonskriterier: r.eksklusjonskriterier,
    farge: r.farge,
    ikon: r.ikon,
    eksempel: r.eksempel,
    posisjonX: r.a_x ?? null,
    posisjonY: r.a_y ?? null,
  }
}

export async function hentKoder(prosjektId: string): Promise<Kode[]> {
  const rader = await hentDb().select<KodeRad>(
    `SELECT k.*, ak.tema_id AS a_tema_id, ak.posisjon_x AS a_x, ak.posisjon_y AS a_y
     FROM kode k LEFT JOIN analyse_kode ak ON ak.kode_id = k.id AND ak.analyse_id = ?
     WHERE k.prosjekt_id = ? AND k.slettet = 0 ORDER BY k.navn`,
    [hentAktivAnalyseId(), prosjektId],
  )
  return rader.map(tilKode)
}

export interface KodeForekomst {
  kodeId: string
  totalt: number
  perDeltaker: Record<string, number>
}

/** Antall segmenter kodet med hver kode, totalt og per deltaker. */
export async function hentKodeForekomster(prosjektId: string): Promise<Map<string, KodeForekomst>> {
  const db = hentDb()
  const rader = await db.select<{ kode_id: string; deltaker_kode: string | null; antall: number }>(
    `SELECT sk.kode_id AS kode_id, d.kode AS deltaker_kode, COUNT(*) AS antall
     FROM segment_kode sk
     JOIN segment seg ON seg.id = sk.segment_id AND seg.slettet = 0
     JOIN ytring y ON y.id = seg.ytring_id_start
     JOIN transkripsjon t ON t.id = y.transkripsjon_id
     JOIN sesjon s ON s.id = t.sesjon_id
     JOIN kode k ON k.id = sk.kode_id AND k.prosjekt_id = ? AND k.slettet = 0
     LEFT JOIN sesjon_deltaker sd ON sd.sesjon_id = s.id
     LEFT JOIN deltaker d ON d.id = sd.deltaker_id
     GROUP BY sk.kode_id, d.kode`,
    [prosjektId],
  )
  const resultat = new Map<string, KodeForekomst>()
  for (const rad of rader) {
    const forekomst = resultat.get(rad.kode_id) ?? { kodeId: rad.kode_id, totalt: 0, perDeltaker: {} }
    forekomst.totalt += rad.antall
    if (rad.deltaker_kode) forekomst.perDeltaker[rad.deltaker_kode] = (forekomst.perDeltaker[rad.deltaker_kode] ?? 0) + rad.antall
    resultat.set(rad.kode_id, forekomst)
  }
  return resultat
}
