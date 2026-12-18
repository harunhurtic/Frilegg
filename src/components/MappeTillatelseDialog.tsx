// Vises når et prosjekt som lagres i en mappe åpnes på nytt: nettleseren trenger tillatelse til mappen igjen.
import { Button, Paragraph } from '@digdir/designsystemet-react'
import { FolderPlusIcon } from '@navikt/aksel-icons'
import { Dialogvindu } from './Dialogvindu'
import { t } from '../i18n'

interface Props {
  mappe: string
  /** Mappen finnes ikke lenger: den må velges på nytt i stedet for at det gis tillatelse. */
  mangler?: boolean
  onGiTillatelse: () => void
  onBareNettleser: () => void
}

export function MappeTillatelseDialog({ mappe, mangler, onGiTillatelse, onBareNettleser }: Props) {
  const m = t.mappelagring
  return (
    <Dialogvindu
      liten
      tittel={mangler ? m.manglerTittel : m.tillatelseTittel}
      onLukk={onBareNettleser}
      handlinger={
        <>
          <Button type="button" variant="primary" onClick={onGiTillatelse}>
            <FolderPlusIcon aria-hidden="true" />
            {mangler ? m.velgPaaNytt : m.giTillatelse}
          </Button>
          <Button type="button" variant="secondary" onClick={onBareNettleser}>
            {m.bareNettleserNaa}
          </Button>
        </>
      }
    >
      <div className="dialogtekst">
        <Paragraph>{mangler ? m.manglerTekst(mappe) : m.tillatelseTekst(mappe)}</Paragraph>
        {!mangler && <Paragraph>{m.tillatelseTips}</Paragraph>}
        <Paragraph>{m.tillatelseKonsekvens}</Paragraph>
      </div>
    </Dialogvindu>
  )
}
