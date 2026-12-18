// Transkribering av en lyd-/videofil lokalt i nettleseren med
// Whisper / NB-Whisper (transformers.js). Lyden dekodes her (mono, 16 kHz) og
// sendes til en egen worker som kjører modellen. Brukes WebGPU, og oppstarten
// feiler, prøves det på nytt med WebAssembly i en ny worker.
import { velgModell, type Modellstorrelse, type Transkriberingssprak } from './modellregister'
import { grupperOrdTilYtringer, type TranskribertOrd } from './ord-til-ytringer'
import { harBrukbarWebgpu } from './transformers-oppsett'
import { FremdriftsJevner } from './fremdrift-jevner'
import { SAMPLERATE } from './del-lyd'
import { estimerTidsbrukSekunder } from './tidsestimat'
import type { TolketTranskripsjon } from '../import/typer'

export { harBrukbarWebgpu }

export interface TranskriberingsFremdrift {
  fase: 'laster-modell' | 'transkriberer'
  /** Hvilken bit av lyden det jobbes med (1-basert), og hvor mange det er. */
  bit?: number
  antallBiter?: number
  /** 0–1 (under transkribering: andelen av lyden som er ferdig), eller null når fasen ikke har noen målbar fremdrift. */
  andel: number | null
}

export interface TranskriberingsOpts {
  sprak: Transkriberingssprak
  storrelse: Modellstorrelse
  onFremdrift?: (f: TranskriberingsFremdrift) => void
  /** Fortsett fra en tidligere kjøring: biter som allerede er ferdige og ordene de ga. */
  gjenopptaFra?: Delresultat
  /** Kalles etter hver ferdige bit, så arbeidet kan lagres og gjenopptas etter en omlasting. */
  onDelresultat?: (d: Delresultat) => void
  /** Stopper arbeidet (pause eller avbryt); det som er ferdig er allerede meldt via onDelresultat. */
  signal?: AbortSignal
}

export class TranskriberingAvbrutt extends Error {
  constructor() {
    super('Transkriberingen ble stoppet.')
    this.name = 'TranskriberingAvbrutt'
  }
}

export interface Delresultat {
  nesteBit: number
  ord: TranskribertOrd[]
}

export function harWebgpu(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator
}

function kjorIWorker(modellId: string, sprakKode: string | null, lyd: Float32Array, device: 'webgpu' | 'wasm', storrelse: Modellstorrelse, opts: TranskriberingsOpts): Promise<TranskribertOrd[]> {
  const onFremdrift = opts.onFremdrift
  const samlet: TranskribertOrd[] = [...(opts.gjenopptaFra?.ord ?? [])]
  return new Promise((resolve, reject) => {
    // Fremdriften meldes bare per ferdige bit; mellom dem regnes den jevnt oppover.
    const lydSekunder = lyd.length / SAMPLERATE
    const forventetMsPerSample = (estimerTidsbrukSekunder(lydSekunder, storrelse, device === 'webgpu') * 1000) / lyd.length
    const jevner = new FremdriftsJevner(lyd.length, forventetMsPerSample)
    let tikker = 0
    const stopp = () => window.clearInterval(tikker)
    const worker = new Worker(new URL('./transkribering.worker.ts', import.meta.url), { type: 'module' })
    const avbryt = () => {
      stopp()
      worker.terminate()
      reject(new TranskriberingAvbrutt())
    }
    if (opts.signal?.aborted) return avbryt()
    opts.signal?.addEventListener('abort', avbryt, { once: true })
    worker.onmessage = (ev: MessageEvent) => {
      const m = ev.data
      if (m.type === 'bit') {
        jevner.hoppTil(m.fra)
        onFremdrift?.({ fase: 'transkriberer', andel: jevner.andel(performance.now()), bit: m.indeks + 1, antallBiter: m.antall })
        if (!tikker) tikker = window.setInterval(() => onFremdrift?.({ fase: 'transkriberer', andel: jevner.andel(performance.now()) }), 400)
        jevner.startBit(m.fra, m.til, performance.now())
      } else if (m.type === 'bitFerdig') {
        samlet.push(...(m.ord as TranskribertOrd[]))
        opts.onDelresultat?.({ nesteBit: m.nesteBit, ord: [...samlet] })
      } else if (m.type === 'fremdrift') {
        if (m.fase === 'transkriberer' && m.andel !== null && m.andel > 0) {
          jevner.ferdigBit(performance.now())
          onFremdrift?.({ fase: 'transkriberer', andel: jevner.andel(performance.now()) })
        } else onFremdrift?.({ fase: m.fase, andel: m.andel })
      } else if (m.type === 'ferdig') {
        stopp()
        worker.terminate()
        resolve(samlet)
      } else if (m.type === 'feil') {
        stopp()
        worker.terminate()
        reject(new Error(m.melding))
      }
    }
    worker.onerror = (e) => {
      stopp()
      worker.terminate()
      reject(new Error(e.message || 'Transkriberingsworkeren stoppet uventet.'))
    }
    // Kopi, så lyden også kan brukes til et nytt forsøk.
    worker.postMessage({ modellId, device, sprakKode, lyd: lyd.slice(), startBit: opts.gjenopptaFra?.nesteBit ?? 0 })
  })
}

/** Dekoder lyd (eller lydsporet i en video) til mono 16 kHz, som Whisper forventer. */
async function dekodTilMonoSekstenKhz(fil: Blob): Promise<Float32Array> {
  const kontekst = new AudioContext({ sampleRate: 16000 })
  try {
    const buffer = await kontekst.decodeAudioData(await fil.arrayBuffer())
    if (buffer.numberOfChannels === 1) return buffer.getChannelData(0).slice()
    const ut = new Float32Array(buffer.length)
    for (let k = 0; k < buffer.numberOfChannels; k++) {
      const data = buffer.getChannelData(k)
      for (let i = 0; i < ut.length; i++) ut[i] += data[i] / buffer.numberOfChannels
    }
    return ut
  } finally {
    void kontekst.close()
  }
}

export async function transkriberMediefil(fil: Blob, opts: TranskriberingsOpts): Promise<TolketTranskripsjon> {
  const { modellId, sprakKode } = velgModell(opts.sprak, opts.storrelse)
  opts.onFremdrift?.({ fase: 'laster-modell', andel: null })
  let lyd: Float32Array
  try {
    lyd = await dekodTilMonoSekstenKhz(fil)
  } catch {
    throw new Error('Nettleseren kunne ikke lese lyden i filen. Prøv en vanlig lyd- eller videofil (mp3, wav, m4a, mp4, webm).')
  }
  let ord: TranskribertOrd[]
  if (await harBrukbarWebgpu()) {
    try {
      ord = await kjorIWorker(modellId, sprakKode, lyd, 'webgpu', opts.storrelse, opts)
    } catch (feil) {
      if (feil instanceof TranskriberingAvbrutt) throw feil
      // GPU-oppstart feilet: ny, ren worker med WebAssembly.
      ord = await kjorIWorker(modellId, sprakKode, lyd, 'wasm', opts.storrelse, opts)
    }
  } else {
    ord = await kjorIWorker(modellId, sprakKode, lyd, 'wasm', opts.storrelse, opts)
  }
  opts.onFremdrift?.({ fase: 'transkriberer', andel: 1 })
  return grupperOrdTilYtringer(ord)
}
