// Kø for flere filer i bakgrunnen, med fremdrift og mulighet for å
// pause. Køen kjører én jobb om gangen (delt WebGPU-/CPU-ressurs). «Pause»
// virker mellom jobber — den avbryter ikke en jobb som allerede er i gang,
// siden Whisper sin generate()-kjøring i transformers.js ikke har noe
// offentlig, trygt sjekkpunkt å gjenoppta fra midt i.
import { transkriberMediefil, harWebgpu, TranskriberingAvbrutt } from './motor'
import { estimerTidsbrukSekunder } from './tidsestimat'
import { FANE_ID, leverFane } from '../data/db-client'
import type { Modellstorrelse, Transkriberingssprak } from './modellregister'
import type { TolketTranskripsjon } from '../import/typer'
import type { Delresultat } from './motor'

export type KoJobbStatus = 'ventende' | 'transkriberer' | 'ferdig' | 'feil'

/** Hvor resultatet skal lagres når jobben er ferdig (et intervju som allerede finnes i prosjektet). */
export interface KoMaal {
  prosjektId: string
  sesjonId: string
}

export interface KoJobb {
  id: string
  navn: string
  /** Mediefilen i lagringen; gjør at jobben kan gjenopptas hvis siden lastes på nytt. */
  filsti?: string
  /** Biter som allerede er ferdige (fra denne eller en tidligere kjøring). */
  gjenopptaFra?: Delresultat
  bit?: number
  antallBiter?: number
  /** Settes for jobber som lagrer teksten i et intervju av seg selv, også etter at dialogen er lukket. */
  maal?: KoMaal
  fil: Blob
  varighetSekunder: number
  sprak: Transkriberingssprak
  storrelse: Modellstorrelse
  estimatSekunder: number
  status: KoJobbStatus
  /** Pauset for seg selv: jobben venter, men hoppes over til den fortsettes (eller startes) igjen. */
  pauset: boolean
  /** 0–1, eller null mens selve transkriberingen pågår (se motor.ts sitt fremdriftsbegrep). */
  fremdrift: number | null
  /** Hvilken fase motoren er i (f.eks. «laster-modell» eller «transkriberer»). */
  fase: string | null
  resultat: TolketTranskripsjon | null
  feilmelding: string | null
  /** Når jobben ble ferdig (ms), så de ferdige kan vises øverst i køen med den nyeste først. */
  ferdigTidspunkt?: number
}

/** Rekkefølgen i visningen: ferdige først (den som ble ferdig sist øverst), så resten i køens rekkefølge. */
export function sorterKoJobber<T extends Pick<KoJobb, 'status' | 'ferdigTidspunkt'>>(jobber: T[]): T[] {
  const ferdig = (j: T) => j.status === 'ferdig'
  return [...jobber].sort((a, b) => Number(ferdig(b)) - Number(ferdig(a)) || (ferdig(a) && ferdig(b) ? (b.ferdigTidspunkt ?? 0) - (a.ferdigTidspunkt ?? 0) : 0))
}

type KoLytter = (jobber: KoJobb[]) => void

// Køen ligger i minnet, men jobbene (og delresultatene) lagres i nettleseren mens de pågår, så en
// transkribering fortsetter der den slapp om siden lastes på nytt (dev-server, krasj, lukket fane).
const LAGRINGSNOKKEL = 'frilegg:transkriberingsko'
const delresultatNokkel = (id: string) => `frilegg:transkribering-del:${id}`

interface LagretJobb {
  id: string
  /** Fanen som kjører jobben. Med flere faner åpne må ikke to kjøre den samme, så en jobb overtas bare når eieren er borte. */
  eier?: string
  navn: string
  maal: KoMaal
  filsti: string
  varighetSekunder: number
  sprak: Transkriberingssprak
  storrelse: Modellstorrelse
}

function lesLagrede(): LagretJobb[] {
  try {
    return JSON.parse(localStorage.getItem(LAGRINGSNOKKEL) ?? '[]') as LagretJobb[]
  } catch {
    return []
  }
}

function lagreDelresultat(id: string, d: Delresultat): void {
  try {
    localStorage.setItem(delresultatNokkel(id), JSON.stringify(d))
  } catch {
    // Full lagring: jobben går videre, men kan ikke gjenopptas midt i.
  }
}

