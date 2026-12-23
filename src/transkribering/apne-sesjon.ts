// «Åpne» i varselet om ferdig transkribering: husker hvilket intervju som skal åpnes, til fanen
// «Data og koding» for riktig prosjekt er klar og kan ta det imot.
let onsket: { prosjektId: string; sesjonId: string; segmentId: string | null } | null = null
const lyttere = new Set<() => void>()

/** `segmentId`: går editoren rett til det kodede sitatet (utsagnet det begynner i). */
export function onskSesjon(prosjektId: string, sesjonId: string, segmentId: string | null = null): void {
  onsket = { prosjektId, sesjonId, segmentId }
  for (const l of lyttere) l()
}

/** Henter (og nullstiller) det ønskede intervjuet hvis det hører til prosjektet. */
export function taOnsketSesjon(prosjektId: string): { sesjonId: string; segmentId: string | null } | null {
  if (!onsket || onsket.prosjektId !== prosjektId) return null
  const ut = { sesjonId: onsket.sesjonId, segmentId: onsket.segmentId }
  onsket = null
  return ut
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
