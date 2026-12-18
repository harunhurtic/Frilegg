// Modellen lastes ned ved første bruk og lagres lokalt av
// transformers.js selv, via Cache Storage API-en under nøkkelen
// "transformers-cache" (bekreftet i bibliotekets kildekode). Denne modulen
// lister og sletter de nedlastede filene derfra, til et innstillingspanel
// (modellene kan slettes fra innstillinger).
const CACHE_NAVN = 'transformers-cache'

export interface LagretModell {
  modellId: string
  antallFiler: number
  storrelseBytes: number
}

export function modellIdFraUrl(url: string): string | null {
  const treff = url.match(/huggingface\.co\/([^/]+\/[^/]+)\//)
  return treff ? treff[1] : null
}

async function apneCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null
  return caches.open(CACHE_NAVN)
}

export async function listLagredeModeller(): Promise<LagretModell[]> {
  const cache = await apneCache()
  if (!cache) return []
  const forespørsler = await cache.keys()
  const kart = new Map<string, LagretModell>()
  for (const req of forespørsler) {
    const modellId = modellIdFraUrl(req.url)
    if (!modellId) continue
    const svar = await cache.match(req)
    const storrelse = Number(svar?.headers.get('content-length') ?? 0)
    const eksisterende = kart.get(modellId) ?? { modellId, antallFiler: 0, storrelseBytes: 0 }
    kart.set(modellId, {
      modellId,
      antallFiler: eksisterende.antallFiler + 1,
      storrelseBytes: eksisterende.storrelseBytes + storrelse,
    })
  }
  return [...kart.values()]
}

export async function slettLagretModell(modellId: string): Promise<void> {
  const cache = await apneCache()
  if (!cache) return
  const forespørsler = await cache.keys()
  for (const req of forespørsler) {
    if (modellIdFraUrl(req.url) === modellId) await cache.delete(req)
  }
}
