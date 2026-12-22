// Kjører språkmodellen som skriver (temanavn og funnutkast) i en egen worker, så siden ikke fryser. Modellen lastes ned fra Hugging Face første gang
// og lagres lokalt i nettleseren. Ingen tekst sendes noe sted; oppgavene og svarene blir i nettleseren.
import { lastTransformers } from '../transkribering/transformers-oppsett'
import { SKRIVEMODELL, type Oppgave } from './skriving'

interface Melding {
  oppgaver: Oppgave[]
}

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
  return (pipeline as any)('text-generation', SKRIVEMODELL, {
    // Modellen er kvantisert (q4), og onnxruntime-web kan bare kjøre den på GPU (WebGPU).
    device: 'webgpu',
    dtype: 'q4',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    progress_callback: (d: any) => {
      if (d.status === 'progress' && d.file) {
        filer.set(d.file, { loaded: d.loaded ?? 0, total: d.total ?? 0 })
        const sum = [...filer.values()].reduce((s, f) => ({ loaded: s.loaded + f.loaded, total: s.total + f.total }), { loaded: 0, total: 0 })
        self.postMessage({ type: 'fremdrift', fase: 'laster-skrivemodell', andel: sum.total > 0 ? sum.loaded / sum.total : null })
      }
    },
  })
}

self.onmessage = async (ev: MessageEvent<Melding>) => {
  try {
    const { oppgaver } = ev.data
    const motor = await hentMotor()
    const svar: string[] = []
    for (let i = 0; i < oppgaver.length; i++) {
      self.postMessage({ type: 'fremdrift', fase: 'skriver', andel: i / oppgaver.length, nr: i + 1, av: oppgaver.length })
      const samtale = [...(oppgaver[i].eksempler ?? []).flatMap((e) => [{ role: 'user', content: e.melding }, { role: 'assistant', content: e.svar }]), { role: 'user', content: oppgaver[i].melding }]
      const ut = await motor(samtale, { max_new_tokens: oppgaver[i].maksTokens, do_sample: false })
      svar.push(String(ut[0].generated_text.at(-1).content ?? ''))
    }
    self.postMessage({ type: 'ferdig', svar })
  } catch (e) {
    self.postMessage({ type: 'feil', melding: e instanceof Error ? e.message : String(e) })
  }
}