/** Sendes (for eksempel fra et varsel) for å åpne transkriberingskøen i dataoversikten. */
export const APNE_KO_HENDELSE = 'frilegg:apne-transkriberingsko'

export class Transkriberingsko {
  private jobber: KoJobb[] = []
  private lyttere = new Set<KoLytter>()
  private pauset = false
  private kjorer = false
  private pagaendeJobb: { id: string; kontroller: AbortController } | null = null

  /** En jobb transkriberer akkurat nå. */
  harAktivJobb(): boolean {
    return this.pagaendeJobb !== null || this.jobber.some((j) => j.status === 'transkriberer')
  }

  private lagreJobber(): void {
    try {
      // Jobbene til andre faner beholdes; bare denne fanens egne skrives på nytt.
      const mineIder = new Set(this.jobber.map((j) => j.id))
      const andres = lesLagrede().filter((l) => l.eier && l.eier !== FANE_ID && !mineIder.has(l.id))
      const mine: LagretJobb[] = this.jobber
        .filter((j) => j.maal && j.filsti)
        .map((j) => ({ id: j.id, eier: FANE_ID, navn: j.navn, maal: j.maal!, filsti: j.filsti!, varighetSekunder: j.varighetSekunder, sprak: j.sprak, storrelse: j.storrelse }))
      localStorage.setItem(LAGRINGSNOKKEL, JSON.stringify([...andres, ...mine]))
    } catch {
      // Ingen lagring tilgjengelig.
    }
  }

  /** Tar opp jobber som var i gang da siden ble lastet på nytt, og fortsetter der de slapp. */
  async gjenopprett(lastBlob: (filsti: string) => Promise<Blob>): Promise<void> {
    const lagrede: LagretJobb[] = []
    for (const l of lesLagrede()) {
      if (this.jobber.some((j) => j.id === l.id)) continue
      // En jobb som en annen fane som fortsatt er åpen kjører, røres ikke (ellers ville den kjørt to ganger).
      if (l.eier && l.eier !== FANE_ID && (await leverFane(l.eier))) continue
      lagrede.push(l)
    }
    for (const l of lagrede) {
      try {
        const fil = await lastBlob(l.filsti)
        let gjenopptaFra: Delresultat | undefined
        try {
          gjenopptaFra = JSON.parse(localStorage.getItem(delresultatNokkel(l.id)) ?? 'null') ?? undefined
        } catch {
          gjenopptaFra = undefined
        }
        this.leggTil({ ...l, fil, gjenopptaFra })
      } catch {
        // Opptaket finnes ikke lenger (f.eks. prosjektet er slettet): glem jobben.
        localStorage.removeItem(delresultatNokkel(l.id))
      }
    }
    this.lagreJobber()
  }

  leggTil(nyJobb: { id: string; navn: string; maal?: KoMaal; filsti?: string; gjenopptaFra?: Delresultat; fil: Blob; varighetSekunder: number; sprak: Transkriberingssprak; storrelse: Modellstorrelse }): void {
    this.jobber = [
      ...this.jobber,
      {
        ...nyJobb,
        estimatSekunder: estimerTidsbrukSekunder(nyJobb.varighetSekunder, nyJobb.storrelse, harWebgpu()),
        status: 'ventende',
        pauset: false,
        fremdrift: 0,
        fase: null,
        resultat: null,
        feilmelding: null,
      },
    ]
    this.lagreJobber()
    this.varsle()
    void this.kjorNeste()
  }

  fjern(id: string): void {
    this.stoppHvisPagaar(id)
    this.jobber = this.jobber.filter((j) => j.id !== id)
    this.lagreJobber()
    try {
      localStorage.removeItem(delresultatNokkel(id))
    } catch {
      // Ingen lagring tilgjengelig.
    }
    this.varsle()
  }

  /** Markerer en jobb som mislykket (f.eks. når resultatet ikke kunne lagres). */
  markerFeil(id: string, feilmelding: string): void {
    this.oppdater(id, { status: 'feil', feilmelding })
  }

  /** Setter en mislykket jobb tilbake i køen og prøver igjen. */
  proverIgjen(id: string): void {
    this.oppdater(id, { status: 'ventende', pauset: false, feilmelding: null, fremdrift: 0 })
    void this.kjorNeste()
  }

