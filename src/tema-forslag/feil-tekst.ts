// Den tekniske årsaken til at et forslag feilet, kortet ned til en linje under forklaringen, så det er mulig å si fra om feilen.
export function feilDetalj(e: unknown): string {
  const tekst = e instanceof Error ? e.message : String(e)
  return tekst.replace(/\s+/g, ' ').trim().slice(0, 200)
}
