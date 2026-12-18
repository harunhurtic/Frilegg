// Hovedtrådens grensesnitt mot databasen (db.worker.ts). All databasetilgang går via denne klienten, slik at lerret, hierarki og
// kodebok alltid leser samme kilde. Flere faner kan være åpne samtidig: én av dem er «leder» og eier databasen (se DbKlient).

export interface Setning {
  sql: string
  parametre?: unknown[]
}

interface VentendeForesporsel {
  resolve: (verdi: unknown) => void
  reject: (feil: Error) => void
  /** Spørsmålet gikk til lederen i en annen fane (ikke til egen worker). */
  viaKanal?: boolean
  /** Lesing kan stilles på nytt til en ny leder; skriving kan ikke (det er uvisst om den ble utført). */
  les?: { slag: string; data: Record<string, unknown> }
}

const LAAS_NAVN = 'frilegg-database'
const RPC_KANAL = 'frilegg-db-rpc'
const DATAKANAL_NAVN = 'frilegg-data'
/** Hendelsen som sendes (samlet, når det har roet seg) når en annen fane har endret dataene. */
export const DATA_UTENFRA_HENDELSE = 'frilegg:data-utenfra'

/** Denne fanens id: skiller egne endringer fra andre fanenes, og navngir fanens liv-lås (se holdFaneLevende). */
export const FANE_ID = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Math.random())
const FANE_LAAS_FORAN = 'frilegg-fane-'

/** Fanen holder en lås så lenge den lever, så andre faner kan se om en fane (og jobbene den eier) fortsatt finnes. */
function holdFaneLevende(): void {
  if (typeof navigator === 'undefined' || !navigator.locks) return
  void navigator.locks.request(FANE_LAAS_FORAN + FANE_ID, () => new Promise<void>(() => undefined))
}
holdFaneLevende()

/** Lever fanen med denne id-en fortsatt? (Ukjent regnes som at den lever, så ingenting overtas ved en feil.) */
export async function leverFane(id: string): Promise<boolean> {
  if (id === FANE_ID) return true
  if (typeof navigator === 'undefined' || !navigator.locks?.query) return true
  const { held } = await navigator.locks.query()
  return (held ?? []).some((l) => l.name === FANE_LAAS_FORAN + id)
}

/** Sier fra når en annen fane har endret dataene, så det som vises kan lastes på nytt. */
export function abonnerPaaEndringerUtenfra(lytter: () => void): () => void {
  window.addEventListener(DATA_UTENFRA_HENDELSE, lytter)
  return () => window.removeEventListener(DATA_UTENFRA_HENDELSE, lytter)
}

type RpcMelding =
  | { slag: 'foresporsel'; id: number; fra: string; kall: string; data: Record<string, unknown> }
  | { slag: 'svar'; id: number; til: string; ok: boolean; resultat?: unknown; feil?: string }
  | { slag: 'leder-spor' }
  | { slag: 'leder-klar'; leder: string }

const LEDER_BYTTET = 'Hovedfanen ble lukket underveis. Prøv igjen.'

/**
 * Databasen kan bare åpnes av én fane om gangen (nettleserens lagring tillater ikke to samtidige, og SharedWorker kan ikke brukes til
 * det). Derfor velges én «leder»-fane med en Web Lock: den åpner databasen i sin worker og svarer på spørsmål fra alle de andre fanene,
 * som snakker med den over en BroadcastChannel. Alle fanene kan dermed brukes samtidig. Lukkes lederen, tar en annen fane over.
 */
class DbKlient {
  private worker: Worker | null = null
  private kanal = new BroadcastChannel(RPC_KANAL)
  private datakanal = new BroadcastChannel(DATAKANAL_NAVN)
  private nesteId = 1
  /** Kall til egen worker (leder) og til lederen (følger). */
  private ventende = new Map<number, VentendeForesporsel>()
  private erLeder = false
  /** Lederen (denne fanen eller en annen) har åpnet databasen. */
  private kjentLeder: string | null = null
  private lederStart: Promise<void> | null = null
  private varsleLeder: (() => void)[] = []
  /** Satt når workeren ikke kunne startes, så kall som kommer etterpå avvises i stedet for å vente for alltid. */
  private startFeil: Error | null = null
  private endringstidtaker: number | undefined
  /** Spørsmål fra andre faner som lederen jobber med akkurat nå. */
  private tjenerNa = 0

