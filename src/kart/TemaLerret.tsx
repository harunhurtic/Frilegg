// Tematiseringssiden: ett lerret som fyller hele fanen, med flytende
// verktøy rundt (som Miro/FigJam). Koder er kort som kan dras sammen i
// temaer; temaer kan nøstes; notater kan settes hvor som helst. Paneler for
// koder, sitater og detaljer flyter over lerretet i stedet for å ligge under.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Button, Paragraph, Heading } from '@digdir/designsystemet-react'
import { KodeIcon } from '../lerret/ikoner'
import { APNE_ENDRINGER } from '../components/EndringerDialog'
import { SparklesIcon, TrashIcon, XMarkIcon, PencilIcon, PlusIcon, HexagonGridIcon, ArrowsSquarepathIcon, SidebarRightIcon, SidebarRightFillIcon, MinusIcon, TableCellsMergeIcon, TenancyIcon, BranchingIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { hentKommandoBehandler, type Kommando } from '../core/commands'
import { byggFlyttKodeTilTemaKommando, byggFlyttTemaKommando, byggOppdaterTemaKommando, byggReposisjonerTemaKommando } from '../core/tema-struktur-kommandoer'
import { byggReposisjonerKodeKommando } from '../core/kode-kommandoer'
import { FORESLA_TEMAER, type ForeslaTemaerDetalj } from '../tema-forslag/hendelser'
import { byggFestMemoTilTemaKommando, byggFlyttMemoKommando, byggSettMemoFargeKommando, byggOppdaterMemoKommando, byggOpprettMemoKommando, byggSlettMemoKommando } from '../core/memo-kommandoer'
import { byggLosKodeFraTemaKommando, byggOpprettTemaPaPosisjonKommando, byggSlettTemaKommando, samleKommandoer } from '../core/lerret-kommandoer'
import { Lerret, type LerretHandtak, type Verktoy } from '../lerret/Lerret'
import { LerretNode } from '../lerret/LerretNode'
import { omslutendeBoks, sentrerPaa, skjermTilLerret, tilpassTilBoks, zoomRundt, STANDARD_KAMERA, boksSkjaerHverandre, type Boks, type Kamera } from '../lerret/kamera'
import { useNodeDrag, type DragFerdig } from '../lerret/useNodeDrag'
import { Minikart, Verktoylinje, ZoomKontroller, FlytendePanel, VisKnapp } from '../lerret/FlytendeUI'
import { standardKodePosisjon, nyttObjektPosisjon } from '../lerret/oppsett'
import type { NavModus } from '../lerret/navigasjon'
import { Dialogvindu } from '../components/Dialogvindu'
import { useTematiseringsdata } from './useTematiseringsdata'
import { erSyklisk } from './kart-modell'
import { KodeNode } from './noder/KodeNode'
import { TemaNode } from './noder/TemaNode'
import { NotatNode } from './noder/NotatNode'
import { NOTATFARGER, notatfarge } from './notatfarger'
import { SlaSammenDialog } from './SlaSammenDialog'
import { SkillUtDialog } from './SkillUtDialog'
import { TemaDetaljpanel } from './TemaDetaljpanel'
import { KodeInspektor } from './KodeInspektor'
import { KoderPanel } from './KoderPanel'
import { SitaterPanel } from './SitaterPanel'
import './tema-lerret.css'

interface Props {
  prosjektId: string
  versjon: number
  onEndret: () => void
  onTilIntervjuer: () => void
}

const NAV_NOKKEL = 'frilegg:lerret-navigasjon'
const VERKTOY_SKJULT_NOKKEL = 'frilegg:lerret-verktoylinje-skjult'
const STANDARD_STORRELSE = { bredde: 240, hoyde: 110 }

function lesNavModus(): NavModus {
  try {
    return localStorage.getItem(NAV_NOKKEL) === 'mus' ? 'mus' : 'styreflate'
  } catch {
    return 'styreflate'
  }
}

type Type = 'kode' | 'tema' | 'notat'
function dele(nokkel: string): { type: Type; id: string } {
  const i = nokkel.indexOf(':')
  return { type: nokkel.slice(0, i) as Type, id: nokkel.slice(i + 1) }
}

export function TemaLerret({ prosjektId, versjon, onEndret, onTilIntervjuer }: Props) {
  const data = useTematiseringsdata(prosjektId, versjon)
  const rotRef = useRef<HTMLDivElement>(null)
  const lerretRef = useRef<LerretHandtak>(null)
  const [storrelser, setStorrelser] = useState<Map<string, { bredde: number; hoyde: number }>>(new Map())
  const [visning, setVisning] = useState({ bredde: 1000, hoyde: 700 })
  const [kamera, setKamera] = useState<Kamera>(STANDARD_KAMERA)
  const [navModus, setNavModus] = useState<NavModus>(lesNavModus)
  const [verktoy, setVerktoy] = useState<Verktoy>('velg')
  const [plasser, setPlasser] = useState<'notat' | 'tema' | null>(null)
  /** «Nytt tema» og «Nytt notat» er egne verktøy: de bytter bort fra hånd-verktøyet, og er det eneste som lar et klikk på lerretet lage noe. */
  function startPlassering(type: 'notat' | 'tema') {
    setVerktoy('velg')
    setPlasser((p) => (p === type ? null : type))
  }
  const plasserNotat = plasser === 'notat'
  const plasserTema = plasser === 'tema'
  const [valgte, setValgte] = useState<Set<string>>(new Set())
  const [koderApen, setKoderApen] = useState(false)
  const [sitaterApen, setSitaterApen] = useState(false)
  const [fullskjerm, setFullskjerm] = useState(false)
  const [redigerTemaId, setRedigerTemaId] = useState<string | null>(null)
  const [redigerNotatId, setRedigerNotatId] = useState<string | null>(null)
  const [slaaSammenApen, setSlaaSammenApen] = useState(false)
  const [skillUtTemaId, setSkillUtTemaId] = useState<string | null>(null)
  const [slettApen, setSlettApen] = useState(false)
  // Detaljpanelet er åpent som standard, og enten åpent eller lukket for alt som velges; det bytter innhold når valget endres.
  const [detaljerPaa, setDetaljerPaa] = useState(true)
  // Verktøylinjen kan skjules så den går ut av veien; valget huskes.
  const [verktoySkjult, setVerktoySkjultState] = useState(() => localStorage.getItem(VERKTOY_SKJULT_NOKKEL) === '1')
  const setVerktoySkjult = (skjult: boolean) => {
    setVerktoySkjultState(skjult)
    localStorage.setItem(VERKTOY_SKJULT_NOKKEL, skjult ? '1' : '0')
  }
  const [dropMalNokkel, setDropMalNokkel] = useState<string | null>(null)
  const harTilpasset = useRef(false)
  const [kanAngre, setKanAngre] = useState(() => hentKommandoBehandler().kanAngre())
  const [kanGjoreOm, setKanGjoreOm] = useState(() => hentKommandoBehandler().kanGjoreOm())

  // Hurtigtaster for verktøyene (som i Figma/Miro): V velg og flytt, H flytt lerretet, T nytt tema, N nytt notat, Esc tilbake til «Velg og flytt».
  const startPlasseringRef = useRef(startPlassering)
  startPlasseringRef.current = startPlassering
  const plasserRef = useRef(plasser)
  plasserRef.current = plasser
  const aktivtVerktoyRef = useRef(verktoy)
  aktivtVerktoyRef.current = verktoy
  useEffect(() => {
    function tast(e: globalThis.KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const mal = e.target as HTMLElement | null
      if (mal && (mal.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(mal.tagName) || mal.closest('dialog[open]'))) return
      // Bare når lerretet er synlig (fanen er åpen).
      const rot = rotRef.current
      if (!rot || rot.offsetParent === null) return
      const tast = e.key.toLowerCase()
      if (tast === 'v') {
        setVerktoy('velg')
        setPlasser(null)
      } else if (tast === 'h') {
        setVerktoy('hand')
        setPlasser(null)
      } else if (tast === 't') startPlasseringRef.current('tema')
      else if (tast === 'n') startPlasseringRef.current('notat')
      else if (e.key === 'Escape' && (plasserRef.current || aktivtVerktoyRef.current === 'hand')) {
        setVerktoy('velg')
        setPlasser(null)
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', tast)
    return () => window.removeEventListener('keydown', tast)
  }, [])

  const { temaer, koder, notater } = data

  useEffect(() => {
    const behandler = hentKommandoBehandler()
    const synk = () => {
      setKanAngre(behandler.kanAngre())
      setKanGjoreOm(behandler.kanGjoreOm())
    }
    return behandler.abonner(synk)
  }, [])

  const settKameraFn = useCallback((f: (k: Kamera) => Kamera) => setKamera(f), [])
  const velgNavModus = (m: NavModus) => {
    setNavModus(m)
    try {
      localStorage.setItem(NAV_NOKKEL, m)
    } catch {
      /* lagring er valgfritt */
    }
  }

  const onStorrelse = useCallback((nokkel: string, bredde: number, hoyde: number) => {
    setStorrelser((forrige) => {
      const gammel = forrige.get(nokkel)
      if (gammel && gammel.bredde === bredde && gammel.hoyde === hoyde) return forrige
      return new Map(forrige).set(nokkel, { bredde, hoyde })
    })
  }, [])
  const onVisning = useCallback((bredde: number, hoyde: number) => setVisning({ bredde, hoyde }), [])

  // ----- Posisjoner og bokser -----
  const frieKoder = useMemo(() => koder.filter((k) => k.temaId === null), [koder])
  const kodePosisjon = useCallback(
    (kode: (typeof koder)[number]) => {
      if (kode.posisjonX !== null && kode.posisjonY !== null) return { x: kode.posisjonX, y: kode.posisjonY }
      const uten = frieKoder.filter((k) => k.posisjonX === null || k.posisjonY === null)
      return standardKodePosisjon(Math.max(0, uten.findIndex((k) => k.id === kode.id)))
    },
    [frieKoder],
  )

  const noder = useMemo(() => {
    const liste: { nokkel: string; type: Type; x: number; y: number }[] = []
    for (const k of frieKoder) liste.push({ nokkel: `kode:${k.id}`, type: 'kode', ...kodePosisjon(k) })
    for (const tm of temaer) liste.push({ nokkel: `tema:${tm.id}`, type: 'tema', x: tm.posisjonX, y: tm.posisjonY })
    for (const n of notater) liste.push({ nokkel: `notat:${n.id}`, type: 'notat', x: n.posisjonX ?? 0, y: n.posisjonY ?? 0 })
    return liste
  }, [frieKoder, temaer, notater, kodePosisjon])

  const boksFor = useCallback(
    (n: { nokkel: string; x: number; y: number }): Boks => {
      const s = storrelser.get(n.nokkel) ?? STANDARD_STORRELSE
      return { x: n.x, y: n.y, bredde: s.bredde, hoyde: s.hoyde }
    },
    [storrelser],
  )
  const bokser = noder.map((n) => ({ ...boksFor(n), nokkel: n.nokkel, type: n.type }))

  const visningStorrelse = () => lerretRef.current?.visning() ?? { bredde: 1000, hoyde: 700 }

  const tilpass = useCallback(() => {
    setKamera(tilpassTilBoks(omslutendeBoks(bokser), visningStorrelse()))
  }, [bokser])

  // Tilpass til innhold første gang data og størrelser er klare.
  useEffect(() => {
    if (harTilpasset.current || !data.lastet || noder.length === 0) return
    if (noder.some((n) => !storrelser.has(n.nokkel))) return
    harTilpasset.current = true
    setKamera(tilpassTilBoks(omslutendeBoks(noder.map((n) => ({ ...boksFor(n) }))), visningStorrelse(), 100))
  }, [data.lastet, noder, boksFor, storrelser])

  // ----- Valg -----
  const gyldigeValgte = useMemo(() => {
    const finnes = new Set(noder.map((n) => n.nokkel))
    return new Set([...valgte].filter((n) => finnes.has(n)))
  }, [valgte, noder])

  const valgtListe = [...gyldigeValgte].map(dele)
  const valgteKoder = valgtListe.filter((v) => v.type === 'kode').map((v) => koder.find((k) => k.id === v.id)).filter((k): k is NonNullable<typeof k> => Boolean(k))
  const valgteTemaer = valgtListe.filter((v) => v.type === 'tema').map((v) => temaer.find((tm) => tm.id === v.id)).filter((tm): tm is NonNullable<typeof tm> => Boolean(tm))
  const valgteNotater = valgtListe.filter((v) => v.type === 'notat').map((v) => notater.find((n) => n.id === v.id)).filter((n): n is NonNullable<typeof n> => Boolean(n))

  async function utfor(k: Kommando) {
    await hentKommandoBehandler().utfor(k)
    data.oppdater()
    onEndret()
  }

  // ----- Drag og slipp -----
  const onTrykk = useCallback((nokkel: string, _tillegg: boolean) => {
    void _tillegg
    setValgte(new Set([nokkel]))
  }, [])

  async function haandterFerdig(r: DragFerdig) {
    setDropMalNokkel(null)
    if (!r.flyttet) {
      if (r.tillegg) {
        setValgte((v) => {
          const ny = new Set(v)
          if (ny.has(r.nokkel)) ny.delete(r.nokkel)
          else ny.add(r.nokkel)
          return ny
        })
      } else {
        setValgte(new Set([r.nokkel]))
      }
      return
    }
    const flyttede = r.ider.map(dele)
    const kommandoer: Kommando[] = []

    const mal = document
      .elementsFromPoint(r.slipp.x, r.slipp.y)
      .map((el) => (el as HTMLElement).closest('[data-node]') as HTMLElement | null)
      .find((el) => el && !r.ider.includes(el.dataset.node ?? ''))
    const malNokkel = mal?.dataset.node
    const malDel = malNokkel ? dele(malNokkel) : null

    const kodeFlyttet = flyttede.filter((f) => f.type === 'kode')
    const temaFlyttet = flyttede.filter((f) => f.type === 'tema')

    if (malDel?.type === 'tema' && (kodeFlyttet.length > 0 || temaFlyttet.length === 1 || flyttede.some((f) => f.type === 'notat'))) {
      for (const f of kodeFlyttet) {
        const kode = koder.find((k) => k.id === f.id)
        if (kode) kommandoer.push(byggFlyttKodeTilTemaKommando(prosjektId, kode, malDel.id))
      }
      if (temaFlyttet.length === 1 && kodeFlyttet.length === 0) {
        const kilde = temaer.find((tm) => tm.id === temaFlyttet[0].id)
        if (kilde && !erSyklisk(temaer, kilde.id, malDel.id)) kommandoer.push(byggFlyttTemaKommando(prosjektId, kilde, malDel.id))
      }
      // Et notat som slippes på et tema, legges i temaet (og vises under «Notater» i detaljene).
      for (const f of flyttede.filter((x) => x.type === 'notat')) {
        const n = notater.find((m) => m.id === f.id)
        if (n) kommandoer.push(byggFestMemoTilTemaKommando(prosjektId, n, malDel.id))
      }
    } else if (malDel?.type === 'kode' && kodeFlyttet.length === 1 && flyttede.length === 1) {
      // Kode dratt på kode: samle dem i et nytt tema der de ligger.
      const a = koder.find((k) => k.id === kodeFlyttet[0].id)
      const b = koder.find((k) => k.id === malDel.id)
      if (a && b) {
        const pb = kodePosisjon(b)
        const { kommando, temaId } = byggOpprettTemaPaPosisjonKommando(prosjektId, t.lerret.nyttTemaNavn, [a, b], { x: pb.x, y: pb.y })
        await utfor(medFasteAndreKoder([a, b], kommando))
        startNyttTemaRedigering(temaId)
        return
      }
    }

    if (kommandoer.length === 0) {
      for (const f of flyttede) {
        if (f.type === 'kode') {
          const kode = koder.find((k) => k.id === f.id)
          if (kode) {
            const p = kodePosisjon(kode)
            kommandoer.push(byggReposisjonerKodeKommando(prosjektId, kode, Math.round(p.x + r.dx), Math.round(p.y + r.dy)))
          }
        } else if (f.type === 'tema') {
          const tema = temaer.find((tm) => tm.id === f.id)
          if (tema) kommandoer.push(byggReposisjonerTemaKommando(prosjektId, tema, Math.round(tema.posisjonX + r.dx), Math.round(tema.posisjonY + r.dy)))
        } else {
          const n = notater.find((m) => m.id === f.id)
          if (n) kommandoer.push(byggFlyttMemoKommando(prosjektId, n, Math.round((n.posisjonX ?? 0) + r.dx), Math.round((n.posisjonY ?? 0) + r.dy)))
        }
      }
    }
    if (kommandoer.length === 0) return
    await utfor(kommandoer.length === 1 ? kommandoer[0] : samleKommandoer('Flytt objekter på lerretet', prosjektId, kommandoer))
  }

  const { drag, onPointerDownNode, ryddDrag } = useNodeDrag({ zoom: kamera.zoom, valgte: gyldigeValgte, onTrykk, onFerdig: haandterFerdig })

  // Fjern forskyvningen fra draing når de nye plasseringene er lastet og tegnet.
  useLayoutEffect(() => {
    ryddDrag()
  }, [temaer, koder, notater, ryddDrag])

  // Fremhev tema som kan ta imot det som dras (ved å sjekke elementet under pekeren, én gang per bildeoppdatering).
  const drarNa = Boolean(drag && !drag.ferdig)
  useEffect(() => {
    if (!drarNa) return
    const draIder = drag?.ider ?? new Set<string>()
    let ramme = 0
    let sist: { x: number; y: number } | null = null
    function sjekk() {
      ramme = 0
      if (!sist) return
      const { x, y } = sist
      const el = document
        .elementsFromPoint(x, y)
        .map((e) => (e as HTMLElement).closest('[data-node-type="tema"]') as HTMLElement | null)
        .find((e) => e && !draIder.has(e.dataset.node ?? ''))
      setDropMalNokkel(el?.dataset.node ?? null)
    }
    function peker(e: PointerEvent) {
      sist = { x: e.clientX, y: e.clientY }
      if (!ramme) ramme = requestAnimationFrame(sjekk)
    }
    window.addEventListener('pointermove', peker)
    return () => {
      window.removeEventListener('pointermove', peker)
      if (ramme) cancelAnimationFrame(ramme)
      setDropMalNokkel(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drarNa])

  // ----- Handlinger -----
  function startNyttTemaRedigering(temaId: string) {
    setValgte(new Set([`tema:${temaId}`]))
    setRedigerTemaId(temaId)
  }

  function sentrum(): { x: number; y: number } {
    const v = visningStorrelse()
    return skjermTilLerret(kamera, { x: v.bredde / 2, y: v.hoyde / 2 })
  }

  async function nyttTema(plassering?: { x: number; y: number }) {
    const pos = plassering ? { x: Math.round(plassering.x - 145), y: Math.round(plassering.y - 40) } : nyttObjektPosisjon(sentrum(), temaer.length)
    setPlasser(null)
    const { kommando, temaId } = byggOpprettTemaPaPosisjonKommando(prosjektId, t.lerret.nyttTemaNavn, [], pos)
    await utfor(kommando)
    startNyttTemaRedigering(temaId)
  }

  /**
   * Frie koder uten egen plass ligger i et rutenett i rekkefølge. Forlater en kode rutenettet (fordi den blir et tema eller legges i et), ville de neste
   * gli inn i plassen den lot stå tom, og havne under det nye temaet. Derfor festes de andre der de ligger nå, før kommandoen utføres.
   */
  function medFasteAndreKoder(forlater: (typeof koder), kommando: Kommando): Kommando {
    const ut = new Set(forlater.map((k) => k.id))
    if (!forlater.some((k) => k.temaId === null)) return kommando
    const festet = frieKoder
      .filter((k) => !ut.has(k.id) && (k.posisjonX === null || k.posisjonY === null))
      .map((k) => {
        const p = kodePosisjon(k)
        return byggReposisjonerKodeKommando(prosjektId, k, Math.round(p.x), Math.round(p.y))
      })
    return festet.length === 0 ? kommando : samleKommandoer(kommando.etikett, prosjektId, [...festet, kommando])
  }

  async function samleValgteKoder(overordnet: (typeof temaer)[number] | null) {
    if (valgteKoder.length === 0) return
    const poss = valgteKoder.map(kodePosisjon)
    const snitt = { x: poss.reduce((s, p) => s + p.x, 0) / poss.length, y: poss.reduce((s, p) => s + p.y, 0) / poss.length }
    const { kommando, temaId } = byggOpprettTemaPaPosisjonKommando(prosjektId, t.lerret.nyttTemaNavn, valgteKoder, { x: Math.round(snitt.x), y: Math.round(snitt.y) }, overordnet?.id ?? null)
    await utfor(medFasteAndreKoder(valgteKoder, kommando))
    startNyttTemaRedigering(temaId)
  }

  /** Gjør én kode om til et tema (med kodens navn), rett der koden ligger. */
  async function gjorKodeTilTema(kode: (typeof koder)[number]) {
    const p = kodePosisjon(kode)
    const { kommando, temaId } = byggOpprettTemaPaPosisjonKommando(prosjektId, kode.navn, [kode], { x: Math.round(p.x), y: Math.round(p.y) })
    await utfor(medFasteAndreKoder([kode], kommando))
    setValgte(new Set([`tema:${temaId}`]))
  }

  async function leggValgteKoderITema(tema: (typeof temaer)[number]) {
    const k = valgteKoder.map((kode) => byggFlyttKodeTilTemaKommando(prosjektId, kode, tema.id))
    await utfor(medFasteAndreKoder(valgteKoder, samleKommandoer(`Legg koder i «${tema.navn}»`, prosjektId, k)))
    setValgte(new Set([`tema:${tema.id}`]))
  }

  async function lagreTemaNavn(temaId: string, navn: string) {
    setRedigerTemaId(null)
    const tema = temaer.find((tm) => tm.id === temaId)
    if (tema && tema.navn !== navn) await utfor(byggOppdaterTemaKommando(prosjektId, tema, navn, tema.beskrivelse))
  }

  async function plasserNyttNotat(p: { x: number; y: number }) {
    const { kommando, memoId } = byggOpprettMemoKommando(prosjektId, { objektType: 'lerret', objektId: null, tekst: '', forfatter: '', posisjonX: Math.round(p.x), posisjonY: Math.round(p.y) })
    await utfor(kommando)
    setPlasser(null)
    setValgte(new Set([`notat:${memoId}`]))
    setRedigerNotatId(memoId)
  }

  async function slettValgte() {
    const kommandoer: Kommando[] = []
    for (const tema of valgteTemaer) {
      kommandoer.push(byggSlettTemaKommando(prosjektId, tema, koder.filter((k) => k.temaId === tema.id), temaer.filter((u) => u.overordnetTemaId === tema.id)))
    }
    for (const n of valgteNotater) kommandoer.push(byggSlettMemoKommando(prosjektId, n))
    setSlettApen(false)
    setValgte(new Set())
    if (kommandoer.length > 0) await utfor(samleKommandoer('Slett fra lerretet', prosjektId, kommandoer))
  }

  async function taKodeUtAvTema(kode: (typeof koder)[number]) {
    const tema = temaer.find((tm) => tm.id === kode.temaId)
    if (!tema) return
    const pos = { x: Math.round(tema.posisjonX + 20 + Math.random() * 40), y: Math.round(tema.posisjonY + (storrelser.get(`tema:${tema.id}`)?.hoyde ?? 140) + 24) }
    await utfor(byggLosKodeFraTemaKommando(prosjektId, kode, pos))
  }

  function finnPaaLerret(nokkel: string) {
    const n = noder.find((x) => x.nokkel === nokkel)
    if (!n) return
    const b = boksFor(n)
    setValgte(new Set([nokkel]))
    setKamera((k) => sentrerPaa({ ...k, zoom: Math.max(k.zoom, 0.8) }, { x: b.x + b.bredde / 2, y: b.y + b.hoyde / 2 }, visningStorrelse()))
  }

  // Rekkefølgen objektene ble dratt over i en markering: det første blir det første i valget.
  const sveipRekkefolge = useRef<string[]>([])
  function onMarkeringUnderveis(boks: Boks | null) {
    if (!boks) {
      sveipRekkefolge.current = []
      return
    }
    for (const n of noder) {
      if (boksSkjaerHverandre(boks, boksFor(n)) && !sveipRekkefolge.current.includes(n.nokkel)) sveipRekkefolge.current.push(n.nokkel)
    }
  }

  function onMarkering(boks: Boks, tillegg: boolean) {
    const treffSett = new Set(noder.filter((n) => boksSkjaerHverandre(boks, boksFor(n))).map((n) => n.nokkel))
    const treff = [...sveipRekkefolge.current.filter((n) => treffSett.has(n)), ...[...treffSett].filter((n) => !sveipRekkefolge.current.includes(n))]
    sveipRekkefolge.current = []
    setValgte(tillegg ? new Set([...gyldigeValgte, ...treff]) : new Set(treff))
  }

  function onNodeTastatur(e: KeyboardEvent<HTMLDivElement>, nokkel: string) {
    if (e.target !== e.currentTarget) return
    const steg = e.shiftKey ? 50 : 10
    const piler: Record<string, [number, number]> = { ArrowLeft: [-steg, 0], ArrowRight: [steg, 0], ArrowUp: [0, -steg], ArrowDown: [0, steg] }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      setValgte(e.shiftKey ? new Set([...gyldigeValgte, nokkel]) : new Set([nokkel]))
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      // Koder hører til transkripsjonen og slettes ikke fra lerretet.
      if (dele(nokkel).type === 'kode') return
      if (!gyldigeValgte.has(nokkel)) setValgte(new Set([nokkel]))
      setSlettApen(true)
    } else if (e.key === 'F2' && dele(nokkel).type === 'tema') {
      setRedigerTemaId(dele(nokkel).id)
    } else if (piler[e.key]) {
      e.preventDefault()
      const [dx, dy] = piler[e.key]
      const ider = gyldigeValgte.has(nokkel) ? [...gyldigeValgte] : [nokkel]
      void haandterFerdig({ nokkel, ider, flyttet: true, dx, dy, tillegg: false, slipp: { x: -1, y: -1 } })
    }
  }

  // ----- Fullskjerm -----
  useEffect(() => {
    function endret() {
      if (!document.fullscreenElement) setFullskjerm(false)
    }
    document.addEventListener('fullscreenchange', endret)
    return () => document.removeEventListener('fullscreenchange', endret)
  }, [])

  async function byttFullskjerm() {
    if (fullskjerm) {
      setFullskjerm(false)
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined)
    } else {
      setFullskjerm(true)
      await rotRef.current?.requestFullscreen?.().catch(() => undefined)
    }
  }

  // ----- Tegning -----
  const forskyvning = (nokkel: string) => (drag?.ider.has(nokkel) ? { dx: drag.dx, dy: drag.dy } : { dx: 0, dy: 0 })
  const koblinger = temaer.filter((tm) => tm.overordnetTemaId).map((tm) => {
    const forelder = temaer.find((f) => f.id === tm.overordnetTemaId)
    if (!forelder) return null
    const a = boksFor({ nokkel: `tema:${forelder.id}`, x: forelder.posisjonX + forskyvning(`tema:${forelder.id}`).dx, y: forelder.posisjonY + forskyvning(`tema:${forelder.id}`).dy })
    const b = boksFor({ nokkel: `tema:${tm.id}`, x: tm.posisjonX + forskyvning(`tema:${tm.id}`).dx, y: tm.posisjonY + forskyvning(`tema:${tm.id}`).dy })
    const fra = { x: a.x + a.bredde / 2, y: a.y + a.hoyde }
    const til = { x: b.x + b.bredde / 2, y: b.y }
    const midt = (fra.y + til.y) / 2
    return { id: tm.id, d: `M ${fra.x} ${fra.y} C ${fra.x} ${midt}, ${til.x} ${midt}, ${til.x} ${til.y}` }
  }).filter((k): k is { id: string; d: string } => Boolean(k))

  /** Alle kodede utdrag for kodene i et tema (hver bare én gang). */
  function utdragForTema(temaId: string) {
    const sett = new Map<string, NonNullable<ReturnType<typeof data.utdragPerKode.get>>[number]>()
    for (const k of koder.filter((x) => x.temaId === temaId)) for (const u of data.utdragPerKode.get(k.id) ?? []) sett.set(u.id, u)
    return [...sett.values()]
  }

  // Undertemaene til de valgte temaene: «Fjern alle undertema» gjør dem til vanlige temaer.
  const underTemaerAvValgte = temaer.filter((u) => u.overordnetTemaId && valgteTemaer.some((v) => v.id === u.overordnetTemaId))
  async function fjernUndertemaer(liste: typeof temaer, etikett: string) {
    const kommandoer = liste.map((tm) => byggFlyttTemaKommando(prosjektId, tm, null))
    await utfor(kommandoer.length === 1 ? kommandoer[0] : samleKommandoer(etikett, prosjektId, kommandoer))
  }
  // Valgmenyen svever over det første valgte kortet (og følger det når kameraet eller kortet flyttes). På små skjermer ligger den fast øverst.
  const verktoyRef = useRef<HTMLDivElement>(null)
  // Ett valgt notat: «1 valgt» og fargene på første linje, «Rediger», «Slett» og «Fjern valg» på neste.
  const enNotat = valgteNotater.length === 1 && valgteTemaer.length === 0 && valgteKoder.length === 0
  const [verktoyPos, setVerktoyPos] = useState<{ left: number; top: number; under: boolean } | null>(null)
  const forsteValgt = [...gyldigeValgte][0]
  useLayoutEffect(() => {
    const node = forsteValgt ? noder.find((n) => n.nokkel === forsteValgt) : undefined
    if (!node) {
      setVerktoyPos((p) => (p === null ? p : null))
      return
    }
    const b = boksFor(node)
    const f = drag?.ider.has(node.nokkel) ? { dx: drag.dx, dy: drag.dy } : { dx: 0, dy: 0 }
    const vis = lerretRef.current?.visning() ?? { bredde: 1000, hoyde: 700 }
    const meny = verktoyRef.current
    // Menyens naturlige størrelse (uten bredden den eventuelt ble begrenset til sist).
    if (meny) meny.style.maxWidth = ''
    const bredde = meny?.offsetWidth ?? 420
    const hoyde = meny?.offsetHeight ?? 44
    const mellom = 10
    const midtX = kamera.x + (b.x + f.dx + b.bredde / 2) * kamera.zoom
    const topp = kamera.y + (b.y + f.dy) * kamera.zoom
    const bunn = topp + b.hoyde * kamera.zoom
    const under = topp - hoyde - mellom < 8
    // Menyen skal ikke dekke verktøylinjen, panelene (detaljer, sitater), visningsvalget, minikartet eller zoomknappene: den holdes til siden for dem.
    const yFra = under ? bunn + mellom : topp - mellom - hoyde
    let min = 8
    let maks = vis.bredde - 8
    // Ligger verktøylinjen vannrett nederst (lavt lerret eller mobil), holdes menyen over den, som den holdes til siden for en loddrett.
    let nederst = vis.hoyde - 8
    const rot = rotRef.current
    if (rot) {
      const rr = rot.getBoundingClientRect()
      for (const el of rot.querySelectorAll('.flytende--verktoy, .flytende--panel, .flytende--visning, .flytende--minikart, .flytende--zoom, .flytende__vis')) {
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) continue
        const o = { l: r.left - rr.left, r: r.right - rr.left, t: r.top - rr.top, b: r.bottom - rr.top }
        // Det som ligger nederst (zoom, minikart, vannrett verktøylinje) er lavt og ligger under menyen i lagene; bare det som står på siden holder menyen til siden.
        if (r.height < r.width && (o.t + o.b) / 2 > vis.hoyde / 2) {
          if (el.classList.contains('flytende--verktoy')) nederst = Math.min(nederst, o.t - 8)
          continue
        }
        if (o.b <= yFra || o.t >= yFra + hoyde) continue
        if ((o.l + o.r) / 2 < vis.bredde / 2) min = Math.max(min, o.r + 8)
        else maks = Math.min(maks, o.l - 8)
      }
    }
    // Er det ikke plass til hele menyen ved siden av det som ligger der, brytes den på flere linjer i stedet for å gå under det.
    const rom = Math.max(240, maks - min)
    const brukt = Math.min(bredde, rom)
    const left = Math.round(Math.max(min + brukt / 2, Math.min(midtX, maks - brukt / 2)))
    if (meny && bredde > rom) meny.style.maxWidth = `${Math.round(rom)}px`
    const hoydeBrutt = meny?.offsetHeight ?? hoyde
    const yRaw = under ? bunn + mellom : topp - mellom
    const top = Math.round(under ? Math.min(Math.max(yRaw, 8), Math.max(8, nederst - hoydeBrutt)) : Math.min(Math.max(yRaw, hoydeBrutt + 8), nederst))
    setVerktoyPos((p) => (p && p.left === left && p.top === top && p.under === under ? p : { left, top, under }))
  })
  const enTema = valgteTemaer.length === 1 && valgteKoder.length === 0 && valgteNotater.length === 0 ? valgteTemaer[0] : null
  const enKode = valgteKoder.length === 1 && valgteTemaer.length === 0 && valgteNotater.length === 0 ? valgteKoder[0] : null
  const tomt = data.lastet && noder.length === 0

  const detaljerApen = detaljerPaa && Boolean(enTema || enKode)
  const hoyrePanel = enTema && detaljerApen ? (
    <FlytendePanel tittel={enTema.navn} side="hoyre" bredde={420} onLukk={() => setDetaljerPaa(false)} onKollaps={() => setDetaljerPaa(false)}>
      <TemaDetaljpanel key={enTema.id} prosjektId={prosjektId} temaId={enTema.id} versjon={versjon} onLukk={() => setDetaljerPaa(false)} onEndret={() => { data.oppdater(); onEndret() }} innebygd />
    </FlytendePanel>
  ) : enKode && detaljerApen ? (
    <FlytendePanel tittel={enKode.navn} side="hoyre" bredde={400} onLukk={() => setDetaljerPaa(false)} onKollaps={() => setDetaljerPaa(false)}>
      <KodeInspektor key={enKode.id} prosjektId={prosjektId} kode={enKode} versjon={versjon} onEndret={() => { data.oppdater(); onEndret() }} />
    </FlytendePanel>
  ) : sitaterApen ? (
    <FlytendePanel tittel={t.lerret.sitaterPanel.tittel} side="hoyre" bredde={440} onLukk={() => setSitaterApen(false)}>
      <SitaterPanel prosjektId={prosjektId} versjon={versjon} onEndret={() => { data.oppdater(); onEndret() }} />
    </FlytendePanel>
  ) : null

  return (
    <div
      ref={rotRef}
      className={`lerretside${fullskjerm ? ' lerretside--fullskjerm' : ''}`}
      onKeyDown={(e) => {
        // Escape avbryter plassering av notat og fjerner markeringen (som i Miro/FigJam).
        if (e.key !== 'Escape' || e.defaultPrevented || (e.target as HTMLElement).closest('input, textarea, select, dialog')) return
        setPlasser(null)
        setValgte(new Set())
      }}
    >
      <p id="lerret-hjelp" className="skjult-visuelt">
        {t.lerret.hjelpTekst}
      </p>
      <Lerret
        ref={lerretRef}
        kamera={kamera}
        onKamera={settKameraFn}
        navModus={navModus}
        verktoy={verktoy}
        plasserer={plasser !== null}
        etikett={t.lerret.lerretEtikett}
        beskrivelseId="lerret-hjelp"
        onMarkering={onMarkering}
        onMarkeringUnderveis={onMarkeringUnderveis}
        onBakgrunnKlikk={(p) => {
          if (plasserNotat) void plasserNyttNotat(p)
          else if (plasserTema) void nyttTema(p)
          else setValgte(new Set())
        }}
        onTilpass={tilpass}
        onVisning={onVisning}
      >
        <svg className="lerret__koblinger" aria-hidden="true">
          {koblinger.map((k) => (
            <path key={k.id} d={k.d} />
          ))}
        </svg>
        {temaer.map((tema) => {
          const nokkel = `tema:${tema.id}`
          return (
            <LerretNode
              key={nokkel}
              nokkel={nokkel}
              type="tema"
              x={tema.posisjonX}
              y={tema.posisjonY}
              valgt={gyldigeValgte.has(nokkel)}
              etikett={`${t.lerret.verktoy.nyttTema}: ${tema.navn}`}
              onPointerDown={onPointerDownNode}
              onStorrelse={onStorrelse}
              onTastatur={onNodeTastatur}
              onDobbeltklikk={() => setRedigerTemaId(tema.id)}
            >
              <TemaNode
                tema={tema}
                overordnet={temaer.find((o) => o.id === tema.overordnetTemaId) ?? null}
                koder={koder.filter((k) => k.temaId === tema.id)}
                antallUtdrag={data.tellinger.get(tema.id)?.totalt ?? 0}
                antallNotater={data.antallNotaterPerTema.get(tema.id) ?? 0}
                sitater={data.sitaterPerTema.get(tema.id) ?? []}
                utdrag={utdragForTema(tema.id)}
                redigerNavn={redigerTemaId === tema.id}
                dropMal={drarNa && dropMalNokkel === nokkel}
                onNyttNavn={(navn) => void lagreTemaNavn(tema.id, navn)}
                onAvbrytNavn={() => setRedigerTemaId(null)}
                onFjernKode={(kode) => void taKodeUtAvTema(kode)}
              />
            </LerretNode>
          )
        })}
        {frieKoder.map((kode) => {
          const nokkel = `kode:${kode.id}`
          const p = kodePosisjon(kode)
          return (
            <LerretNode
              key={nokkel}
              nokkel={nokkel}
              type="kode"
              x={p.x}
              y={p.y}
              valgt={gyldigeValgte.has(nokkel)}
              etikett={`${t.kart.kodepalett.split(' (')[0]}: ${kode.navn}`}
              onPointerDown={onPointerDownNode}
              onStorrelse={onStorrelse}
              onTastatur={onNodeTastatur}
            >
              <KodeNode kode={kode} antallUtdrag={data.kodeForekomster.get(kode.id)?.totalt ?? 0} utdrag={data.utdragPerKode.get(kode.id) ?? []} onGjorTilTema={() => void gjorKodeTilTema(kode)} />
            </LerretNode>
          )
        })}
        {notater.map((notat) => {
          const nokkel = `notat:${notat.id}`
          return (
            <LerretNode
              key={nokkel}
              nokkel={nokkel}
              type="notat"
              x={notat.posisjonX ?? 0}
              y={notat.posisjonY ?? 0}
              valgt={gyldigeValgte.has(nokkel)}
              etikett={`${t.lerret.verktoy.nyttNotat}: ${notat.tekst || t.lerret.tomtNotat}`}
              onPointerDown={onPointerDownNode}
              onStorrelse={onStorrelse}
              onTastatur={onNodeTastatur}
              onDobbeltklikk={() => setRedigerNotatId(notat.id)}
            >
              <NotatNode
                notat={notat}
                redigerer={redigerNotatId === notat.id}
                onLagre={(tekst) => {
                  setRedigerNotatId(null)
                  if (tekst !== notat.tekst) void utfor(byggOppdaterMemoKommando(prosjektId, notat, tekst))
                }}
                onAvbryt={() => setRedigerNotatId(null)}
              />
            </LerretNode>
          )
        })}
      </Lerret>

      {tomt && (
        <div className="lerretside__tom">
          <Heading level={2} data-size="sm">
            {t.lerret.tomt.tittel}
          </Heading>
          <Paragraph>{t.lerret.tomt.tekst}</Paragraph>
          <div className="lerretside__tom-knapper">
            <Button type="button" variant="primary" onClick={() => void nyttTema()}>
              <PlusIcon aria-hidden="true" />
              {t.lerret.tomt.knappTema}
            </Button>
            <Button type="button" variant="secondary" onClick={onTilIntervjuer}>
              {t.lerret.tomt.knappIntervjuer}
            </Button>
          </div>
        </div>
      )}

      {plasser && (
        <div className="flytende flytende--plasseringstips" role="status">
          {plasser === 'tema' ? t.lerret.plasserTema : t.lerret.plasserNotat}
          <Button type="button" variant="tertiary" data-size="sm" onClick={() => setPlasser(null)}>
            {t.app.avbryt}
          </Button>
        </div>
      )}

      <Verktoylinje
        verktoy={verktoy}
        onVerktoy={(v) => {
          setVerktoy(v)
          setPlasser(null)
        }}
        plasserNotat={plasserNotat}
        plasserTema={plasserTema}
        onNyttNotat={() => startPlassering('notat')}
        onNyttTema={() => startPlassering('tema')}
        kanAngre={kanAngre}
        kanGjoreOm={kanGjoreOm}
        onAngre={() => void hentKommandoBehandler().angreSiste().then(() => { data.oppdater(); onEndret() })}
        onGjorOm={() => void hentKommandoBehandler().gjorOmSiste().then(() => { data.oppdater(); onEndret() })}
        koderApen={koderApen}
        sitaterApen={sitaterApen}
        historikkApen={false}
        onKoder={() => setKoderApen((v) => !v)}
        onSitater={() => {
          // Bare ett panel til høyre om gangen: åpner man sitatene, lukkes detaljene.
          if (!sitaterApen) setDetaljerPaa(false)
          setSitaterApen(!sitaterApen)
        }}
        onHistorikk={() => window.dispatchEvent(new CustomEvent(APNE_ENDRINGER))}
        skjult={verktoySkjult}
        onSkjult={setVerktoySkjult}
      />

      {koderApen && (
        <FlytendePanel tittel={t.lerret.koderPanel.tittel} side="venstre" bredde={340} onLukk={() => setKoderApen(false)}>
          <KoderPanel koder={koder} temaer={temaer} forekomster={data.kodeForekomster} onFinn={(kode) => finnPaaLerret(kode.temaId ? `tema:${kode.temaId}` : `kode:${kode.id}`)} />
        </FlytendePanel>
      )}

      {hoyrePanel}
      {(enTema || enKode) && !detaljerApen && (
        <VisKnapp
          etikett={t.lerret.detaljfane.vis}
          retning="venstre"
          klasse="flytende__vis--panel"
          onClick={() => {
            setSitaterApen(false)
            setDetaljerPaa(true)
          }}
        />
      )}

      {valgtListe.length > 0 && (
        <div
          ref={verktoyRef}
          className={`flytende flytende--valgbar${verktoyPos ? ' flytende--valgbar-over-kort' : ''}${enNotat ? ' flytende--valgbar-notat' : ''}`}
          role="toolbar"
          aria-label={t.lerret.valgt(valgtListe.length)}
          style={verktoyPos ? { left: verktoyPos.left, top: verktoyPos.top, transform: verktoyPos.under ? 'translateX(-50%)' : 'translate(-50%, -100%)' } : undefined}
        >
          <span className="flytende__valgtall">{t.lerret.valgt(valgtListe.length)}</span>
          {valgteKoder.length > 0 && valgteTemaer.length === 0 && (
            <Button type="button" variant="primary" data-size="sm" onClick={() => void samleValgteKoder(null)}>
              <HexagonGridIcon aria-hidden="true" />
              {t.lerret.handlinger.opprettTema(valgteKoder.length)}
            </Button>
          )}
          {valgteKoder.length > 0 && valgteTemaer.length === 1 && (
            <>
              <Button type="button" variant="primary" data-size="sm" onClick={() => void leggValgteKoderITema(valgteTemaer[0])}>
                <KodeIcon aria-hidden="true" />
                {t.lerret.handlinger.leggITema(valgteTemaer[0].navn)}
              </Button>
              <Button type="button" variant="secondary" data-size="sm" onClick={() => void samleValgteKoder(valgteTemaer[0])}>
                <ArrowsSquarepathIcon aria-hidden="true" />
                {t.lerret.handlinger.undertema}
              </Button>
            </>
          )}
          {valgteTemaer.length >= 2 && valgteKoder.length === 0 && (
            <Button type="button" variant="primary" data-size="sm" onClick={() => setSlaaSammenApen(true)}>
              <TableCellsMergeIcon aria-hidden="true" />
              {t.lerret.handlinger.slaaSammen(valgteTemaer.length)}
            </Button>
          )}
          {/* Det første valgte (klikket eller dratt over først) blir overordnet tema, det andre blir undertemaet. */}
          {valgteTemaer.length === 2 &&
            valgteKoder.length === 0 &&
            valgteNotater.length === 0 &&
            !erSyklisk(temaer, valgteTemaer[1].id, valgteTemaer[0].id) &&
            valgteTemaer[1].overordnetTemaId !== valgteTemaer[0].id && (
              <Button type="button" variant="secondary" data-size="sm" onClick={() => void utfor(byggFlyttTemaKommando(prosjektId, valgteTemaer[1], valgteTemaer[0].id))}>
                <TenancyIcon aria-hidden="true" />
                {t.lerret.handlinger.somUndertema(valgteTemaer[1].navn, valgteTemaer[0].navn)}
              </Button>
            )}
          {/* Foreslår nye temaer ut fra de valgte kodene og kodene i de valgte temaene, i en ny versjon. */}
          {(valgteKoder.length > 0 || valgteTemaer.length >= 2) && valgteNotater.length === 0 && (
            <Button
              type="button"
              variant="secondary"
              data-color="brand2"
              data-size="sm"
              onClick={() => {
                const valgteIder = new Set(valgteTemaer.map((tm) => tm.id))
                const kodeIder = new Set([...valgteKoder.map((k) => k.id), ...koder.filter((k) => k.temaId && valgteIder.has(k.temaId)).map((k) => k.id)])
                const detail: ForeslaTemaerDetalj = { kodeIder: [...kodeIder] }
                window.dispatchEvent(new CustomEvent(FORESLA_TEMAER, { detail }))
              }}
            >
              <SparklesIcon aria-hidden="true" />
              {t.temaforslag.knapp}
            </Button>
          )}
          {valgteNotater.length > 0 && valgteTemaer.length === 0 && valgteKoder.length === 0 && (
            <div className="notatfarger" role="group" aria-label={t.lerret.notatfarge}>
              {NOTATFARGER.map((f) => (
                <button
                  key={f.nokkel}
                  type="button"
                  style={{ ['--notat-bakgrunn' as string]: f.bakgrunn, ['--notat-kant' as string]: f.kant }}
                  aria-label={f.navn}
                  title={f.navn}
                  aria-pressed={valgteNotater.every((n) => notatfarge(n.farge).nokkel === f.nokkel)}
                  onClick={() => void utfor(byggSettMemoFargeKommando(prosjektId, valgteNotater, f.nokkel))}
                />
              ))}
            </div>
          )}
          {(enTema || enKode) && (
            <Button type="button" variant="secondary" data-size="sm" aria-pressed={detaljerApen} aria-expanded={detaljerApen} onClick={() => {
                if (!detaljerPaa) setSitaterApen(false)
                setDetaljerPaa(!detaljerPaa)
              }}>
              {detaljerApen ? <SidebarRightFillIcon aria-hidden="true" /> : <SidebarRightIcon aria-hidden="true" />}
              {t.lerret.handlinger.detaljer}
            </Button>
          )}
          {enTema && (
            <Button type="button" variant="secondary" data-size="sm" onClick={() => setRedigerTemaId(enTema.id)}>
              <PencilIcon aria-hidden="true" />
              {t.lerret.handlinger.giNyttNavn}
            </Button>
          )}
          {enTema && (koder.some((k) => k.temaId === enTema.id) || temaer.some((u) => u.overordnetTemaId === enTema.id)) && (
            <Button type="button" variant="secondary" data-size="sm" onClick={() => setSkillUtTemaId(enTema.id)}>
              <BranchingIcon aria-hidden="true" />
              {t.kart.skillUt}
            </Button>
          )}
          {enNotat && (
            <Button type="button" variant="secondary" data-size="sm" onClick={() => setRedigerNotatId(valgteNotater[0].id)}>
              <PencilIcon aria-hidden="true" />
              {t.lerret.handlinger.rediger}
            </Button>
          )}
          <div className="flytende__avslutt" role="group" aria-label={t.lerret.handlinger.slettEllerFjern}>
            {/* «Fjern alle undertema» for ett valgt overordnet tema; «Fjern … som undertema» når alle valgte er undertemaer.
                Et tema som er begge deler, får begge (først «alle undertema»), så det kan løsnes fra forelderen uten å miste undertemaene sine. */}
            {valgteKoder.length === 0 && valgteTemaer.length === 1 && underTemaerAvValgte.length > 0 && (
              <Button type="button" variant="secondary" data-size="sm" onClick={() => void fjernUndertemaer(underTemaerAvValgte, t.lerret.handlinger.fjernAlleUndertema)}>
                <MinusIcon aria-hidden="true" />
                {t.lerret.handlinger.fjernAlleUndertema}
              </Button>
            )}
            {valgteKoder.length === 0 && valgteTemaer.length > 0 && valgteTemaer.every((tm) => tm.overordnetTemaId) && (
              <Button type="button" variant="secondary" data-size="sm" onClick={() => void fjernUndertemaer(valgteTemaer, 'Fjern som undertema')}>
                <MinusIcon aria-hidden="true" />
                {t.lerret.handlinger.fjernSomUndertema(valgteTemaer.map((tm) => tm.navn))}
              </Button>
            )}
            {valgteTemaer.length + valgteNotater.length > 0 && (
              <Button type="button" variant="secondary" data-size="sm" data-color="danger" onClick={() => setSlettApen(true)}>
                <TrashIcon aria-hidden="true" />
                {t.lerret.handlinger.slett}
              </Button>
            )}
            <Button type="button" variant="secondary" data-size="sm" onClick={() => setValgte(new Set())}>
              <XMarkIcon aria-hidden="true" />
              {t.lerret.handlinger.fjernValg}
            </Button>
          </div>
        </div>
      )}

      <ZoomKontroller
        zoom={kamera.zoom}
        onInn={() => setKamera((k) => zoomRundt(k, { x: visningStorrelse().bredde / 2, y: visningStorrelse().hoyde / 2 }, k.zoom * 1.25))}
        onUt={() => setKamera((k) => zoomRundt(k, { x: visningStorrelse().bredde / 2, y: visningStorrelse().hoyde / 2 }, k.zoom / 1.25))}
        onNullstill={() => setKamera((k) => zoomRundt(k, { x: visningStorrelse().bredde / 2, y: visningStorrelse().hoyde / 2 }, 1))}
        onTilpass={tilpass}
        fullskjerm={fullskjerm}
        onFullskjerm={() => void byttFullskjerm()}
        navModus={navModus}
        onNavModus={velgNavModus}
      />
      {noder.length > 0 && (
        <Minikart
          kamera={kamera}
          visning={visning}
          noder={bokser}
          onSentrer={(p) => setKamera((k) => sentrerPaa(k, p, visningStorrelse()))}
        />
      )}

      {slaaSammenApen && (
        <SlaSammenDialog
          prosjektId={prosjektId}
          kildeTemaer={valgteTemaer}
          alleTemaer={temaer}
          alleKoder={koder}
          onLukk={() => setSlaaSammenApen(false)}
          onFerdig={() => {
            setSlaaSammenApen(false)
            setValgte(new Set())
            data.oppdater()
            onEndret()
          }}
        />
      )}

      {skillUtTemaId && temaer.find((tm) => tm.id === skillUtTemaId) && (
        <SkillUtDialog
          prosjektId={prosjektId}
          kildeTema={temaer.find((tm) => tm.id === skillUtTemaId)!}
          alleTemaer={temaer}
          alleKoder={koder}
          onLukk={() => setSkillUtTemaId(null)}
          onFerdig={() => {
            setSkillUtTemaId(null)
            data.oppdater()
            onEndret()
          }}
        />
      )}

      {slettApen && (
        <Dialogvindu
          tittel={t.lerret.sletting.tittel(valgteTemaer.length + valgteNotater.length)}
          onLukk={() => setSlettApen(false)}
          handlinger={
            <>
              <Button type="button" variant="primary" data-color="danger" onClick={() => void slettValgte()}>
                <TrashIcon aria-hidden="true" />
                {t.lerret.sletting.bekreft}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setSlettApen(false)}>
                {t.app.avbryt}
              </Button>
            </>
          }
        >
          <Paragraph>{t.lerret.sletting.tekst}</Paragraph>
          <ul>
            {[...valgteTemaer.map((x) => x.navn), ...valgteNotater.map((x) => x.tekst || t.lerret.tomtNotat)].map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </Dialogvindu>
      )}
    </div>
  )
}
