// Modellvalg for lokal transkribering. NB-Whisper (Nasjonalbiblioteket)
// brukes for bokmål/nynorsk, standard flerspråklig Whisper for engelsk og
// automatisk språkgjenkjenning.
// Modell-id-ene er transformers.js-kompatible ONNX-konverteringer (Xenova-
// navnerommet) på Hugging Face Hub.
export type Transkriberingssprak = 'bokmaal' | 'nynorsk' | 'engelsk' | 'automatisk'
export type Modellstorrelse = 'tiny' | 'base' | 'small' | 'medium'

export interface Modellvalg {
  modellId: string
  /** `language`-parameteren til Whisper sin generate(); null = automatisk språkgjenkjenning. */
  sprakKode: string | null
  /** Grovt anslag i MB for en q8-kvantisert modell, til anslaget over nedlastingsstørrelse — ikke målt. */
  anslattStorrelseMb: number
}

const NB_WHISPER: Record<Modellstorrelse, string> = {
  tiny: 'Xenova/nb-whisper-tiny-beta',
  base: 'Xenova/nb-whisper-base-beta',
  small: 'Xenova/nb-whisper-small-beta',
  medium: 'Xenova/nb-whisper-medium-beta',
}

const WHISPER: Record<Modellstorrelse, string> = {
  tiny: 'Xenova/whisper-tiny',
  base: 'Xenova/whisper-base',
  small: 'Xenova/whisper-small',
  medium: 'Xenova/whisper-medium',
}

const ANSLATT_STORRELSE_MB: Record<Modellstorrelse, number> = {
  tiny: 45,
  base: 80,
  small: 250,
  medium: 800,
}

export const MODELLSTORRELSER: Modellstorrelse[] = ['tiny', 'base', 'small', 'medium']
export const TRANSKRIBERINGSSPRAK: Transkriberingssprak[] = ['bokmaal', 'nynorsk', 'engelsk', 'automatisk']

export function velgModell(sprak: Transkriberingssprak, storrelse: Modellstorrelse): Modellvalg {
  const anslattStorrelseMb = ANSLATT_STORRELSE_MB[storrelse]
  if (sprak === 'bokmaal') return { modellId: NB_WHISPER[storrelse], sprakKode: 'no', anslattStorrelseMb }
  if (sprak === 'nynorsk') return { modellId: NB_WHISPER[storrelse], sprakKode: 'nn', anslattStorrelseMb }
  if (sprak === 'engelsk') return { modellId: WHISPER[storrelse], sprakKode: 'en', anslattStorrelseMb }
  return { modellId: WHISPER[storrelse], sprakKode: null, anslattStorrelseMb }
}

/** Alle modell-id-er appen kan laste ned, til innstillingspanelets modell-liste. */
export function alleModellIder(): string[] {
  return [...Object.values(NB_WHISPER), ...Object.values(WHISPER)]
}
