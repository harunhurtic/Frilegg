// Holder styr på mappelagringen for det åpne prosjektet: leser koblingen, ber om tillatelse, og kopierer prosjektet til
// mappen en liten stund etter at noe er endret (og én gang når prosjektet åpnes).
import { useCallback, useEffect, useRef, useState } from 'react'
import { hentDb } from '../data/db-client'
import { lesManifest, MappeTilhorerAnnetProsjekt, nySpeilTilstand, ryddProsjektmappe, speilProsjekt, velgUndermappenavn, type SpeilTilstand } from '../arkiv/mappe-speil'
import { settMediemappe } from './medie-mappe'
import { fjernKobling, harSkrivetillatelse, hentKobling, lagreKobling, mappenavn, MAPPEKOBLING_ENDRET, stotterMappelagring, velgMappe, type MappeKobling } from './mappe-lager'

export type MappeTilstand = 'ikke-stottet' | 'ikke-valgt' | 'trenger-tillatelse' | 'mappe-mangler' | 'annet-prosjekt' | 'lagret' | 'lagrer' | 'feil'

export interface Mappelagring {
  tilstand: MappeTilstand
  /** «Frilegg/Intervjuer 2026» når en mappe er valgt. */
  mappe: string | null
  feil: string | null
  /** Navnet på prosjektet mappen hører til, når den ikke hører til dette (tilstand «annet-prosjekt» eller en mappe som venter på bekreftelse). */
  annetProsjekt: string | null
  /** En valgt mappe som inneholder et annet prosjekt, og som venter på at brukeren bekrefter at prosjektet skal lagres i den. */
  ventendeMappe: { navn: string } | null
  bekreftVentendeMappe: () => Promise<void>
  avbrytVentendeMappe: () => void
  /** Åpner mappevelgeren og kobler prosjektet til mappen (må kalles fra et klikk). */
  velg: () => Promise<void>
  /** Gir tillatelse til å skrive i den valgte mappen igjen (må kalles fra et klikk). */
  giTillatelse: () => Promise<void>
  /** Prøver å kopiere på nytt etter en feil. */
  proverIgjen: () => void
  /** Kobler prosjektet fra mappen (filene i mappen blir liggende). */
  koblFra: () => Promise<void>
}

/** Hvor lenge det må ha vært stille etter siste endring før prosjektet kopieres, og lengste ventetid under stadig arbeid. */
const SJEKK_MS = 3000
const LENGSTE_VENTETID_MS = 30_000

async function endringsteller(): Promise<number> {
  const rader = await hentDb().select<{ n: number }>('SELECT total_changes() AS n')
  return Number(rader[0]?.n ?? 0)
}

/** Gjør prosjektmappen tilgjengelig for medier som ikke får plass i nettleseren (se medie-mappe.ts). */
async function settMedieMappeFra(k: MappeKobling | null, prosjektId: string): Promise<void> {
  if (!k) return settMediemappe(null)
  try {
    const mal = k.undermappe ? await k.rot.getDirectoryHandle(k.undermappe, { create: true }) : k.rot
    settMediemappe(mal, mappenavn(k), prosjektId)
  } catch {
    settMediemappe(null)
  }
}

