// «Foreslå funn»: for hvert tema i den åpne analyseversjonen som ennå ikke har noe funn, ber vi språkmodellen skrive et utkast ut fra sitatene i temaet
// (eller utdragene til kodene i det, hvis ingen sitater er knyttet til temaet). Utkastene lagres som funn merket som forslag, i én kommando som kan angres.
import { hentKommandoBehandler } from '../core/commands'
import { byggForeslaFunnKommando, type ForeslattFunn } from '../core/funn-kommandoer'
import { hentFunn, hentTemaerPerFunn } from '../data/funn-repo'
import { hentKoder } from '../data/kode-repo'
import { hentSegmenterForProsjekt } from '../data/segment-repo'
import { hentSitaterForProsjekt } from '../data/sitat-repo'
import { hentTemaer } from '../data/tema-repo'
import type { Fremdrift } from './embedding-klient'
import { oppgaveFunn, tolkFunn } from './skriving'
import { skrivSvar } from './skriving-klient'

/** Prosjektet har ingen temaer i denne versjonen av analysen. */
export class IngenTemaerForFunn extends Error {}
/** Alle temaene har funn fra før. */
export class AlleHarFunn extends Error {}
/** Ingen av temaene uten funn har sitater eller kodede utdrag å bygge på. */
export class IngenSitater extends Error {}
/** Modellen ga ikke noe svar som lot seg bruke. */
export class IngenUtkast extends Error {}

export interface FunnforslagResultat {
  antall: number
  /** Temaer uten funn som ble hoppet over fordi de ikke har tekst å bygge på. */
  utenGrunnlag: number
}

export async function foreslaFunn(prosjektId: string, onFremdrift: (f: Fremdrift) => void): Promise<FunnforslagResultat> {
  const temaer = await hentTemaer(prosjektId)
  if (temaer.length === 0) throw new IngenTemaerForFunn()
  const funn = await hentFunn(prosjektId)
  const medFunn = new Set([...(await hentTemaerPerFunn(funn.map((f) => f.id))).values()].flatMap((l) => l.map((tk) => tk.id)))
  const uten = temaer.filter((tema) => !medFunn.has(tema.id))
  if (uten.length === 0) throw new AlleHarFunn()

  const [sitater, segmenter, koder] = await Promise.all([hentSitaterForProsjekt(prosjektId), hentSegmenterForProsjekt(prosjektId), hentKoder(prosjektId)])
  const grunnlag = uten
    .map((tema) => {
      // Fremhevede sitater først, så de andre; ellers utdragene til segmentene som er kodet med kodene i temaet.
      const egne = sitater.filter((si) => si.temaer.some((tt) => tt.id === tema.id))
      const valgte = [...egne.filter((si) => si.stjernemerket), ...egne.filter((si) => !si.stjernemerket)].slice(0, 6)
      if (valgte.length > 0) return { tema, tekster: valgte.map((si) => si.renskeTekst || si.tekst), sitatIder: valgte.map((si) => si.id) }
      const kodeIder = new Set(koder.filter((k) => k.temaId === tema.id).map((k) => k.id))
      const utdrag = segmenter.filter((s) => s.koder.some((k) => kodeIder.has(k.id))).map((s) => s.tekstutdrag).slice(0, 6)
      return { tema, tekster: utdrag, sitatIder: [] as string[] }
    })
    .filter((g) => g.tekster.length > 0)
  if (grunnlag.length === 0) throw new IngenSitater()

  const svar = await skrivSvar(grunnlag.map((g) => oppgaveFunn(g.tema.navn, g.tekster)), onFremdrift)
  const forslag: ForeslattFunn[] = []
  grunnlag.forEach((g, i) => {
    const utkast = tolkFunn(svar[i] ?? '')
    if (utkast) forslag.push({ ...utkast, kategori: g.tema.navn, temaId: g.tema.id, sitatIder: g.sitatIder })
  })
  if (forslag.length === 0) throw new IngenUtkast()
  await hentKommandoBehandler().utfor(byggForeslaFunnKommando(prosjektId, forslag).kommando)
  return { antall: forslag.length, utenGrunnlag: uten.length - grunnlag.length }
}
