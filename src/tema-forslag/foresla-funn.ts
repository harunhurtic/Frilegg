// «Foreslå funn»: for hvert tema i den åpne analyseversjonen som ennå ikke har noe funn, ber vi språkmodellen skrive et utkast ut fra sitatene i temaet
// (eller utdragene til kodene i det, hvis ingen sitater er knyttet til temaet). Utkastene lagres som funn merket som forslag, i én kommando som kan angres.
import { hentKommandoBehandler } from '../core/commands'
import { byggForeslaFunnKommando, type ForeslattFunn, type NyttSitat } from '../core/funn-kommandoer'
import { hentForsteDeltakerForSesjon } from '../data/deltaker-repo'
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
/** Ingen av temaene uten funn har sitater eller kodede utdrag å bygge på. */
export class IngenSitater extends Error {}
/** Modellen ga ikke noe svar som lot seg bruke. */
export class IngenUtkast extends Error {}

const MAKS_SITATER = 6

interface Kandidat {
  segmentId: string
  sesjonId: string
  /** Hvem som sa det (deltakerkode, ellers intervjuet), så utvalget kan spres på flere. */
  deltaker: string
  tekst: string
  fremhevet: boolean
}

/** Velger opptil `maks` kandidater, én om gangen fra hver deltaker i tur og orden (fremhevede først), så utvalget viser flere stemmer. */
export function velgSpredt(kandidater: Kandidat[], maks: number): Kandidat[] {
  const perDeltaker = new Map<string, Kandidat[]>()
  for (const k of [...kandidater.filter((x) => x.fremhevet), ...kandidater.filter((x) => !x.fremhevet)]) perDeltaker.set(k.deltaker, [...(perDeltaker.get(k.deltaker) ?? []), k])
  const ut: Kandidat[] = []
  while (ut.length < maks && [...perDeltaker.values()].some((l) => l.length > 0)) {
    for (const liste of perDeltaker.values()) {
      const k = liste.shift()
      if (k && ut.length < maks) ut.push(k)
    }
  }
  return ut
}

export interface FunnforslagResultat {
  antall: number
  /** Temaer som ble hoppet over fordi de ikke har sitater eller kodede utdrag å bygge på. */
  utenGrunnlag: number
}

/** Antall omganger: hver omgang ber om ett nytt funn per tema, ut fra andre sitater og med funnene som finnes (og er foreslått) nevnt. */
const OMGANGER = 2

interface Omgang {
  tekster: string[]
  sitatIder: string[]
}