  /** Pauser én jobb: den som er i gang stoppes (det som er ferdig beholdes), og den hoppes over til den fortsettes. */
  pauseJobb(id: string): void {
    const jobb = this.jobber.find((j) => j.id === id)
    if (!jobb || jobb.status === 'ferdig' || jobb.status === 'feil') return
    this.oppdater(id, { status: 'ventende', pauset: true, fase: null })
    this.stoppHvisPagaar(id)
  }

  /** Fortsetter en pauset jobb med en gang: den setter seg først, og jobben som gikk pauses og står som nummer to. */
  fortsettJobb(id: string): void {
    this.startNa(id)
  }

  /** Setter jobben først i køen og starter den nå; en jobb som er i gang stoppes og fortsetter etterpå. */
  startNa(id: string): void {
    const jobb = this.jobber.find((j) => j.id === id)
    if (!jobb || jobb.status === 'ferdig' || jobb.status === 'feil') return
    const gaar = this.pagaendeJobb?.id
    const gaarJobb = gaar && gaar !== id ? this.jobber.find((j) => j.id === gaar) : undefined
    // Den valgte kommer først, og den som gikk (og nå pauses) som nummer to.
    this.jobber = [{ ...jobb, pauset: false }, ...(gaarJobb ? [gaarJobb] : []), ...this.jobber.filter((j) => j.id !== id && j.id !== gaarJobb?.id)]
    this.pauset = false
    if (gaar && gaar !== id) {
      this.oppdater(gaar, { status: 'ventende', pauset: true, fase: null })
      this.stoppHvisPagaar(gaar)
    } else this.varsle()
    void this.kjorNeste()
  }

  private stoppHvisPagaar(id: string): void {
    if (this.pagaendeJobb?.id === id) this.pagaendeJobb.kontroller.abort()
  }

  erPauset(): boolean {
    return this.pauset
  }

  pause(): void {
    this.pauset = true
    this.varsle()
  }

  fortsett(): void {
    this.pauset = false
    this.varsle()
    void this.kjorNeste()
  }

  abonner(lytter: KoLytter): () => void {
    this.lyttere.add(lytter)
    lytter([...this.jobber])
    return () => {
      this.lyttere.delete(lytter)
    }
  }

  private varsle(): void {
    for (const lytter of this.lyttere) lytter([...this.jobber])
  }

  private oppdater(id: string, endring: Partial<KoJobb>): void {
    this.jobber = this.jobber.map((j) => (j.id === id ? { ...j, ...endring } : j))
    this.varsle()
  }

  private async kjorNeste(): Promise<void> {
    if (this.kjorer || this.pauset) return
    const neste = this.jobber.find((j) => j.status === 'ventende' && !j.pauset)
    if (!neste) return

    this.kjorer = true
    const kontroller = new AbortController()
    this.pagaendeJobb = { id: neste.id, kontroller }
    this.oppdater(neste.id, { status: 'transkriberer' })
    try {
      const resultat = await transkriberMediefil(neste.fil, {
        sprak: neste.sprak,
        storrelse: neste.storrelse,
        gjenopptaFra: neste.gjenopptaFra,
        signal: kontroller.signal,
        onFremdrift: (f) => this.oppdater(neste.id, { fremdrift: f.andel, fase: f.fase, ...(f.bit ? { bit: f.bit, antallBiter: f.antallBiter } : {}) }),
        onDelresultat: (d) => {
          lagreDelresultat(neste.id, d)
          this.oppdater(neste.id, { gjenopptaFra: d })
        },
      })
      this.oppdater(neste.id, { status: 'ferdig', fremdrift: 1, resultat, ferdigTidspunkt: Date.now() })
    } catch (feil) {
      // Stoppet av en pause eller «Start nå»: statusen er allerede satt, og det som var ferdig er lagret.
      if (!(feil instanceof TranskriberingAvbrutt)) this.oppdater(neste.id, { status: 'feil', feilmelding: feil instanceof Error ? feil.message : String(feil) })
    } finally {
      this.pagaendeJobb = null
      this.kjorer = false
      void this.kjorNeste()
    }
  }
}

/** Delt kø for hele appen — flere importdialoger/sesjoner kan legge til jobber i samme kø. */
export const deltTranskriberingsko = new Transkriberingsko()

// Bare i utviklingsmodus: gjør køen tilgjengelig for ende-til-ende-tester, som ikke kan laste ned en ekte modell.
if (import.meta.env.DEV) (globalThis as unknown as { __frileggKo?: Transkriberingsko }).__frileggKo = deltTranskriberingsko
