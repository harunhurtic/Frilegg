// Felles bekreftelse før en kritisk handling (slette, fjerne). Alle slettinger bruker denne,
// slik at ingenting forsvinner med ett utilsiktet trykk.
import { Button, Paragraph } from '@digdir/designsystemet-react'
import { TrashIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { Dialogvindu } from './Dialogvindu'

interface Props {
  tittel: string
  tekst: string
  /** Teksten på bekreft-knappen, f.eks. «Slett funnet». */
  bekreftTekst: string
  onBekreft: () => void
  onAvbryt: () => void
}

export function BekreftDialog({ tittel, tekst, bekreftTekst, onBekreft, onAvbryt }: Props) {
  return (
    <Dialogvindu
      tittel={tittel}
      onLukk={onAvbryt}
      handlinger={
        <>
          <Button type="button" variant="primary" data-color="danger" onClick={onBekreft}>
            <TrashIcon aria-hidden="true" />
            {bekreftTekst}
          </Button>
          <Button type="button" variant="secondary" onClick={onAvbryt}>
            {t.app.avbryt}
          </Button>
        </>
      }
    >
      <Paragraph>{tekst}</Paragraph>
    </Dialogvindu>
  )
}
