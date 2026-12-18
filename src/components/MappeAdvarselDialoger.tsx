// Sikringer rundt valg av mappe: en mappe som hører til et annet prosjekt skal aldri bli overskrevet.
import { Button, Paragraph } from '@digdir/designsystemet-react'
import { FolderPlusIcon } from '@navikt/aksel-icons'
import { Dialogvindu } from './Dialogvindu'
import { t } from '../i18n'

/** Mappen som er koblet til prosjektet inneholder et annet prosjekt: ingenting lagres før den byttes ut. */
export function AnnetProsjektMappeDialog({ annetNavn, onVelgAnnen, onKunNettleser }: { annetNavn: string; onVelgAnnen: () => void; onKunNettleser: () => void }) {
  const m = t.mappelagring
  return (
    <Dialogvindu
      liten
      tittel={m.annetTittel}
      onLukk={onKunNettleser}
      handlinger={
        <>
          <Button type="button" variant="primary" onClick={onVelgAnnen}>
            <FolderPlusIcon aria-hidden="true" />
            {m.annetVelg}
          </Button>
          <Button type="button" variant="secondary" onClick={onKunNettleser}>
            {m.bareNettleserNaa}
          </Button>
        </>
      }
    >
      <Paragraph>{m.annetTekst(annetNavn)}</Paragraph>
    </Dialogvindu>
  )
}

/** «Er du sikker?» når den valgte mappen allerede inneholder et annet prosjekt. */
/** Krysset (og Escape) velger ingenting: ingen mappe velges, og ingenting lagres eller overskrives. */
export function ErDuSikkerMappeDialog({ annetNavn, detteNavn, onJa, onVelgAnnen, onAvbryt }: { annetNavn: string; detteNavn: string; onJa: () => void; onVelgAnnen: () => void; onAvbryt: () => void }) {
  const m = t.mappelagring
  return (
    <Dialogvindu
      liten
      tittel={m.sikkerTittel}
      onLukk={onAvbryt}
      handlinger={
        <>
          <Button type="button" variant="primary" onClick={onVelgAnnen}>
            {m.annetVelg}
          </Button>
          <Button type="button" variant="secondary" data-color="danger" onClick={onJa}>
            {m.sikkerJa}
          </Button>
        </>
      }
    >
      <Paragraph>{m.sikkerTekst(annetNavn, detteNavn)}</Paragraph>
    </Dialogvindu>
  )
}
