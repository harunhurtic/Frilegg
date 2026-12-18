// Når teksten i et utsagn med ordtider rettes, skal de nye ordene vises, mens ord som fantes fra før
// beholder tidene sine (og fortsetter å lyse opp mens opptaket spilles). Nye ord får ingen tid
// og lyser ikke opp. Et ord som er endret på samme plass (f.eks. rettet stavemåte) beholder tiden.
export interface OrdMedTid {
  ord: string
  start: number
  slutt: number
  sikkerhet: number
  /** Lagt til ved retting: har ingen egen tid i opptaket, og lyser ikke opp. */
  ny?: boolean
}

const TEGN = /[.,;:!?«»"'()[\]…–—-]/g

function normaliser(ord: string): string {
  const n = ord.toLowerCase().replace(TEGN, '')
  return n.length > 0 ? n : ord
}

export function ordIKTekst(tekst: string): string[] {
  return tekst.split(/\s+/).filter(Boolean)
}

/** Passer de nye ordene i teksten mot de gamle ordene med tider. */
export function avstemOrd(gamle: OrdMedTid[], nyTekst: string): OrdMedTid[] {
  const nye = ordIKTekst(nyTekst)
  const n = gamle.length
  const m = nye.length
  const gNorm = gamle.map((o) => normaliser(o.ord))
  const nNorm = nye.map(normaliser)

  // Lengste felles delfølge av like ord.
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = gNorm[i] === nNorm[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }
  const treff: [number, number][] = []
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (gNorm[i] === nNorm[j]) {
      treff.push([i, j])
      i++
      j++
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) i++
    else j++
  }

  const ut: OrdMedTid[] = []
  let forrigeSlutt = gamle[0]?.start ?? 0

  /** Mellom to treff: like mange gamle og nye ord pares i rekkefølge (endret ord beholder tiden); resten er nytt. */
  function gap(i0: number, i1: number, j0: number, j1: number, nesteStart: number) {
    const antallGamle = i1 - i0
    const antallNye = j1 - j0
    for (let k = 0; k < antallNye; k++) {
      if (k < antallGamle) {
        const g = gamle[i0 + k]
        ut.push({ ...g, ord: nye[j0 + k], ny: undefined })
        forrigeSlutt = g.slutt
      } else {
        ut.push({ ord: nye[j0 + k], start: forrigeSlutt, slutt: Math.min(forrigeSlutt, nesteStart), sikkerhet: 1, ny: true })
      }
    }
  }

  let i = 0
  let j = 0
  for (const [ti, tj] of treff) {
    gap(i, ti, j, tj, gamle[ti].start)
    const g = gamle[ti]
    ut.push({ ...g, ord: nye[tj], ny: undefined })
    forrigeSlutt = g.slutt
    i = ti + 1
    j = tj + 1
  }
  gap(i, n, j, m, Infinity)
  return ut.map((o) => (o.ny ? o : { ord: o.ord, start: o.start, slutt: o.slutt, sikkerhet: o.sikkerhet }))
}
