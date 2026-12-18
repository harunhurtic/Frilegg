import { Button, Tooltip } from '@digdir/designsystemet-react'
import { ArrowLeftIcon, PencilIcon, InformationSquareIcon, CheckmarkCircleIcon, ExclamationmarkTriangleIcon, ArrowCirclepathIcon, ClockDashedIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { HovedfaneListe } from './Tabs'
import { useEffect, useRef, useState } from 'react'
import { RedigerNavn } from './RedigerNavn'
import { Dialogvindu } from './Dialogvindu'
import { Merkevare } from './Merkevare'
import { MappeStatus } from './MappeStatus'
import type { Mappelagring } from '../lagring/useMappelagring'

export type Lagringsstatus = 'lagret' | 'lagrer' | 'feil'

interface TopBarProps {
  prosjektnavn: string
  lagringsstatus: Lagringsstatus
  harMedie: boolean
  onGiNyttNavn: (navn: string) => void
  onTilbakeTilProsjekter: () => void
  onApneInnstillinger: () => void
  onApneEndringer: () => void
  mappelagring?: Mappelagring
}

const LAGRINGSTEKST: Record<Lagringsstatus, string> = {
  lagret: t.app.lagringsstatusLagret,
  lagrer: t.app.lagringsstatusLagrer,
  feil: t.app.lagringsstatusFeil,
}

const LAGRINGSIKON = {
  lagret: <CheckmarkCircleIcon aria-hidden="true" />,
  lagrer: <ArrowCirclepathIcon aria-hidden="true" />,
  feil: <ExclamationmarkTriangleIcon aria-hidden="true" />,
}

/** «Lagrer …» vises minst en kort stund, så ikonet og teksten rekker å bli sett, og «Lagret» kommer med en liten bekreftelse. */
function useVistLagringsstatus(status: Lagringsstatus): Lagringsstatus {
  const [vist, setVist] = useState(status)
  const startet = useRef(0)
  useEffect(() => {
    if (status === 'lagrer') {
      startet.current = Date.now()
      setVist('lagrer')
      return
    }
    const rest = Math.max(0, 700 - (Date.now() - startet.current))
    const id = window.setTimeout(() => setVist(status), rest)
    return () => window.clearTimeout(id)
  }, [status])
  return vist
}

export function TopBar({ prosjektnavn, lagringsstatus, harMedie, onGiNyttNavn, onTilbakeTilProsjekter, onApneInnstillinger, onApneEndringer, mappelagring }: TopBarProps) {
  // Lagres prosjektet også i en mappe, står det én felles status i stedet for to («Lagret på maskinen og i nettleseren»).
  const iMappe = mappelagring?.tilstand === 'lagret' || mappelagring?.tilstand === 'lagrer'
  const samletStatus: Lagringsstatus = lagringsstatus === 'lagret' && mappelagring?.tilstand === 'lagrer' ? 'lagrer' : lagringsstatus
  const vistStatus = useVistLagringsstatus(samletStatus)
  const [redigererNavn, setRedigererNavn] = useState(false)
  return (
    <header className="toppfelt">
      <div className="toppfelt__merke">
        <Merkevare />
      </div>
      <div className="toppfelt__venstre">
        <Tooltip content={t.app.tilbakeTilProsjekterHjelp}>
          <Button type="button" variant="tertiary" className="toppfelt__tilbake" onClick={onTilbakeTilProsjekter} aria-label={t.app.tilbakeTilProsjekterHjelp}>
            <ArrowLeftIcon aria-hidden="true" />
            <span className="toppfelt__tilbaketekst">{t.app.tilbakeTilProsjekter}</span>
          </Button>
        </Tooltip>
        <h1 className="toppfelt__prosjektnavn" title={prosjektnavn}>
          {prosjektnavn}
        </h1>
        <Tooltip content={t.app.giProsjektetNyttNavn}>
          <Button type="button" icon variant="tertiary" data-size="sm" className="toppfelt__endrenavn" aria-label={t.app.giProsjektetNyttNavn} onClick={() => setRedigererNavn(true)}>
            <PencilIcon aria-hidden="true" />
          </Button>
        </Tooltip>
        {redigererNavn && (
          <Dialogvindu tittel={t.app.giProsjektetNyttNavn} onLukk={() => setRedigererNavn(false)}>
            <RedigerNavn
              startverdi={prosjektnavn}
              etikett={t.app.prosjektnavn}
              onLagre={(navn) => {
                setRedigererNavn(false)
                onGiNyttNavn(navn)
              }}
              onAvbryt={() => setRedigererNavn(false)}
            />
          </Dialogvindu>
        )}
      </div>
      <div className="toppfelt__hoyre">
        {mappelagring && <MappeStatus mappelagring={mappelagring} />}
        <Tooltip content={iMappe && mappelagring?.mappe ? t.mappelagring.mappeNavn(mappelagring.mappe) : LAGRINGSTEKST[vistStatus]}>
          <span className={`statusmerke statusmerke--${vistStatus}`} role="status">
            {LAGRINGSIKON[vistStatus]}
            {vistStatus === 'lagret' ? (
              <>
                <span className="statusmerke__tekst statusmerke__tekst--lang">{iMappe ? t.mappelagring.lagretBegge : t.mappelagring.lagretNettleser}</span>
                <span className="statusmerke__tekst statusmerke__tekst--kort">{LAGRINGSTEKST[vistStatus]}</span>
              </>
            ) : (
              <span className="statusmerke__tekst">{LAGRINGSTEKST[vistStatus]}</span>
            )}
          </span>
        </Tooltip>
        <Tooltip content={t.endringer.tittel}>
          <Button type="button" icon variant="tertiary" className="toppfelt__endringer" aria-label={t.endringer.tittel} onClick={onApneEndringer}>
            <ClockDashedIcon aria-hidden="true" />
          </Button>
        </Tooltip>
        <Tooltip content={t.app.innstillinger}>
          <Button type="button" icon variant="tertiary" className="toppfelt__innstillinger" aria-label={t.app.innstillinger} onClick={onApneInnstillinger}>
            <InformationSquareIcon aria-hidden="true" />
          </Button>
        </Tooltip>
      </div>
      <div className="toppfelt__faner">
        <HovedfaneListe harMedie={harMedie} />
      </div>
    </header>
  )
}
