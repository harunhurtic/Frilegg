// Kodens merke: en avrundet firkant i kodens farge med kodeikonet (#) inni. Koder har ikke eget ikon. Brukes overalt der en kode vises,
// så koder ser like ut i utsagn, på lerretet, i kodeboken og i listene. `KodeTagg` er merket med navnet ved siden av.
import { KodeIcon } from '../lerret/ikoner'

export function KodeMerke({ farge, stor = false }: { farge: string; stor?: boolean }) {
  return (
    <span className={`kodemerke${stor ? ' kodemerke--stor' : ''}`} style={{ background: farge }} aria-hidden="true">
      <KodeIcon aria-hidden="true" />
    </span>
  )
}

export function KodeTagg({ farge, navn }: { farge: string; navn: string }) {
  return (
    <span className="kodetagg">
      <KodeMerke farge={farge} />
      {navn}
    </span>
  )
}
