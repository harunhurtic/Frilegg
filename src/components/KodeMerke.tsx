// Kodens merke: en avrundet firkant i kodens farge med kodeikonet (#), eller kodens eget ikon, inni. Brukes overalt der en kode vises,
// så koder ser like ut i utsagn, på lerretet, i kodeboken og i listene. `KodeTagg` er merket med navnet ved siden av.
import { KodeVisIkon } from './ikonvalg'

export function KodeMerke({ farge, ikon, stor = false }: { farge: string; ikon?: string | null; stor?: boolean }) {
  return (
    <span className={`kodemerke${stor ? ' kodemerke--stor' : ''}`} style={{ background: farge }} aria-hidden="true">
      <KodeVisIkon ikon={ikon} />
    </span>
  )
}

export function KodeTagg({ farge, ikon, navn }: { farge: string; ikon?: string | null; navn: string }) {
  return (
    <span className="kodetagg">
      <KodeMerke farge={farge} ikon={ikon} />
      {navn}
    </span>
  )
}
