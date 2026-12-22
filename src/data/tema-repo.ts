import { hentDb } from './db-client'
import { hentAktivAnalyseId } from '../core/analyse-kontekst'
import type { Tema, TemaStatus } from '../domain/types'

interface TemaRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  prosjekt_id: string
  overordnet_tema_id: string | null
  navn: string
  beskrivelse: string
  status: string
  posisjon_x: number
  posisjon_y: number
  farge: string | null
  ikon: string | null
}

function tilTema(r: TemaRad): Tema {
  return {
    id: r.id,
    opprettet: r.opprettet,
    endret: r.endret,
    opphav: r.opphav as Tema['opphav'],
    slettet: Boolean(r.slettet),
    prosjektId: r.prosjekt_id,
    overordnetTemaId: r.overordnet_tema_id,
    navn: r.navn,
    beskrivelse: r.beskrivelse,
    status: r.status as TemaStatus,
    posisjonX: r.posisjon_x,
    posisjonY: r.posisjon_y,
    farge: r.farge ?? '',
    ikon: r.ikon ?? null,
  }
}

export async function hentTemaer(prosjektId: string): Promise<Tema[]> {
  const rader = await hentDb().select<TemaRad>(
    'SELECT * FROM tema WHERE prosjekt_id = ? AND analyse_id = ? AND slettet = 0 ORDER BY navn',
    [prosjektId, hentAktivAnalyseId()],
  )
  return rader.map(tilTema)
}

/**
 * Antall ulike sitater (kodede utsagn) som hører til temaene: utsagn kodet med kodene i dem, og utsagn som er knyttet til temaene for hånd.
 * Brukes når temaer slås sammen, så tallet stemmer med sitatene som vises på temakortene.
 */
export async function tellSitaterITemaer(temaIder: string[]): Promise<number> {
  if (temaIder.length === 0) return 0
  const plassholdere = temaIder.map(() => '?').join(', ')
  const rader = await hentDb().select<{ antall: number }>(
    `SELECT COUNT(*) AS antall FROM (
       SELECT seg.id AS id
       FROM segment_kode sk
       JOIN segment seg ON seg.id = sk.segment_id AND seg.slettet = 0
       JOIN kode k ON k.id = sk.kode_id AND k.slettet = 0
       JOIN analyse_kode ak ON ak.kode_id = k.id AND ak.analyse_id = ? AND ak.tema_id IN (${plassholdere})
       UNION
       SELECT si.segment_id AS id
       FROM sitat_tema st
       JOIN sitat si ON si.id = st.sitat_id AND si.slettet = 0
       WHERE st.tema_id IN (${plassholdere})
     )`,
    [hentAktivAnalyseId(), ...temaIder, ...temaIder],
  )
  return rader[0]?.antall ?? 0
}

export interface TemaTelling {
  totalt: number
  perDeltaker: Record<string, number>
}

/**
 * Antall kodede segmenter per tema (direkte koblet via kodens tema_id), og
 * fordeling per deltaker. Teller bare temaets *egne* koder — summer
 * som inkluderer undertemaer regnes rekursivt i `kart-modell.ts`, ut fra
 * dette direkte grunnlaget.
 */
export async function hentTemaSegmentTellinger(prosjektId: string): Promise<Map<string, TemaTelling>> {
  const db = hentDb()
  const rader = await db.select<{ tema_id: string; deltaker_kode: string | null; antall: number }>(
    `SELECT ak.tema_id AS tema_id, d.kode AS deltaker_kode, COUNT(*) AS antall
     FROM segment_kode sk
     JOIN segment seg ON seg.id = sk.segment_id AND seg.slettet = 0
     JOIN kode k ON k.id = sk.kode_id AND k.prosjekt_id = ? AND k.slettet = 0
     JOIN analyse_kode ak ON ak.kode_id = k.id AND ak.analyse_id = ? AND ak.tema_id IS NOT NULL
     JOIN ytring y ON y.id = seg.ytring_id_start
     JOIN transkripsjon t ON t.id = y.transkripsjon_id
     JOIN sesjon s ON s.id = t.sesjon_id
     LEFT JOIN sesjon_deltaker sd ON sd.sesjon_id = s.id
     LEFT JOIN deltaker d ON d.id = sd.deltaker_id
     GROUP BY ak.tema_id, d.kode`,
    [prosjektId, hentAktivAnalyseId()],
  )
  const resultat = new Map<string, TemaTelling>()
  for (const rad of rader) {
    const telling = resultat.get(rad.tema_id) ?? { totalt: 0, perDeltaker: {} }
    telling.totalt += rad.antall
    if (rad.deltaker_kode) telling.perDeltaker[rad.deltaker_kode] = (telling.perDeltaker[rad.deltaker_kode] ?? 0) + rad.antall
    resultat.set(rad.tema_id, telling)
  }
  return resultat
}
