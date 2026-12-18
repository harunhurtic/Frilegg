import { useEffect, useState } from 'react'
import { hentProsjekter } from '../data/prosjekt-repo'

/** Navnene på alle prosjekter (id → navn), lastet når `aktiv` er sann. */
export function useProsjektNavn(aktiv: boolean): Record<string, string> {
  const [navn, setNavn] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!aktiv) return
    let avbrutt = false
    void hentProsjekter().then((liste) => {
      if (!avbrutt) setNavn(Object.fromEntries(liste.map((p) => [p.id, p.navn])))
    })
    return () => {
      avbrutt = true
    }
  }, [aktiv])
  return navn
}
