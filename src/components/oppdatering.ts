// Frilegg er en PWA: nettleseren henter en ny versjon i bakgrunnen, men den tar ikke over før siden lastes på nytt (ellers kunne den byttes midt i arbeidet).
// Her registreres tjenestearbeideren, og når det finnes en ny versjon vises et varsel med «Oppdater nå». Uten dette ble en ny versjon liggende og vente
// til alle faner og vinduer var lukket, så man så den gamle versjonen lenge etter at en ny var publisert.
import { registerSW } from 'virtual:pwa-register'
import { t } from '../i18n'
import { visVarsel } from './varsler'

const TIMER_MS = 60 * 60 * 1000

export function startOppdatering(): void {
  const oppdaterSide = registerSW({
    immediate: true,
    onNeedRefresh() {
      visVarsel({
        tittel: t.oppdatering.tittel,
        tekst: t.oppdatering.tekst,
        varighetMs: 10 * 60 * 1000,
        handlinger: [
          { tekst: t.oppdatering.oppdater, utfor: () => void oppdaterSide(true) },
          { tekst: t.oppdatering.senere, utfor: () => undefined },
        ],
      })
    },
    onRegisteredSW(_adresse, registrering) {
      // Sjekker jevnlig etter en ny versjon, også når siden står åpen i dagevis.
      if (registrering) window.setInterval(() => void registrering.update().catch(() => undefined), TIMER_MS)
    },
  })
}