  constructor() {
    this.kanal.onmessage = (ev: MessageEvent<RpcMelding>) => this.paaMelding(ev.data)
    this.datakanal.onmessage = (ev: MessageEvent<{ fra?: string }>) => {
      if (ev.data?.fra === FANE_ID) return
      // Mange endringer på rad (koding, import) gir én oppdatering når det har roet seg.
      window.clearTimeout(this.endringstidtaker)
      this.endringstidtaker = window.setTimeout(() => window.dispatchEvent(new Event(DATA_UTENFRA_HENDELSE)), 700)
    }
    this.velgLeder()
  }

  /** Alle fanene stiller seg i kø om låsen; den som får den, er leder til fanen lukkes. */
  private velgLeder(): void {
    if (typeof navigator === 'undefined' || !navigator.locks) {
      // Uten Web Locks er hver fane sin egen leder.
      this.blirLeder()
      return
    }
    void navigator.locks.request(LAAS_NAVN, () => {
      this.blirLeder()
      return new Promise<void>(() => undefined)
    })
  }

  private blirLeder(): void {
    this.erLeder = true
    const worker = new Worker(new URL('./db.worker.ts', import.meta.url), { type: 'module' })
    this.worker = worker
    worker.onmessage = (ev: MessageEvent) => {
      const { id, ok, resultat, feil } = ev.data
      const f = this.ventende.get(id)
      if (!f) return
      this.ventende.delete(id)
      if (ok) f.resolve(resultat)
      else f.reject(new Error(feil))
    }
    // Får ikke workeren startet (blokkert av nettleseren, eller filen kan ikke lastes), avvises alle ventende kall i stedet for å vente for alltid.
    worker.onerror = (ev: ErrorEvent) => {
      const feil = new Error(ev.message || 'Databasen kunne ikke startes')
      this.startFeil = feil
      for (const f of this.ventende.values()) f.reject(feil)
      this.ventende.clear()
    }
    this.lederStart = this.start()
    this.lederStart.catch(() => undefined)
    // Det denne fanen ventet på fra forrige leder, kan ikke besvares lenger.
    this.avvisVentendeFraKanal()
    for (const v of this.varsleLeder.splice(0)) v()
  }

  /** Leder er byttet: lesing stilles på nytt til den nye lederen, skriving avvises. */
  private avvisVentendeFraKanal(): void {
    const ventendeFraKanal = [...this.ventende].filter(([, f]) => f.viaKanal)
    for (const [id, f] of ventendeFraKanal) {
      this.ventende.delete(id)
      if (!f.les) {
        f.reject(new Error(LEDER_BYTTET))
        continue
      }
      void this.klarEtterBytte().then(() => this.kall(f.les!.slag, f.les!.data)).then(f.resolve, f.reject)
    }
  }

  /** Etter et lederbytte: vent til den nye lederen (her eller i en annen fane) har åpnet databasen. */
  private async klarEtterBytte(): Promise<void> {
    if (this.erLeder) return this.lederStart!
    // Lederen er byttet, men den nye har ikke meldt seg ennå: vent på at den gjør det.
    await new Promise<void>((resolve) => this.varsleLeder.push(resolve))
    if (this.erLeder) await this.lederStart
  }

  /** Åpner databasen (lederen). Forrige leder kan bruke et øyeblikk på å slippe filene, så det prøves noen ganger. */
  private async start(): Promise<void> {
    let sisteFeil: unknown
    for (let forsok = 0; forsok < 10; forsok++) {
      try {
        await this.kallPaaWorker('init')
        this.kanal.postMessage({ slag: 'leder-klar', leder: FANE_ID } satisfies RpcMelding)
        return
      } catch (feil) {
        sisteFeil = feil
        // Bare det at forrige leder fortsatt holder filene (kort ventetid) er verdt å prøve på nytt. Alt annet, som en worker som ikke kan startes eller
        // en nettleser uten tilgang til lagringen, er varig; da vises feilsiden med en gang i stedet for etter ti forsøk.
        if (this.startFeil || !/NoModificationAllowed|handle|locked|in use|busy|acquire|lock/i.test(feil instanceof Error ? `${feil.name} ${feil.message}` : String(feil))) break
        await new Promise((r) => setTimeout(r, 400))
      }
    }
    throw sisteFeil
  }

