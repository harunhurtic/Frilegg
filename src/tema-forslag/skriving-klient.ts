// Ber språkmodellen om svar på en liste oppgaver: fra modellen i en worker (på GPU), eller (bare i
// tester) fra en enkel lokal motor som ikke trenger modellen.
import { harBrukbarWebgpu } from '../transkribering/transformers-oppsett'
import { TEST_TEMAFORSLAG_NOKKEL, type Fase, type Fremdrift } from './embedding-klient'
import { Avbrutt, lagDeltWorker } from './delt-worker'
import type { Oppgave } from './skriving'

function erTestmodus(): boolean {
  try {
    return localStorage.getItem(TEST_TEMAFORSLAG_NOKKEL) === '1'
  } catch {
    return false
  }
}

/** Bare for tester: faste, forutsigbare svar i riktig format. */
export function testSvar(o: Oppgave): string {
  if (o.type === 'temanavn') {
    const forste = o.melding.match(/^- ([^:\n]+)/m)?.[1] ?? 'ukjent'
    return `Nytt tema om ${forste.toLowerCase()}`
  }
  if (o.type === 'funnplan') {
    // Ett funn per tema, og (med flere temaer) ett funn som samler alle. Funn som allerede finnes, foreslås ikke på nytt.
    const finnes = new Set((o.melding.match(/^- (.+)$/gm) ?? []).map((l) => l.slice(2).trim()))
    const temaer = [...o.melding.matchAll(/^(\d+)\. ([^(\n]+?)(?: \(|$)/gm)].map((m) => ({ nr: m[1], navn: m[2].trim() }))
    const linjer = temaer.map((t) => `Funn: Funn om ${t.navn} | Temaer: ${t.nr}`)
    if (temaer.length >= 2) linjer.push(`Funn: Samlet funn om ${temaer.map((t) => t.navn).join(' og ')} | Temaer: ${temaer.map((t) => t.nr).join(', ')}`)
    return linjer.filter((l) => !finnes.has(l.slice(6, l.indexOf(' |')))).join('\n') || 'Ingen nye funn.'
  }
  const tittel = o.melding.match(/^Funn \(arbeidstittel\): (.+)$/m)?.[1] ?? 'Funn'
  return `Tittel: ${tittel}\nOppsummering: Deltakerne snakker om ${tittel.toLowerCase()}. Det går igjen i flere intervjuer.\nTiltakstittel: Se nærmere på dette\nTiltaksbeskrivelse: Gå gjennom sitatene og vurder hva som bør endres.`
}

/** Nettleseren har ikke GPU-støtte (WebGPU), som språkmodellen trenger. */
export class IngenGpu extends Error {}

const skrivWorker = lagDeltWorker(() => new Worker(new URL('./skriving.worker.ts', import.meta.url), { type: 'module' }))

function kjorIWorker(oppgaver: Oppgave[], onFremdrift: (f: Fremdrift) => void, signal?: AbortSignal): Promise<string[]> {
  return skrivWorker.kjor<string[]>(
    { oppgaver },
    (m, ferdig, feil) => {
      if (m.type === 'fremdrift') onFremdrift({ fase: m.fase as Fase, andel: m.andel ?? null, nr: m.nr, av: m.av })
      else if (m.type === 'ferdig') ferdig(m.svar)
      else if (m.type === 'feil') feil(new Error(m.melding))
    },
    signal,
  )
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
