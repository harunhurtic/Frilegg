// Hva «Foreslå temaer» og «Foreslå funn» holder på med, lagret utenfor fanene: jobben går videre i bakgrunnen når man bytter fane, og knappen viser
// fortsatt fremdriften når man kommer tilbake.
import { useSyncExternalStore } from 'react'
import type { Fremdrift } from './embedding-klient'

export type Forslagsslag = 'temaer' | 'funn'

interface Tilstand {
  temaer: Fremdrift | null
  funn: Fremdrift | null
  /** Versjonen «Foreslå temaer» nettopp har laget; Analyse åpner den (også om man var i en annen fane da den ble ferdig). */
  ferdigAnalyse: { prosjektId: string; analyseId: string } | null
}

let tilstand: Tilstand = { temaer: null, funn: null, ferdigAnalyse: null }
const lyttere = new Set<() => void>()

function sett(ny: Partial<Tilstand>): void {
  tilstand = { ...tilstand, ...ny }
  lyttere.forEach((l) => l())
}

function abonner(lytter: () => void): () => void {
  lyttere.add(lytter)
  return () => lyttere.delete(lytter)
}

export function settFremdrift(slag: Forslagsslag, f: Fremdrift | null): void {
  sett({ [slag]: f })
}

export function useFremdrift(slag: Forslagsslag): Fremdrift | null {
  return useSyncExternalStore(abonner, () => tilstand[slag])
}

export function settFerdigAnalyse(verdi: { prosjektId: string; analyseId: string } | null): void {
  sett({ ferdigAnalyse: verdi })
}

export function useFerdigAnalyse(): { prosjektId: string; analyseId: string } | null {
  return useSyncExternalStore(abonner, () => tilstand.ferdigAnalyse)
}

/** Nåværende fremdrift (uten å abonnere), for tester og for kode utenfor React. */
export function hentFremdrift(slag: Forslagsslag): Fremdrift | null {
  return tilstand[slag]
}

// Hvert forslag kan avbrytes mens det jobber (knappen ved siden av fremdriften).
const kontrollere: Partial<Record<Forslagsslag, AbortController>> = {}

/** Starter et nytt forslag og gir signalet som avbryter det. */
export function startKjoring(slag: Forslagsslag): AbortSignal {
  kontrollere[slag]?.abort()
  const k = new AbortController()
  kontrollere[slag] = k
  return k.signal
}

export function avbrytForslag(slag: Forslagsslag): void {
  kontrollere[slag]?.abort()
}
