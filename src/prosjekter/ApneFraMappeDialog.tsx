// Når prosjektet i en mappe allerede finnes i nettleseren: importer innholdet som en kopi, eller erstatt prosjektet med mappens innhold.
import { useState } from 'react'
import { Button, Paragraph } from '@digdir/designsystemet-react'
import { Dialogvindu } from '../components/Dialogvindu'
import { t } from '../i18n'

export type ApneFraMappeHandling = 'kopi' | 'erstatt'

interface Props {
  navn: string
  onVelg: (handling: ApneFraMappeHandling) => void
  onAvbryt: () => void
}

export function ApneFraMappeDialog({ navn, onVelg, onAvbryt }: Props) {
  const m = t.mappelagring
  const [erstatter, setErstatter] = useState(false)
  if (erstatter) {
    return (
      <Dialogvindu
        liten
        tittel={m.erstattSikkerTittel}
        onLukk={() => setErstatter(false)}
        handlinger={
          <>
            <Button type="button" variant="primary" data-color="danger" onClick={() => onVelg('erstatt')}>
              {m.erstattJa}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setErstatter(false)}>
              {t.app.avbryt}
            </Button>
          </>
        }
      >
        <Paragraph>{m.erstattSikkerTekst(navn)}</Paragraph>
      </Dialogvindu>
    )
  }
  return (
    <Dialogvindu
      middels
      tittel={m.finnesAllerede(navn)}
      onLukk={onAvbryt}
      handlinger={
        <>
          <Button type="button" variant="primary" onClick={() => onVelg('kopi')}>
            {m.apneKopi}
          </Button>
          <Button type="button" variant="secondary" data-color="danger" onClick={() => setErstatter(true)}>
            {m.apneErstatt}
          </Button>
          <Button type="button" variant="tertiary" onClick={onAvbryt}>
            {t.app.avbryt}
          </Button>
        </>
      }
    >
      <Paragraph>{m.apneTekst}</Paragraph>
    </Dialogvindu>
  )
}
