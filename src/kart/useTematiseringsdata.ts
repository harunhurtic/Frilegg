// Henter alt tematiseringssiden trenger på ett sted, og laster på nytt når
// `versjon` øker (etter en endring via kommando-laget).
import { useCallback, useEffect, useState } from 'react'
import { hentTemaer, hentTemaSegmentTellinger, type TemaTelling } from '../data/tema-repo'
import { hentKoder, hentKodeForekomster, type KodeForekomst } from '../data/kode-repo'
import { hentSitaterForProsjekt, type SitatMedKontekst } from '../data/sitat-repo'
import { hentMemoer } from '../data/memo-repo'
import { hentSegmenterForProsjekt, type SegmentMedKontekst } from '../data/segment-repo'
import { regnUtSegmentTellingerRekursivt } from './kart-modell'
import type { Kode, Memo, Tema } from '../domain/types'

export interface Tematiseringsdata {
  lastet: boolean
  temaer: Tema[]
  koder: Kode[]
  tellinger: Map<string, TemaTelling>
  kodeForekomster: Map<string, KodeForekomst>
  sitater: SitatMedKontekst[]
  sitaterPerTema: Map<string, SitatMedKontekst[]>
  notater: Memo[]
  antallNotaterPerTema: Map<string, number>
  /** De kodede utdragene for hver kode. */
  utdragPerKode: Map<string, SegmentMedKontekst[]>
}

const TOM: Tematiseringsdata = {
  lastet: false,
  temaer: [],
  koder: [],
  tellinger: new Map(),
  kodeForekomster: new Map(),
  sitater: [],
  sitaterPerTema: new Map(),
  notater: [],
  antallNotaterPerTema: new Map(),
  utdragPerKode: new Map(),
}

export function useTematiseringsdata(prosjektId: string, versjon: number): Tematiseringsdata & { oppdater: () => void } {
  const [data, setData] = useState<Tematiseringsdata>(TOM)
  const [lokalVersjon, setLokalVersjon] = useState(0)

  useEffect(() => {
    let avbrutt = false
    Promise.all([
      hentTemaer(prosjektId),
      hentKoder(prosjektId),
      hentTemaSegmentTellinger(prosjektId),
      hentKodeForekomster(prosjektId),
      hentSitaterForProsjekt(prosjektId),
      hentMemoer(prosjektId),
      hentSegmenterForProsjekt(prosjektId),
    ]).then(([temaer, koder, direkte, kodeForekomster, sitater, memoer, segmenter]) => {
      if (avbrutt) return
      const sitaterPerTema = new Map<string, SitatMedKontekst[]>()
      for (const s of sitater) {
        for (const tema of s.temaer) sitaterPerTema.set(tema.id, [...(sitaterPerTema.get(tema.id) ?? []), s])
      }
      const antallNotaterPerTema = new Map<string, number>()
      for (const m of memoer) if (m.objektType === 'tema' && m.objektId) antallNotaterPerTema.set(m.objektId, (antallNotaterPerTema.get(m.objektId) ?? 0) + 1)
      const utdragPerKode = new Map<string, SegmentMedKontekst[]>()
      for (const seg of [...segmenter].reverse()) {
        for (const k of seg.koder) utdragPerKode.set(k.id, [...(utdragPerKode.get(k.id) ?? []), seg])
      }
      setData({
        lastet: true,
        utdragPerKode,
        temaer,
        koder,
        tellinger: regnUtSegmentTellingerRekursivt(temaer, direkte),
        kodeForekomster,
        sitater,
        sitaterPerTema,
        notater: memoer.filter((m) => m.objektType === 'lerret'),
        antallNotaterPerTema,
      })
    })
    return () => {
      avbrutt = true
    }
  }, [prosjektId, versjon, lokalVersjon])

  const oppdater = useCallback(() => setLokalVersjon((v) => v + 1), [])
  return { ...data, oppdater }
}
