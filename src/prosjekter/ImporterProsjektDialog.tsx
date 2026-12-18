// Valg mellom å erstatte et eksisterende prosjekt eller importere
// som en ny kopi, før selve importen starter.
import { t } from '../i18n'
import type { ImportModus } from '../arkiv/prosjekt-zip-import'
import { Button } from '@digdir/designsystemet-react'

interface ImporterProsjektDialogProps {
  prosjektNavn: string
  finnesLokalt: boolean
  onVelg: (modus: ImportModus) => void
  onAvbryt: () => void
}

export function ImporterProsjektDialog({ prosjektNavn, finnesLokalt, onVelg, onAvbryt }: ImporterProsjektDialogProps) {
  return (
    <div className="modal-bakgrunn" role="presentation">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="importvalg-tittel">
        <h3 id="importvalg-tittel">{t.prosjektoversikt.importValgTittel}</h3>
        <p>{finnesLokalt ? t.prosjektoversikt.importValgFinnesLokalt(prosjektNavn) : t.prosjektoversikt.importValgFinnesIkkeLokalt}</p>
        <div className="modal__handlinger">
          <Button type="button" variant="primary" onClick={() => onVelg('kopi')}>
            {t.prosjektoversikt.importValgKopi}
          </Button>
          <Button type="button" variant="secondary" onClick={() => onVelg('erstatt')}>
            {t.prosjektoversikt.importValgErstatt}
          </Button>
          <Button type="button" variant="secondary" onClick={onAvbryt}>
            {t.prosjektoversikt.importValgAvbryt}
          </Button>
        </div>
      </div>
    </div>
  )
}
