// «Foreslå temaer» i ett steg: henter kodene og utdragene, lar modellen regne ut hva de handler om, grupperer, og lager en ny analyseversjon med
// temaene. Det er ingen bekreftelse underveis; versjonen kan slettes eller angres (Cmd/Ctrl+Z) om man ikke vil ha den.
import { hentKommandoBehandler } from '../core/commands'
import { hentKoder } from '../data/kode-repo'
import { hentSegmenterForProsjekt } from '../data/segment-repo'
import { beregnVektorer, type Fremdrift } from './embedding-klient'
import { lagForslag, tekstForKode, vektorerForKoder, type KodeMedUtdrag } from './forslag'
import { byggForeslaTemaerKommando } from './forslag-kommando'

/** Det er for få koder til å foreslå temaer (under fire). */
export class ForFaaKoder extends Error {}
/** Ingen av kodene ligner hverandre nok til å lage temaer. */
export class IngenTemaer extends Error {}

export interface ForslagResultat {
  analyseId: string
  navn: string
  antallTemaer: number
  antallUtenTema: number
}

/** Navnet, med et tall bak hvis en versjon allerede heter det. */
export function unikt(navn: string, eksisterende: string[]): string {
  const brukt = new Set(eksisterende.map((n) => n.toLowerCase()))
  if (!brukt.has(navn.toLowerCase())) return navn
  for (let n = 2; ; n++) if (!brukt.has(`${navn} ${n}`.toLowerCase())) return `${navn} ${n}`
}

export async function foreslaTemaer(prosjektId: string, navn: string, beskrivelse: string, onFremdrift: (f: Fremdrift) => void): Promise<ForslagResultat> {
  const [koder, segmenter] = await Promise.all([hentKoder(prosjektId), hentSegmenterForProsjekt(prosjektId)])
  if (koder.length < 4) throw new ForFaaKoder()
  const utdrag = new Map<string, string[]>()
  for (const s of segmenter) for (const kode of s.koder) utdrag.set(kode.id, [...(utdrag.get(kode.id) ?? []), s.tekstutdrag])
  const grunnlag: KodeMedUtdrag[] = koder.map((kode) => ({ kode, utdrag: utdrag.get(kode.id) ?? [] }))
  const tekstVektorer = await beregnVektorer(grunnlag.flatMap(tekstForKode), onFremdrift)
  const forslag = lagForslag(koder, vektorerForKoder(grunnlag, tekstVektorer))
  if (forslag.temaer.length === 0) throw new IngenTemaer()
  const { kommando, analyseId } = byggForeslaTemaerKommando(prosjektId, navn, beskrivelse, forslag)
  await hentKommandoBehandler().utfor(kommando)
  return { analyseId, navn, antallTemaer: forslag.temaer.length, antallUtenTema: forslag.utenTema.length }
}
