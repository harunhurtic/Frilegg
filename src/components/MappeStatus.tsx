// Viser i toppfeltet om prosjektet kopieres til en mappe på maskinen, og gir knappene som trengs (velg mappe, gi tillatelse, prøv igjen).
import { Button, Tooltip } from '@digdir/designsystemet-react'
import { ExclamationmarkTriangleIcon, FolderPlusIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import type { Mappelagring } from '../lagring/useMappelagring'

export function MappeStatus({ mappelagring: m }: { mappelagring: Mappelagring }) {
  const tekst = t.mappelagring
  switch (m.tilstand) {
    case 'ikke-stottet':
      return null
    case 'ikke-valgt':
      return (
        <Tooltip content={tekst.lagreIMappeHjelp}>
          <Button type="button" variant="tertiary" data-size="sm" className="mappestatus" onClick={() => void m.velg()}>
            <FolderPlusIcon aria-hidden="true" />
            <span className="mappestatus__tekst">{tekst.lagreIMappe}</span>
          </Button>
        </Tooltip>
      )
    case 'annet-prosjekt':
    case 'mappe-mangler':
      return (
        <Tooltip content={tekst.manglerTittel}>
          <Button type="button" variant="tertiary" data-size="sm" className="mappestatus" onClick={() => void m.velg()}>
            <FolderPlusIcon aria-hidden="true" />
            <span className="mappestatus__tekst">{tekst.lagreIMappe}</span>
          </Button>
        </Tooltip>
      )
    case 'trenger-tillatelse':
      // Tillatelsen spørres om i en dialog når prosjektet åpnes (MappeTillatelseDialog); her ligger bare en rolig knapp for å ta det opp igjen.
      return (
        <Tooltip content={tekst.fortsettHjelp}>
          <Button type="button" variant="tertiary" data-size="sm" className="mappestatus" onClick={() => void m.giTillatelse()}>
            <FolderPlusIcon aria-hidden="true" />
            <span className="mappestatus__tekst">{tekst.lagreIMappe}</span>
          </Button>
        </Tooltip>
      )
    case 'feil':
      return (
        <Tooltip content={m.feil ?? tekst.feilStatus}>
          <Button type="button" variant="secondary" data-size="sm" data-color="danger" className="mappestatus" onClick={m.proverIgjen}>
            <ExclamationmarkTriangleIcon aria-hidden="true" />
            <span className="mappestatus__tekst">{tekst.feilStatus} · {tekst.proverIgjen}</span>
          </Button>
        </Tooltip>
      )
    default:
      // «Lagret i mappen» og «Kopierer …» vises som del av den vanlige lagringsstatusen i toppfeltet.
      return null
  }
}
