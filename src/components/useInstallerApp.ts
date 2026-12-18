// Frilegg er en PWA og kan installeres som en egen app (eget vindu, virker uten nett, og nettleseren sletter ikke dataene like lett).
// Chrome, Edge og Opera sender «beforeinstallprompt» som lar oss installere direkte fra knappen; i Safari og Firefox finnes ikke det, og knappen
// viser i stedet en kort veiledning (InstallerDialog) for nettleseren og enheten man bruker.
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

export type Plattform = 'ios' | 'android' | 'mac' | 'annet'

/** Gjetter enheten (iPadOS oppgir seg som Mac, men har berøringsskjerm). */
export function oppdagPlattform(userAgent: string = navigator.userAgent, berøringspunkter: number = navigator.maxTouchPoints): Plattform {
  if (/iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && berøringspunkter > 1)) return 'ios'
  if (/android/i.test(userAgent)) return 'android'
  if (/macintosh|mac os x/i.test(userAgent)) return 'mac'
  return 'annet'
}

function kjorerSomApp(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** Nettleseren kan installere nettapper på den enheten (direkte, eller via menyen). Firefox på PC kan det ikke. */
export function stotterInstallering(nettleser: Nettleser = oppdagNettleser(), plattform: Plattform = oppdagPlattform()): boolean {
  return !(nettleser === 'firefox' && plattform !== 'android' && plattform !== 'ios')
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
    plattform: oppdagPlattform(),
    /** Knappen vises bare der nettleseren kan installere nettapper (ikke i Firefox på PC). */
    stotterInstallering: stotterInstallering(),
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
