// Tilstanden til gjennomgangen ligger utenfor komponenten, slik at den overlever at appen
// tegnes på nytt mens prosjektet byttes (til eksempelprosjektet og tilbake).
import { useSyncExternalStore } from 'react'
import type { Prosjekt } from '../domain/types'
import type { DemoProsjekt } from './demo-prosjekt'

export type Modus = 'rask' | 'detaljert'

export interface OnboardingTilstand {
  modus: Modus | null
  i: number
  /** Id-en til steget som vises nå (styrer hva som åpnes i appen bak kortet). */
  stegId: string | null
  /** Eksempeldataene steget vil ha åpnet i editoren (null = vis dataoversikten). */
  apneSesjonId: string | null
  /** Økes når eksempeldataene er endret, så visningene laster på nytt. */
  dataVersjon: number
  /** Eksempelprosjektet mens den detaljerte gjennomgangen pågår. */
  demo: DemoProsjekt | null
  /** Prosjektet brukeren kom fra, som åpnes igjen når gjennomgangen er slutt. */
  original: Prosjekt | null
}

const TOM: OnboardingTilstand = { modus: null, i: 0, stegId: null, apneSesjonId: null, dataVersjon: 0, demo: null, original: null }
let tilstand: OnboardingTilstand = TOM
const lyttere = new Set<() => void>()

export function hentOnboardingTilstand(): OnboardingTilstand {
  return tilstand
}

export function settOnboardingTilstand(del: Partial<OnboardingTilstand>): void {
  tilstand = { ...tilstand, ...del }
  for (const l of lyttere) l()
}

export function nullstillOnboardingTilstand(): void {
  tilstand = TOM
  for (const l of lyttere) l()
}

export function useOnboardingTilstand(): OnboardingTilstand {
  return useSyncExternalStore(
    (l) => {
      lyttere.add(l)
      return () => lyttere.delete(l)
    },
    hentOnboardingTilstand,
    hentOnboardingTilstand,
  )
}
