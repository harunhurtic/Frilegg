// Kommentartråder: korte merknader på et hvilket som helst objekt,
// med løst/uløst status og svar via forelder_id.
import { hentDb } from './db-client'
import type { Kommentar } from '../domain/types'

interface KommentarRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  objekt_type: string
  objekt_id: string
  tekst: string
  lost: number
  forelder_id: string | null
}

function tilKommentar(r: KommentarRad): Kommentar {
  return {
    id: r.id,
    opprettet: r.opprettet,
    endret: r.endret,
    opphav: r.opphav as Kommentar['opphav'],
    slettet: Boolean(r.slettet),
    objektType: r.objekt_type,
    objektId: r.objekt_id,
    tekst: r.tekst,
    lost: Boolean(r.lost),
    forelderId: r.forelder_id,
  }
}

export async function hentKommentarerForObjekt(objektType: string, objektId: string): Promise<Kommentar[]> {
  const rader = await hentDb().select<KommentarRad>(
    'SELECT * FROM kommentar WHERE objekt_type = ? AND objekt_id = ? AND slettet = 0 ORDER BY opprettet',
    [objektType, objektId],
  )
  return rader.map(tilKommentar)
}
