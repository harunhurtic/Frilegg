// Frilegg er en PWA og kan installeres som en egen app (eget vindu, virker uten nett, og nettleseren sletter ikke dataene like lett).
// Chrome og Edge sender «beforeinstallprompt» som lar oss vise en egen installeringsknapp; i Safari må man bruke menyen.
import { useEffect, useState } from 'react'

interface InstallerHendelse extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let utsattHendelse: InstallerHendelse | null = null
const lyttere = new Set<() => void>()

// Hendelsen kommer tidlig, så den fanges opp med en gang modulen lastes.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault()
    utsattHendelse = ev as InstallerHendelse
    lyttere.forEach((l) => l())
  })
  window.addEventListener('appinstalled', () => {
    utsattHendelse = null
    lyttere.forEach((l) => l())
  })
}

export type Nettleser = 'chrome' | 'firefox' | 'safari'

/** Gjetter nettleseren fra user agent; Chrome, Edge og Brave regnes som samme gruppe. */
export function oppdagNettleser(userAgent: string = navigator.userAgent): Nettleser {
  if (/firefox|fxios/i.test(userAgent)) return 'firefox'
  if (/safari/i.test(userAgent) && !/chrome|chromium|crios|edg|opr|brave/i.test(userAgent)) return 'safari'
  return 'chrome'
}

function kjorerSomApp(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function useInstallerApp() {
  const [, oppdater] = useState(0)
  useEffect(() => {
    const l = () => oppdater((n) => n + 1)
    lyttere.add(l)
    return () => {
      lyttere.delete(l)
    }
  }, [])
  return {
    erInstallert: kjorerSomApp(),
    /** Nettleseren har tilbudt å installere Frilegg, så en egen knapp virker. */
    kanInstallere: utsattHendelse !== null,
    nettleser: oppdagNettleser(),
    async installer(): Promise<boolean> {
      const hendelse = utsattHendelse
      if (!hendelse) return false
      await hendelse.prompt()
      const valg = await hendelse.userChoice
      utsattHendelse = null
      lyttere.forEach((l) => l())
      return valg.outcome === 'accepted'
    },
  }
}
