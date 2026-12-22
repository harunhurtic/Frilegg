// Teksten på knappen mens et forslag lages (både temaforslag og funnforslag).
import { t } from '../i18n'
import type { Fremdrift } from './embedding-klient'

export function fremdriftTekst(f: Fremdrift): string {
  const prosent = f.andel === null ? null : Math.round(f.andel * 100)
  if (f.fase === 'laster-modell') return prosent === null ? t.temaforslag.jobberRegner : t.temaforslag.jobberLaster(prosent)
  if (f.fase === 'laster-skrivemodell') return prosent === null ? t.temaforslag.jobberRegner : t.temaforslag.jobberLasterSkriving(prosent)
  if (f.fase === 'skriver') return f.nr && f.av ? t.temaforslag.jobberSkriver(f.nr, f.av) : t.temaforslag.jobberRegner
  return t.temaforslag.jobberRegner
}
