// Memoer: forskerens refleksjoner, festet til et objekt
// (tema, kode, sitat, segment) eller et fritt punkt på lerretet
// (objekt_type = 'lerret', objekt_id = null, posisjon_x/y satt).
import { hentDb } from './db-client'
import { hentAktivAnalyseId } from '../core/analyse-kontekst'
import type { Memo } from '../domain/types'

interface MemoRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  prosjekt_id: string
  objekt_type: string
  objekt_id: string | null
  tekst: string
  forfatter: string
  posisjon_x: number | null
  posisjon_y: number | null
  farge: string | null
}

function tilMemo(r: MemoRad): Memo {
  return {
    id: r.id,
    opprettet: r.opprettet,
    endret: r.endret,
    opphav: r.opphav as Memo['opphav'],
    slettet: Boolean(r.slettet),
    prosjektId: r.prosjekt_id,
    objektType: r.objekt_type,
    objektId: r.objekt_id,
    tekst: r.tekst,
    forfatter: r.forfatter,
    posisjonX: r.posisjon_x,
    posisjonY: r.posisjon_y,
    farge: r.farge ?? '',
  }
}

export async function hentMemoer(prosjektId: string): Promise<Memo[]> {
  const rader = await hentDb().select<MemoRad>(
    "SELECT * FROM memo WHERE prosjekt_id = ? AND slettet = 0 AND (objekt_type != 'lerret' OR analyse_id = ?) ORDER BY opprettet",
    [prosjektId, hentAktivAnalyseId()],
  )
  return rader.map(tilMemo)
}

export async function hentMemoerForObjekt(objektType: string, objektId: string): Promise<Memo[]> {
  const rader = await hentDb().select<MemoRad>(
    'SELECT * FROM memo WHERE objekt_type = ? AND objekt_id = ? AND slettet = 0 ORDER BY opprettet',
    [objektType, objektId],
  )
  return rader.map(tilMemo)
}

/** Frittstående memoer (lappnotater) plassert direkte på lerretet. */
export async function hentLerretMemoer(prosjektId: string): Promise<Memo[]> {
  const rader = await hentDb().select<MemoRad>(
    "SELECT * FROM memo WHERE prosjekt_id = ? AND objekt_type = 'lerret' AND analyse_id = ? AND slettet = 0 ORDER BY opprettet",
    [prosjektId, hentAktivAnalyseId()],
  )
  return rader.map(tilMemo)
}
