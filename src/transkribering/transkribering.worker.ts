// Kjører Whisper i en egen worker, slik at siden ikke fryser og slik at en
// mislykket GPU-oppstart kan prøves på nytt i en ny, ren worker (transformers.js
// husker en mislykket første oppstart for resten av sidens levetid).
import { lastTransformers } from './transformers-oppsett'
import { delOppLyd, SAMPLERATE } from './del-lyd'

interface KjorMelding {
  modellId: string
  device: 'webgpu' | 'wasm'
  sprakKode: string | null
  lyd: Float32Array
  /** Hopp over de første bitene (en tidligere kjøring var allerede ferdig med dem). */
  startBit?: number
}

interface AsrResultat {
  chunks?: { text: string; timestamp: [number, number | null] }[]
}

self.onmessage = async (ev: MessageEvent<KjorMelding>) => {
  const { modellId, device, sprakKode, lyd, startBit = 0 } = ev.data
  try {
    const { pipeline } = await lastTransformers()
    const filer = new Map<string, { loaded: number; total: number }>()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const motor = await (pipeline as any)('automatic-speech-recognition', modellId, {
      device,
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
    // Lyden ttas bit for bit (kuttet på stille steder), slik at fremdriften kan vises i prosent.
    self.postMessage({ type: 'fremdrift', fase: 'transkriberer', andel: 0 })
    const grenser = delOppLyd(lyd)
    const antallBiter = grenser.length - 1
    for (let i = startBit; i < antallBiter; i++) {
      const fra = grenser[i]
      const til = grenser[i + 1]
      const forskyvning = fra / SAMPLERATE
      self.postMessage({ type: 'bit', indeks: i, antall: antallBiter, fra, til, total: lyd.length })
      const resultat = (await motor(lyd.subarray(fra, til), {
        language: sprakKode ?? null,
        task: 'transcribe',
        return_timestamps: 'word',
        chunk_length_s: 30,
        stride_length_s: 5,
      })) as AsrResultat | AsrResultat[]
      const enkelt = Array.isArray(resultat) ? resultat[0] : resultat
      const nye = (enkelt.chunks ?? []).map((c) => ({ tekst: c.text, start: c.timestamp[0] + forskyvning, slutt: (c.timestamp[1] ?? c.timestamp[0]) + forskyvning }))
      self.postMessage({ type: 'bitFerdig', nesteBit: i + 1, ord: nye })
      self.postMessage({ type: 'fremdrift', fase: 'transkriberer', andel: til / lyd.length })
    }
    self.postMessage({ type: 'ferdig' })
  } catch (e) {
    self.postMessage({ type: 'feil', melding: e instanceof Error ? e.message : String(e) })
  }
}
