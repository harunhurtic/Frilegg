// «Foreslå funn»: først ser modellen på temaene i den åpne analyseversjonen (med koder, utdrag og notater) og avgjør hvilke funn de gir og hvilke temaer hvert
// funn bygger på (et funn samler ofte flere temaer). Så skrives hvert funn ut fra temaene, notatene og sitatene. Funnene lagres som forslag, i én kommando som kan angres.
import { hentKommandoBehandler } from '../core/commands'
import { byggForeslaFunnKommando, type ForeslattFunn, type NyttSitat } from '../core/funn-kommandoer'
import { hentForsteDeltakerForSesjon } from '../data/deltaker-repo'
import { hentFunn } from '../data/funn-repo'
import { hentKoder } from '../data/kode-repo'
import { hentSegmenterForProsjekt } from '../data/segment-repo'
import { hentMemoer } from '../data/memo-repo'
import { hentSitaterForProsjekt } from '../data/sitat-repo'
import { hentTemaer } from '../data/tema-repo'
import type { Fremdrift } from './embedding-klient'
import { oppgaveFunn, oppgaveFunnplan, tolkFunn, tolkFunnplan, type FunnPlan, type TemaTilPlan } from './skriving'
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

/** Så mange funn ber vi om i planen (høyst). */
const MAKS_FUNN = 6

export async function foreslaFunn(prosjektId: string, onFremdrift: (f: Fremdrift) => void, signal?: AbortSignal): Promise<FunnforslagResultat> {
  const temaer = await hentTemaer(prosjektId)
  if (temaer.length === 0) throw new IngenTemaerForFunn()
  // Funn som finnes fra før (skrevet for hånd eller foreslått tidligere) røres ikke; de nevnes bare for modellen, så den foreslår noe annet.
  const funn = await hentFunn(prosjektId)
  const alleTitler = new Set(funn.map((f) => f.tittel.trim().toLowerCase()))
  const eksisterendeTitler = funn.map((f) => f.tittel)

  const [sitater, segmenter, koder, memoer] = await Promise.all([hentSitaterForProsjekt(prosjektId), hentSegmenterForProsjekt(prosjektId), hentKoder(prosjektId), hentMemoer(prosjektId)])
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

  // Grunnlaget per tema: kodene, notatene og kandidatene til sitater (sitatene i temaet og segmentene kodet med kodene i det, uten dubletter).
  interface Grunnlag {
    nr: number
    tema: (typeof temaer)[number]
    koder: string[]
    notater: string[]
    kandidater: Kandidat[]
  }
  const grunnlag: Grunnlag[] = []
  for (const tema of temaer) {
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
    if (kandidater.size === 0) continue
    grunnlag.push({
      nr: grunnlag.length + 1,
      tema,
      koder: koder.filter((k) => k.temaId === tema.id).map((k) => k.navn),
      notater: memoer.filter((m) => m.objektType === 'tema' && m.objektId === tema.id && m.tekst.trim()).map((m) => m.tekst.trim()),
      kandidater: [...kandidater.values()],
    })
  }
  if (grunnlag.length === 0) throw new IngenSitater()

  // Steg 1: planen. Hvilke funn gir temaene, og hvilke temaer bygger hvert funn på? (Faller modellen ut, får hvert tema ett funn.)
  const planlagt: TemaTilPlan[] = grunnlag.map((g) => ({ nr: g.nr, navn: g.tema.navn, beskrivelse: g.tema.beskrivelse, koder: g.koder, utdrag: velgSpredt(g.kandidater, 1)[0]?.tekst ?? '', notater: g.notater }))
  const maksFunn = Math.min(MAKS_FUNN, Math.max(2, grunnlag.length))
  const planSvar = await skrivSvar([oppgaveFunnplan(planlagt, eksisterendeTitler, maksFunn)], (f) => onFremdrift(f.fase === 'skriver' ? { fase: 'planlegger', andel: null } : f), signal)
  let plan: FunnPlan[] = tolkFunnplan(planSvar[0] ?? '', grunnlag.length, eksisterendeTitler).slice(0, MAKS_FUNN)
  if (plan.length === 0) plan = grunnlag.slice(0, MAKS_FUNN).map((g) => ({ tittel: '', temaNr: [g.nr] }))

  // Steg 2: skriv hvert funn ut fra temaene det bygger på, notatene og sitatene (spredt på flere deltakere).
  const valgt = plan.map((p) => {
    const gr = p.temaNr.map((nr) => grunnlag.find((g) => g.nr === nr)).filter((g): g is Grunnlag => Boolean(g))
    return { p, gr, utvalg: velgSpredt(gr.flatMap((g) => g.kandidater), MAKS_SITATER) }
  })
  const oppgaver = valgt.map(({ p, gr, utvalg }) =>
    oppgaveFunn(p.tittel || gr.map((g) => g.tema.navn).join(' og '), gr.map((g) => ({ navn: g.tema.navn, beskrivelse: g.tema.beskrivelse, koder: g.koder })), utvalg.map((k) => k.tekst), gr.flatMap((g) => g.notater), eksisterendeTitler),
  )
  const svar = await skrivSvar(oppgaver, onFremdrift, signal)

  const forslag: ForeslattFunn[] = []
  for (let i = 0; i < valgt.length; i++) {
    const { p, gr, utvalg } = valgt[i]
    const utkast = tolkFunn(svar[i] ?? '')
    if (!utkast || gr.length === 0) continue
    // Tittelen modellen skrev, ellers planens.
    const tittel = utkast.tittel
    if (alleTitler.has(tittel.toLowerCase()) || alleTitler.has(p.tittel.toLowerCase())) continue
    alleTitler.add(tittel.toLowerCase())
    forslag.push({ ...utkast, tittel, kategori: gr[0].tema.navn, temaIder: gr.map((g) => g.tema.id), sitatIder: await tilSitatIder(utvalg) })
  }
  if (forslag.length === 0) throw new IngenUtkast()
  onFremdrift({ fase: 'lagrer', andel: null })
  // Bare sitatene et funn faktisk bruker lagres.
  const brukte = new Set(forslag.flatMap((f) => f.sitatIder))
  await hentKommandoBehandler().utfor(byggForeslaFunnKommando(prosjektId, forslag, [...nyeSitater.values()].filter((s) => brukte.has(s.id))).kommando)
  return { antall: forslag.length, utenGrunnlag: temaer.length - grunnlag.length }
}
