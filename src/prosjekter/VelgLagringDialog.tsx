// Steget etter at et prosjektnavn er skrevet inn: velg en mappe på maskinen å lagre i (anbefalt), eller bare nettleseren.
// Vises bare i nettlesere som kan skrive til en valgt mappe.
import { useState } from 'react'
import { Button, Paragraph } from '@digdir/designsystemet-react'
import { FolderIcon } from '@navikt/aksel-icons'
import { Dialogvindu } from '../components/Dialogvindu'
import { t } from '../i18n'
import { velgMappe } from '../lagring/mappe-lager'
import { lesManifest } from '../arkiv/mappe-speil'
import { ErDuSikkerMappeDialog } from '../components/MappeAdvarselDialoger'

interface Props {
  prosjektNavn: string
  /** Mappen brukeren valgte, eller null for «bare i nettleseren». */
  onVelg: (rot: FileSystemDirectoryHandle | null, overskriv?: boolean) => void
  onAvbryt: () => void
}

export function VelgLagringDialog({ prosjektNavn, onVelg, onAvbryt }: Props) {
  const [feil, setFeil] = useState<string | null>(null)
  // Mappen som ble valgt inneholder allerede et annet prosjekt: brukeren må bekrefte.
  const [ventende, setVentende] = useState<{ rot: FileSystemDirectoryHandle; annetNavn: string } | null>(null)
  const m = t.mappelagring
  async function velg() {
    setFeil(null)
    try {
      const rot = await velgMappe()
      if (!rot) return
      const manifest = await lesManifest(rot)
      if (manifest) setVentende({ rot, annetNavn: manifest.prosjektNavn })
      else onVelg(rot)
    } catch (e) {
      setFeil(m.feilVedValg(e instanceof Error ? e.message : String(e)))
    }
  }
  if (ventende) {
    return <ErDuSikkerMappeDialog annetNavn={ventende.annetNavn} detteNavn={prosjektNavn} onJa={() => onVelg(ventende.rot, true)} onVelgAnnen={() => { setVentende(null); void velg() }} onAvbryt={() => setVentende(null)} />
  }
  return (
    <Dialogvindu
      middels
      tittel={m.stegTittel}
      onLukk={onAvbryt}
      handlinger={
        <>
          <Button type="button" variant="primary" onClick={() => void velg()}>
            <FolderIcon aria-hidden="true" />
            {m.velgKnapp}
          </Button>
          <Button type="button" variant="secondary" onClick={() => onVelg(null)}>
            {m.bareNettleser}
          </Button>
        </>
      }
    >
      <Paragraph>{m.stegIngress}</Paragraph>
      <Paragraph data-size="sm" className="mappevalg__tips">
        {m.tillatelseSpor}
      </Paragraph>
      {feil && (
        <p role="alert" className="personvernsjekk__feilmelding">
          {feil}
        </p>
      )}
    </Dialogvindu>
  )
}
