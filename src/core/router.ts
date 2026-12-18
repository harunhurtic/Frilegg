// Enkel hash-ruting. Brukes i stedet for et rutingbibliotek fordi appen bare
// trenger tre faner pluss dyplenker («vis i transkripsjon på sekund X»), og
// hash-ruting fungerer uten serveroppsett på GitHub Pages (direkte lenker og
// sideoppdatering virker uten at serveren vet om rutene).
import { useCallback, useSyncExternalStore } from 'react'

export const FANER = ['data-og-koding', 'analyse', 'funn', 'rapport'] as const

/** Eldre adresser (før fanene fikk nye navn) peker fortsatt på riktig fane. */
const GAMLE_FANENAVN: Record<string, FaneId> = { transkribering: 'data-og-koding', tematisering: 'analyse' }
export type FaneId = (typeof FANER)[number]

export interface Rute {
  fane: FaneId
  sti: string[]
  parametre: URLSearchParams
}

// useSyncExternalStore sammenligner snapshots med ===, så getSnapshot må
// returnere samme objekt når hash'en er uendret – ellers looper React.
let sisteRåHash: string | undefined
let sisteRute: Rute | undefined

function lesHash(): Rute {
  const rå = window.location.hash
  if (rå === sisteRåHash && sisteRute) return sisteRute

  const utenPrefiks = rå.replace(/^#\/?/, '')
  const [stiDel, parameterDel] = utenPrefiks.split('?')
  const segmenter = stiDel.split('/').filter(Boolean)
  const fane = (FANER.includes(segmenter[0] as FaneId) ? segmenter[0] : GAMLE_FANENAVN[segmenter[0]] ?? FANER[0]) as FaneId

  sisteRåHash = rå
  sisteRute = {
    fane,
    sti: segmenter.slice(1),
    parametre: new URLSearchParams(parameterDel ?? ''),
  }
  return sisteRute
}

function abonnerPaHash(varsle: () => void): () => void {
  window.addEventListener('hashchange', varsle)
  return () => window.removeEventListener('hashchange', varsle)
}

export function naviger(fane: FaneId, sti: string[] = [], parametre?: Record<string, string>): void {
  const stiDel = [fane, ...sti].join('/')
  const sok = parametre ? `?${new URLSearchParams(parametre).toString()}` : ''
  window.location.hash = `/${stiDel}${sok}`
}

export function useRute(): [Rute, (fane: FaneId, sti?: string[], parametre?: Record<string, string>) => void] {
  const rute = useSyncExternalStore(abonnerPaHash, lesHash, lesHash)
  const settRute = useCallback(
    (fane: FaneId, sti?: string[], parametre?: Record<string, string>) => naviger(fane, sti, parametre),
    [],
  )
  return [rute, settRute]
}
