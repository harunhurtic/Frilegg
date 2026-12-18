// Vises første gang Frilegg åpnes på en mobiltelefon: appen er laget for å brukes på en PC, og opplevelsen er best der.
import { Button, Paragraph } from '@digdir/designsystemet-react'
import { Dialogvindu } from './Dialogvindu'
import { t } from '../i18n'

const SETT_NOKKEL = 'frilegg:mobil-info-sett'

/** Telefon: liten skjerm med berøring som hovedpeker (en smal nettleserrute på en PC regnes ikke). */
export function erMobil(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 720px) and (pointer: coarse)').matches
}

export function skalViseMobilInfo(): boolean {
  try {
    return erMobil() && localStorage.getItem(SETT_NOKKEL) !== '1'
  } catch {
    return false
  }
}

export function MobilInfoDialog({ onLukk }: { onLukk: () => void }) {
  const lukk = () => {
    try {
      localStorage.setItem(SETT_NOKKEL, '1')
    } catch {
      /* lagring ikke tilgjengelig: vises igjen neste gang */
    }
    onLukk()
  }
  return (
    <Dialogvindu
      liten
      tittel={t.mobilInfo.tittel}
      onLukk={lukk}
      handlinger={
        <Button type="button" variant="primary" onClick={lukk}>
          {t.mobilInfo.fortsett}
        </Button>
      }
    >
      <div className="mappeinfo">
        <Paragraph>{t.mobilInfo.tekst}</Paragraph>
        <Paragraph data-size="sm">{t.mobilInfo.tips}</Paragraph>
      </div>
    </Dialogvindu>
  )
}
