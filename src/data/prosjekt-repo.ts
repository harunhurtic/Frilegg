import { hentDb } from './db-client'
import type { KiPolicy, Prosjekt } from '../domain/types'

interface ProsjektRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  arkivert: number
  navn: string
  forskningssporsmal: string
  metode: string
  ki_policy: string
}

function tilProsjekt(rad: ProsjektRad): Prosjekt {
  return {
    id: rad.id,
    opprettet: rad.opprettet,
    endret: rad.endret,
    opphav: rad.opphav as Prosjekt['opphav'],
    slettet: Boolean(rad.slettet),
    arkivert: Boolean(rad.arkivert),
    navn: rad.navn,
    forskningssporsmal: rad.forskningssporsmal,
    metode: rad.metode,
    kiPolicy: rad.ki_policy as KiPolicy,
  }
}

/** Alle ikke-slettede prosjekter, nylig endret først. */
export async function hentProsjekter(): Promise<Prosjekt[]> {
  const rader = await hentDb().select<ProsjektRad>(
    'SELECT * FROM prosjekt WHERE slettet = 0 ORDER BY endret DESC',
  )
  return rader.map(tilProsjekt)
}

export async function hentProsjekt(id: string): Promise<Prosjekt | undefined> {
  const rader = await hentDb().select<ProsjektRad>('SELECT * FROM prosjekt WHERE id = ?', [id])
  return rader[0] ? tilProsjekt(rader[0]) : undefined
}
