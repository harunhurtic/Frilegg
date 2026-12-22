// Regner ut vektorene (hva hver tekst handler om) med en liten flerspråklig språkmodell i en egen worker, så siden ikke fryser. Modellen lastes ned
// fra Hugging Face første gang og lagres lokalt i nettleseren (samme lager som talemodellene). Ingen tekst sendes noe sted.
import { lastTransformers } from '../transkribering/transformers-oppsett'
import { TEMAFORSLAG_MODELL } from './forslag'

interface Melding {
  tekster: string[]
}

const BIT = 8

// Modellen leses inn én gang og beholdes så lenge workeren lever, så neste forslag slipper å laste den på nytt.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let motorLofte: Promise<any> | null = null

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function hentMotor(): Promise<any> {
  if (!motorLofte) {
    motorLofte = lastMotor().catch((e) => {
      motorLofte = null
      throw e
    })
  }
  return motorLofte
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function lastMotor(): Promise<any> {
  const { pipeline } = await lastTransformers()
  const filer = new Map<string, { loaded: number; total: number }>()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (pipeline as any)('feature-extraction', TEMAFORSLAG_MODELL, {
    device: 'wasm',
    dtype: 'q8',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    progress_callback: (d: any) => {
      if (d.status === 'progress' && d.file) {
        filer.set(d.file, { loaded: d.loaded ?? 0, total: d.total ?? 0 })
        const sum = [...filer.values()].reduce((s, f) => ({ loaded: s.loaded + f.loaded, total: s.total + f.total }), { loaded: 0, total: 0 })
        self.postMessage({ type: 'fremdrift', fase: 'laster-modell', andel: sum.total > 0 ? sum.loaded / sum.total : null })
      }
    },
  })
}

self.onmessage = async (ev: MessageEvent<Melding>) => {
  try {
    const motor = await hentMotor()
    const { tekster } = ev.data
    const vektorer: number[][] = []
    self.postMessage({ type: 'fremdrift', fase: 'regner', andel: 0 })
    for (let i = 0; i < tekster.length; i += BIT) {
      const bit = tekster.slice(i, i + BIT)
      const ut = await motor(bit, { pooling: 'mean', normalize: true })
      vektorer.push(...(ut.tolist() as number[][]))
      self.postMessage({ type: 'fremdrift', fase: 'regner', andel: Math.min(1, (i + bit.length) / tekster.length) })
    }
    self.postMessage({ type: 'ferdig', vektorer })
  } catch (e) {
    self.postMessage({ type: 'feil', melding: e instanceof Error ? e.message : String(e) })
  }
}
