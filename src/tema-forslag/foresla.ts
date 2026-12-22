// «Foreslå temaer» i ett steg: henter kodene og utdragene, lar modellen regne ut hva de handler om, grupperer, og lager en ny analyseversjon med
// temaene. Det er ingen bekreftelse underveis; versjonen kan slettes eller angres (Cmd/Ctrl+Z) om man ikke vil ha den.
import { hentKommandoBehandler } from '../core/commands'
import { hentKoder } from '../data/kode-repo'
import { hentSegmenterForProsjekt } from '../data/segment-repo'
import { Avbrutt, beregnVektorer, type Fremdrift } from './embedding-klient'
import { lagForslag, tekstForKode, vektorerForKoder, type KodeMedUtdrag, type Temaforslag } from './forslag'
import { byggForeslaTemaerKommando } from './forslag-kommando'
import { feilDetalj } from './feil-tekst'
import { oppgaveTemanavn, tolkTemanavn } from './skriving'
import { skrivSvar } from './skriving-klient'

/** Det er for få koder til å foreslå temaer (under fire). */
export class ForFaaKoder extends Error {}
/** Ingen av kodene ligner hverandre nok til å lage temaer. */
export class IngenTemaer extends Error {}

export interface ForslagResultat {
  analyseId: string
  navn: string
  antallTemaer: number
  antallUtenTema: number
  /** Usann når språkmodellen ikke kunne skrive navn (temaene heter da det samme som koden i midten). */
  navnFraModell: boolean
  /** Hvorfor modellen ikke kunne skrive navn (teknisk, kortet ned), når den feilet. */
  navnFeil?: string
}

/** Navnet, med et tall bak hvis en versjon allerede heter det. */
export function unikt(navn: string, eksisterende: string[]): string {
  const brukt = new Set(eksisterende.map((n) => n.toLowerCase()))
  if (!brukt.has(navn.toLowerCase())) return navn
  for (let n = 2; ; n++) if (!brukt.has(`${navn} ${n}`.toLowerCase())) return `${navn} ${n}`
}

/** Hvis `kodeIder` er oppgitt, foreslås temaer bare ut fra de kodene (f.eks. kodene i temaene som er valgt på lerretet). */
export async function foreslaTemaer(prosjektId: string, navn: string, beskrivelse: string, onFremdrift: (f: Fremdrift) => void, kodeIder?: string[], signal?: AbortSignal): Promise<ForslagResultat> {
  const [alleKoder, segmenter] = await Promise.all([hentKoder(prosjektId), hentSegmenterForProsjekt(prosjektId)])
  const koder = kodeIder ? alleKoder.filter((k) => kodeIder.includes(k.id)) : alleKoder
  if (koder.length < 4) throw new ForFaaKoder()
  const utdrag = new Map<string, string[]>()
  for (const s of segmenter) for (const kode of s.koder) utdrag.set(kode.id, [...(utdrag.get(kode.id) ?? []), s.tekstutdrag])
  const grunnlag: KodeMedUtdrag[] = koder.map((kode) => ({ kode, utdrag: utdrag.get(kode.id) ?? [] }))
  const tekstVektorer = await beregnVektorer(grunnlag.flatMap(tekstForKode), onFremdrift, signal)
  const forslag = lagForslag(koder, vektorerForKoder(grunnlag, tekstVektorer))
  if (forslag.temaer.length === 0) throw new IngenTemaer()
  const navnResultat = await gaTemaeneNavn(forslag, grunnlag, onFremdrift, signal)
  if (signal?.aborted) throw new Avbrutt()
  onFremdrift({ fase: 'lagrer', andel: null })
  const { kommando, analyseId } = byggForeslaTemaerKommando(prosjektId, navn, beskrivelse, forslag)
  await hentKommandoBehandler().utfor(kommando)
  return { analyseId, navn, antallTemaer: forslag.temaer.length, antallUtenTema: forslag.utenTema.length, navnFraModell: navnResultat.alle, navnFeil: navnResultat.feil }
}

/**
 * Språkmodellen leser kodene i hver gruppe (navn og et utdrag) og finner et navn på temaet; det kan være nytt og ligne på kodenavnene eller ikke.
 * Lykkes det ikke (modellen kan ikke lastes ned, eller svaret er ikke et navn), beholder temaet navnet etter koden i midten.
 */
async function gaTemaeneNavn(forslag: Temaforslag, grunnlag: KodeMedUtdrag[], onFremdrift: (f: Fremdrift) => void, signal?: AbortSignal): Promise<{ alle: boolean; feil?: string }> {
  const perId = new Map(grunnlag.map((g) => [g.kode.id, g]))
  const oppgaver = forslag.temaer.map((tema) => {
    const rekke = [tema.sentralKodeId, ...tema.kodeIder.filter((id) => id !== tema.sentralKodeId)]
    return oppgaveTemanavn(rekke.map((id) => ({ navn: perId.get(id)!.kode.navn, utdrag: perId.get(id)!.utdrag[0] ?? '' })))
  })
  let alleNavn = true
  try {
    const svar = await skrivSvar(oppgaver, onFremdrift, signal)
    const brukt = new Set<string>()
    forslag.temaer.forEach((tema, i) => {
      const navn = tolkTemanavn(svar[i] ?? '')
      if (navn) tema.navn = navn
      else alleNavn = false
    })
    for (const tema of forslag.temaer) {
      const grunn = tema.navn
      for (let n = 2; brukt.has(tema.navn.toLowerCase()); n++) tema.navn = `${grunn} ${n}`
      brukt.add(tema.navn.toLowerCase())
    }
  } catch (e) {
    if (e instanceof Avbrutt) throw e
    console.warn('Språkmodellen kunne ikke skrive temanavn:', e)
    return { alle: false, feil: feilDetalj(e) }
  }
  return { alle: alleNavn }
}
