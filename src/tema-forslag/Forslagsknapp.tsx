// Knappen for «Foreslå temaer» / «Foreslå funn». Mens forslaget jobber, blir den en samlet boks med fremdriften og en rød avbryt-knapp på innsiden.
import { Button, Spinner, Tooltip } from '@digdir/designsystemet-react'
import { SparklesIcon, XMarkIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import type { Fremdrift } from './embedding-klient'
import { fremdriftTekst, type Forslagstype } from './fremdrift-tekst'

interface Props {
  type: Forslagstype
  tekst: string
  hjelp: string
  fremdrift: Fremdrift | null
  onStart: () => void
  onAvbryt: () => void
}

export function Forslagsknapp({ type, tekst, hjelp, fremdrift, onStart, onAvbryt }: Props) {
  if (!fremdrift) {
    return (
      <Tooltip content={hjelp}>
        <Button type="button" variant="secondary" data-color="brand2" onClick={onStart}>
          <SparklesIcon aria-hidden="true" />
          {tekst}
        </Button>
      </Tooltip>
    )
  }
  return (
    <div className="forslagknapp" role="group" aria-label={tekst} aria-busy="true">
      <span className="forslagknapp__tekst" role="status">
        <Spinner aria-hidden="true" data-size="sm" />
        {fremdriftTekst(fremdrift, type)}
      </span>
      {fremdrift.fase !== 'lagrer' && (
        <Tooltip content={t.forslagFremdrift.avbryt}>
          <Button type="button" icon variant="tertiary" data-color="danger" className="forslagknapp__avbryt" aria-label={t.forslagFremdrift.avbryt} onClick={onAvbryt}>
            <XMarkIcon aria-hidden="true" />
          </Button>
        </Tooltip>
      )}
    </div>
  )
}
