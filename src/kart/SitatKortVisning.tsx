// Ett sitatkort, likt i «Fremhevede sitater» og «Kodede sitater»: avsender (gruppe og demografi) med stjerne, sitatet, kodene (hver på en egen linje) og «Gå til sitat».
import type { DragEvent } from 'react'
import { Button } from '@digdir/designsystemet-react'
import { ArrowRightIcon, StarFillIcon, StarIcon } from '@navikt/aksel-icons'
import { KodeTagg } from '../components/KodeMerke'
import { t } from '../i18n'
import type { KodeKort } from '../data/segment-repo'

interface Props {
  referanse: string
  tekst: string
  koder: KodeKort[]
  stjernemerket: boolean
  stjerneEtikett: string
  stjerneTittel?: string
  onStjerne: () => void
  onGaTil: () => void
  /** Ekstra klasser (kortene i «Kodede sitater» har `segmentkort`, og kan dras til «Fremhevede sitater»). */
  klasse?: string
  tekstKlasse?: string
  onDragStart?: (e: DragEvent<HTMLLIElement>) => void
}

export function SitatKortVisning({ referanse, tekst, koder, stjernemerket, stjerneEtikett, stjerneTittel, onStjerne, onGaTil, klasse, tekstKlasse, onDragStart }: Props) {
  return (
    <li className={`sitatkort${klasse ? ` ${klasse}` : ''}`} draggable={onDragStart ? true : undefined} onDragStart={onDragStart}>
      <div className="sitatkort__header">
        <span className="sitatkort__referanse">{referanse}</span>
        <Button type="button" icon variant="tertiary" data-color="brand2" data-size="sm" aria-pressed={stjernemerket} aria-label={stjerneEtikett} title={stjerneTittel} onClick={onStjerne}>
          {stjernemerket ? <StarFillIcon aria-hidden="true" /> : <StarIcon aria-hidden="true" />}
        </Button>
      </div>
      <p className={`sitatkort__original${tekstKlasse ? ` ${tekstKlasse}` : ''}`}>«{tekst}»</p>
      {koder.length > 0 && (
        <div className="sitatkort__koder">
          {koder.map((k) => (
            <KodeTagg key={k.id} farge={k.farge} navn={k.navn} />
          ))}
        </div>
      )}
      <Button type="button" variant="secondary" data-size="sm" className="sitatkort__gaa" onClick={onGaTil}>
        <ArrowRightIcon aria-hidden="true" />
        {t.kart.gaTilSitat}
      </Button>
    </li>
  )
}
