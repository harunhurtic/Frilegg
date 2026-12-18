// Varsler i hjørnet av skjermen (ferdig transkribering, importert prosjekt). Hvem som helst kan vise ett;
// `Varselstabel` tegner dem. Et varsel kan ha en handling («Åpne») og forsvinner av seg selv etter en stund.
export interface Varsel {
  id: string
  tittel: string
  tekst: string
  /** Rød kant (feil) i stedet for grønn. */
  feil?: boolean
  handling?: { tekst: string; utfor: () => void }
  /** Flere knapper (den første er hovedvalget). Hver lukker varselet. Brukes i stedet for `handling`. */
  handlinger?: { tekst: string; utfor: () => void }[]
  /** Hvor lenge varselet står (ms); standard er VISNINGSTID_MS. */
  varighetMs?: number
}

/** Hvor lenge et varsel står (ms); stolpen nederst i varselet teller ned like lenge. */
export const VISNINGSTID_MS = 30000
let varsler: Varsel[] = []
const lyttere = new Set<() => void>()

function varsle(): void {
  for (const l of lyttere) l()
}

export function hentVarsler(): Varsel[] {
  return varsler
}

export function abonnerPaaVarsler(lytter: () => void): () => void {
  lyttere.add(lytter)
  return () => {
    lyttere.delete(lytter)
  }
}

export function lukkVarsel(id: string): void {
  varsler = varsler.filter((v) => v.id !== id)
  varsle()
}

export function visVarsel(v: Omit<Varsel, 'id'>): string {
  const id = crypto.randomUUID()
  varsler = [...varsler, { ...v, id }]
  varsle()
  return id
}
