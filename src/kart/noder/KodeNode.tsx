// En kode som et kort på lerretet, som en klistrelapp i kodens farge.
import { KodeMerke } from '../../components/KodeMerke'
import { Button, Tag } from '@digdir/designsystemet-react'
import { HexagonGridIcon } from '@navikt/aksel-icons'
import { t } from '../../i18n'
import type { Kode } from '../../domain/types'
import type { SegmentMedKontekst } from '../../data/segment-repo'
import { UtdragListe } from './UtdragListe'

interface Props {
  kode: Kode
  antallUtdrag: number
  utdrag: SegmentMedKontekst[]
  /** Gjør koden om til et tema på lerretet. */
  onGjorTilTema: () => void
}

export function KodeNode({ kode, antallUtdrag, utdrag, onGjorTilTema }: Props) {
  return (
    <div className="kodenode" style={{ ['--kodefarge' as string]: kode.farge }}>
      <div className="kodenode__topp">
        <KodeMerke farge={kode.farge} ikon={kode.ikon} stor />
        <strong className="kodenode__navn">{kode.navn}</strong>
      </div>
      {kode.eksempel && <p className="kodenode__eksempel">«{kode.eksempel}»</p>}
      <UtdragListe utdrag={utdrag} />
      <Tag data-size="sm" data-color="neutral">
        {t.lerret.kodeKort.utdrag(antallUtdrag)}
      </Tag>
      <Button type="button" variant="secondary" data-color="brand2" data-size="sm" data-ikke-dra onClick={onGjorTilTema}>
        <HexagonGridIcon aria-hidden="true" />
        {t.lerret.kodeKort.gjorTilTema}
      </Button>
    </div>
  )
}