export async function foreslaFunn(prosjektId: string, onFremdrift: (f: Fremdrift) => void, signal?: AbortSignal): Promise<FunnforslagResultat> {
  const temaer = await hentTemaer(prosjektId)
  if (temaer.length === 0) throw new IngenTemaerForFunn()
  // Funn som finnes fra før (skrevet for hånd eller foreslått tidligere) røres ikke; de nevnes bare for modellen, så den foreslår noe annet.
  const funn = await hentFunn(prosjektId)
  const temaerPerFunn = await hentTemaerPerFunn(funn.map((f) => f.id))
  const alleTitler = new Set(funn.map((f) => f.tittel.trim().toLowerCase()))
  const titlerPerTema = new Map<string, string[]>()
  for (const f of funn) for (const tk of temaerPerFunn.get(f.id) ?? []) titlerPerTema.set(tk.id, [...(titlerPerTema.get(tk.id) ?? []), f.tittel])

  const [sitater, segmenter, koder] = await Promise.all([hentSitaterForProsjekt(prosjektId), hentSegmenterForProsjekt(prosjektId), hentKoder(prosjektId)])
  const sitatPerSegment = new Map(sitater.map((si) => [si.segmentId, si]))
  const nyeSitater = new Map<string, NyttSitat>()
  const deltakerPerSesjon = new Map<string, string | null>()

  async function tilSitatIder(valgte: Kandidat[]): Promise<string[]> {
    // Segmenter som ikke er sitater ennå løftes til sitater, så funnet har sitater (og riktig antall deltakere) som alle andre funn.
    const sitatIder: string[] = []
    for (const k of valgte) {
      const finnes = sitatPerSegment.get(k.segmentId) ?? nyeSitater.get(k.segmentId)
      if (finnes) {
        sitatIder.push(finnes.id)
        continue
      }
      if (!deltakerPerSesjon.has(k.sesjonId)) deltakerPerSesjon.set(k.sesjonId, (await hentForsteDeltakerForSesjon(k.sesjonId))?.id ?? null)
      const deltakerId = deltakerPerSesjon.get(k.sesjonId)
      if (!deltakerId) continue
      const nytt: NyttSitat = { id: crypto.randomUUID(), segmentId: k.segmentId, deltakerId, tekst: k.tekst }
      nyeSitater.set(k.segmentId, nytt)
      sitatIder.push(nytt.id)
    }
    return sitatIder
  }

  const grunnlag: { tema: (typeof temaer)[number]; omganger: Omgang[] }[] = []
  for (const tema of temaer) {
    // Kandidater: sitatene i temaet og segmentene som er kodet med kodene i temaet, uten dubletter.
    const kodeIder = new Set(koder.filter((k) => k.temaId === tema.id).map((k) => k.id))
    const kandidater = new Map<string, Kandidat>()
    for (const si of sitater) {
      if (si.temaer.some((tt) => tt.id === tema.id)) kandidater.set(si.segmentId, { segmentId: si.segmentId, sesjonId: si.sesjonId, deltaker: si.deltakerKode ?? si.sesjonId, tekst: si.renskeTekst || si.tekst, fremhevet: si.stjernemerket })
    }
    for (const seg of segmenter) {
      if (kandidater.has(seg.id) || !seg.koder.some((k) => kodeIder.has(k.id))) continue
      const si = sitatPerSegment.get(seg.id)
      kandidater.set(seg.id, { segmentId: seg.id, sesjonId: seg.sesjonId, deltaker: seg.deltakerKoder[0] ?? seg.sesjonId, tekst: si ? si.renskeTekst || si.tekst : seg.tekstutdrag, fremhevet: Boolean(si?.stjernemerket) })
    }
    // Utvalget spres på flere deltakere og deles mellom omgangene (annenhver), så hvert funn bygger på ulike sitater.
    const utvalg = velgSpredt([...kandidater.values()], MAKS_SITATER * OMGANGER)
    if (utvalg.length === 0) continue
    const deler = Array.from({ length: OMGANGER }, (_, o) => utvalg.filter((_, i) => i % OMGANGER === o))
    const omganger: Omgang[] = []
    for (const del of deler) if (del.length > 0) omganger.push({ tekster: del.map((k) => k.tekst), sitatIder: await tilSitatIder(del) })
    // Få sitater: samme sitater i begge omganger (modellen får beskjed om å skrive noe annet).
    while (omganger.length < OMGANGER) omganger.push(omganger[0])
    grunnlag.push({ tema, omganger })
  }
  if (grunnlag.length === 0) throw new IngenSitater()

  const forslag: ForeslattFunn[] = []
  const nyeTitlerPerTema = new Map<string, string[]>()
  for (let omgang = 0; omgang < OMGANGER; omgang++) {
    const svar = await skrivSvar(
      grunnlag.map((g) => oppgaveFunn(g.tema.navn, g.omganger[omgang].tekster, [...(titlerPerTema.get(g.tema.id) ?? []), ...(nyeTitlerPerTema.get(g.tema.id) ?? [])])),
      (f) => onFremdrift(f.fase === 'skriver' && f.nr && f.av ? { ...f, nr: f.nr + omgang * grunnlag.length, av: grunnlag.length * OMGANGER } : f),
      signal,
    )
    grunnlag.forEach((g, i) => {
      const utkast = tolkFunn(svar[i] ?? '')
      if (!utkast || alleTitler.has(utkast.tittel.toLowerCase())) return
      alleTitler.add(utkast.tittel.toLowerCase())
      nyeTitlerPerTema.set(g.tema.id, [...(nyeTitlerPerTema.get(g.tema.id) ?? []), utkast.tittel])
      forslag.push({ ...utkast, kategori: g.tema.navn, temaId: g.tema.id, sitatIder: g.omganger[omgang].sitatIder })
    })
  }
  if (forslag.length === 0) throw new IngenUtkast()
  onFremdrift({ fase: 'lagrer', andel: null })
  // Bare sitatene et funn faktisk bruker lagres.
  const brukte = new Set(forslag.flatMap((f) => f.sitatIder))
  await hentKommandoBehandler().utfor(byggForeslaFunnKommando(prosjektId, forslag, [...nyeSitater.values()].filter((s) => brukte.has(s.id))).kommando)
  return { antall: forslag.length, utenGrunnlag: temaer.length - grunnlag.length }
}
