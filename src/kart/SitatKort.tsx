// Et sitatkort: originaltekst, automatisk referanse, stjernemerking,
// og temakobling.
import { t } from '../i18n'
import { medDeltakerInfo } from '../domain/tagger'
import { hentKommandoBehandler } from '../core/commands'
import { byggSettStjernemerkeKommando } from '../core/sitat-kommandoer'
import { gaTilSitat } from './ga-til-sitat'
import type { SitatMedKontekst } from '../data/sitat-repo'
import { Button } from '@digdir/designsystemet-react'
import { ArrowRightIcon, StarFillIcon, StarIcon } from '@navikt/aksel-icons'

interface SitatKortProps {
  prosjektId: string
  sitat: SitatMedKontekst
  onEndret: () => void
}

export function SitatKort({ prosjektId, sitat, onEndret }: SitatKortProps) {
  async function toggleStjerne() {
    await hentKommandoBehandler().utfor(byggSettStjernemerkeKommando(prosjektId, sitat, !sitat.stjernemerket))
    onEndret()
  }

  return (
    <li className="sitatkort">
      <div className="sitatkort__header">
        <span className="sitatkort__referanse">{medDeltakerInfo(sitat.deltakerKode ?? sitat.taler, sitat.gruppe, sitat.tagger)}</span>
        <Button
          type="button"
          icon
          variant="tertiary"
          data-color="brand2"
          data-size="sm"
          aria-pressed={sitat.stjernemerket}
          aria-label={sitat.stjernemerket ? t.editor.fjernFremheving(sitat.tekst.slice(0, 30)) : t.editor.fremhevSitat(sitat.tekst.slice(0, 30))}
          title={sitat.stjernemerket ? t.editor.fremhevet : t.editor.fremhevHjelp}
          onClick={toggleStjerne}
        >
          {sitat.stjernemerket ? <StarFillIcon aria-hidden="true" /> : <StarIcon aria-hidden="true" />}
        </Button>
      </div>

      <p className="sitatkort__original">«{sitat.tekst}»</p>
      <Button type="button" variant="secondary" data-size="sm" className="sitatkort__gaa" onClick={() => gaTilSitat(prosjektId, sitat.sesjonId, sitat.segmentId)}>
        <ArrowRightIcon aria-hidden="true" />
        {t.kart.gaTilSitat}
      </Button>
    </li>
  )
}
