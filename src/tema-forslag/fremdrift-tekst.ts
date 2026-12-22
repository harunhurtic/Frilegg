// Teksten på knappen mens et forslag lages: hva som faktisk skjer nå (forbereder, grupperer, navngir/skriver, legger til), og hvor langt jobben er kommet
// i alt (prosent). Under «Foreslå funn» planlegges først hvilke funn det blir; da er antallet kjent, og «Skriver funn» sier «x av y».
import { t } from '../i18n'
import type { Fremdrift } from './embedding-klient'

export type Forslagstype = 'temaer' | 'funn'

/** Hvor langt jobben er kommet i alt (0–100): hver fase har sin del av strekningen, og prosenten bare øker. */
export function totalProsent(f: Fremdrift, type: Forslagstype): number {
  const del = (fra: number, til: number, andel: number | null) => Math.round(fra + (til - fra) * Math.min(1, Math.max(0, andel ?? 0)))
  const skriverAndel = f.nr && f.av ? (f.nr - 1) / f.av : 0
  if (type === 'temaer') {
    if (f.fase === 'laster-modell') return del(0, 20, f.andel)
    if (f.fase === 'regner') return del(20, 40, f.andel)
    if (f.fase === 'laster-skrivemodell') return del(40, 55, f.andel)
    if (f.fase === 'skriver') return del(55, 95, skriverAndel)
    return 97
  }
  if (f.fase === 'laster-skrivemodell') return del(0, 20, f.andel)
  if (f.fase === 'planlegger') return 30
  if (f.fase === 'skriver') return del(35, 95, skriverAndel)
  return 97
}

function beskrivelse(f: Fremdrift, type: Forslagstype): string {
  const k = t.forslagFremdrift
  if (f.fase === 'lagrer') return type === 'temaer' ? k.leggerTilTemaer : k.leggerTilFunn
  if (f.fase === 'planlegger') return k.planleggerFunn
  if (f.fase === 'skriver') return type === 'temaer' ? k.navngirTemaer(f.nr ?? null, f.av ?? null) : k.skriverFunn(f.nr ?? null, f.av ?? null)
  if (f.fase === 'regner') return k.grupperer
  if (f.fase === 'laster-modell') return k.forberederTemaer
  return type === 'temaer' ? k.forberederNavn : k.forberederFunn
}

export function fremdriftTekst(f: Fremdrift, type: Forslagstype): string {
  return `${beskrivelse(f, type)} · ${totalProsent(f, type)} %`
}
