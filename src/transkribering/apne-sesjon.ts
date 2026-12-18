// «Åpne» i varselet om ferdig transkribering: husker hvilket intervju som skal åpnes, til fanen
// «Data og koding» for riktig prosjekt er klar og kan ta det imot.
let onsket: { prosjektId: string; sesjonId: string } | null = null
const lyttere = new Set<() => void>()

export function onskSesjon(prosjektId: string, sesjonId: string): void {
  onsket = { prosjektId, sesjonId }
  for (const l of lyttere) l()
}

/** Henter (og nullstiller) det ønskede intervjuet hvis det hører til prosjektet. */
export function taOnsketSesjon(prosjektId: string): string | null {
  if (!onsket || onsket.prosjektId !== prosjektId) return null
  const id = onsket.sesjonId
  onsket = null
  return id
}

export function harOnsketSesjon(prosjektId: string): boolean {
  return onsket?.prosjektId === prosjektId
}

export function abonnerPaaOnsketSesjon(lytter: () => void): () => void {
  lyttere.add(lytter)
  return () => {
    lyttere.delete(lytter)
  }
}
