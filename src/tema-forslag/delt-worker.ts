// En worker som blir stående mellom forslagene, så KI-modellen ikke må leses inn i minnet (og, for skrivemodellen, til GPU-en) på nytt hver gang. Den
// stoppes etter en stund uten bruk, så minnet frigjøres. Oppgavene kjøres én om gangen i en kø.

export class Avbrutt extends Error {}

type Haandterer<T> = (melding: any, ferdig: (verdi: T) => void, feil: (e: Error) => void) => void // eslint-disable-line @typescript-eslint/no-explicit-any

const LEDIG_MS = 5 * 60_000

export function lagDeltWorker(opprett: () => Worker, ledigMs = LEDIG_MS) {
  let worker: Worker | null = null
  let timer: number | undefined
  let kø: Promise<unknown> = Promise.resolve()

  function stopp() {
    window.clearTimeout(timer)
    worker?.terminate()
    worker = null
  }

  function kjor<T>(melding: unknown, haandter: Haandterer<T>, signal?: AbortSignal): Promise<T> {
    const oppgave = kø.then(
      () =>
        new Promise<T>((resolve, reject) => {
          window.clearTimeout(timer)
          if (signal?.aborted) {
            reject(new Avbrutt())
            return
          }
          if (!worker) worker = opprett()
          const w = worker
          const avbryt = () => {
            stopp()
            reject(new Avbrutt())
          }
          signal?.addEventListener('abort', avbryt, { once: true })
          const rydd = () => signal?.removeEventListener('abort', avbryt)
          w.onmessage = (ev) =>
            haandter(
              ev.data,
              (verdi) => {
                rydd()
                timer = window.setTimeout(stopp, ledigMs)
                resolve(verdi)
              },
              (e) => {
                rydd()
                stopp()
                reject(e)
              },
            )
          w.onerror = (e) => {
            rydd()
            stopp()
            reject(new Error(e.message || 'KI-modellen kunne ikke startes'))
          }
          w.postMessage(melding)
        }),
    )
    kø = oppgave.catch(() => undefined)
    return oppgave
  }

  return { kjor, stopp }
}
