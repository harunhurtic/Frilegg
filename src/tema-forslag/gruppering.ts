// Gruppering av koder som ligner hverandre, ut fra vektorer (tall som beskriver hva en tekst handler om). Ingen tekst genereres: kodene som
// ligger nærmest hverandre havner i samme gruppe. Vektorene forutsettes normalisert (lengde 1), så prikkproduktet er kosinuslikheten.

export function likhet(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i]
  return sum
}

/** Gjennomsnittsvektor, normalisert til lengde 1. Vektene gir hvor mye hver vektor teller. */
export function normalisertSnitt(vektorer: ArrayLike<number>[], vekter?: number[]): number[] {
  const lengde = vektorer[0]?.length ?? 0
  const snitt = new Array<number>(lengde).fill(0)
  vektorer.forEach((v, i) => {
    const vekt = vekter?.[i] ?? 1
    for (let d = 0; d < lengde; d++) snitt[d] += v[d] * vekt
  })
  const norm = Math.sqrt(snitt.reduce((s, x) => s + x * x, 0)) || 1
  return snitt.map((x) => x / norm)
}

/**
 * Trekker fra gjennomsnittet av alle vektorene og normaliserer på nytt. Vektorer fra en språkmodell ligger tett sammen (alle tekster ligner litt på alle
 * andre); uten dette blir forskjellene mellom kodene så små at grupperingen lett samler nesten alt i én stor gruppe.
 */
export function sentrer(vektorer: ArrayLike<number>[]): number[][] {
  if (vektorer.length < 2) return vektorer.map((v) => Array.from(v))
  const snitt = Array.from(vektorer[0], () => 0)
  for (const v of vektorer) for (let d = 0; d < snitt.length; d++) snitt[d] += v[d] / vektorer.length
  return vektorer.map((v) => normalisertSnitt([Array.from(v, (x, d) => x - snitt[d])]))
}

/**
 * Slår sammen de to gruppene som ligner mest (gjennomsnittlig likhet mellom alle par), om og om igjen, til det er `antall` grupper igjen.
 * Gir gruppene som lister av indekser, største gruppe først, og indeksene i hver gruppe i opprinnelig rekkefølge.
 */
export function grupper(vektorer: ArrayLike<number>[], antall: number): number[][] {
  const n = vektorer.length
  if (n === 0) return []
  const mal = Math.max(1, Math.min(antall, n))
  const sim: number[][] = vektorer.map((a, i) => vektorer.map((b, j) => (i === j ? 1 : likhet(a, b))))
  let grupper: number[][] = vektorer.map((_, i) => [i])
  const snittLikhet = (a: number[], b: number[]) => {
    let sum = 0
    for (const i of a) for (const j of b) sum += sim[i][j]
    return sum / (a.length * b.length)
  }
  while (grupper.length > mal) {
    let beste = -Infinity
    let bi = 0
    let bj = 1
    for (let i = 0; i < grupper.length; i++) {
      for (let j = i + 1; j < grupper.length; j++) {
        const l = snittLikhet(grupper[i], grupper[j])
        if (l > beste) {
          beste = l
          bi = i
          bj = j
        }
      }
    }
    const slaatt = [...grupper[bi], ...grupper[bj]].sort((x, y) => x - y)
    grupper = grupper.filter((_, k) => k !== bi && k !== bj)
    grupper.push(slaatt)
  }
  return grupper.sort((a, b) => b.length - a.length || a[0] - b[0])
}

/** Indeksen (blant medlemmene) til den som ligner mest på de andre i gruppen, altså den som ligger nærmest midten. */
export function sentralIndeks(medlemmer: number[], vektorer: ArrayLike<number>[]): number {
  let beste = medlemmer[0]
  let besteSum = -Infinity
  for (const i of medlemmer) {
    let sum = 0
    for (const j of medlemmer) if (i !== j) sum += likhet(vektorer[i], vektorer[j])
    if (sum > besteSum) {
      besteSum = sum
      beste = i
    }
  }
  return beste
}

/** Hvor godt en inndeling i grupper passer (silhuettmål, -1 til 1): høyt når hver kode ligner sin egen gruppe mer enn nærmeste andre gruppe. */
export function silhuett(vektorer: ArrayLike<number>[], grupper: number[][]): number {
  const n = vektorer.length
  if (n < 2 || grupper.length < 2) return -1
  const avstand = (i: number, j: number) => 1 - likhet(vektorer[i], vektorer[j])
  let sum = 0
  for (const g of grupper) {
    for (const i of g) {
      if (g.length === 1) continue // en kode alene får verdi 0
      const a = g.filter((j) => j !== i).reduce((s, j) => s + avstand(i, j), 0) / (g.length - 1)
      const b = Math.min(...grupper.filter((h) => h !== g).map((h) => h.reduce((s, j) => s + avstand(i, j), 0) / h.length))
      sum += (b - a) / Math.max(a, b, 1e-9)
    }
  }
  return sum / n
}

/**
 * Velger selv hvor mange temaer som passer best med kodene: prøver 2 til 12 grupper (høyst halvparten så mange som koder) og tar inndelingen
 * som skiller kodene best (høyest silhuettmål). Gir 0 når det er for få koder (under fire) til å gruppere.
 */
export function velgAntallTemaer(vektorer: ArrayLike<number>[]): number {
  const n = vektorer.length
  if (n < 4) return 0
  let beste = 2
  let besteVerdi = -Infinity
  for (let k = 2; k <= Math.max(2, Math.min(12, Math.floor(n / 2))); k++) {
    const verdi = silhuett(vektorer, grupper(vektorer, k))
    if (verdi > besteVerdi + 1e-9) {
      besteVerdi = verdi
      beste = k
    }
  }
  return beste
}
