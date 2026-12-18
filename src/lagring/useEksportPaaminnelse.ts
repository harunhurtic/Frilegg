// Et rolig varsel som foreslår å eksportere prosjektet (zip) etter mye arbeid, når prosjektet bare ligger i nettleseren (ikke også i en
// mappe på maskinen). Hva som regnes som «mye» avhenger av hva slags arbeid det er (se aktivitet.ts): å legge til og transkribere data
// og å kode veier tyngre enn små rettelser. For at det ikke skal bli irriterende:
//   - varselet kommer først når det har vært en pause i arbeidet (ikke midt i en handling), og bare mens fanen er synlig
//   - ingen fast grense for hvor ofte: varselet kommer hver gang det er gjort mye nytt arbeid (poengene nullstilles når varselet vises
//     og når man eksporterer, så det trengs nytt arbeid før det kommer igjen)
//   - «Ikke minn meg på dette igjen» slår det av for godt
import { useEffect } from 'react'
import { t } from '../i18n'
import { visVarsel } from '../components/varsler'
import { eksporterOgLastNed } from '../arkiv/eksporter-og-last-ned'
import { AKTIVITET_HENDELSE, dominerendeSlag, hentAktivitet, nullstillAktivitet } from './aktivitet'

const AV_NOKKEL = 'frilegg:eksport-paaminnelse-av'

/** Grenser; testene kan slå på små grenser med `localStorage['frilegg:test-paaminnelse'] = '1'`. */
function grenser() {
  if (localStorage.getItem('frilegg:test-paaminnelse') === '1') return { terskel: 3, stilleMs: 500 }
  return { terskel: 50, stilleMs: 45_000 }
}

export function useEksportPaaminnelse(prosjekt: { id: string; navn: string } | null, lagresIMappe: boolean, aktiv: boolean): void {
  const id = prosjekt?.id ?? null
  const navn = prosjekt?.navn ?? ''
  useEffect(() => {
    if (!id || lagresIMappe || !aktiv) return
    const g = grenser()
    let tidtaker: number | undefined
    let sisteEndring = 0

    const sjekk = () => {
      if (localStorage.getItem(AV_NOKKEL) === '1' || document.visibilityState !== 'visible') return
      const a = hentAktivitet(id)
      if (a.poeng < g.terskel || Date.now() - sisteEndring < g.stilleMs) return
      // Telleren nullstilles med en gang (også for andre faner): å lukke varselet betyr «ikke nå», og da trengs nytt arbeid.
      nullstillAktivitet(id)
      visVarsel({
        tittel: t.mappelagring.eksportTittel,
        tekst: t.mappelagring.eksportTekst(dominerendeSlag(a), navn),
        varighetMs: 60_000,
        handlinger: [
          { tekst: t.mappelagring.eksportNaa, utfor: () => void eksporterOgLastNed(id, navn) },
          { tekst: t.mappelagring.eksportIkke, utfor: () => undefined },
          { tekst: t.mappelagring.eksportAldri, utfor: () => localStorage.setItem(AV_NOKKEL, '1') },
        ],
      })
    }
    // Hver endring flytter sjekken til etter neste pause i arbeidet.
    const endret = (ev: Event) => {
      if ((ev as CustomEvent<string>).detail !== id) return
      sisteEndring = Date.now()
      window.clearTimeout(tidtaker)
      tidtaker = window.setTimeout(sjekk, g.stilleMs + 200)
    }
    window.addEventListener(AKTIVITET_HENDELSE, endret)
    document.addEventListener('visibilitychange', sjekk)
    // Arbeid fra tidligere økter regnes med: sjekk også en stund etter at prosjektet er åpnet.
    tidtaker = window.setTimeout(sjekk, localStorage.getItem('frilegg:test-paaminnelse') === '1' ? 0 : 2 * 60_000)
    return () => {
      window.clearTimeout(tidtaker)
      window.removeEventListener(AKTIVITET_HENDELSE, endret)
      document.removeEventListener('visibilitychange', sjekk)
    }
  }, [id, navn, lagresIMappe, aktiv])
}