export function useMappelagring(prosjekt: { id: string; navn: string } | null): Mappelagring {
  const prosjektId = prosjekt?.id ?? null
  const prosjektNavn = prosjekt?.navn ?? ''
  const [tilstand, setTilstand] = useState<MappeTilstand>(() => (stotterMappelagring() ? 'ikke-valgt' : 'ikke-stottet'))
  const [kobling, setKobling] = useState<MappeKobling | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const [annetProsjekt, setAnnetProsjekt] = useState<string | null>(null)
  const [ventende, setVentende] = useState<{ rot: FileSystemDirectoryHandle; navn: string } | null>(null)
  const speil = useRef<SpeilTilstand>(nySpeilTilstand())
  const opptatt = useRef(false)
  const tvunget = useRef(true)
  const sistTeller = useRef<number | null>(null)
  const endretSiden = useRef<number | null>(null)
  const koblingRef = useRef<MappeKobling | null>(null)
  // Telles opp når koblingen er endret utenfra (prosjektoversikten), så den leses på nytt.
  const [koblingVersjon, setKoblingVersjon] = useState(0)
  koblingRef.current = kobling

  const kopier = useCallback(async () => {
    const k = koblingRef.current
    if (!prosjektId || !k || opptatt.current) return
    opptatt.current = true
    setTilstand('lagrer')
    try {
      if (!(await harSkrivetillatelse(k.rot))) {
        settMediemappe(null)
        setTilstand('trenger-tillatelse')
        return
      }
      await settMedieMappeFra(k, prosjektId)
      // Tellerstanden tas før kopieringen: det som endres underveis, regnes som endret siden sist og kopieres neste runde.
      const for_ = await endringsteller().catch(() => null)
      await speilProsjekt(prosjektId, k, speil.current)
      sistTeller.current = for_
      tvunget.current = false
      endretSiden.current = null
      setFeil(null)
      setTilstand('lagret')
    } catch (e) {
      // Mappen hører til et annet prosjekt: ingenting er skrevet, og den må byttes ut.
      if (e instanceof MappeTilhorerAnnetProsjekt) {
        setAnnetProsjekt(e.annetNavn)
        setTilstand('annet-prosjekt')
        return
      }
      // Mappen er slettet eller flyttet: den må velges på nytt.
      if (e instanceof DOMException && e.name === 'NotFoundError') {
        settMediemappe(null)
        setTilstand('mappe-mangler')
        return
      }
      setFeil(e instanceof Error ? e.message : String(e))
      setTilstand('feil')
    } finally {
      opptatt.current = false
    }
  }, [prosjektId])

  // Leser koblingen når et prosjekt åpnes.
  useEffect(() => {
    speil.current = nySpeilTilstand()
    tvunget.current = true
    sistTeller.current = null
    endretSiden.current = null
    setFeil(null)
    setKobling(null)
    settMediemappe(null)
    if (!prosjektId || !stotterMappelagring()) {
      setTilstand(stotterMappelagring() ? 'ikke-valgt' : 'ikke-stottet')
      return
    }
    let avbrutt = false
    void hentKobling(prosjektId).then(async (k) => {
      if (avbrutt) return
      if (!k) return setTilstand('ikke-valgt')
      setKobling(k)
      koblingRef.current = k
      if (await harSkrivetillatelse(k.rot)) {
        await settMedieMappeFra(k, prosjektId)
        void kopier()
      } else setTilstand('trenger-tillatelse')
    })
    return () => {
      avbrutt = true
    }
  }, [prosjektId, kopier, koblingVersjon])

  // Prosjektet er koblet til en mappe fra prosjektoversikten («Åpne fra mappe»).
  useEffect(() => {
    const endret = (ev: Event) => {
      if ((ev as CustomEvent<string>).detail === prosjektId) setKoblingVersjon((v) => v + 1)
    }
    window.addEventListener(MAPPEKOBLING_ENDRET, endret)
    return () => window.removeEventListener(MAPPEKOBLING_ENDRET, endret)
  }, [prosjektId])

  // Kopierer en stund etter at noe er endret (databaseendringer og nye mediefiler).
  useEffect(() => {
    if (!kobling || tilstand === 'trenger-tillatelse' || tilstand === 'mappe-mangler' || tilstand === 'annet-prosjekt' || tilstand === 'ikke-valgt' || tilstand === 'ikke-stottet') return
    const id = window.setInterval(() => {
      if (opptatt.current) return
      void endringsteller()
        .then((n) => {
          if (sistTeller.current === null) sistTeller.current = n
          if (n !== sistTeller.current) {
            sistTeller.current = n
            endretSiden.current ??= Date.now()
            // Fortsatt i arbeid: vent til det har vært stille, men ikke for evig.
            if (Date.now() - endretSiden.current < LENGSTE_VENTETID_MS) return
          }
          if (endretSiden.current !== null || tvunget.current) void kopier()
        })
        .catch(() => undefined)
    }, SJEKK_MS)
    const mediaEndret = () => {
      endretSiden.current ??= Date.now()
    }
    const skjules = () => {
      if (document.visibilityState === 'hidden' && endretSiden.current !== null) void kopier()
    }
    window.addEventListener('frilegg:lagring-endret', mediaEndret)
    document.addEventListener('visibilitychange', skjules)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('frilegg:lagring-endret', mediaEndret)
      document.removeEventListener('visibilitychange', skjules)
    }
  }, [kobling, tilstand, kopier])

  /** Kobler prosjektet til mappen og starter kopieringen. `undermappe` er tom når mappen selv er prosjektmappen. */
  const koblTil = useCallback(
    async (rot: FileSystemDirectoryHandle, undermappe: string) => {
      if (!prosjektId) return
      const ny: MappeKobling = { rot, undermappe }
      await lagreKobling(prosjektId, ny)
      speil.current = nySpeilTilstand()
      tvunget.current = true
      koblingRef.current = ny
      setAnnetProsjekt(null)
      setKobling(ny)
      await settMedieMappeFra(ny, prosjektId ?? '')
      await kopier()
    },
    [prosjektId, kopier],
  )

  const velg = useCallback(async () => {
    if (!prosjektId) return
    try {
      const rot = await velgMappe()
      if (!rot) return
      const manifest = await lesManifest(rot)
      if (manifest && manifest.prosjektId === prosjektId) return await koblTil(rot, '')
      // Mappen inneholder et annet prosjekt: brukeren må bekrefte før dette lagres inni den.
      if (manifest) return setVentende({ rot, navn: manifest.prosjektNavn })
      await koblTil(rot, await velgUndermappenavn(rot, prosjektNavn, prosjektId))
    } catch (e) {
      setFeil(e instanceof Error ? e.message : String(e))
      setTilstand('feil')
    }
  }, [prosjektId, prosjektNavn, koblTil])

  const bekreftVentendeMappe = useCallback(async () => {
    const v = ventende
    setVentende(null)
    if (!v || !prosjektId) return
    // Brukeren har bekreftet at det andre prosjektet i mappen overskrives.
    await ryddProsjektmappe(v.rot)
    await koblTil(v.rot, '')
  }, [ventende, prosjektId, koblTil])

  const giTillatelse = useCallback(async () => {
    const k = koblingRef.current
    if (!k) return
    if (await harSkrivetillatelse(k.rot, true)) {
      tvunget.current = true
      await kopier()
    }
  }, [kopier])

  const koblFra = useCallback(async () => {
    if (!prosjektId) return
    await fjernKobling(prosjektId)
    setKobling(null)
    koblingRef.current = null
    settMediemappe(null)
    setTilstand('ikke-valgt')
  }, [prosjektId])

  return {
    tilstand,
    mappe: kobling ? mappenavn(kobling) : null,
    feil,
    annetProsjekt,
    ventendeMappe: ventende ? { navn: ventende.navn } : null,
    bekreftVentendeMappe,
    avbrytVentendeMappe: () => setVentende(null),
    velg,
    giTillatelse,
    proverIgjen: () => {
      tvunget.current = true
      void kopier()
    },
    koblFra,
  }
}
