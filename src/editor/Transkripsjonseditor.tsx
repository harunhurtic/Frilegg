// Transkripsjonseditor med synkronisert video/lyd.
// Tre felt: avspiller og verktøylinje øverst, transkripsjon i midten,
// sidepanel med deltakerinfo til høyre.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { t } from '../i18n'
import { hentKommandoBehandler } from '../core/commands'
import { Angrevarsel } from '../components/Angrevarsel'
import {
  byggEndreTalerKommando,
  byggOppdaterYtringTekstKommando,
  byggSettSesjonStatusKommando,
  byggSettModeratorKommando,
  byggSettYtringTidKommando,
  byggSlettYtringKommando,
  tidsgrenserForYtring,
  byggSlaSammenYtringerKommando,
  byggSokOgErstattKommando,
  byggSplittYtringKommando,
  nyeOrdTidskoder,
} from '../core/ytring-kommandoer'
import { finnDeltakerVedKode, hentDeltakere } from '../data/deltaker-repo'
import { lastMedieBlob, lastOppIgjenMedie, MedieMangler } from '../import/medielagring'
import { lagStilleWav } from '../onboarding/demo-prosjekt'
import { hentMedieForSesjon, hentTranskripsjonForSesjon, hentYtringerForSesjon, type SesjonMedDeltaker } from '../data/sesjon-repo'
import { hentKoder, hentKodeForekomster } from '../data/kode-repo'
import { hentFremhevedeSegmentIder } from '../data/sitat-repo'
import { GruppeTagg } from '../components/GruppeTagg'
import { byggGiDeltakerNyttNavnKommando, byggSettGruppeKommando, byggSettTaggKommando } from '../core/gruppe-kommandoer'
import { visVarsel } from '../components/varsler'
import { formaterLangDato } from '../core/format'
import { TaggVelger } from '../components/TaggVelger'
import { hentTaggNavn } from '../data/deltaker-repo'
import { samleTagger, TAGG_PREFIKS, type Tagg } from '../domain/tagger'
import { hentGrupper } from '../data/deltaker-repo'
import { fjernFremheving, fremhevSegment } from '../kart/fremhev'
import { hentSegmenterMedKoderForTranskripsjon, type SegmentMedKoder } from '../data/segment-repo'
import { byggOpprettKodeKommando, byggOppdaterKodeKommando } from '../core/kode-kommandoer'
import { byggOpprettSegmentMedKoderKommando, byggFjernSegmentKommando } from '../core/segment-kommandoer'
import { nesteFarge } from '../koding/fargepalett'
import type { Deltaker, Kode, Medie, SesjonStatus, Transkripsjon, Ytring } from '../domain/types'
import { finnAktivYtring, finnAktivtOrdIndeks } from './ytring-operasjoner'
import { forhandsvisErstatning, tellTotaltAntallTreff, type SokTreff } from './sok-erstatt'
import { YtringRad } from './YtringRad'
import { LeggTilTranskripsjon } from './LeggTilTranskripsjon'
import { TranskriberingStatus } from './TranskriberingStatus'
import { TranskriberFraOpptak } from './TranskriberFraOpptak'
import { abonnerPaaAnvendt } from '../transkribering/bakgrunn'
import { useKoJobber } from '../transkribering/useKoJobber'
import { useOnboardingTilstand } from '../onboarding/styring'
import { LeggTilUtsagn } from './LeggTilUtsagn'
import { KodeVedMarkering } from './KodeVedMarkering'
import { tilCsv, tilSrt, tilTekst, tilVtt } from '../eksport/transkripsjon-eksport'
import { lastNedFil } from '../eksport/nedlasting'
import { Medieavspiller } from './Medieavspiller'
import { HASTIGHETER, SPOLE_SEKUNDER } from './medie-konstanter'
import { Button, Dropdown, Heading, Textfield, ToggleGroup } from '@digdir/designsystemet-react'
import { createElement } from 'react'
import { KildeTag } from '../components/StatusIkoner'
import { STATUSVALG } from '../components/status-valg'
import { ArrowLeftIcon, MagnifyingGlassIcon, WaveformIcon, PlusIcon, DownloadIcon, UploadIcon, PencilIcon, ChevronDownIcon, ChevronUpIcon } from '@navikt/aksel-icons'
import { RedigerNavn } from '../components/RedigerNavn'


function byggYtringUtdragKart(segmenter: SegmentMedKoder[]): Map<string, SegmentMedKoder[]> {
  const kart = new Map<string, SegmentMedKoder[]>()
  for (const seg of segmenter) kart.set(seg.ytringIdStart, [...(kart.get(seg.ytringIdStart) ?? []), seg])
  return kart
}

interface TranskripsjonseditorProps {
  prosjektId: string
  sesjon: SesjonMedDeltaker
  onLukk: () => void
  onSesjonEndret: () => void
  /** Økes når dataene er endret utenfra (eksempeldataene i gjennomgangen), så alt lastes på nytt uten at editoren tegnes opp på nytt. */
  dataVersjon?: number
  /** Et kodet sitat (segment) editoren skal åpnes ved: utsagnet det begynner i vises midt i bildet og utheves en stund. */
  fokusSegment?: { id: string; tikk: number } | null
}

