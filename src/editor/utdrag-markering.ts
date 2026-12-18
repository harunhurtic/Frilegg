// Finner de kodede utdragene i teksten til et utsagn, slik at de kan
// markeres direkte i transkripsjonen med kodens farge.
import type { KodeKort } from '../data/segment-repo'

export interface Utdrag {
  id: string
  tekstutdrag: string
  koder: KodeKort[]
}

export interface Tekstdel {
  tekst: string
  /** Kodene som gjelder for denne delen (tom = ikke kodet). */
  koder: KodeKort[]
  segmentIder: string[]
}

function normaliser(tekst: string): string {
  return tekst.replace(/\s+/g, ' ')
}

/** Posisjonen til utdraget i teksten (første forekomst), eller null hvis det ikke finnes lenger (teksten er rettet). */
export function finnUtdrag(tekst: string, utdrag: string): { start: number; slutt: number } | null {
  const mal = utdrag.trim()
  if (!mal) return null
  const direkte = tekst.indexOf(mal)
  if (direkte >= 0) return { start: direkte, slutt: direkte + mal.length }
  // Ulik avstand mellom ord: sammenlign med normalisert mellomrom.
  const ord = normaliser(mal).split(' ').map((o) => o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const treff = new RegExp(ord.join('\\s+')).exec(tekst)
  return treff ? { start: treff.index, slutt: treff.index + treff[0].length } : null
}

/** Deler teksten i biter, der hver bit vet hvilke koder (fra hvilke utdrag) som dekker den. */
export function delTekst(tekst: string, utdrag: Utdrag[]): Tekstdel[] {
  const funnet = utdrag.map((u) => ({ u, pos: finnUtdrag(tekst, u.tekstutdrag) })).filter((x): x is { u: Utdrag; pos: { start: number; slutt: number } } => x.pos !== null)
  if (funnet.length === 0) return [{ tekst, koder: [], segmentIder: [] }]
  const grenser = [...new Set([0, tekst.length, ...funnet.flatMap((f) => [f.pos.start, f.pos.slutt])])].sort((a, b) => a - b)
  const deler: Tekstdel[] = []
  for (let i = 0; i < grenser.length - 1; i++) {
    const [a, b] = [grenser[i], grenser[i + 1]]
    if (a === b) continue
    const dekkende = funnet.filter((f) => f.pos.start <= a && f.pos.slutt >= b)
    const koder = new Map<string, KodeKort>()
    for (const f of dekkende) for (const k of f.u.koder) koder.set(k.id, k)
    const bit: Tekstdel = { tekst: tekst.slice(a, b), koder: [...koder.values()], segmentIder: dekkende.map((f) => f.u.id) }
    const forrige = deler[deler.length - 1]
    if (forrige && forrige.koder.length === 0 && bit.koder.length === 0) forrige.tekst += bit.tekst
    else deler.push(bit)
  }
  return deler
}
