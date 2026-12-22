// Kommando-lag: alle endringer i prosjektet går gjennom en Kommando, som gir
// én felles angre/gjør om-historikk og en endringslogg i databasen.
// Lerret, hierarki og kodebok kaller aldri databasen direkte utenom lesing.

import { hentDb, type Setning } from '../data/db-client'
import { registrerAktivitet } from '../lagring/aktivitet'

export interface Kommando {
  /** Vises i endringsloggen og i angre/gjør om-knappene. */
  readonly etikett: string
  readonly prosjektId: string
  /** SQL som utfører endringen. */
  gjor(): Setning[]
  /** SQL som reverserer nøyaktig det `gjor()` gjorde. */
  angre(): Setning[]
}

type Lytter = () => void
export type LagringsLytter = (status: 'lagrer' | 'lagret' | 'feil') => void

class KommandoBehandler {
  private historikk: Kommando[] = []
  /** Id-en i endringsloggen for hver kommando i `historikk` (samme rekkefølge). */
  private loggIder: string[] = []
  private posisjon = 0 // antall utførte kommandoer i `historikk` som er aktive
  private lyttere = new Set<Lytter>()
  private lagringsLyttere = new Set<LagringsLytter>()
  private pagaende = 0

  kanAngre(): boolean {
    return this.posisjon > 0
  }

  kanGjoreOm(): boolean {
    return this.posisjon < this.historikk.length
  }

  abonner(lytter: Lytter): () => void {
    this.lyttere.add(lytter)
    return () => this.lyttere.delete(lytter)
  }

  /** Varsler når en endring som havner i «Siste endringer» lagres («lagrer»), er lagret («lagret») eller feiler («feil»). */
  abonnerPaaLagring(lytter: LagringsLytter): () => void {
    this.lagringsLyttere.add(lytter)
    return () => this.lagringsLyttere.delete(lytter)
  }

  private async lagrer(jobb: () => Promise<void>): Promise<void> {
    this.pagaende++
    this.lagringsLyttere.forEach((l) => l('lagrer'))
    let feilet = false
    try {
      await jobb()
    } catch (feil) {
      feilet = true
      throw feil
    } finally {
      this.pagaende--
      if (feilet) this.lagringsLyttere.forEach((l) => l('feil'))
      else if (this.pagaende === 0) this.lagringsLyttere.forEach((l) => l('lagret'))
    }
  }

  private varsle(): void {
    for (const lytter of this.lyttere) lytter()
  }

  utfor(kommando: Kommando): Promise<void> {
    return this.lagrer(() => this.utforUtenStatus(kommando))
  }

  private async utforUtenStatus(kommando: Kommando): Promise<void> {
    const db = hentDb()
    const setninger = kommando.gjor()
    await db.batch(setninger)
    const loggId = await this.loggfor(kommando, setninger, kommando.angre())

    this.historikk.splice(this.posisjon)
    this.loggIder.splice(this.posisjon)
    this.historikk.push(kommando)
    this.loggIder.push(loggId)
    this.posisjon = this.historikk.length
    // Arbeidet telles opp mot påminnelsen om sikkerhetskopi (se useEksportPaaminnelse).
    registrerAktivitet(kommando.prosjektId, setninger)
    this.varsle()
  }

  /**
   * Utfører en kommando midlertidig, uten å havne i angre-historikken eller endringsloggen: til visning mens man f.eks. drar i et fargehjul.
   * Valget lagres etterpå med `utfor` (med en kommando som angrer til tilstanden før forhåndsvisningen).
   */
  async forhandsvis(kommando: Kommando): Promise<void> {
    await hentDb().batch(kommando.gjor())
  }

  angreSiste(): Promise<void> {
    if (!this.kanAngre()) return Promise.resolve()
    return this.lagrer(() => this.angreSisteUtenStatus())
  }

  private async angreSisteUtenStatus(): Promise<void> {
    const kommando = this.historikk[this.posisjon - 1]
    const db = hentDb()
    await db.batch(kommando.angre())
    await db.exec('UPDATE endringslogg SET angret = 1 WHERE id = ?', [this.loggIder[this.posisjon - 1]])
    this.posisjon -= 1
    this.varsle()
  }

  gjorOmSiste(): Promise<void> {
    if (!this.kanGjoreOm()) return Promise.resolve()
    return this.lagrer(() => this.gjorOmSisteUtenStatus())
  }

  private async gjorOmSisteUtenStatus(): Promise<void> {
    const kommando = this.historikk[this.posisjon]
    const db = hentDb()
    await db.batch(kommando.gjor())
    await db.exec('UPDATE endringslogg SET angret = 0 WHERE id = ?', [this.loggIder[this.posisjon]])
    this.posisjon += 1
    this.varsle()
  }

  /** Glemmer angre/gjør om-historikken i minnet (etter at prosjektet er satt tilbake via endringsloggen). */
  nullstill(): void {
    this.historikk = []
    this.loggIder = []
    this.posisjon = 0
    this.varsle()
  }

  /** Fjerner kommandoene som hører til et prosjekt fra angre/gjør om-historikken (f.eks. eksempeldata som er slettet). */
  glemProsjekt(prosjektId: string): void {
    const behold = this.historikk.map((k, i) => ({ k, id: this.loggIder[i], aktiv: i < this.posisjon })).filter((e) => e.k.prosjektId !== prosjektId)
    this.historikk = behold.map((e) => e.k)
    this.loggIder = behold.map((e) => e.id)
    this.posisjon = behold.filter((e) => e.aktiv).length
    this.varsle()
  }

  private async loggfor(kommando: Kommando, gjor: Setning[], angre: Setning[]): Promise<string> {
    const db = hentDb()
    const id = crypto.randomUUID()
    await db.exec(
      `INSERT INTO endringslogg (id, tidspunkt, prosjekt_id, etikett, gjor_sql, angre_sql)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id,
        new Date().toISOString(),
        kommando.prosjektId,
        kommando.etikett,
        JSON.stringify(gjor),
        JSON.stringify(angre),
      ],
    )
    return id
  }
}

let delt: KommandoBehandler | null = null

/** Én delt kommandobehandler for hele appen. */
export function hentKommandoBehandler(): KommandoBehandler {
  if (!delt) delt = new KommandoBehandler()
  return delt
}

export function naTidsstempel(): string {
  return new Date().toISOString()
}
