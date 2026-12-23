// Et fritt notat på lerretet (som en gul lapp). Dobbeltklikk for å skrive.
import { t } from '../../i18n'
import { RedigerNavn } from '../../components/RedigerNavn'
import { notatfarge } from '../notatfarger'

function farge(f: { bakgrunn: string; kant: string }): React.CSSProperties {
  return { ['--notat-bakgrunn' as string]: f.bakgrunn, ['--notat-kant' as string]: f.kant }
}
import type { Memo } from '../../domain/types'

interface Props {
  notat: Memo
  redigerer: boolean
  onLagre: (tekst: string) => void
  onAvbryt: () => void
}

export function NotatNode({ notat, redigerer, onLagre, onAvbryt }: Props) {
  if (redigerer) return <Redigering startTekst={notat.tekst} farge={notat.farge} onLagre={onLagre} onAvbryt={onAvbryt} />
  const f = notatfarge(notat.farge)
  return (
    <div className="notatnode" style={farge(f)}>
      <p className={notat.tekst ? undefined : 'notatnode__tomt'}>{notat.tekst || t.lerret.tomtNotat}</p>
    </div>
  )
}

function Redigering({ startTekst, farge: nokkel, onLagre, onAvbryt }: { startTekst: string; farge: string; onLagre: (tekst: string) => void; onAvbryt: () => void }) {
  return (
    <div className="notatnode" style={farge(notatfarge(nokkel))}>
      <RedigerNavn flerlinjet kompakt tillatTom tillatUendret lagreVedKlikkUtenfor startverdi={startTekst} etikett={t.kart.memoTekst} onLagre={onLagre} onAvbryt={onAvbryt} />
    </div>
  )
}
