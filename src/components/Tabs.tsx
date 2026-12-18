// Hovednavigasjon (Intervjuer, Tematisering, Funn, Rapport) som Designsystemets
// Tabs. Aktiv fane følger adressen (hash-ruting); Ctrl/Cmd+1..4 bytter fane
// fra hvor som helst i appen. Innholdet vises av `main`, som har
// role=tabpanel og navn etter fanen.
import { useEffect, type ReactNode } from 'react'
import { Tabs as DsTabs } from '@digdir/designsystemet-react'
import { PersonGroupIcon, MagnifyingGlassCheckmarkIcon, LightBulbIcon, FileTextIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { FANER, type FaneId, naviger } from '../core/router'

const FANE_ETIKETT: Record<FaneId, string> = {
  'data-og-koding': t.faner.transkriberingOgKoding,
  analyse: t.faner.tematisering,
  funn: t.faner.funn,
  rapport: t.faner.rapport,
}

const FANE_IKON: Record<FaneId, ReactNode> = {
  'data-og-koding': <PersonGroupIcon aria-hidden="true" />,
  analyse: <MagnifyingGlassCheckmarkIcon aria-hidden="true" />,
  funn: <LightBulbIcon aria-hidden="true" />,
  rapport: <FileTextIcon aria-hidden="true" />,
}

interface HovedfanerProps {
  aktivFane: FaneId
  children: ReactNode
}

/** Roten som holder fanelisten (i toppfeltet) og fanepanelene (arbeidsflaten) sammen. */
export function Hovedfaner({ aktivFane, children }: HovedfanerProps) {
  useEffect(() => {
    function håndter(ev: KeyboardEvent) {
      // Bare Ctrl/Cmd + 1–4 (uten Shift eller Alt). Alt annet, som Cmd+Shift for skjermbilde, Cmd+C eller bare å holde inne Cmd, skal ikke røres.
      if (!(ev.ctrlKey || ev.metaKey) || ev.shiftKey || ev.altKey) return
      const treff = /^[1-9]$/.exec(ev.key)
      if (!treff) return
      const indeks = Number(treff[0]) - 1
      if (indeks >= FANER.length) return
      ev.preventDefault()
      naviger(FANER[indeks])
    }
    window.addEventListener('keydown', håndter)
    return () => window.removeEventListener('keydown', håndter)
  }, [])

  return (
    <DsTabs value={aktivFane} onChange={(v) => naviger(v as FaneId)} className="app" data-size="md">
      {children}
    </DsTabs>
  )
}

/** Første fane heter «Transkribering» når prosjektet har video eller lyd, og «Data» når det bare er tekst. */
export function HovedfaneListe({ harMedie }: { harMedie: boolean }) {
  const etikett = (fane: FaneId) => (fane === 'data-og-koding' && !harMedie ? t.faner.data : FANE_ETIKETT[fane])
  // På mobil er det ikke plass til hele navnet i bunnlinjen, så der vises en kort utgave.
  const kort = (fane: FaneId) => (fane === 'data-og-koding' ? (harMedie ? t.faner.transkriberingKort : t.faner.dataKort) : null)
  return (
    <DsTabs.List aria-label={t.app.arbeidsomrader} className="hovedfaner">
      {FANER.map((fane) => (
        <DsTabs.Tab key={fane} value={fane}>
          {FANE_IKON[fane]}
          <span className={`hovedfaner__tekst${kort(fane) ? ' hovedfaner__tekst--medkort' : ''}`}>{etikett(fane)}</span>
          {kort(fane) && (
            <span className="hovedfaner__kort" aria-hidden="true">
              {kort(fane)}
            </span>
          )}
        </DsTabs.Tab>
      ))}
    </DsTabs.List>
  )
}

/** Ett panel per fane; bare det aktive har innhold, så alle faner peker på et eksisterende panel. */
export function Hovedfanepaneler({ aktivFane, innhold, className }: { aktivFane: FaneId; innhold: Record<FaneId, ReactNode>; className?: string }) {
  return (
    <>
      {FANER.map((fane) => (
        <DsTabs.Panel key={fane} value={fane} className={fane === aktivFane ? className : undefined}>
          {fane === aktivFane ? innhold[fane] : null}
        </DsTabs.Panel>
      ))}
    </>
  )
}
