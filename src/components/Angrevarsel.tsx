// «X er slettet — Angre»: et flytende varsel nederst på skjermen (ikke en del av siden), så
// innholdet ikke flytter på seg. Forsvinner av seg selv etter en stund; musepeker eller fokus
// på varselet stopper nedtellingen.
import { Button } from '@digdir/designsystemet-react'
import { ArrowUndoIcon, XMarkIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { useNedtelling } from './useNedtelling'

interface Props {
  melding: string
  onAngre: () => void
  onLukk: () => void
  /** Hvor lenge varselet står (ms). */
  varighetMs?: number
}

export function Angrevarsel({ melding, onAngre, onLukk, varighetMs = 12000 }: Props) {
  const { hendelser, stolpestil } = useNedtelling(varighetMs, onLukk, melding)

  return (
    <div className="angrevarsel" role="status" {...hendelser}>
      <span className="angrevarsel__tekst">{melding}</span>
      <Button type="button" variant="secondary" data-size="sm" onClick={onAngre}>
        <ArrowUndoIcon aria-hidden="true" />
        {t.lerret.verktoy.angre}
      </Button>
      <Button type="button" icon variant="tertiary" data-size="sm" aria-label={t.analyse.lukkMelding} onClick={onLukk}>
        <XMarkIcon aria-hidden="true" />
      </Button>
      {/* Viser hvor lenge det er igjen: står stille mens musen er over varselet, og går videre derfra. */}
      <div key={melding} className="toastbar" style={stolpestil} aria-hidden="true" />
    </div>
  )
}