export function Transkripsjonseditor({ prosjektId, sesjon, onLukk, onSesjonEndret, dataVersjon = 0, fokusSegment = null }: TranskripsjonseditorProps) {
  const [ytringer, setYtringer] = useState<Ytring[] | null>(null)
  const [transkripsjon, setTranskripsjon] = useState<Transkripsjon | null>(null)
  // Melding med «Angre» etter en endring som er lett å gjøre ved et uhell (sammenslåing, fjernet utsagn).
  const [angreMelding, setAngreMelding] = useState<string | null>(null)
  const [koder, setKoder] = useState<Kode[]>([])
  const [kodeForekomster, setKodeForekomster] = useState<Map<string, { totalt: number }>>(new Map())
  const [gruppe, setGruppe] = useState<string | null>(sesjon.gruppe)
  const [grupper, setGrupper] = useState<string[]>([])
  // Taggene (navn og verdi) til deltakerne i sesjonen, og navn/verdier som er brukt i prosjektet (forslag).
  const [tagger, setTagger] = useState<Tagg[]>(sesjon.tagger)
  const [taggForslag, setTaggForslag] = useState<Map<string, string[]>>(new Map())
  // Utsagn der kodene er skjult. Huskes i nettleseren per intervju, også når man går ut og inn igjen.
  const skjulteNokkel = `frilegg:skjulteKoder:${sesjon.id}`
  const [skjulteKoder, setSkjulteKoder] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(`frilegg:skjulteKoder:${sesjon.id}`) ?? '[]') as string[])
    } catch {
      return new Set()
    }
  })
  function veksleSkjulteKoder(ytringId: string) {
    setSkjulteKoder((forrige) => {
      const ny = new Set(forrige)
      if (!ny.delete(ytringId)) ny.add(ytringId)
      try {
        localStorage.setItem(skjulteNokkel, JSON.stringify([...ny]))
      } catch {
        // Ingen lagring tilgjengelig: gjelder bare så lenge intervjuet er åpent.
      }
      return ny
    })
  }
  const [fremhevede, setFremhevede] = useState<Set<string>>(new Set())
  const [ytringUtdrag, setYtringUtdrag] = useState<Map<string, SegmentMedKoder[]>>(new Map())
  const [medie, setMedie] = useState<Medie | null>(null)
  const [medieUrl, setMedieUrl] = useState<string | null>(null)
  // Eksempeldataene i introduksjonen har ingen ekte mediefil.
  const erEksempelMedie = useOnboardingTilstand().demo?.prosjekt.id === prosjektId
  const [medieFeil, setMedieFeil] = useState(false)
  // Opptaket er fjernet for å spare plass (se Info › Lagring); det kan lastes opp igjen, men må være nøyaktig den samme filen.
  const [medieMangler, setMedieMangler] = useState(false)
  const [medieVersjon, setMedieVersjon] = useState(0)
  const [opplastingFeil, setOpplastingFeil] = useState<string | null>(null)
  const lastOppInput = useRef<HTMLInputElement>(null)
  const [deltakere, setDeltakere] = useState<Deltaker[]>([])
  const [status, setStatus] = useState<SesjonStatus>(sesjon.status)
  const [moderator, setModerator] = useState(sesjon.moderator)
  const [redigerModerator, setRedigerModerator] = useState(false)
  const [verktoySkjult, setVerktoySkjultState] = useState(() => {
    try {
      return localStorage.getItem('frilegg:editor-verktoy-skjult') === '1'
    } catch {
      return false
    }
  })
  function settVerktoySkjult(skjult: boolean) {
    setVerktoySkjultState(skjult)
    try {
      if (skjult) localStorage.setItem('frilegg:editor-verktoy-skjult', '1')
      else localStorage.removeItem('frilegg:editor-verktoy-skjult')
    } catch {
      /* lagring er valgfritt */
    }
  }
  const [redigerDeltakerId, setRedigerDeltakerId] = useState<string | null>(null)
  const [demografiSkjult, setDemografiSkjultState] = useState(() => {
    try {
      return localStorage.getItem('frilegg:demografi-skjult') === '1'
    } catch {
      return false
    }
  })
  // «Skjul demografi» tilbys bare når merkene går over mer enn én linje. Skjult betyr at merkene som får plass på første linje fortsatt vises, og resten skjules.
  const demografiRef = useRef<HTMLDivElement>(null)
  const [demografiOverflyt, setDemografiOverflyt] = useState(false)
  useLayoutEffect(() => {
    const el = demografiRef.current
    if (!el) {
      setDemografiOverflyt(false)
      return
    }
    const maal = () => {
      setDemografiOverflyt(el.scrollHeight > 50)
      const barn = [...el.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.offsetHeight > 0)
      const forsteTopp = barn[0]?.offsetTop ?? 0
      let radBunn = 0
      for (const c of barn) {
        const nedenfor = demografiSkjult && c.offsetTop > forsteTopp + 2
        if (nedenfor) {
          c.setAttribute('inert', '')
          c.style.visibility = 'hidden'
        } else {
          c.removeAttribute('inert')
          c.style.visibility = ''
          radBunn = Math.max(radBunn, c.offsetTop + c.offsetHeight)
        }
      }
      el.style.maxHeight = demografiSkjult && radBunn > 0 ? `${radBunn}px` : ''
    }
    maal()
    const ro = new ResizeObserver(maal)
    ro.observe(el)
    return () => ro.disconnect()
  }, [demografiSkjult, tagger])
  function settDemografiSkjult(skjult: boolean) {
    setDemografiSkjultState(skjult)
    try {
      if (skjult) localStorage.setItem('frilegg:demografi-skjult', '1')
      else localStorage.removeItem('frilegg:demografi-skjult')
    } catch {
      /* lagring er valgfritt */
    }
  }
  const [sesjonIdForStatus, setSesjonIdForStatus] = useState(sesjon.id)
  // Hvilket utsagn og ord opptaket er ved nå. Oppdateres bare når det endrer seg (ikke for hver ramme).
  const [aktivPos, setAktivPos] = useState<{ id: string | null; ord: number | null }>({ id: null, ord: null })
  const ytringerRef = useRef<Ytring[] | null>(null)
  const [spillerMedie, setSpillerMedie] = useState(false)
  const sisteBrukerRulling = useRef(0)
  /** Satt av spoling: neste rulling sentrerer ordet som lyser, i stedet for å bare holde det i bildet. */
  const nySpoling = useRef(false)
  const sisteRullId = useRef<string | null>(null)
  const kolonneRef = useRef<HTMLDivElement>(null)
  const [sokApen, setSokApen] = useState(false)
  const [transkriberApen, setTranskriberApen] = useState(false)
  const [leggTilApen, setLeggTilApen] = useState(false)
  const [leggTilTid, setLeggTilTid] = useState(0)
  const [nyYtringId, setNyYtringId] = useState<string | null>(null)
  const [markering, setMarkering] = useState<{ ytringId: string; tekst: string; x: number; y: number; fraKnapp: boolean; laast?: boolean } | null>(null)
  const eksportMenyId = useId()
  const [sokeord, setSokeord] = useState('')
  const [erstatning, setErstatning] = useState('')

  const medieRef = useRef<HTMLMediaElement>(null)
  function medieElement(): HTMLMediaElement | null {
    return medieRef.current
  }

  if (sesjon.id !== sesjonIdForStatus) {
    setSesjonIdForStatus(sesjon.id)
    setStatus(sesjon.status)
  }

  useEffect(() => {
    let avbrutt = false
    hentYtringerForSesjon(sesjon.id).then((r) => {
      if (!avbrutt) setYtringer(r)
    })
    hentMedieForSesjon(sesjon.id).then((r) => {
      if (!avbrutt) setMedie(r)
    })
    hentTranskripsjonForSesjon(sesjon.id).then((r) => {
      if (!avbrutt) setTranskripsjon(r)
    })
    hentGrupper(prosjektId).then((g) => {
      if (!avbrutt) setGrupper(g)
    })
    hentDeltakere(prosjektId).then((r) => {
      if (!avbrutt) setDeltakere(r.filter((d) => sesjon.deltakerKoder.includes(d.kode)))
    })
    hentKoder(prosjektId).then((r) => {
      if (!avbrutt) setKoder(r)
    })
    hentKodeForekomster(prosjektId).then((r) => {
      if (!avbrutt) setKodeForekomster(r)
    })
    return () => {
      avbrutt = true
    }
  }, [sesjon.id, sesjon.deltakerKoder, prosjektId, dataVersjon])

  useEffect(() => {
    if (!transkripsjon) return
    let avbrutt = false
    hentSegmenterMedKoderForTranskripsjon(transkripsjon.id).then((segmenter) => {
      if (!avbrutt) {
        setYtringUtdrag(byggYtringUtdragKart(segmenter))
      }
    })
    hentFremhevedeSegmentIder(prosjektId).then((ider) => {
      if (!avbrutt) setFremhevede(ider)
    })
    return () => {
      avbrutt = true
    }
  }, [transkripsjon, dataVersjon])

  // Gruppen og statusen følger med når dataene endres utenfra.
  useEffect(() => {
    setGruppe(sesjon.gruppe)
    setStatus(sesjon.status)
    setTagger(sesjon.tagger)
  }, [sesjon.gruppe, sesjon.status, sesjon.tagger])

  useEffect(() => {
    void hentTaggNavn(prosjektId).then(setTaggForslag)
  }, [prosjektId, tagger])

  // Transkribering i bakgrunnen: vis status her, og last teksten på nytt når den er lagret.
  const koJobber = useKoJobber()
  const minJobb = koJobber.find((j) => j.maal?.sesjonId === sesjon.id)
  const harAktivJobb = Boolean(minJobb && minJobb.status !== 'feil')
  useEffect(() => {
    return abonnerPaaAnvendt(() => {
      setTranskriberApen(false)
      hentYtringerForSesjon(sesjon.id).then(setYtringer)
      hentTranskripsjonForSesjon(sesjon.id).then(setTranskripsjon)
      void lastSegmenterPaNytt()
      onSesjonEndret()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sesjon.id, transkripsjon?.id])

  async function veksleFremheving(utdrag: SegmentMedKoder) {
    if (fremhevede.has(utdrag.id)) await fjernFremheving(prosjektId, utdrag.id)
    else if (!(await fremhevSegment(prosjektId, sesjon.id, utdrag))) return
    setFremhevede(await hentFremhevedeSegmentIder(prosjektId))
  }

  // Det nye utsagnet vises midt i bildet og utheves en stund.
  useEffect(() => {
    if (!nyYtringId) return
    const el = document.querySelector<HTMLElement>(`li[data-ytring-id="${CSS.escape(nyYtringId)}"]`)
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    const timer = window.setTimeout(() => setNyYtringId(null), 3000)
    return () => window.clearTimeout(timer)
  }, [nyYtringId, ytringer])

  async function lastSegmenterPaNytt() {
    if (!transkripsjon) return
    const segmenter = await hentSegmenterMedKoderForTranskripsjon(transkripsjon.id)
    setYtringUtdrag(byggYtringUtdragKart(segmenter))
    segmenterRef.current = segmenter
  }

  // «Gå til sitat»: vis utsagnet det kodede sitatet begynner i, og uthev det en stund.
  const segmenterRef = useRef<SegmentMedKoder[]>([])
  const sistFokusert = useRef<number | null>(null)
  useEffect(() => {
    if (!fokusSegment || !ytringer || sistFokusert.current === fokusSegment.tikk) return
    let avbrutt = false
    const finn = async () => {
      let seg = segmenterRef.current.find((s) => s.id === fokusSegment.id)
      if (!seg && transkripsjon) {
        segmenterRef.current = await hentSegmenterMedKoderForTranskripsjon(transkripsjon.id)
        seg = segmenterRef.current.find((s) => s.id === fokusSegment.id)
      }
      if (avbrutt || !seg) return
      sistFokusert.current = fokusSegment.tikk
      setNyYtringId(seg.ytringIdStart)
    }
    void finn()
    return () => {
      avbrutt = true
    }
  }, [fokusSegment, ytringer, transkripsjon])

  const topKoder = useMemo(
    () =>
      [...koder]
        .sort((a, b) => (kodeForekomster.get(b.id)?.totalt ?? 0) - (kodeForekomster.get(a.id)?.totalt ?? 0))
        .slice(0, 9),
    [koder, kodeForekomster],
  )

  async function opprettKode(navn: string, farge?: string): Promise<string> {
    const { kommando, kodeId } = byggOpprettKodeKommando(prosjektId, {
      navn,
      farge: farge ?? nesteFarge(koder.length),
    })
    await hentKommandoBehandler().utfor(kommando)
    const nyKode = await hentKoder(prosjektId)
    setKoder(nyKode)
    return kodeId
  }

  async function kodeUtvalg(ytring: Ytring, tekstutdrag: string, kodeIder: string[]) {
    await hentKommandoBehandler().utfor(byggOpprettSegmentMedKoderKommando(prosjektId, ytring, tekstutdrag, kodeIder))
    await lastSegmenterPaNytt()
    hentKodeForekomster(prosjektId).then(setKodeForekomster)
  }

  useEffect(() => {
    if (!medie) return
    let avbrutt = false
    let url: string | null = null
    // Eksempeldataene i gjennomgangen har ingen ekte mediefil: de får en stille lydfil, så avspillingen virker.
    ;(erEksempelMedie ? Promise.resolve(lagStilleWav(medie.varighetSekunder)) : lastMedieBlob(medie.filsti))
      .then((blob) => {
        if (avbrutt) return
        url = URL.createObjectURL(blob)
        setMedieUrl(url)
      })
      .catch((feil) => {
        if (avbrutt) return
        if (feil instanceof MedieMangler) setMedieMangler(true)
        else setMedieFeil(true)
      })
    return () => {
      avbrutt = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [medie, erEksempelMedie, medieVersjon])

  async function lastOppIgjen(fil: File) {
    if (!medie) return
    setOpplastingFeil(null)
    try {
      await lastOppIgjenMedie(medie.filsti, { hash: medie.hash, type: medie.type }, fil)
      setMedieMangler(false)
      setMedieFeil(false)
      setMedieVersjon((v) => v + 1)
    } catch (feil) {
      setOpplastingFeil(feil instanceof Error ? feil.message : String(feil))
    }
  }

  // Marker tekst i et utsagn (mus, tastatur eller berøring) for å kode den.
  // Én lytter for hele transkripsjonen, ikke en per utsagn.
  useEffect(() => {
    let timer = 0
    function les() {
      const sel = window.getSelection()
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        setMarkering((m) => (m?.fraKnapp || m?.laast ? m : null))
        return
      }
      const radAv = (n: Node | null) => (n instanceof Element ? n : n?.parentElement)?.closest<HTMLElement>('li.ytringsrad[data-ytring-id]') ?? null
      const rad = radAv(sel.anchorNode)
      const tekstEl = (sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement)?.closest('.ytringsrad__tekst')
      if (!rad || !tekstEl || radAv(sel.focusNode) !== rad) {
        setMarkering((m) => (m?.fraKnapp || m?.laast ? m : null))
        return
      }
      const tekst = sel.toString().replace(/\s+/g, ' ').trim()
      if (!tekst) return
      const r = sel.getRangeAt(0).getBoundingClientRect()
      setMarkering({ ytringId: rad.dataset.ytringId!, tekst, x: r.left + r.width / 2, y: r.top, fraKnapp: false })
    }
    const ved = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(les, 150)
    }
    document.addEventListener('selectionchange', ved)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('selectionchange', ved)
    }
  }, [])

  // Verktøyet for «Kod»-knappen (uten markering) lukkes med Escape eller et trykk utenfor.
  const markeringFraKnapp = Boolean(markering?.fraKnapp || markering?.laast)
  useEffect(() => {
    if (!markeringFraKnapp) return
    const tast = (e: KeyboardEvent) => e.key === 'Escape' && setMarkering(null)
    const trykk = (e: MouseEvent) => {
      if (!(e.target as Element).closest('.kodemarkering, .ytringsrad__kod')) setMarkering(null)
    }
    document.addEventListener('keydown', tast)
    document.addEventListener('mousedown', trykk)
    return () => {
      document.removeEventListener('keydown', tast)
      document.removeEventListener('mousedown', trykk)
    }
  }, [markeringFraKnapp])

  ytringerRef.current = ytringer
  const aktivYtring = useMemo(() => ytringer?.find((y) => y.id === aktivPos.id) ?? null, [ytringer, aktivPos.id])
  const aktivtOrdIndeks = aktivPos.ord

  function paaTid(sekund: number) {
    const liste = ytringerRef.current
    if (!liste) return
    const y = finnAktivYtring(liste, sekund)
    const ord = y ? finnAktivtOrdIndeks(y, sekund) : null
    setAktivPos((p) => (p.id === (y?.id ?? null) && p.ord === ord ? p : { id: y?.id ?? null, ord }))
  }

  // Følg med på om opptaket spilles (for play/pause-knappene på utsagnene).
  useEffect(() => {
    const el = medieRef.current
    if (!el) return
    const oppdater = () => setSpillerMedie(!el.paused && !el.ended)
    const paus = oppdater
    // Spoling (f.eks. på tidslinjen): teksten følger alltid med, selv om brukeren nettopp har rullet selv.
    const spoler = () => {
      sisteBrukerRulling.current = 0
      nySpoling.current = true
      paaTid(el.currentTime)
    }
    el.addEventListener('seeking', spoler)
    el.addEventListener('play', oppdater)
    el.addEventListener('pause', paus)
    el.addEventListener('ended', paus)
    oppdater()
    return () => {
      el.removeEventListener('seeking', spoler)
      el.removeEventListener('play', oppdater)
      el.removeEventListener('pause', paus)
      el.removeEventListener('ended', paus)
    }
  }, [medieUrl, Boolean(medie)])

  function spillUtsagn(y: Ytring) {
    const el = medieElement()
    if (!el) return
    if (!el.paused && aktivPos.id === y.id) {
      el.pause()
      return
    }
    el.currentTime = y.startSekund
    paaTid(y.startSekund)
    void el.play()
  }

  // Teksten følger med opptaket: ordet som sies nå (ellers utsagnet) rulles inn i bildet, med mindre brukeren selv rullet nylig.
  // Spoling på tidslinjen går alltid rett til ordet som lyser, midt i bildet.
  useEffect(() => {
    if (!aktivPos.id) return
    const spolte = nySpoling.current
    nySpoling.current = false
    const nyttUtsagn = sisteRullId.current !== aktivPos.id
    sisteRullId.current = aktivPos.id
    if (!spolte && Date.now() - sisteBrukerRulling.current < 5000) return
    const rad = kolonneRef.current?.querySelector<HTMLElement>(`li[data-ytring-id="${CSS.escape(aktivPos.id)}"]`)
    const mal = rad?.querySelector<HTMLElement>('.ytringsrad__ord--aktiv') ?? rad
    mal?.scrollIntoView({ block: spolte || nyttUtsagn ? 'center' : 'nearest', behavior: 'smooth' })
  }, [aktivPos.id, aktivPos.ord])

  const sokTreff: SokTreff[] = useMemo(
    () => (ytringer && sokeord ? forhandsvisErstatning(ytringer, sokeord, erstatning) : []),
    [ytringer, sokeord, erstatning],
  )

  function oppdaterYtringLokalt(id: string, felter: Partial<Ytring>) {
    setYtringer((forrige) => forrige?.map((y) => (y.id === id ? { ...y, ...felter } : y)) ?? null)
  }

  function spillPause() {
    const el = medieElement()
    if (!el) return
    if (el.paused) void el.play()
    else el.pause()
  }

  function spol(delta: number) {
    const el = medieElement()
    if (!el) return
    el.currentTime = Math.max(0, el.currentTime + delta)
  }

  function endreHastighet(delta: number) {
    const el = medieElement()
    if (!el) return
    const indeks = Math.max(0, HASTIGHETER.indexOf(el.playbackRate))
    el.playbackRate = HASTIGHETER[Math.min(HASTIGHETER.length - 1, Math.max(0, indeks + delta))]
  }

  useEffect(() => {
    function handter(e: KeyboardEvent) {
      if (!medie) return
      if (e.key === 'F8') {
        e.preventDefault()
        spillPause()
      } else if (e.key === 'F7' && !e.shiftKey) {
        e.preventDefault()
        spol(-SPOLE_SEKUNDER)
      } else if (e.key === 'F9' && !e.shiftKey) {
        e.preventDefault()
        spol(SPOLE_SEKUNDER)
      } else if (e.key === 'F7' && e.shiftKey) {
        e.preventDefault()
        endreHastighet(-1)
      } else if (e.key === 'F9' && e.shiftKey) {
        e.preventDefault()
        endreHastighet(1)
      }
    }
    document.addEventListener('keydown', handter)
    return () => document.removeEventListener('keydown', handter)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [medie])

  function seekTilSekund(sekund: number) {
    const el = medieElement()
    if (el) el.currentTime = sekund
    paaTid(sekund)
  }

  async function lagreTekst(ytring: Ytring, nyTekst: string) {
    // All tekst er slettet: utsagnet fjernes (og kan angres).
    if (nyTekst.trim() === '') {
      await hentKommandoBehandler().utfor(byggSlettYtringKommando(prosjektId, ytring))
      setYtringer(await hentYtringerForSesjon(sesjon.id))
      await lastSegmenterPaNytt()
      visAngre(t.editor.utsagnFjernet)
      return
    }
    await hentKommandoBehandler().utfor(byggOppdaterYtringTekstKommando(prosjektId, ytring, nyTekst))
    oppdaterYtringLokalt(ytring.id, { tekst: nyTekst, ordTidskoder: nyeOrdTidskoder(ytring, nyTekst), endret: new Date().toISOString() })
  }

  async function settTid(ytring: Ytring, sekund: number) {
    if (!ytringer) return
    await hentKommandoBehandler().utfor(byggSettYtringTidKommando(prosjektId, ytringer, ytring.id, sekund))
    setYtringer(await hentYtringerForSesjon(sesjon.id))
    await lastSegmenterPaNytt()
  }

  async function endreTaler(gammeltNavn: string, nyttNavn: string) {
    if (!ytringer) return
    const berorte = ytringer.filter((y) => y.taler === gammeltNavn)
    await hentKommandoBehandler().utfor(byggEndreTalerKommando(prosjektId, berorte, nyttNavn))
    setYtringer((forrige) => forrige?.map((y) => (y.taler === gammeltNavn ? { ...y, taler: nyttNavn } : y)) ?? null)
  }

  async function slaSammenMedNeste(indeks: number) {
    if (!ytringer) return
    const forste = ytringer[indeks]
    const andre = ytringer[indeks + 1]
    if (!forste || !andre) return
    const behandler = hentKommandoBehandler()
    await behandler.utfor(byggSlaSammenYtringerKommando(prosjektId, forste, andre))
    const liste = await hentYtringerForSesjon(sesjon.id)
    setYtringer(liste)
    await lastSegmenterPaNytt()
    visAngre(t.editor.sammenslaatt)
  }

  /** Viser «Angre» etter en endring. Varselet forsvinner når noe annet gjøres (da ville «Angre» angret noe annet). */
  function visAngre(melding: string) {
    setAngreMelding(melding)
    const avslutt = hentKommandoBehandler().abonner(() => {
      setAngreMelding(null)
      avslutt()
    })
  }

  async function angreSistEndring() {
    setAngreMelding(null)
    await hentKommandoBehandler().angreSiste()
    setYtringer(await hentYtringerForSesjon(sesjon.id))
    await lastSegmenterPaNytt()
  }

  async function splittYtring(ytring: Ytring, tekstposisjon: number) {
    await hentKommandoBehandler().utfor(byggSplittYtringKommando(prosjektId, ytring, tekstposisjon))
    const liste = await hentYtringerForSesjon(sesjon.id)
    setYtringer(liste)
  }

  async function utforSokOgErstatt() {
    if (!ytringer || sokTreff.length === 0) return
    const endringer = sokTreff.map((trf) => ({ ytring: ytringer.find((y) => y.id === trf.ytringId)!, nyTekst: trf.nyTekst }))
    await hentKommandoBehandler().utfor(byggSokOgErstattKommando(prosjektId, endringer))
    const liste = await hentYtringerForSesjon(sesjon.id)
    setYtringer(liste)
    setSokApen(false)
    setSokeord('')
    setErstatning('')
  }

  async function velgGruppe(ny: string | null) {
    await hentKommandoBehandler().utfor(byggSettGruppeKommando(prosjektId, sesjon.deltakere, ny))
    // Deltakernes attributter i denne økten er endret: det neste (f.eks. en demografi) regner ut fra dem, og skal ikke overskrive gruppen.
    for (const d of sesjon.deltakere) {
      if (ny) d.attributter.gruppe = ny
      else delete d.attributter.gruppe
    }
    setGruppe(ny)
    setGrupper(await hentGrupper(prosjektId))
    onSesjonEndret()
  }

  async function settTagg(navn: string, verdi: string | null) {
    await hentKommandoBehandler().utfor(byggSettTaggKommando(prosjektId, sesjon.deltakere, navn, verdi))
    // Deltakernes attributter i denne økten er endret: oppdater det som vises (og det neste «Sett tagg» regner ut fra).
    for (const d of sesjon.deltakere) {
      if (verdi === null) delete d.attributter[`${TAGG_PREFIKS}${navn}`]
      else d.attributter[`${TAGG_PREFIKS}${navn}`] = verdi
    }
    setTagger(samleTagger(sesjon.deltakere))
    onSesjonEndret()
  }

  async function endreDeltakernavn(d: { id: string; kode: string }, ny: string) {
    setRedigerDeltakerId(null)
    if (ny === d.kode) return
    const brukt = await finnDeltakerVedKode(prosjektId, ny)
    if (brukt && brukt.id !== d.id) {
      visVarsel({ tittel: t.editor.deltakerNavnBruktTittel, tekst: t.editor.deltakerNavnBrukt(ny), feil: true })
      return
    }
    await hentKommandoBehandler().utfor(byggGiDeltakerNyttNavnKommando(prosjektId, d.id, d.kode, ny))
    setDeltakere((forrige) => forrige.map((x) => (x.id === d.id ? { ...x, kode: ny } : x)))
    onSesjonEndret()
  }

  async function endreModerator(ny: string) {
    setRedigerModerator(false)
    if (ny === moderator) return
    await hentKommandoBehandler().utfor(byggSettModeratorKommando(prosjektId, sesjon.id, moderator, ny))
    setModerator(ny)
    onSesjonEndret()
  }

  async function endreStatus(ny: SesjonStatus) {
    await hentKommandoBehandler().utfor(byggSettSesjonStatusKommando(prosjektId, sesjon.id, status, ny))
    setStatus(ny)
    onSesjonEndret()
  }

  // Alle utsagn har tidspunkt (fra opptaket eller satt for hånd): da kan teksten lastes ned som undertekster.
  const harTider = (ytringer?.length ?? 0) > 0 && (ytringer ?? []).every((y) => y.tidSatt)
  const kanLasteNedUndertekster = harTider && (Boolean(medie) || transkripsjon?.kilde === 'tekstfil')

  function lastNedSom(format: 'txt' | 'vtt' | 'srt' | 'csv') {
    const liste = ytringer ?? []
    const medTid = harTider && (Boolean(medie) || transkripsjon?.kilde === 'tekstfil')
    const navn = (sesjon.deltakerKoder.join('-') || 'transkripsjon').replace(/[^\w.-]+/g, '-')
    const innhold = format === 'txt' ? tilTekst(liste, medTid) : format === 'vtt' ? tilVtt(liste) : format === 'srt' ? tilSrt(liste) : tilCsv(liste, medTid)
    const mime = format === 'csv' ? 'text/csv;charset=utf-8' : format === 'vtt' ? 'text/vtt;charset=utf-8' : 'text/plain;charset=utf-8'
    lastNedFil(new Blob([innhold], { type: mime }), `${navn}.${format}`)
  }

  // På mobil er «Om dataene» lukket til man åpner det, så teksten kommer raskere i bildet.
  const erMobil = useMemo(() => window.matchMedia('(max-width: 720px)').matches, [])

  const avspiller =
    medie && medieUrl ? (
      <section className="editor__avspiller" aria-label={t.editor.avspiller}>
        <Medieavspiller type={medie.type === 'video' ? 'video' : 'audio'} src={medieUrl} elementRef={medieRef} onTidOppdatert={paaTid} feil={medieFeil} />
      </section>
    ) : medie && medieMangler ? (
      <div className="editor__medie-slettet" role="alert">
        <p>
          <strong>{t.editor.medieSlettet}</strong> {t.editor.medieSlettetHjelp}
        </p>
        <Button type="button" variant="secondary" data-size="sm" onClick={() => lastOppInput.current?.click()}>
          <UploadIcon aria-hidden="true" />
          {t.editor.lastOppIgjen}
        </Button>
        <input
          ref={lastOppInput}
          type="file"
          hidden
          accept={medie.type === 'video' ? 'video/*' : 'audio/*'}
          onChange={(ev) => {
            const fil = ev.target.files?.[0]
            ev.target.value = ''
            if (fil) void lastOppIgjen(fil)
          }}
        />
        {opplastingFeil && (
          <p className="importkandidat__advarsel" role="alert">
            {opplastingFeil}
          </p>
        )}
      </div>
    ) : medie && medieFeil ? (
      <p className="editor__medie-feil">{t.editor.medieFeil}</p>
    ) : null

  return (
    <div className="editor" role="region" aria-label={t.editor.tittel}>
      {angreMelding && <Angrevarsel melding={angreMelding} onAngre={() => void angreSistEndring()} onLukk={() => setAngreMelding(null)} />}
      <div className="editor__topp">
        <Button type="button" variant="tertiary" onClick={onLukk}>
          <ArrowLeftIcon aria-hidden="true" />
          {t.sesjoner.tilbakeTilIntervjuer}
        </Button>
        <div className="editor__tittel">
          {/* Navnet blir stående (usynlig) mens det redigeres, så ingenting flytter seg; redigeringen med «Lagre» og «Avbryt» ligger under, som for moderatoren. */}
          <Heading level={2} data-size="xs" className="editor__sesjonsnavn" style={redigerDeltakerId ? { visibility: 'hidden' } : undefined} aria-hidden={Boolean(redigerDeltakerId)}>
            {(deltakere.length > 0 ? deltakere.map((d) => d.kode) : sesjon.deltakerKoder).join(', ') || t.sesjoner.ukjentDeltaker}
          </Heading>
          {/* Navnet på deltakeren kan endres etter at dataene er lagt til (ett penn-ikon per deltaker i intervjuet). */}
          {deltakere.map((d) => (
            <Button key={d.id} type="button" icon variant="tertiary" data-size="sm" aria-label={t.editor.endreDeltaker(d.kode)} title={t.editor.endreDeltaker(d.kode)} tabIndex={redigerDeltakerId ? -1 : undefined} onClick={() => setRedigerDeltakerId(d.id)}>
              <PencilIcon aria-hidden="true" />
            </Button>
          ))}
          {redigerDeltakerId && (
            <div className="editor__deltakerrediger">
              <RedigerNavn
                kompakt
                avbrytVedKlikkUtenfor
                startverdi={deltakere.find((d) => d.id === redigerDeltakerId)?.kode ?? ''}
                etikett={t.editor.deltakere}
                onLagre={(ny) => {
                  const d = deltakere.find((x) => x.id === redigerDeltakerId)
                  if (d) void endreDeltakernavn(d, ny)
                }}
                onAvbryt={() => setRedigerDeltakerId(null)}
              />
            </div>
          )}
        </div>
        <div className="editor__status" role="group" aria-label={t.editor.status}>
          <span className="editor__status-tittel">{t.editor.status}</span>
          <ToggleGroup value={status} onChange={(v) => void endreStatus(v as SesjonStatus)} data-size="sm" aria-label={t.editor.status}>
            {STATUSVALG.map((v) => (
              <ToggleGroup.Item key={v.verdi} value={v.verdi} data-color={v.farge} title={t.sesjoner.status[v.verdi]}>
                {createElement(v.ikon, { 'aria-hidden': true })}
                <span className="editor__statustekst">{t.sesjoner.status[v.verdi]}</span>
              </ToggleGroup.Item>
            ))}
          </ToggleGroup>
        </div>
      </div>
      <div className="editor__merker">
        <div className="editor__gruppe" role="group" aria-label={t.importer.moderator}>
          <span className="editor__status-tittel">{t.importer.moderator}</span>
          {/* Navnet blir stående (usynlig) mens det redigeres, så stripen ikke endrer størrelse; redigeringen ligger over. */}
          <span className="editor__faktaverdi" style={redigerModerator ? { visibility: 'hidden' } : undefined} aria-hidden={redigerModerator}>
            {moderator || t.editor.ikkeOppgitt}
            <Button type="button" icon variant="tertiary" data-size="sm" aria-label={t.editor.endreModerator} title={t.editor.endreModerator} onClick={() => setRedigerModerator(true)} tabIndex={redigerModerator ? -1 : undefined}>
              <PencilIcon aria-hidden="true" />
            </Button>
          </span>
          {redigerModerator && (
            <div className="editor__modrediger">
              <RedigerNavn kompakt tillatTom avbrytVedKlikkUtenfor startverdi={moderator} etikett={t.importer.moderator} onLagre={(ny) => void endreModerator(ny)} onAvbryt={() => setRedigerModerator(false)} />
            </div>
          )}
        </div>
        <div className="editor__gruppe" role="group" aria-label={t.grupper.tittel}>
          <span className="editor__status-tittel">{t.grupper.tittel}</span>
          <div className="editor__verdier">
            <GruppeTagg gruppe={gruppe} grupper={grupper} onVelg={(g) => void velgGruppe(g)} />
          </div>
        </div>
        <div className="editor__gruppe" role="group" aria-label={t.tagger.tittel}>
          <span className="editor__status-tittel">{t.tagger.tittel}</span>
          {/* Demografien kan skjules og vises igjen (valget huskes), så den ikke tar plass hele tiden. */}
          <div className="editor__verdier" ref={demografiRef}>
            <TaggVelger tagger={tagger} forslag={taggForslag} onSett={(navn, verdi) => void settTagg(navn, verdi)} />
          </div>
          {demografiOverflyt && (
            <Button type="button" variant="tertiary" data-size="sm" aria-expanded={!demografiSkjult} onClick={() => settDemografiSkjult(!demografiSkjult)}>
              {demografiSkjult ? <ChevronDownIcon aria-hidden="true" /> : <ChevronUpIcon aria-hidden="true" />}
              {demografiSkjult ? t.tagger.visDemografi(tagger.length) : t.tagger.skjulDemografi}
            </Button>
          )}
        </div>
      </div>

      <div className={`editor__hovedinnhold${medie ? ' editor__hovedinnhold--medie' : ''}${medie ? ' editor__hovedinnhold--video' : ''}`}>
        <div className="editor__transkripsjon-kolonne">
          {/* Verktøyene (søk og erstatt, last ned, transkriber på nytt …) kan skjules, så mer av vinduet går til transkripsjonen; valget huskes. */}
          <div className="editor__verktoy-veksle">
            <Button type="button" variant="tertiary" data-size="sm" aria-expanded={!verktoySkjult} onClick={() => settVerktoySkjult(!verktoySkjult)}>
              {verktoySkjult ? <ChevronDownIcon aria-hidden="true" /> : <ChevronUpIcon aria-hidden="true" />}
              {verktoySkjult ? t.editor.visVerktoy : t.editor.skjulVerktoy}
            </Button>
          </div>
          <div className="editor__verktoy" hidden={verktoySkjult}>
          <div className="editor__linje" data-size="sm">
            <Button type="button" variant="secondary" onClick={() => setSokApen((v) => !v)} aria-expanded={sokApen}>
              <MagnifyingGlassIcon aria-hidden="true" />
              <span className="editor__knappetekst">{t.editor.sokOgErstatt}</span>
            </Button>
            <Button type="button" variant="secondary" popovertarget={eksportMenyId} disabled={(ytringer?.length ?? 0) === 0}>
              <DownloadIcon aria-hidden="true" />
              <span className="editor__knappetekst">{t.editor.lastNedTranskripsjon}</span>
            </Button>
            <Dropdown id={eksportMenyId} placement="bottom-start">
              <Dropdown.List>
                <Dropdown.Item>
                  <Dropdown.Button onClick={() => lastNedSom('txt')}>{t.editor.formatTekst}</Dropdown.Button>
                </Dropdown.Item>
                {(medie || transkripsjon?.kilde === 'tekstfil') && (
                  <>
                    <Dropdown.Item>
                      <Dropdown.Button disabled={!kanLasteNedUndertekster} onClick={() => lastNedSom('vtt')}>{t.editor.formatVtt}</Dropdown.Button>
                    </Dropdown.Item>
                    <Dropdown.Item>
                      <Dropdown.Button disabled={!kanLasteNedUndertekster} onClick={() => lastNedSom('srt')}>{t.editor.formatSrt}</Dropdown.Button>
                    </Dropdown.Item>
                    {!kanLasteNedUndertekster && (
                      <Dropdown.Item>
                        <span className="editor__eksporthjelp">{t.editor.undertekstKreverTid}</span>
                      </Dropdown.Item>
                    )}
                  </>
                )}
                <Dropdown.Item>
                  <Dropdown.Button onClick={() => lastNedSom('csv')}>{t.editor.formatCsv}</Dropdown.Button>
                </Dropdown.Item>
              </Dropdown.List>
            </Dropdown>
            {medie && transkripsjon && (ytringer?.length ?? 0) > 0 && (
              <Button type="button" variant="secondary" data-color="brand2" disabled={harAktivJobb} onClick={() => setTranskriberApen(true)}>
                <WaveformIcon aria-hidden="true" />
                <span className="editor__knappetekst">{t.editor.transkriberPaNytt}</span>
              </Button>
            )}
            {transkripsjon && (
              <Button type="button" variant="secondary" onClick={() => {
                  // Står opptaket på et sted, legges utsagnet inn akkurat der; spillingen settes på pause.
                  const m = medieElement()
                  m?.pause()
                  setLeggTilTid(m?.currentTime ?? 0)
                  setLeggTilApen(true)
                }}>
                <PlusIcon aria-hidden="true" />
                <span className="editor__knappetekst">{t.editor.leggTilUtsagnVerktoy}</span>
              </Button>
            )}
          </div>

          {sokApen && (
            <div className="editor__sok">
              <Textfield label={t.editor.sokefelt} value={sokeord} onChange={(e) => setSokeord(e.target.value)} />
              <Textfield label={t.editor.erstattMed} value={erstatning} onChange={(e) => setErstatning(e.target.value)} />
              <p>{t.editor.antallTreff(tellTotaltAntallTreff(sokTreff), sokTreff.length)}</p>
              <Button type="button" variant="primary" onClick={utforSokOgErstatt} disabled={sokTreff.length === 0}>
                {t.editor.erstattAlle}
              </Button>
            </div>
          )}

          <p className="editor__kodetips">{t.editor.kodeTips}</p>
          </div>
          {minJobb && (ytringer?.length ?? 0) > 0 && <TranskriberingStatus jobb={minJobb} />}
          {/* Verktøylinjen over blir stående; bare selve teksten ruller. */}
          <div
            className="editor__tekstrulling"
            ref={kolonneRef}
            onWheel={() => (sisteBrukerRulling.current = Date.now())}
            onTouchMove={() => (sisteBrukerRulling.current = Date.now())}
          >
          <ul className="editor__transkripsjon">
            {ytringer?.length === 0 && (
              <li>
                {transkripsjon ? (
                  <LeggTilTranskripsjon
                    prosjektId={prosjektId}
                    transkripsjonId={transkripsjon.id}
                    onFerdig={() => {
                      hentYtringerForSesjon(sesjon.id).then(setYtringer)
                      onSesjonEndret()
                    }}
                    onTranskriber={medie ? () => setTranskriberApen(true) : undefined}
                    jobb={minJobb}
                  />
                ) : (
                  t.sesjoner.ingenYtringer
                )}
              </li>
            )}
            {ytringer?.map((ytring, indeks) => (
              <YtringRad
                key={ytring.id}
                ytring={ytring}
                erAktiv={aktivYtring?.id === ytring.id}
                aktivtOrdIndeks={aktivYtring?.id === ytring.id ? aktivtOrdIndeks : null}
                erNy={ytring.id === nyYtringId}
                harMedie={Boolean(medie)}
                visSlaSammenMedNeste={indeks < ytringer.length - 1}
                utdrag={ytringUtdrag.get(ytring.id) ?? []}
                onEndreKodeFarge={async (kodeId, farge) => {
                  const k = koder.find((x) => x.id === kodeId)
                  if (!k) return
                  await hentKommandoBehandler().utfor(
                    byggOppdaterKodeKommando(prosjektId, k, { navn: k.navn, farge }),
                  )
                  setKoder(await hentKoder(prosjektId))
                  await lastSegmenterPaNytt()
                }}
                fremhevede={fremhevede}
                kodeneSkjult={skjulteKoder.has(ytring.id)}
                onVeksleKoder={() => veksleSkjulteKoder(ytring.id)}
                onVeksleFremheving={(u) => void veksleFremheving(u)}
                onFjernKoding={async (segmentId) => {
                  await hentKommandoBehandler().utfor(byggFjernSegmentKommando(prosjektId, segmentId))
                  await lastSegmenterPaNytt()
                  hentKodeForekomster(prosjektId).then(setKodeForekomster)
                }}
                onSeekTil={seekTilSekund}
                onSpillAv={() => spillUtsagn(ytring)}
                spillerNa={spillerMedie && aktivYtring?.id === ytring.id}
                onSettTid={(sek) => void settTid(ytring, sek)}
                tidsgrenser={tidsgrenserForYtring(ytringer, ytring.id)}
                onLagreTekst={(nyTekst) => lagreTekst(ytring, nyTekst)}
                onEndreTaler={(nyttNavn) => endreTaler(ytring.taler, nyttNavn)}
                onSlaSammenMedNeste={() => slaSammenMedNeste(indeks)}
                onSplitt={(posisjon) => splittYtring(ytring, posisjon)}
                onKodHele={(anker) => setMarkering({ ytringId: ytring.id, tekst: ytring.tekst, x: anker.left + anker.width / 2, y: anker.top, fraKnapp: true })}
              />
            ))}
          </ul>
          </div>
        </div>

        <aside className="editor__sidepanel" aria-label={t.editor.sidepanel}>
          {avspiller}
          <details className="editor__om" open={!erMobil}>
            <summary>
              <h3>{t.editor.omIntervjuet}</h3>
            </summary>
          <dl className="editor__fakta">
            <div>
              <dt>{t.editor.deltakere}</dt>
              <dd>{deltakere.length > 0 ? deltakere.map((d) => d.kode).join(', ') : sesjon.deltakerKoder.join(', ') || t.sesjoner.ukjentDeltaker}</dd>
            </div>
            <div>
              <dt>{t.sesjoner.kildeTittel}</dt>
              <dd>{transkripsjon && <KildeTag kilde={transkripsjon.kilde} medieType={medie?.type ?? null} harTekst={(ytringer?.length ?? 0) > 0} medieSlettet={medieMangler} />}</dd>
            </div>
            {sesjon.dato && (
              <div>
                <dt>{t.importer.dato}</dt>
                <dd>{formaterLangDato(sesjon.dato)}</dd>
              </div>
            )}
          </dl>
          {deltakere.some((d) => Object.keys(d.attributter).some((n) => n !== 'gruppe' && !n.startsWith(TAGG_PREFIKS))) &&
            deltakere.map((d) => (
              <div key={d.id} className="editor__deltaker">
                <dl>
                  {Object.entries(d.attributter).filter(([navn]) => navn !== 'gruppe' && !navn.startsWith(TAGG_PREFIKS)).map(([navn, verdi]) => (
                    <div key={navn}>
                      <dt>{navn}</dt>
                      <dd>{String(verdi)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </details>
          {sesjon.guide && (
            <>
              <h3>{t.editor.intervjuguide}</h3>
              <p className="editor__guide">{sesjon.guide}</p>
            </>
          )}
        </aside>
      </div>
      {leggTilApen && transkripsjon && (
        <LeggTilUtsagn
          prosjektId={prosjektId}
          transkripsjonId={transkripsjon.id}
          ytringer={ytringer ?? []}
          medTid={Boolean(medie)}
          medieType={medie?.type}
          startTid={leggTilTid}
          varighet={medie?.varighetSekunder ?? 0}
          onLukk={() => setLeggTilApen(false)}
          onFerdig={(id) => {
            setLeggTilApen(false)
            hentYtringerForSesjon(sesjon.id).then((liste) => {
              setYtringer(liste)
              setNyYtringId(id)
            })
            onSesjonEndret()
          }}
        />
      )}
      {markering && ytringer?.some((y) => y.id === markering.ytringId) && (
        <KodeVedMarkering
          markering={markering}
          mobil={typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches}
          koder={koder}
          topKoder={topKoder}
          onKod={(kodeIder) => {
            const y = ytringer.find((x) => x.id === markering.ytringId)
            if (y) void kodeUtvalg(y, markering.tekst, kodeIder)
            window.getSelection()?.removeAllRanges()
            setMarkering(null)
          }}
          onOpprettKode={opprettKode}
          onLaas={() => setMarkering((m) => (m && !m.laast ? { ...m, laast: true } : m))}
          onLukk={() => {
            window.getSelection()?.removeAllRanges()
            setMarkering(null)
          }}
        />
      )}
      {transkriberApen && medie && transkripsjon && (
        <TranskriberFraOpptak
          prosjektId={prosjektId}
          sesjonId={sesjon.id}
          navn={sesjon.deltakerKoder.join(', ') || t.sesjoner.ukjentDeltaker}
          medie={medie}
          harTekst={(ytringer?.length ?? 0) > 0}
          onLukk={() => setTranskriberApen(false)}
        />
      )}
    </div>
  )
}
