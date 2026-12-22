// Teksten på knappen mens et forslag lages: hva som faktisk skjer nå (forbereder, grupperer, navngir/skriver, legger til), med prosent der det finnes.
import { t } from '../i18n'
import type { Fremdrift } from './embedding-klient'

export type Forslagstype = 'temaer' | 'funn'

export function fremdriftTekst(f: Fremdrift, type: Forslagstype): string {
  const k = t.forslagFremdrift
  const prosent = f.andel === null ? null : Math.round(f.andel * 100)
  if (f.fase === 'lagrer') return type === 'temaer' ? k.leggerTilTemaer : k.leggerTilFunn
  if (f.fase === 'skriver') {
    if (!f.nr || !f.av) return type === 'temaer' ? k.navngirTemaer(null, null, null) : k.skriverFunn(null, null, null)
    const p = Math.round(((f.nr - 1) / f.av) * 100)
    return type === 'temaer' ? k.navngirTemaer(f.nr, f.av, p) : k.skriverFunn(f.nr, f.av, p)
  }
  if (f.fase === 'regner') return k.grupperer(prosent)
  // Laster modellen (første gang fra nettleserens lager, eller lastet ned): forberedelsen før selve jobben.
  if (f.fase === 'laster-modell') return k.forberederTemaer(prosent)
  return type === 'temaer' ? k.forberederNavn(prosent) : k.forberederFunn(prosent)
}
