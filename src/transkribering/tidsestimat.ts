// Estimat for tidsbruk før transkribering starter. Faktorene under er
// en ikke-målt tommelfingerregel (sekunder prosessering per sekund lyd), ikke
// en målt gjennomstrømning. Oppdateres når reell maskinvare er testet.
import type { Modellstorrelse } from './modellregister'

const FAKTOR_WEBGPU: Record<Modellstorrelse, number> = { tiny: 0.08, base: 0.12, small: 0.25, medium: 0.5 }
const FAKTOR_CPU: Record<Modellstorrelse, number> = { tiny: 0.3, base: 0.5, small: 1.2, medium: 3 }

export function estimerTidsbrukSekunder(varighetSekunder: number, storrelse: Modellstorrelse, harWebgpu: boolean): number {
  const faktor = (harWebgpu ? FAKTOR_WEBGPU : FAKTOR_CPU)[storrelse]
  return Math.max(5, Math.round(varighetSekunder * faktor))
}
