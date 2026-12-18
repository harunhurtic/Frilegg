import { useCallback, useEffect, useRef, useState } from 'react'
import { EndringerDialog, APNE_ENDRINGER } from './components/EndringerDialog'
import { TopBar, type Lagringsstatus } from './components/TopBar'
import { Hovedfaner, Hovedfanepaneler } from './components/Tabs'
import { naviger, useRute } from './core/router'
import { abonnerPaaEndringerUtenfra, hentDb } from './data/db-client'
import { LAGRING_FULL_HENDELSE, type LagringFullDetalj } from './import/medielagring'
import { APNE_LAGRING_HENDELSE, VELG_MAPPE_HENDELSE } from './lagring/full-lagring'
import { mediemappenavn } from './lagring/medie-mappe'
import { hentProsjekt } from './data/prosjekt-repo'
import { sikreAnalyser } from './data/analyse-repo'
import { settAktivAnalyseId } from './core/analyse-kontekst'
import { ANALYSE_LAGRINGSNOKKEL } from './faner/Analysefaner'
import { giProsjektNyttNavn } from './core/prosjekt-kommandoer'
import { Prosjektoversikt } from './prosjekter/Prosjektoversikt'
import { TranskriberingOgKoding } from './faner/TranskriberingOgKoding'
import { Tematisering } from './faner/Tematisering'
import { FunnFane } from './faner/FunnFane'
import { RapportFane } from './faner/RapportFane'
import { Onboarding, harSettIntroduksjonen, avsluttOnboarding } from './components/Onboarding'
import { erMobil } from './components/MobilInfoDialog'
import { ryddOppDemo } from './onboarding/demo-prosjekt'
import { TranskriberingVarsel } from './components/TranskriberingVarsel'
import { onskSesjon } from './transkribering/apne-sesjon'
import { hentOnboardingTilstand, useOnboardingTilstand } from './onboarding/styring'
import { InnstillingerDialog, type InnstillingerFane } from './transkribering/InnstillingerDialog'
import { hentKommandoBehandler } from './core/commands'
import type { Prosjekt } from './domain/types'
import { useMappelagring } from './lagring/useMappelagring'
import { useEksportPaaminnelse } from './lagring/useEksportPaaminnelse'
import { MappeTillatelseDialog } from './components/MappeTillatelseDialog'
import { AnnetProsjektMappeDialog, ErDuSikkerMappeDialog } from './components/MappeAdvarselDialoger'
import { Lagringsfeil } from './components/Lagringsfeil'
import { t } from './i18n'
import { erLavPlass, formaterBytes, hentPlass } from './data/lagringsplass'
import { visVarsel } from './components/varsler'
import './App.css'

