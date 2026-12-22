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
/** Alle temaene har funn fra før. */
export class AlleHarFunn extends Error {}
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
  const sitatPerSegment = new Map(sitater.map((si) => [si.segmentId, si]))
  const nyeSitater = new Map<string, NyttSitat>()
  const deltakerPerSesjon = new Map<string, string | null>()

  const grunnlag: { tema: (typeof uten)[number]; tekster: string[]; sitatIder: string[] }[] = []
  for (const tema of uten) {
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
    const valgte = velgSpredt([...kandidater.values()], MAKS_SITATER)
    if (valgte.length === 0) continue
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
    grunnlag.push({ tema, tekster: valgte.map((k) => k.tekst), sitatIder })
  }
  if (grunnlag.length === 0) throw new IngenSitater()

  const svar = await skrivSvar(grunnlag.map((g) => oppgaveFunn(g.tema.navn, g.tekster)), onFremdrift)
  const forslag: ForeslattFunn[] = []
  grunnlag.forEach((g, i) => {
    const utkast = tolkFunn(svar[i] ?? '')
    if (utkast) forslag.push({ ...utkast, kategori: g.tema.navn, temaId: g.tema.id, sitatIder: g.sitatIder })
  })
  if (forslag.length === 0) throw new IngenUtkast()
  // Bare sitatene et funn faktisk bruker lagres.
  const brukte = new Set(forslag.flatMap((f) => f.sitatIder))
  await hentKommandoBehandler().utfor(byggForeslaFunnKommando(prosjektId, forslag, [...nyeSitater.values()].filter((s) => brukte.has(s.id))).kommando)
  return { antall: forslag.length, utenGrunnlag: uten.length - grunnlag.length }
}
