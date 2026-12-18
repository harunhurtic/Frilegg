import { useEffect, useState } from 'react'
import { deltTranskriberingsko, type KoJobb } from './ko'

/** Følger jobbene i den delte transkriberingskøen. */
export function useKoJobber(): KoJobb[] {
  const [jobber, setJobber] = useState<KoJobb[]>([])
  useEffect(() => deltTranskriberingsko.abonner(setJobber), [])
  return jobber
}

/** Teksten som viser hvor langt en jobb har kommet, f.eks. «Transkriberer … 40 %». */
export function koStatusTekst(jobb: KoJobb, tekster: { ventende: string; pauset: string; transkriberer: string; ferdig: string; feil: string }): string {
  const prosent = jobb.status === 'transkriberer' && jobb.fremdrift != null && jobb.fremdrift < 1 ? ` ${Math.round(jobb.fremdrift * 100)} %` : ''
  if (jobb.status === 'ventende' && jobb.pauset) return tekster.pauset
  return `${tekster[jobb.status]}${prosent}`
}