const LAGRINGSNOKKEL = 'frilegg:sist-apne-prosjekt'
function App() {
  const [rute] = useRute()
  // Under gjennomgangen holdes fanenavnet fast, så det ikke skifter når eksempeldataene bygges opp og ned.
  const onboardingTilstand = useOnboardingTilstand()
  const [lagringsstatus, setLagringsstatus] = useState<Lagringsstatus>('lagrer')
  const [dbKlar, setDbKlar] = useState(false)
  // Er informasjonskapsler og nettstedsdata slått av, kan ikke Frilegg lagre noe.
  const [dbFeil, setDbFeil] = useState<string | null>(() => (navigator.cookieEnabled === false ? t.lagring.feilInformasjonskapsler : null))
  const [aktivtProsjekt, setAktivtProsjekt] = useState<Prosjekt | null | undefined>(undefined)
  const [oversiktApen, setOversiktApen] = useState(false)
  const [endringerApen, setEndringerApen] = useState(false)
  const [onboardingApen, setOnboardingApen] = useState(false)
  const [innstillingerFane, setInnstillingerFane] = useState<InnstillingerFane | null>(null)
  // Telles opp når alt som vises må hentes på nytt (etter at prosjektet er satt tilbake via «Siste endringer»).
  const [lastVersjon, setLastVersjon] = useState(0)
  const [, setSesjonVersjon] = useState(0)
  const sesjonerEndret = useCallback(() => setSesjonVersjon((v) => v + 1), [])
  const aktivtId = aktivtProsjekt?.id
  // Prosjektet som brukeren har sagt «bare i nettleseren» til for denne økten (da spørres det ikke igjen før appen åpnes på nytt).
  const [tillatelseAvvist, setTillatelseAvvist] = useState<string | null>(null)
  const mappelagring = useMappelagring(aktivtProsjekt ? { id: aktivtProsjekt.id, navn: aktivtProsjekt.navn } : null)
  // «Velg mappe» fra opplastingsvinduet (når nettleseren er full) åpner mappevelgeren for det åpne prosjektet.
  const mappelagringRef = useRef(mappelagring)
  mappelagringRef.current = mappelagring
  useEffect(() => {
    const velg = () => void mappelagringRef.current.velg()
    window.addEventListener(VELG_MAPPE_HENDELSE, velg)
    return () => window.removeEventListener(VELG_MAPPE_HENDELSE, velg)
  }, [])
  useEksportPaaminnelse(aktivtProsjekt ? { id: aktivtProsjekt.id, navn: aktivtProsjekt.navn } : null, mappelagring.tilstand === 'lagret' || mappelagring.tilstand === 'lagrer', dbKlar && !onboardingTilstand.demo)
  const [analyseKlarFor, setAnalyseKlarFor] = useState<string | null>(null)

  useEffect(() => {
    hentDb()
      .klar()
      .then(() => {
        setLagringsstatus('lagret')
        setDbKlar(true)
      })
      .catch((feil: unknown) => {
        console.error('Kunne ikke initialisere lokal database', feil)
        setLagringsstatus('feil')
        setDbFeil(feil instanceof Error ? feil.message : String(feil))
      })
  }, [])

  // Statusen i toppfeltet følger endringene som havner i «Siste endringer»: «Lagrer …» mens de skrives, «Lagret» når de er skrevet.
  useEffect(() => {
    if (!dbKlar) return
    let sistVarslet = 0
    return hentKommandoBehandler().abonnerPaaLagring((status) => {
      setLagringsstatus(status)
      // Lagringen feilet (oftest fordi nettleseren er full): si fra tydelig, men ikke oftere enn hvert halve minutt.
      if (status === 'feil' && Date.now() - sistVarslet > 30_000) {
        sistVarslet = Date.now()
        visVarsel({
          tittel: t.lagringFane.lagringFeilTittel,
          tekst: t.lagringFane.lagringFeilTekst,
          feil: true,
          handling: { tekst: t.lagringFane.varselSe, utfor: () => setInnstillingerFane('lagring') },
        })
      }
    })
  }, [dbKlar])

  // En mediefil fikk ikke plass i nettleseren og ble lagt rett i prosjektmappen: si fra, så man vet at opptaket spilles av derfra.
  useEffect(() => {
    let sistVarslet = 0
    const full = (ev: Event) => {
      const d = (ev as CustomEvent<LagringFullDetalj>).detail
      if (!d.iMappe || !d.mappe || Date.now() - sistVarslet < 20_000) return
      sistVarslet = Date.now()
      visVarsel({
        tittel: t.lagringFane.fullTittel,
        tekst: t.lagringFane.fullMappeVarsel(d.fil, d.mappe),
        handling: { tekst: t.lagringFane.varselSe, utfor: () => setInnstillingerFane('lagring') },
      })
    }
    const apneLagring = () => setInnstillingerFane('lagring')
    window.addEventListener(LAGRING_FULL_HENDELSE, full)
    window.addEventListener(APNE_LAGRING_HENDELSE, apneLagring)
    return () => {
      window.removeEventListener(LAGRING_FULL_HENDELSE, full)
      window.removeEventListener(APNE_LAGRING_HENDELSE, apneLagring)
    }
  }, [])

  // Sier fra (et varsel) når det er lite plass igjen i nettleseren, ved oppstart og etter at filer er lagt til eller fjernet.
  useEffect(() => {
    if (!dbKlar) return
    let sistVarslet = 0
    const sjekk = async () => {
      const p = await hentPlass()
      if (!p || !erLavPlass(p) || Date.now() - sistVarslet < 10 * 60 * 1000) return
      sistVarslet = Date.now()
      visVarsel({
        tittel: t.lagringFane.varselTittel,
        tekst: mediemappenavn() ? t.lagringFane.varselTekstMappe(formaterBytes(Math.max(0, p.kvote - p.brukt)), mediemappenavn()!) : t.lagringFane.varselTekst(formaterBytes(Math.max(0, p.kvote - p.brukt))),
        feil: true,
        handling: { tekst: t.lagringFane.varselSe, utfor: () => setInnstillingerFane('lagring') },
      })
    }
    void sjekk()
    window.addEventListener('frilegg:lagring-endret', sjekk)
    return () => window.removeEventListener('frilegg:lagring-endret', sjekk)
  }, [dbKlar])

  useEffect(() => {
    navigator.storage?.persist?.().catch(() => undefined)
  }, [])

  // Appen starter på prosjektlisten. Alt er autolagret, så man åpner prosjektet igjen derfra.
  useEffect(() => {
    if (!dbKlar) return
    // Et eksempelprosjekt fra en gjennomgang som ble avbrutt (lukket fane) fjernes.
    void ryddOppDemo()
    setAktivtProsjekt(null)
  }, [dbKlar])

  // Endrer en annen fane dataene, hentes det som vises på nytt her. Datalisten og editoren gjør det av seg selv; de andre fanene
  // (lerret, funn, rapport) lastes på nytt så snart man kommer tilbake til fanen, så arbeid midt i en handling ikke avbrytes.
  const gjeldendeFane = useRef(rute.fane)
  gjeldendeFane.current = rute.fane
  const gjeldendeProsjekt = useRef(aktivtProsjekt)
  gjeldendeProsjekt.current = aktivtProsjekt
  useEffect(() => {
    let utdatert = false
    const bruk = () => {
      if (!utdatert || document.visibilityState !== 'visible') return
      utdatert = false
      sesjonerEndret()
      if (gjeldendeFane.current !== 'data-og-koding') setLastVersjon((v) => v + 1)
    }
    const fraAnnenFane = abonnerPaaEndringerUtenfra(() => {
      utdatert = true
      // Prosjektet selv (navn, farge, ikon …) følger med med en gang; slettes eller arkiveres det i en annen fane, går vi til prosjektlisten.
      const na = gjeldendeProsjekt.current
      if (na) {
        void hentProsjekt(na.id).then((oppdatert) => {
          if (!oppdatert || oppdatert.slettet) setOversiktApen(true)
          else if (JSON.stringify(oppdatert) !== JSON.stringify(gjeldendeProsjekt.current)) setAktivtProsjekt(oppdatert)
        })
      }
      // Synlig, men ikke i fokus (for eksempel to vinduer ved siden av hverandre): oppdater med en gang.
      if (!document.hasFocus()) bruk()
    })
    document.addEventListener('visibilitychange', bruk)
    window.addEventListener('focus', bruk)
    return () => {
      fraAnnenFane()
      document.removeEventListener('visibilitychange', bruk)
      window.removeEventListener('focus', bruk)
    }
  }, [sesjonerEndret])

  // Sørger for at prosjektet har en analyse, og åpner den sist brukte, før noe vises.
  useEffect(() => {
    if (!dbKlar || !aktivtId) return
    let avbrutt = false
    sikreAnalyser(aktivtId).then((analyser) => {
      const sist = localStorage.getItem(ANALYSE_LAGRINGSNOKKEL + aktivtId)
      settAktivAnalyseId((analyser.find((a) => a.id === sist) ?? analyser[0]).id)
      if (!avbrutt) setAnalyseKlarFor(aktivtId)
    })
    return () => {
      avbrutt = true
    }
  }, [dbKlar, aktivtId])

  // «Siste endringer» kan også åpnes fra verktøylinjen på lerretet.
  useEffect(() => {
    const apne = () => setEndringerApen(true)
    window.addEventListener(APNE_ENDRINGER, apne)
    return () => window.removeEventListener(APNE_ENDRINGER, apne)
  }, [])

  function apneProsjekt(prosjekt: Prosjekt, nyttProsjekt = false) {
    localStorage.setItem(LAGRINGSNOKKEL, prosjekt.id)
    setAktivtProsjekt(prosjekt)
    setOversiktApen(false)
    // Prosjektlisten har ikke noen fane i adressen; et åpnet prosjekt starter på første fane, og det skal stå i adressen.
    if (!window.location.hash) naviger('data-og-koding')
    // Gjennomgangen tilbys første gang man oppretter et prosjekt (ikke når man åpner eller importerer), og bare én gang i denne nettleseren.
    // Den guidede gjennomgangen styrer det ekte grensesnittet (dialoger, menyer, lerret) og er laget for PC; på en telefon vises den ikke.
    if (nyttProsjekt && !harSettIntroduksjonen() && !erMobil()) setOnboardingApen(true)
    // Introduksjonen vises bare første gang man oppretter et prosjekt noensinne (ikke når man åpner eller importerer).
  }

  // Prosjektlisten har ingen egen adresse: etter at man har gått tilbake dit fra et prosjekt, skal ikke fanen (f.eks. #/data-og-koding) stå igjen i adressefeltet.
  const visesOversikt = aktivtProsjekt === null || oversiktApen
  useEffect(() => {
    if (visesOversikt && window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search)
  }, [visesOversikt])

  if (dbFeil !== null) return <Lagringsfeil melding={dbFeil} arsak={navigator.cookieEnabled === false ? t.lagring.feilInformasjonskapsler : undefined} />

  if (aktivtProsjekt === undefined) {
    // Databasen/gjenoppretting er ikke klar ennå.
    return <div className="app" aria-busy="true" />
  }

  if (aktivtProsjekt === null || oversiktApen) {
    return (
      <div className="app">
        <Prosjektoversikt aktivtProsjektId={aktivtProsjekt?.id ?? null} onProsjektApnet={apneProsjekt} onApneInfo={() => setInnstillingerFane('om')} />
        {innstillingerFane && <InnstillingerDialog startFane={innstillingerFane} prosjekt={aktivtProsjekt} onLukk={() => setInnstillingerFane(null)} />}
        <TranskriberingVarsel onApne={apneFraVarsel} />
      </div>
    )
  }

  // «Åpne» i varselet om ferdig transkribering: gå til prosjektet og åpne intervjuet.
  function apneFraVarsel(prosjektId: string, sesjonId: string) {
    onskSesjon(prosjektId, sesjonId)
    naviger('data-og-koding')
    if (aktivtProsjekt && aktivtProsjekt.id === prosjektId) setOversiktApen(false)
    else void hentProsjekt(prosjektId).then((p) => p && apneProsjekt(p))
  }

  const onboarding = onboardingApen ? (
    <Onboarding key="onboarding" aktivtProsjekt={aktivtProsjekt} byttProsjekt={setAktivtProsjekt} onLukk={() => setOnboardingApen(false)} />
  ) : null

  if (analyseKlarFor !== aktivtProsjekt.id) {
    return (
      <>
        <div className="app" aria-busy="true" />
        {onboarding}
      </>
    )
  }

  const arbeidsflate = `app__innhold${rute.fane === 'analyse' ? ' app__innhold--lerret' : ''}`

  return (
    <>
    <TranskriberingVarsel onApne={apneFraVarsel} />
    {mappelagring.tilstand === 'annet-prosjekt' && aktivtId && tillatelseAvvist !== aktivtId && !onboardingTilstand.demo && (
      <AnnetProsjektMappeDialog
        annetNavn={mappelagring.annetProsjekt ?? ''}
        onVelgAnnen={() => void mappelagring.velg()}
        onKunNettleser={() => {
          setTillatelseAvvist(aktivtId)
          visVarsel({ tittel: t.mappelagring.ikkeLagretTittel, tekst: t.mappelagring.ikkeLagretTekst })
        }}
      />
    )}
    {mappelagring.ventendeMappe && aktivtProsjekt && (
      <ErDuSikkerMappeDialog
        annetNavn={mappelagring.ventendeMappe.navn}
        detteNavn={aktivtProsjekt.navn}
        onJa={() => void mappelagring.bekreftVentendeMappe()}
        onVelgAnnen={() => {
          mappelagring.avbrytVentendeMappe()
          void mappelagring.velg()
        }}
        onAvbryt={() => mappelagring.avbrytVentendeMappe()}
      />
    )}
    {(mappelagring.tilstand === 'trenger-tillatelse' || mappelagring.tilstand === 'mappe-mangler') && aktivtId && tillatelseAvvist !== aktivtId && !onboardingTilstand.demo && (
      <MappeTillatelseDialog
        mappe={mappelagring.mappe ?? ''}
        mangler={mappelagring.tilstand === 'mappe-mangler'}
        onGiTillatelse={() => {
          setTillatelseAvvist(aktivtId)
          void (mappelagring.tilstand === 'mappe-mangler' ? mappelagring.velg() : mappelagring.giTillatelse())
        }}
        onBareNettleser={() => {
          setTillatelseAvvist(aktivtId)
          visVarsel({ tittel: t.mappelagring.ikkeLagretTittel, tekst: t.mappelagring.ikkeLagretTekst })
        }}
      />
    )}
    <Hovedfaner aktivFane={rute.fane}>
      <TopBar
        prosjektnavn={aktivtProsjekt.navn}
        lagringsstatus={lagringsstatus}
        mappelagring={mappelagring}
        onGiNyttNavn={(navn) => {
          void hentKommandoBehandler()
            .utfor(giProsjektNyttNavn(aktivtProsjekt.id, aktivtProsjekt.navn, navn))
            .then(() => hentProsjekt(aktivtProsjekt.id))
            .then((oppdatert) => oppdatert && setAktivtProsjekt(oppdatert))
        }}
        onTilbakeTilProsjekter={() => {
          // Går man til prosjektlisten midt i en gjennomgang, avsluttes den (og eksempelprosjektet slettes).
          if (hentOnboardingTilstand().demo) {
            setOnboardingApen(false)
            void avsluttOnboarding(setAktivtProsjekt)
          }
          else if (onboardingApen) setOnboardingApen(false)
          setOversiktApen(true)
        }}
        onApneInnstillinger={() => setInnstillingerFane('om')}
        onApneEndringer={() => setEndringerApen(true)}
      />
      <Hovedfanepaneler
        key={lastVersjon}
        aktivFane={rute.fane}
        className={arbeidsflate}
        innhold={{
          'data-og-koding': <TranskriberingOgKoding prosjektId={aktivtProsjekt.id} onSesjonerEndret={sesjonerEndret} />,
          analyse: <Tematisering prosjektId={aktivtProsjekt.id} />,
          funn: <FunnFane prosjektId={aktivtProsjekt.id} />,
          rapport: <RapportFane prosjektId={aktivtProsjekt.id} prosjektNavn={aktivtProsjekt.navn} />,
        }}
      />
    </Hovedfaner>
      {endringerApen && (
        <EndringerDialog
          prosjektId={aktivtProsjekt.id}
          onLukk={() => setEndringerApen(false)}
          onLastetInn={() => {
            // Alt som vises hentes på nytt (også prosjektnavn og analyseversjoner).
            const id = aktivtProsjekt.id
            void hentProsjekt(id).then((oppdatert) => oppdatert && setAktivtProsjekt(oppdatert))
            void sikreAnalyser(id).then((analyser) => {
              const sist = localStorage.getItem(ANALYSE_LAGRINGSNOKKEL + id)
              settAktivAnalyseId((analyser.find((a) => a.id === sist) ?? analyser[0]).id)
              setLastVersjon((v) => v + 1)
            })
          }}
        />
      )}
      {onboarding}
      {innstillingerFane && (
        <InnstillingerDialog
          prosjekt={aktivtProsjekt}
          onVisIntro={() => {
            setInnstillingerFane(null)
            setOnboardingApen(true)
          }}
          startFane={innstillingerFane}
          onLukk={() => setInnstillingerFane(null)}
        />
      )}
    </>
  )
}

export default App
