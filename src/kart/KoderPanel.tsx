// Flytende oversikt over alle koder: søk og se hvor hver kode ligger. Koder
// lages i transkripsjonen, ikke her. Å klikke på en kode flytter lerretet dit og markerer den.
import { useState } from 'react'
import { Paragraph, Tag, Textfield } from '@digdir/designsystemet-react'
import { t } from '../i18n'
import { KodeMerke } from '../components/KodeMerke'
import type { KodeForekomst } from '../data/kode-repo'
import type { Kode, Tema } from '../domain/types'

interface Props {
  koder: Kode[]
  temaer: Tema[]
  forekomster: Map<string, KodeForekomst>
  onFinn: (kode: Kode) => void
}

export function KoderPanel({ koder, temaer, forekomster, onFinn }: Props) {
  const [sok, setSok] = useState('')
  const filtrert = koder.filter((k) => k.navn.toLowerCase().includes(sok.trim().toLowerCase()))

  return (
    <div className="koderpanel">
      <Textfield className="koderpanel__felt" type="search" aria-label={t.lerret.koderPanel.sok} placeholder={t.lerret.koderPanel.sok} value={sok} onChange={(e) => setSok(e.target.value)} />
      <Paragraph data-size="sm">{t.lerret.koderPanel.kodesIDataene}</Paragraph>
      {koder.length === 0 && <Paragraph data-size="sm">{t.lerret.koderPanel.ingen}</Paragraph>}
      {koder.length > 0 && filtrert.length === 0 && <Paragraph data-size="sm">{t.lerret.koderPanel.ingenTreff}</Paragraph>}
      <ul className="koderpanel__liste">
        {filtrert.map((k) => {
          const tema = temaer.find((tm) => tm.id === k.temaId)
          return (
            <li key={k.id}>
              <button type="button" className="koderpanel__rad" onClick={() => onFinn(k)} title={t.lerret.koderPanel.finnPaaLerret}>
                <KodeMerke farge={k.farge} ikon={k.ikon} />
                <span className="koderpanel__tekst">
                  <span className="koderpanel__navn">{k.navn}</span>
                  <Tag data-size="sm" data-color={tema ? 'info' : 'neutral'}>
                    {tema ? t.lerret.koderPanel.iTema(tema.navn) : t.lerret.koderPanel.utenTema}
                  </Tag>
                </span>
                <span className="koderpanel__antall" title={t.lerret.kodeKort.utdrag(forekomster.get(k.id)?.totalt ?? 0)}>
                  {forekomster.get(k.id)?.totalt ?? 0}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
