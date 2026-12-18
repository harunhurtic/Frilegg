// Valg av språk og modellstørrelse, for å
// transkribere en importert mediefil lokalt i nettleseren i stedet for å
// laste opp en ferdig transkripsjonsfil. Vises for importkandidater som har
// en mediefil men ingen transkripsjonsfil (ImporterSesjon.tsx).
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { lesVarighet } from '../import/medielagring'
import { MODELLSTORRELSER, TRANSKRIBERINGSSPRAK, type Modellstorrelse, type Transkriberingssprak } from './modellregister'
import { hentTranskriberingsstandard } from './standardvalg'
import { Button, Select } from '@digdir/designsystemet-react'

const SPRAK_LABEL: Record<Transkriberingssprak, string> = {
  bokmaal: t.transkribering.sprakBokmaal,
  nynorsk: t.transkribering.sprakNynorsk,
  engelsk: t.transkribering.sprakEngelsk,
  automatisk: t.transkribering.sprakAutomatisk,
}

const STORRELSE_LABEL: Record<Modellstorrelse, string> = {
  tiny: t.transkribering.storrelseTiny,
  base: t.transkribering.storrelseBase,
  small: t.transkribering.storrelseSmall,
  medium: t.transkribering.storrelseMedium,
}

interface TranskriberingspanelProps {
  fil: File
  onLeggIKo: (sprak: Transkriberingssprak, storrelse: Modellstorrelse, varighetSekunder: number) => void
}

export function Transkriberingspanel({ fil, onLeggIKo }: TranskriberingspanelProps) {
  const [varighet, setVarighet] = useState<number | null>(null)
  const [sprak, setSprak] = useState<Transkriberingssprak>(() => hentTranskriberingsstandard().sprak)
  const [storrelse, setStorrelse] = useState<Modellstorrelse>(() => hentTranskriberingsstandard().storrelse)

  useEffect(() => {
    let avbrutt = false
    lesVarighet(fil).then((v) => {
      if (!avbrutt) setVarighet(v)
    })
    return () => {
      avbrutt = true
    }
  }, [fil])

  return (
    <div className="transkriberingspanel">
      <h4>{t.transkribering.tittel}</h4>
      <p className="transkriberingspanel__hjelp">{t.transkribering.hjelp}</p>
      <div className="transkriberingspanel__felt">
        <label>
          {t.transkribering.sprak}
          <Select value={sprak} onChange={(ev) => setSprak(ev.target.value as Transkriberingssprak)}>
            {TRANSKRIBERINGSSPRAK.map((s) => (
              <option key={s} value={s}>
                {SPRAK_LABEL[s]}
              </option>
            ))}
          </Select>
        </label>
        <label>
          {t.transkribering.modellstorrelse}
          <Select value={storrelse} onChange={(ev) => setStorrelse(ev.target.value as Modellstorrelse)}>
            {MODELLSTORRELSER.map((s) => (
              <option key={s} value={s}>
                {STORRELSE_LABEL[s]}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <Button type="button" variant="secondary" disabled={varighet === null} onClick={() => onLeggIKo(sprak, storrelse, varighet ?? 0)}>
        {t.transkribering.leggIKo}
      </Button>
    </div>
  )
}
