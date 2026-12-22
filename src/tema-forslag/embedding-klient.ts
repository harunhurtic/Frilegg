// Henter vektorene for en liste tekster: fra modellen i en worker, eller (bare i tester) fra en enkel lokal motor som ikke trenger modellen.
import { normalisertSnitt } from './gruppering'
import { Avbrutt, lagDeltWorker } from './delt-worker'

export type Fase = 'laster-modell' | 'regner' | 'laster-skrivemodell' | 'planlegger' | 'skriver' | 'lagrer'
export interface Fremdrift {
  fase: Fase
  /** 0–1, eller null når det ikke er kjent. */
  andel: number | null
  /** Under skriving: hvilken oppgave av hvor mange. */
  nr?: number
  av?: number
}

/** Bare for tester: `localStorage['frilegg:test-temaforslag'] = '1'` bruker en enkel motor (tegngrupper) i stedet for å laste ned modellen. */
export const TEST_TEMAFORSLAG_NOKKEL = 'frilegg:test-temaforslag'

function erTestmodus(): boolean {
  try {
    return localStorage.getItem(TEST_TEMAFORSLAG_NOKKEL) === '1'
  } catch {
    return false
  }
}

/** Enkel motor: tekster som deler tegngrupper (trigrammer) av ord får lignende vektorer. */
export function testVektor(tekst: string): number[] {
  const DIM = 128
  const v = new Array<number>(DIM).fill(0)
  const ren = tekst.toLowerCase()
  for (const ord of ren.split(/[^\p{L}\p{N}]+/u).filter((o) => o.length > 2)) {
    const med = `^${ord}$`
    for (let i = 0; i + 3 <= med.length; i++) {
      let h = 0
      for (const ch of med.slice(i, i + 3)) h = (h * 31 + ch.charCodeAt(0)) >>> 0
      v[h % DIM] += 1
    }
  }
  return normalisertSnitt([v])
}

export { Avbrutt }

const embeddingWorker = lagDeltWorker(() => new Worker(new URL('./embedding.worker.ts', import.meta.url), { type: 'module' }))

export function beregnVektorer(tekster: string[], onFremdrift: (f: Fremdrift) => void, signal?: AbortSignal): Promise<number[][]> {
  if (erTestmodus()) {
    return new Promise((resolve, reject) => {
      onFremdrift({ fase: 'laster-modell', andel: 1 })
      const id = window.setTimeout(() => {
        onFremdrift({ fase: 'regner', andel: 1 })
        resolve(tekster.map(testVektor))
      }, 300)
      signal?.addEventListener('abort', () => {
        window.clearTimeout(id)
        reject(new Avbrutt())
      })
    })
  }
  return embeddingWorker.kjor<number[][]>(
    { tekster },
    (m, ferdig, feil) => {
      if (m.type === 'fremdrift') onFremdrift({ fase: m.fase as Fase, andel: m.andel ?? null })
      else if (m.type === 'ferdig') ferdig(m.vektorer)
      else if (m.type === 'feil') feil(new Error(m.melding))
    },
    signal,
  )
}
