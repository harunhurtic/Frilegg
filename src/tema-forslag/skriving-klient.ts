// Ber språkmodellen om svar på en liste oppgaver: fra modellen i en worker (på GPU), eller (bare i
// tester) fra en enkel lokal motor som ikke trenger modellen.
import { harBrukbarWebgpu } from '../transkribering/transformers-oppsett'
import { Avbrutt, TEST_TEMAFORSLAG_NOKKEL, type Fase, type Fremdrift } from './embedding-klient'
import type { Oppgave } from './skriving'

function erTestmodus(): boolean {
  try {
    return localStorage.getItem(TEST_TEMAFORSLAG_NOKKEL) === '1'
  } catch {
    return false
  }
}

/** Bare for tester: et fast, forutsigbart svar i riktig format. Temanavnet har med første kodenavn, så testene kan se at navnet er laget. */
export function testSvar(o: Oppgave): string {
  if (o.type === 'temanavn') {
    const forste = o.melding.match(/^- ([^:\n]+)/m)?.[1] ?? 'ukjent'
    return `Nytt tema om ${forste.toLowerCase()}`
  }
  const tema = o.melding.match(/^Tema: (.+)$/m)?.[1] ?? 'temaet'
  // Funn som allerede finnes nevnes i oppgaven; da gir den enkle motoren et annet funn (første og andre omgang, og senere forsøk).
  const finnes = (o.melding.match(/^- Funn om .+$|^- Mer om .+$/gm) ?? []).length
  if (finnes >= 2) return 'Beklager, jeg har ikke flere funn.'
  return `Tittel: ${finnes === 0 ? 'Funn om' : 'Mer om'} ${tema}\nOppsummering: Deltakerne snakker om ${tema}. Det går igjen i flere intervjuer.\nTiltakstittel: Se nærmere på ${tema}\nTiltaksbeskrivelse: Gå gjennom sitatene om ${tema} og vurder hva som bør endres.`
}

/** Nettleseren har ikke GPU-støtte (WebGPU), som språkmodellen trenger. */
export class IngenGpu extends Error {}

function kjorIWorker(oppgaver: Oppgave[], onFremdrift: (f: Fremdrift) => void, signal?: AbortSignal): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./skriving.worker.ts', import.meta.url), { type: 'module' })
    const rydd = () => worker.terminate()
    signal?.addEventListener('abort', () => {
      rydd()
      reject(new Avbrutt())
    })
    worker.onmessage = (ev: MessageEvent<{ type: string; fase?: Fase; andel?: number | null; nr?: number; av?: number; svar?: string[]; melding?: string }>) => {
      const m = ev.data
      if (m.type === 'fremdrift') onFremdrift({ fase: m.fase!, andel: m.andel ?? null, nr: m.nr, av: m.av })
      else if (m.type === 'ferdig') {
        rydd()
        resolve(m.svar!)
      } else if (m.type === 'feil') {
        rydd()
        reject(new Error(m.melding))
      }
    }
    worker.onerror = (e) => {
      rydd()
      reject(new Error(e.message || 'Språkmodellen kunne ikke startes'))
    }
    worker.postMessage({ oppgaver })
  })
}

export async function skrivSvar(oppgaver: Oppgave[], onFremdrift: (f: Fremdrift) => void, signal?: AbortSignal): Promise<string[]> {
  if (oppgaver.length === 0) return []
  if (erTestmodus()) {
    onFremdrift({ fase: 'laster-skrivemodell', andel: 1 })
    const svar: string[] = []
    for (let i = 0; i < oppgaver.length; i++) {
      await new Promise((r) => window.setTimeout(r, 150))
      if (signal?.aborted) throw new Avbrutt()
      onFremdrift({ fase: 'skriver', andel: i / oppgaver.length, nr: i + 1, av: oppgaver.length })
      svar.push(testSvar(oppgaver[i]))
    }
    return svar
  }
  // Språkmodellen er kvantisert og kan bare kjøres på GPU (WebGPU) i nettleseren; uten det kan den ikke brukes.
  if (!(await harBrukbarWebgpu())) throw new IngenGpu()
  // En mislykket GPU-oppstart kan skyldes at GPU-en var opptatt eller ble tilbakestilt; en ny, ren worker prøves én gang til før vi gir opp.
  try {
    return await kjorIWorker(oppgaver, onFremdrift, signal)
  } catch (e) {
    if (e instanceof Avbrutt) throw e
    console.warn('KI-modellen feilet, prøver på nytt:', e)
    return kjorIWorker(oppgaver, onFremdrift, signal)
  }
}