  /** Venter til databasen kan brukes: lederen har åpnet den (her eller i en annen fane). */
  async klar(): Promise<void> {
    for (let runde = 0; runde < 100; runde++) {
      if (this.erLeder) return this.lederStart!
      if (this.kjentLeder) return
      await new Promise<void>((resolve) => {
        this.varsleLeder.push(resolve)
        this.kanal.postMessage({ slag: 'leder-spor' } satisfies RpcMelding)
        window.setTimeout(resolve, 300)
      })
    }
    throw new Error('Fant ingen fane som kan åpne databasen')
  }

  private paaMelding(m: RpcMelding): void {
    if (m.slag === 'leder-spor') {
      if (this.erLeder && this.lederStart) void this.lederStart.then(() => this.kanal.postMessage({ slag: 'leder-klar', leder: FANE_ID } satisfies RpcMelding), () => undefined)
    } else if (m.slag === 'leder-klar') {
      if (m.leder === FANE_ID) return
      if (this.kjentLeder && this.kjentLeder !== m.leder) this.avvisVentendeFraKanal()
      this.kjentLeder = m.leder
      for (const v of this.varsleLeder.splice(0)) v()
    } else if (m.slag === 'foresporsel') {
      if (!this.erLeder || !this.lederStart) return
      this.tjenerNa++
      this.lederStart
        .then(() => this.kallPaaWorker(m.kall, m.data))
        .then((resultat) => ({ ok: true, resultat }))
        .catch((e: unknown) => ({ ok: false, feil: e instanceof Error ? e.message : String(e) }))
        .then((r) => {
          this.tjenerNa--
          this.kanal.postMessage({ slag: 'svar', id: m.id, til: m.fra, ...r } as RpcMelding)
        })
    } else if (m.slag === 'svar') {
      if (m.til !== FANE_ID) return
      const f = this.ventende.get(m.id)
      if (!f) return
      this.ventende.delete(m.id)
      if (m.ok) f.resolve(m.resultat)
      else f.reject(new Error(m.feil))
    }
  }

  /** Denne fanen er leder og har noe i gang, eller svarer på andre fanene. */
  harVentende(): boolean {
    return this.ventende.size > 0 || this.tjenerNa > 0
  }

  private kallPaaWorker(slag: string, data: Record<string, unknown> = {}): Promise<unknown> {
    if (this.startFeil) return Promise.reject(this.startFeil)
    const id = this.nesteId++
    return new Promise((resolve, reject) => {
      this.ventende.set(id, { resolve, reject })
      this.worker!.postMessage({ id, slag, ...data })
    })
  }

  private kall(slag: string, data: Record<string, unknown> = {}): Promise<unknown> {
    if (this.erLeder) return this.kallPaaWorker(slag, data)
    const id = this.nesteId++
    return new Promise((resolve, reject) => {
      this.ventende.set(id, { resolve, reject, viaKanal: true, les: slag === 'select' ? { slag, data } : undefined })
      this.kanal.postMessage({ slag: 'foresporsel', id, fra: FANE_ID, kall: slag, data } satisfies RpcMelding)
    })
  }

  async select<T = Record<string, unknown>>(sql: string, parametre: unknown[] = []): Promise<T[]> {
    await this.klar()
    return (await this.kall('select', { sql, parametre })) as T[]
  }

  async exec(sql: string, parametre: unknown[] = []): Promise<void> {
    await this.klar()
    await this.kall('exec', { sql, parametre })
    this.datakanal.postMessage({ fra: FANE_ID })
  }

  async batch(setninger: Setning[]): Promise<void> {
    await this.klar()
    await this.kall('batch', { setninger })
    this.datakanal.postMessage({ fra: FANE_ID })
  }
}

let delt: DbKlient | null = null

/** Én delt databaseklient for hele appen (per fane/vindu). */
export function hentDb(): DbKlient {
  if (!delt) delt = new DbKlient()
  return delt
}
