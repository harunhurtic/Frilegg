// Utdragene (de kodede utsagnene) vist direkte på lerretet, med hvem som sa
// det. Viser de to første, og resten på forespørsel.
import { useState } from 'react'
import { Button } from '@digdir/designsystemet-react'
import { ChevronDownIcon, ChevronUpIcon } from '@navikt/aksel-icons'
import { t } from '../../i18n'
import { medDeltakerInfo } from '../../domain/tagger'
import type { SegmentMedKontekst } from '../../data/segment-repo'

interface Props {
  utdrag: SegmentMedKontekst[]
  /** Hvor mange som vises før «vis alle». */
  forstevisning?: number
}

export function UtdragListe({ utdrag, forstevisning = 2 }: Props) {
  const [alle, setAlle] = useState(false)
  if (utdrag.length === 0) return null
  const synlige = alle ? utdrag : utdrag.slice(0, forstevisning)
  return (
    <div className="utdragliste">
      <ul className="utdragliste__liste" aria-label={t.lerret.utdragTittel}>
        {synlige.map((u) => (
          <li key={u.id}>
            <blockquote>
              «{u.tekstutdrag}»
            </blockquote>
            <cite>{medDeltakerInfo(u.deltakerKoder.join(', ') || u.taler, u.gruppe, u.tagger)}</cite>
          </li>
        ))}
      </ul>
      {utdrag.length > forstevisning && (
        <Button type="button" variant="tertiary" data-size="sm" data-ikke-dra aria-expanded={alle} onClick={() => setAlle((v) => !v)}>
          {alle ? <ChevronUpIcon aria-hidden="true" /> : <ChevronDownIcon aria-hidden="true" />}
          {alle ? t.lerret.skjulUtdrag : t.lerret.visAlleUtdrag(utdrag.length)}
        </Button>
      )}
    </div>
  )
}
