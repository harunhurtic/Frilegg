// Vises første gang et prosjekt opprettes i en nettleser som ikke kan lagre til en mappe (Safari, Firefox): forklarer
// at prosjektet bare lagres i nettleseren, og at en annen nettleser gir kontinuerlig mappelagring i tillegg.
import { Button, Paragraph } from '@digdir/designsystemet-react'
import { PlusIcon } from '@navikt/aksel-icons'
import { Dialogvindu } from '../components/Dialogvindu'
import { t } from '../i18n'

export const MAPPEINFO_SETT_NOKKEL = 'frilegg:mappeinfo-sett'

export function MappeInfoDialog({ onFortsett, onAvbryt }: { onFortsett: () => void; onAvbryt: () => void }) {
  const m = t.mappelagring
  return (
    <Dialogvindu
      liten
      tittel={m.infoTittel}
      onLukk={onAvbryt}
      handlinger={
        <>
          <Button type="button" variant="primary" onClick={onFortsett}>
            <PlusIcon aria-hidden="true" />
            {m.infoFortsett}
          </Button>
          <Button type="button" variant="secondary" onClick={onAvbryt}>
            {t.app.avbryt}
          </Button>
        </>
      }
    >
      <div className="mappeinfo">
        <Paragraph>{m.infoTekst}</Paragraph>
        <Paragraph>{m.infoAnbefaling}</Paragraph>
        <Paragraph data-size="sm">{m.infoEksport}</Paragraph>
      </div>
    </Dialogvindu>
  )
}
