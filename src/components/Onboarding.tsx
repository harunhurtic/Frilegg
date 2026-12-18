// Introduksjon til Frilegg. Brukeren velger først mellom en rask og en detaljert gjennomgang. Begge viser
// eksempeldata i et midlertidig prosjekt (se onboarding/demo-prosjekt.ts) som bygges opp etter hvert som
// gjennomgangen kommer til dem og slettes når den er ferdig, så brukerens egne prosjekter ikke berøres.
// Kortet er ikke modalt og står ved siden av det som er markert; hvert steg markerer høyst én ting, og kan
// åpne og trykke på de ekte delene av appen (menyer, dialoger, visninger). Et gjennomsiktig skjold hindrer
// at man klikker rundt i appen midt i gjennomgangen. Vises første gang man oppretter et prosjekt, og igjen fra Info.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button, Heading, Paragraph } from '@digdir/designsystemet-react'
import { ArrowLeftIcon, ArrowRightIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { naviger, type FaneId } from '../core/router'
import type { Prosjekt } from '../domain/types'
import { opprettDemoProsjekt, fjernDemoProsjekt, settDemoLag, type DemoLag } from '../onboarding/demo-prosjekt'
import { hentKommandoBehandler } from '../core/commands'
import { byggSettTemaStatusKommando } from '../core/tema-kommandoer'
import { hentTemaer } from '../data/tema-repo'
import { lagPeker, flyttKort, senter, vent, type Peker } from '../onboarding/animasjon'
import { hentOnboardingTilstand, nullstillOnboardingTilstand, settOnboardingTilstand, useOnboardingTilstand, type Modus } from '../onboarding/styring'

export const ONBOARDING_NOKKEL = 'frilegg:onboarding-ferdig'

type Maal = Element | Range

const alle = (selektor: string) => [...document.querySelectorAll<HTMLElement>(selektor)]
const utenKort = (e: HTMLElement) => !e.closest('.onboarding')
const hovedfane = (navn: string) => () => alle('.hovedfaner [role="tab"]').filter((e) => e.textContent?.includes(navn))
const forsteHovedfane = () => alle('.hovedfaner [role="tab"]').slice(0, 1)
const knapp = (tekst: string) => () => alle('button').filter((e) => utenKort(e) && e.textContent?.includes(tekst))
const velg = (selektor: string) => () => alle(selektor).filter(utenKort)
const klikk = (finn: () => HTMLElement[]) => () => finn()[0]?.click()
const forste = (...finn: (() => Maal[])[]) => () => {
  for (const f of finn) {
    const treff = f()
    if (treff.length > 0) return treff
  }
  return []
}

type Eksempel = 'video' | 'lyd' | 'tekst'

/** Det et steg kan bruke mens det viser noe: sjekk om steget er forlatt, og bygg eksempeldataene videre. */
interface Ctx {
  avbrutt: () => boolean
  settLag: (lag: DemoLag, paaNytt?: boolean) => Promise<void>
  /** Løses når kortet har byttet til dette steget (så animasjonene starter først når man ser dem). */
  vist: () => Promise<void>
}

interface StegInfo {
  fane: FaneId | null
  /** Hvor mye av eksempeldataene som skal finnes når steget vises (data, koding, temaer, funn). */
  lag: DemoLag
  /** Det ene på siden som markeres. */
  merke?: () => Maal[]
  /** Eksempeldata som åpnes i editoren (ingen = dataoversikten). */
  sesjon?: Eksempel
  /** Gjøres en kort stund etter at steget vises: trykker på de ekte knappene eller viser en animasjon. Kan gi en rydde-funksjon. */
  apne?: (ctx: Ctx) => void | (() => void)
  /** Steg med samme ressurs etter hverandre deler det som er åpnet (en meny, en dialog): det blir stående åpent mellom dem. */
  ressurs?: string
  /** Gjøres i stedet for `apne` når steget bruker en ressurs som forrige steg allerede har åpnet (f.eks. trykker «Lagre» i dialogen). */
  videre?: (ctx: Ctx) => void | (() => void)
  /** Første steg i en gruppe: kommer man tilbake hit, åpnes ressursen på nytt (f.eks. en tom dialog). */
  ressursStart?: boolean
  /** Når steget ikke bruker en ressurs fra forrige steg (man kommer for eksempel tilbake fra et senere steg), bygges dataene til dette laget i stedet. */
  lagUtenDelt?: DemoLag
  /** Steget lager ekte data i demonstrasjonen; når man forlater det, bygges eksempeldataene opp på nytt til riktig lag. */
  skitner?: boolean
  /** Gjøres når man forlater steget (i tillegg til at åpne vinduer og menyer lukkes). */
  lukk?: () => void
}

// ---- Handlinger på de ekte delene ---------------------------------------------------------------

/** Åpner «Legg til data»-menyen og holder den åpen (den lukkes ellers av trykk andre steder). */
const dataMeny = () => alle(':popover-open').filter((e) => e.textContent?.includes('Last opp filer'))
const gruppeMeny = () => alle(':popover-open').filter((e) => e.classList.contains('gruppemeny'))

/** Åpner en meny med et trykk og holder den åpen (den lukkes ellers av trykk andre steder). Menyen kan ikke brukes selv. */
function holdMenyApen(trykkPaa: () => HTMLElement[], finnMeny: () => HTMLElement[]): () => void {
  klikk(trykkPaa)()
  let meny: HTMLElement | undefined
  let gjenapne: (() => void) | null = null
  let gjenopprettLukk: (() => void) | null = null
  // Menyen åpnes et øyeblikk etter trykket; lytteren legges på så snart den finnes.
  const id = window.setInterval(() => {
    meny = finnMeny()[0]
    if (!meny) return
    window.clearInterval(id)
    const m = meny
    // Menyen ligger i toppsjiktet over skjoldet, så den gjøres uten trykk og fokus mens gjennomgangen viser den.
    // Den gjøres «manuell», så trykk andre steder ikke lukker den (og den ikke blinker).
    m.inert = true
    try {
      m.hidePopover?.()
      m.setAttribute('popover', 'manual')
      m.showPopover?.()
    } catch {
      /* ikke tilgjengelig */
    }
    // Designsystemet lukker menyen når man trykker utenfor den (f.eks. på «Neste»); mens gjennomgangen viser den, skal den ikke lukkes.
    // Det gjelder både hidePopover og togglePopover (Designsystemet synkroniserer menyen med sin egen tilstand og lukker den ved ethvert trykk utenfor).
    const ekteLukk = m.hidePopover
    const ekteToggle = m.togglePopover
    m.hidePopover = () => undefined
    m.togglePopover = (force?: boolean) => (force === true || !m.matches(':popover-open') ? ekteToggle.call(m, force) : true)
    gjenopprettLukk = () => {
      m.hidePopover = ekteLukk
      m.togglePopover = ekteToggle
    }
    gjenapne = () => {
      window.setTimeout(() => {
        if (m.isConnected && !m.matches(':popover-open')) m.showPopover?.()
      }, 0)
    }
    m.addEventListener('toggle', gjenapne)
  }, 30)
  return () => {
    window.clearInterval(id)
    if (meny && gjenapne) meny.removeEventListener('toggle', gjenapne)
    gjenopprettLukk?.()
    if (meny) meny.inert = false
  }
}
const apneDataMeny = () => holdMenyApen(knapp('Legg til data'), dataMeny)
const apneGruppeMeny = () => holdMenyApen(velg('.gruppetagg'), gruppeMeny)

let markertTekst: Range | null = null

/** Markerer «Bare hyggelig» i det andre utsagnet, slik at kodeverktøyet dukker opp. */
function markerTekstIUtsagn(): void {
  const avsnitt = alle('li.ytringsrad p.ytringsrad__tekst')[1]
  if (!avsnitt) return
  const walker = document.createTreeWalker(avsnitt, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  let igjen = 'Bare hyggelig'.length
  let startet = false
  for (let n = walker.nextNode(); n && igjen > 0; n = walker.nextNode()) {
    const lengde = n.textContent?.length ?? 0
    if (!startet) {
      range.setStart(n, 0)
      startet = true
    }
    const ta = Math.min(igjen, lengde)
    range.setEnd(n, ta)
    igjen -= ta
  }
  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(range)
  markertTekst = range
}

/** Markerer teksten og sørger for at kodeverktøyet blir stående (det lukkes ellers av trykk andre steder). */
function holdMarkeringApen(): () => void {
  markerTekstIUtsagn()
  const id = window.setInterval(() => {
    if (!document.querySelector('.kodemarkering')) markerTekstIUtsagn()
  }, 250)
  return () => window.clearInterval(id)
}

/** Tilpasser lerretet til innholdet, så alt som er lagt til er i bildet. */
const tilpassLerret = () => {
  // Kameraet glir på plass (som om noen selv flyttet seg) i stedet for å hoppe. Tilpass og zoom ut gjøres i samme øyeblikk.
  const verden = document.querySelector<HTMLElement>('.lerret__verden')
  verden?.classList.add('lerret__verden--glatt')
  window.setTimeout(() => verden?.classList.remove('lerret__verden--glatt'), 800)
  alle('button[aria-label="Tilpass til innhold"]')[0]?.click()
  alle('button[aria-label="Zoom ut"]')[0]?.click()
}

/** Forrige stegs fane: kommer man til lerretet fra en annen fane, bruker lerretet sin egen første tilpasning (uten ekstra hopp). */
let forrigeFane: string | null = null

const lerretListeKnapp = () => alle('label').filter((e) => e.textContent?.trim() === 'Liste')
const lerretKnapp = () => alle('label').filter((e) => e.textContent?.trim() === 'Lerret')
/** Avspilleren; på mobil, der den ruller ut av bildet mens teksten følger opptaket, i stedet utsagnet som spilles nå (og ellers det første). */
const spillerEllerAktivRad = () => {
  if (!erMobilVisning()) return alle('.editor__avspiller').filter(utenKort)
  const aktiv = alle('li.ytringsrad--aktiv').filter(utenKort)
  return aktiv.length > 0 ? aktiv : alle('li.ytringsrad').filter(utenKort).slice(0, 1)
}

const radKnapp = (kode: string) => () => {
  const rader = alle('.intervjuliste tbody tr').filter((tr) => tr.textContent?.includes(kode))
  // På mobil er hver rad et kort uten «Åpne»-knapp (man trykker på kortet), så kortet markeres.
  if (erMobilVisning()) return rader
  return rader.flatMap((tr) => [...tr.querySelectorAll<HTMLElement>('button')].filter((e) => e.textContent?.trim() === 'Åpne'))
}

/** Viser at man kan rette teksten: åpner rettingen, endrer en ordlyd bokstav for bokstav og setter den tilbake (ingenting lagres), om og om igjen. */
function visRetting(ctx: Ctx): () => void {
  let tekstfelt: HTMLTextAreaElement | null = null
  let original = ''
  const sett = (felt: HTMLTextAreaElement, v: string) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(felt, v)
    felt.dispatchEvent(new Event('input', { bubbles: true }))
  }
  void (async () => {
    alle('li.ytringsrad p.ytringsrad__tekst')[0]?.click()
    await vent(600)
    tekstfelt = document.querySelector<HTMLTextAreaElement>('textarea.ytringsrad__tekstfelt')
    if (!tekstfelt || ctx.avbrutt()) return
    original = tekstfelt.value
    const start = original.indexOf('ble med')
    if (start < 0) return
    const foer = original.slice(0, start)
    const etter = original.slice(start + 7)
    const ny = 'stilte opp'
    while (!ctx.avbrutt() && tekstfelt.isConnected) {
      // Sletter ordlyden bokstav for bokstav, og skriver den nye.
      for (let i = 7; i >= 0 && !ctx.avbrutt(); i--) {
        sett(tekstfelt, foer + 'ble med'.slice(0, i) + etter)
        await vent(80)
      }
      for (let i = 1; i <= ny.length && !ctx.avbrutt(); i++) {
        sett(tekstfelt, foer + ny.slice(0, i) + etter)
        await vent(70)
      }
      await vent(1500)
      if (ctx.avbrutt()) break
      sett(tekstfelt, original)
      await vent(1200)
    }
  })()
  return () => {
    if (tekstfelt && tekstfelt.isConnected) {
      sett(tekstfelt, original || tekstfelt.value)
      tekstfelt.blur()
    }
  }
}

// ---- Animasjoner på lerretet --------------------------------------------------------------------

const kodeKort = (navn: string) => () => alle('[data-node^="kode:"]').filter((e) => e.textContent?.includes(navn))
const temaKort = (navn: string) => () => alle('[data-node^="tema:"]').filter((e) => e.textContent?.includes(navn))
/** Temakortet som har akkurat dette navnet (ikke undertemaer som bare nevner det: «Undertema av «Åpenhet»»). */
const temaMedNavn = (navn: string) => () => alle('[data-node^="tema:"]').filter((e) => e.querySelector('.temanode__navn')?.textContent?.trim() === navn)
const knappMedEtikett = (etikett: string) => () => alle('button').filter((e) => utenKort(e) && (e.getAttribute('aria-label') === etikett || e.textContent?.trim() === etikett))
const lerretFlate = () => document.querySelector<HTMLElement>('.lerret')

/** Kjører en demonstrasjon som kan avbrytes. Med `lopp` gjentas den om og om igjen (og dataene settes tilbake) til steget forlates. */
function animer(
  ctx: Ctx,
  kjor: (a: { peker: Peker; rydd: (f: () => void) => void }) => Promise<void>,
  valg?: { lopp?: { lag: DemoLag; paaNytt?: boolean } },
): () => void {
  const ryddere: (() => void)[] = []
  let denne: (() => void)[] = []
  const ryddDenne = () => {
    denne.forEach((f) => f())
    denne = []
  }
  const peker = lagPeker(ctx.avbrutt)
  ryddere.push(() => peker.fjern(), ryddDenne)
  void (async () => {
    try {
      await ctx.vist()
      // Venter til kameraet har glidd på plass, så markøren peker på riktig sted.
      for (let k = 0; k < 30 && document.querySelector('.lerret__verden--glatt'); k++) await vent(60)
      do {
        await kjor({ peker, rydd: (f) => denne.push(f) })
        if (!valg?.lopp || ctx.avbrutt()) break
        await vent(1800)
        if (ctx.avbrutt()) break
        // Først tilbakestilles pekeren (den forsvinner), så dataene; ellers forsvinner temaet mens pekeren fortsatt står på knappen.
        await peker.skjul()
        if (ctx.avbrutt()) break
        ryddDenne()
        peker.stil('pil')
        await ctx.settLag(valg.lopp.lag, valg.lopp.paaNytt)
        await vent(500)
      } while (!ctx.avbrutt())
    } catch {
      // Steget ble forlatt midt i demonstrasjonen.
    }
  })()
  return () => ryddere.forEach((f) => f())
}

/** En hendelse som om musen ble brukt på lerretet (eller et annet sted som lytter etter pekerhendelser). */
function pekerHendelse(mal: Element, type: 'pointerdown' | 'pointermove' | 'pointerup', x: number, y: number): void {
  mal.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, pointerId: 41, pointerType: 'mouse', isPrimary: true }))
}

/** Skriver en tekst tegn for tegn i et felt, som om man skrev selv. */
async function skriv(felt: HTMLInputElement | HTMLTextAreaElement, tekst: string, ctx: Ctx): Promise<void> {
  const proto = felt instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  const sett = Object.getOwnPropertyDescriptor(proto, 'value')!.set!
  for (let i = 1; i <= tekst.length && !ctx.avbrutt(); i++) {
    sett.call(felt, tekst.slice(0, i))
    felt.dispatchEvent(new Event('input', { bubbles: true }))
    await vent(55)
  }
}

/** Flytter kameraet så mye (som å dra i bakgrunnen med fingeren); kameraet glir på plass med samme glid som ellers. */
async function panGlatt(flate: HTMLElement, dx: number, dy: number, ctx: Ctx): Promise<void> {
  const r = flate.getBoundingClientRect()
  const verden = document.querySelector<HTMLElement>('.lerret__verden')
  verden?.classList.add('lerret__verden--glatt')
  window.setTimeout(() => verden?.classList.remove('lerret__verden--glatt'), 900)
  const hendelse = (type: string, x: number, y: number) =>
    new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, pointerId: 77, pointerType: 'touch', isPrimary: true })
  const x0 = r.left + r.width / 2
  const y0 = r.top + r.height / 2
  flate.dispatchEvent(hendelse('pointerdown', x0, y0))
  flate.dispatchEvent(hendelse('pointermove', x0 + dx, y0 + dy))
  flate.dispatchEvent(hendelse('pointerup', x0 + dx, y0 + dy))
  for (let k = 0; k < 20 && !ctx.avbrutt(); k++) await vent(50)
}

/** Kameraet følger med: er elementet (eller deler av det) utenfor det man ser, glir kameraet akkurat så langt som trengs, så det blir synlig. */
async function holdISyn(flate: HTMLElement, el: Element, ctx: Ctx): Promise<{ dx: number; dy: number }> {
  const r = flate.getBoundingClientRect()
  const kort = document.querySelector('.onboarding')?.getBoundingClientRect()
  const n = el.getBoundingClientRect()
  const marg = 48
  let dx = 0
  let dy = 0
  if (n.left < r.left + marg) dx = r.left + marg - n.left
  else if (n.right > r.right - marg) dx = r.right - marg - n.right
  if (n.top < r.top + marg) dy = r.top + marg - n.top
  else if (n.bottom > r.bottom - marg) dy = r.bottom - marg - n.bottom
  // Ligger det under gjennomgangskortet, skyves det til siden for kortet (kortet står ofte på den ene siden av lerretet).
  if (kort && dx === 0 && dy === 0 && n.left < kort.right && n.right > kort.left && n.top < kort.bottom && n.bottom > kort.top) {
    const venstre = kort.left - marg - n.right
    const hoyre = kort.right + marg - n.left
    dx = Math.abs(venstre) < Math.abs(hoyre) ? venstre : hoyre
  }
  if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return { dx: 0, dy: 0 }
  await panGlatt(flate, dx, dy, ctx)
  return { dx, dy }
}

/** Et punkt på lerretet der det er plass til et nytt kort, med god avstand til alt som ligger der fra før (kort og linjer). */
function tomtPunkt(flate: HTMLElement, notat = false, utvid = 0): { x: number; y: number; mal: { x: number; y: number } } | null {
  const r = flate.getBoundingClientRect()
  const kort = document.querySelector('.onboarding')?.getBoundingClientRect()
  const noder = alle('[data-node]').map((e) => e.getBoundingClientRect())
  // Det nye kortet blir opptil ca. 290 px bredt og 150 px høyt, og får detaljpanelet til høyre (ca. 440 px); det trenger luft rundt seg.
  const bredde = notat ? 240 : 330
  const hoyde = notat ? 150 : 190
  const hoyre = notat ? 200 : 470
  const treffer = (a: { left: number; top: number; right: number; bottom: number }, b: { left: number; top: number; right: number; bottom: number }) =>
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
  const flatenMidt = { x: r.left + r.width * 0.4, y: r.top + r.height * 0.5 }
  // Der klikkpunktet kan stå for at hele kortet er godt synlig. Er det et ledig sted her, trengs ingen flytting av kameraet.
  // Marginen er større enn den holdISyn krever, så kortet ikke trenger å flyttes igjen etterpå.
  const tillatt = { left: r.left + 64, right: Math.max(r.left + 64, r.right - hoyre - bredde), top: r.top + 64, bottom: Math.max(r.top + 64, r.bottom - hoyde - 64) }
  const klem = (x: number, y: number) => ({ x: Math.min(tillatt.right, Math.max(tillatt.left, x)), y: Math.min(tillatt.bottom, Math.max(tillatt.top, y)) })
  // Finnes det ikke plass med god luft, tas stedet med mest luft som finnes.
  for (const luft of [50, 30, 12, 0]) {
    let beste: { x: number; y: number; mal: { x: number; y: number } } | null = null
    let kortest = Infinity
    for (let y = r.top + 30 - utvid; y < r.bottom - hoyde - 30 + utvid; y += 20) {
      for (let x = r.left + 30 - utvid; x < r.right - hoyre - bredde + utvid; x += 20) {
        const boks = { left: x - luft, top: y - luft, right: x + bredde + luft, bottom: y + hoyde + luft }
        if (noder.some((n) => treffer(boks, n))) continue
        if (kort && treffer(boks, { left: kort.left - 20, top: kort.top - 20, right: kort.right + 20, bottom: kort.bottom + 20 })) continue
        // Selve klikkpunktet må være åpen flate (utenfor bildet er det ikke noe annet enn de kortene som er sjekket over).
        const iBildet = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
        const topp = iBildet ? document.elementsFromPoint(x, y).find((e) => !e.closest('.onboarding, .onboarding__skjold, .onboarding__merke, .onboarding__peker')) : flate
        if (!topp || !(topp === flate || topp.classList.contains('lerret__verden') || topp.closest('.lerret__koblinger'))) continue
        // Helst et sted som allerede er synlig (da flyttes ikke kameraet); ellers det som krever minst flytting. Så det nærmest midten.
        const mal = klem(x, y)
        const flytting = Math.hypot(mal.x - x, mal.y - y)
        const poeng = flytting * 1000 + Math.hypot(x + bredde / 2 - flatenMidt.x, y + hoyde / 2 - flatenMidt.y)
        if (poeng < kortest) {
          kortest = poeng
          beste = { x, y, mal }
        }
      }
    }
    if (beste) return beste
  }
  return null
}

/**
 * Et punkt rett ved siden av et kort der et nytt kort kan stå uten å berøre noe (til høyre, under, til venstre eller over),
 * og hvor langt kameraet må flyttes for at de to står midt i det som er synlig (utenom gjennomgangskortet).
 */
function punktVedKort(flate: HTMLElement, ved: HTMLElement | undefined): { x: number; y: number; dx: number; dy: number } | null {
  if (!ved) return null
  const r = flate.getBoundingClientRect()
  const kort = document.querySelector('.onboarding')?.getBoundingClientRect()
  const a = ved.getBoundingClientRect()
  const andre = alle('[data-node]').filter((e) => e !== ved).map((e) => e.getBoundingClientRect())
  // Kortet blir ca. 290 × 150 px ved full størrelse, og følger zoomen; klikkpunktet er midt på det nye kortet.
  const zoom = Number(/scale\(([\d.]+)\)/.exec(document.querySelector<HTMLElement>('.lerret__verden')?.style.transform ?? '')?.[1] ?? 1) || 1
  const bredde = 300 * zoom
  const hoyde = 170 * zoom
  const avstand = 36 * zoom
  const treffer = (b: { left: number; top: number; right: number; bottom: number }, c: { left: number; top: number; right: number; bottom: number }) => b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top
  // Øvre venstre hjørne til det nye kortet.
  const kandidater = [
    { x: a.right + avstand, y: a.top },
    { x: a.left, y: a.bottom + avstand },
    { x: a.left - avstand - bredde, y: a.top },
    { x: a.left, y: a.top - avstand - hoyde },
  ]
  const ledig = kandidater.find((k) => {
    const luft = 12 * zoom
    const boks = { left: k.x - luft, top: k.y - luft, right: k.x + bredde + luft, bottom: k.y + hoyde + luft }
    if (andre.some((n) => treffer(boks, n))) return false
    if (kort && treffer(boks, { left: kort.left - 20, top: kort.top - 20, right: kort.right + 20, bottom: kort.bottom + 20 })) return false
    return true
  })
  if (!ledig) return null
  // Det som er synlig: hele lerretet, minus den siden gjennomgangskortet står på, og plassen til detaljpanelet til høyre.
  const fri = { left: r.left, right: r.right - 40, top: r.top, bottom: r.bottom }
  if (kort && treffer(kort, r)) {
    if (kort.height > r.height * 0.4) {
      if (kort.left + kort.width / 2 < r.left + r.width / 2) fri.left = Math.max(fri.left, kort.right + 20)
      else fri.right = Math.min(fri.right, kort.left - 20)
    } else if (kort.top + kort.height / 2 > r.top + r.height / 2) fri.bottom = Math.min(fri.bottom, kort.top - 20)
    else fri.top = Math.max(fri.top, kort.bottom + 20)
  }
  const boks = { left: Math.min(a.left, ledig.x), right: Math.max(a.right, ledig.x + bredde), top: Math.min(a.top, ledig.y), bottom: Math.max(a.bottom, ledig.y + hoyde) }
  const dx = Math.round((fri.left + fri.right) / 2 - (boks.left + boks.right) / 2)
  const dy = Math.round((fri.top + fri.bottom) / 2 - (boks.top + boks.bottom) / 2)
  return { x: ledig.x + bredde / 2, y: ledig.y + hoyde / 2, dx, dy }
}

const animFlyttRundt = (ctx: Ctx) =>
  animer(
    ctx,
    async ({ peker, rydd }) => {
      await vent(300)
      const kort = kodeKort('Imøtekommenhet')()[0]
      if (!kort) return
      const c = senter(kort)
      peker.settVed(c.x - 120, c.y - 90)
      await peker.flytt(c.x, c.y, 700)
      await peker.trykk()
      const ut = flyttKort(kort, 70, 90, 800)
      rydd(() => ut.cancel())
      await peker.flytt(c.x + 70, c.y + 90, 800)
      await vent(400)
      ut.reverse()
      await peker.flytt(c.x, c.y, 800)
    },
    { lopp: { lag: 5 } },
  )

/** Marker flere ved å dra et rektangel (ekte markering): valgene dukker opp, og så vises hva som skjer når man bare velger ett kort. */
const animMarkerFlere = (ctx: Ctx) =>
  animer(
    ctx,
    async ({ peker, rydd }) => {
      await vent(300)
      const flate = lerretFlate()
      const kort = [...kodeKort('Imøtekommenhet')(), ...kodeKort('Enkel start')()]
      if (!flate || kort.length < 2) return
      const r = kort.map((e) => e.getBoundingClientRect())
      const fra = { x: Math.min(...r.map((x) => x.left)) - 18, y: Math.min(...r.map((x) => x.top)) - 18 }
      const til = { x: Math.max(...r.map((x) => x.right)) + 18, y: Math.max(...r.map((x) => x.bottom)) + 18 }
      peker.settVed(fra.x - 60, fra.y - 40)
      await peker.flytt(fra.x, fra.y, 700)
      pekerHendelse(flate, 'pointerdown', fra.x, fra.y)
      // Forlates steget midt i draget, slippes «musen» så markeringen ikke blir hengende.
      rydd(() => pekerHendelse(flate, 'pointerup', til.x, til.y))
      const skritt = 16
      const flytting = peker.flytt(til.x, til.y, 900)
      for (let i = 1; i <= skritt && !ctx.avbrutt(); i++) {
        pekerHendelse(flate, 'pointermove', fra.x + ((til.x - fra.x) * i) / skritt, fra.y + ((til.y - fra.y) * i) / skritt)
        await vent(900 / skritt)
      }
      await flytting
      pekerHendelse(flate, 'pointerup', til.x, til.y)
      // Valgene over lerretet gjelder alle de markerte.
      await vent(2600)
      if (ctx.avbrutt()) return
      // Velger man bare ett kort, er valgene for det ene kortet.
      fjernMarkering()
      await vent(400)
      const ett = kodeKort('Imøtekommenhet')()[0]
      if (!ett) return
      const c = senter(ett)
      await peker.flytt(c.x, c.y, 700)
      await peker.trykk()
      velgKort(ett)
      await vent(2600)
      fjernMarkering()
    },
    { lopp: { lag: 5 } },
  )

/** Opprett tema: først «Gjør til tema» på en kode, så «Nytt tema» i verktøylinjen og et klikk på lerretet (to måter å lage temaer på). */
const animOpprettTema = (ctx: Ctx) => {
  const nyttTema = nyttKortRunde(ctx, 'Nytt tema', 'Førsteinntrykk')
  return animer(
    ctx,
    async (a) => {
      const { peker } = a
      await vent(300)
      const knappen = alle('[data-node^="kode:"]')
        .filter((e) => e.textContent?.includes('Imøtekommenhet'))
        .flatMap((k) => [...k.querySelectorAll<HTMLElement>('button')])
        .find((b) => b.textContent?.includes('Gjør til tema'))
      if (!knappen) return
      const c = senter(knappen)
      peker.settVed(c.x - 140, c.y + 90)
      await peker.flytt(c.x, c.y, 800)
      await peker.trykk()
      // Et ekte trykk: temaet lages av koden, akkurat som når man gjør det selv.
      knappen.click()
      await vent(1600)
      fjernMarkering()
      await vent(600)
      // Så den andre måten, med verktøyet i verktøylinjen.
      peker.stil('pil')
      await nyttTema(a)
    },
    { lopp: { lag: 5, paaNytt: true } },
  )
}

/** Drar et kort over et annet med ekte pekerhendelser, slik at lerretet gjør det det gjør når man drar selv (kort flyttes, linjer og temaer endres). */
async function dra(peker: Peker, kort: HTMLElement, mal: HTMLElement, rydd: (f: () => void) => void): Promise<void> {
  const fra = senter(kort)
  const til = senter(mal)
  const nav = kort.querySelector<HTMLElement>('.temanode__navn, .kodenode__navn') ?? kort
  const hendelse = (type: string, x: number, y: number) => new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, pointerId: 1, isPrimary: true })
  peker.settVed(fra.x - 90, fra.y - 70)
  await peker.flytt(fra.x, fra.y, 700)
  await peker.trykk()
  nav.dispatchEvent(hendelse('pointerdown', fra.x, fra.y))
  // Slippes «musen» ikke (steget forlates midt i draget), gjøres det når steget ryddes.
  rydd(() => window.dispatchEvent(hendelse('pointerup', til.x, til.y)))
  const flytting = peker.flytt(til.x, til.y, 900)
  const skritt = 18
  for (let i = 1; i <= skritt; i++) {
    window.dispatchEvent(hendelse('pointermove', fra.x + ((til.x - fra.x) * i) / skritt, fra.y + ((til.y - fra.y) * i) / skritt))
    await vent(900 / skritt)
  }
  await flytting
  await vent(250)
  window.dispatchEvent(hendelse('pointerup', til.x, til.y))
  await peker.trykk()
  await vent(1200)
  // Det ekte draget velger kortet, og da åpnes detaljene; de skal først vises i steget om detaljer.
  fjernMarkering()
  await vent(600)
}

const animKombiner = (ctx: Ctx) =>
  animer(
    ctx,
    async ({ peker, rydd }) => {
      await vent(300)
      const kort = kodeKort('Enkel start')()[0]
      const mal = temaKort('Åpenhet')()[0]
      if (!kort || !mal) return
      await dra(peker, kort, mal, rydd)
    },
    { lopp: { lag: 6, paaNytt: true } },
  )

/** Trykker på et element med «musen»: pekeren flyttes dit, trykker, og så gjøres det som trykket skulle gjøre. */
async function trykkPaa(peker: Peker, el: HTMLElement, fra = { dx: -140, dy: 90 }): Promise<void> {
  const c = senter(el)
  peker.settVed(c.x + fra.dx, c.y + fra.dy)
  await peker.flytt(c.x, c.y, 800)
  await peker.trykk()
}

/** Avslutter et valgt verktøy på lerretet (meldingen «Klikk på lerretet …» med «Avbryt»), hvis det står igjen. */
function avbrytVerktoy(): void {
  alle('.lerretside .flytende button').find((b) => b.textContent?.trim() === 'Avbryt')?.click()
}

/** Lager et nytt kort på lerretet som en bruker ville gjort det: velger verktøyet, klikker der kortet skal stå, og skriver navnet. */
function nyttKortRunde(ctx: Ctx, verktoy: 'Nytt tema' | 'Nytt notat', tekst: string) {
  // Kameraet glir på plass i første runde; de neste rundene er likt, så det står stille (ellers drev bildet litt for hver runde).
  let harPanet = false
  let onsketPunkt: { x: number; y: number } | null = null
  return async ({ peker, rydd }: { peker: Peker; rydd: (f: () => void) => void }): Promise<void> => {
      rydd(avbrytVerktoy)
      await vent(300)
      const knappen = knappMedEtikett(verktoy)()[0]
      const flate = lerretFlate()
      if (!knappen || !flate) return
      // Det nye kortet skal stå godt synlig midt i bildet: kameraet glir dit, der det er plass (også utenfor det som vises nå).
      if (!harPanet) {
        // Et nytt tema står rett ved det som allerede ligger der (temaet fra «Gjør til tema»), uten å berøre noe, og kameraet midtstiller de to.
        const nar = verktoy === 'Nytt tema' ? punktVedKort(flate, alle('[data-node^="tema:"]')[0]) : null
        if (nar) {
          onsketPunkt = { x: nar.x + nar.dx, y: nar.y + nar.dy }
          if (Math.hypot(nar.dx, nar.dy) > 8) await panGlatt(flate, nar.dx, nar.dy, ctx)
        } else {
          const funnet = tomtPunkt(flate, verktoy === 'Nytt notat', 500)
          if (!funnet) return
          // Er det plass der man ser, brukes det stedet og kameraet står stille; ellers flyttes det bare så langt som trengs.
          onsketPunkt = funnet.mal
          if (Math.hypot(funnet.mal.x - funnet.x, funnet.mal.y - funnet.y) > 24) await panGlatt(flate, funnet.mal.x - funnet.x, funnet.mal.y - funnet.y, ctx)
        }
        harPanet = true
      }
      const punkt = onsketPunkt
      if (!punkt) return
      await trykkPaa(peker, knappen, { dx: 160, dy: -80 })
      knappen.click()
      // Med verktøyet valgt blir pekeren et sikte, som på lerretet.
      peker.stil('kryss')
      await peker.flytt(punkt.x, punkt.y, 900)
      await peker.trykk()
      pekerHendelse(flate, 'pointerdown', punkt.x, punkt.y)
      pekerHendelse(flate, 'pointerup', punkt.x, punkt.y)
      peker.stil('pil')
      // Kortet lagres først, og så åpnes navnefeltet; det kan ta litt tid, særlig første gang.
      let felt: HTMLInputElement | HTMLTextAreaElement | null = null
      for (let k = 0; k < 50 && !felt && !ctx.avbrutt(); k++) {
        await vent(100)
        felt = document.querySelector<HTMLInputElement | HTMLTextAreaElement>('.lerret .redigernavn input, .lerret .redigernavn textarea')
      }
      if (!felt || ctx.avbrutt()) return
      // Det nye kortet skal være helt i bildet mens navnet skrives.
      const flyttet = await holdISyn(flate, felt.closest('[data-node]') ?? felt, ctx)
      // Kameraet er flyttet, så det neste rundene starter på samme sted i det som vises.
      if (onsketPunkt) onsketPunkt = { x: onsketPunkt.x + flyttet.dx, y: onsketPunkt.y + flyttet.dy }
      await skriv(felt, tekst, ctx)
      await vent(500)
      const lagre = [...document.querySelectorAll<HTMLElement>('.lerret .redigernavn button')].find((b) => b.textContent?.trim() === 'Lagre')
      if (lagre && !ctx.avbrutt()) {
        const c = senter(lagre)
        await peker.flytt(c.x, c.y, 600)
        await peker.trykk()
        lagre.click()
      }
      await vent(500)
      // Det ferdige kortet skal også stå i bildet.
      const ferdig = verktoy === 'Nytt tema' ? temaMedNavn(tekst)()[0] : alle('[data-node^="notat:"]').find((n) => n.textContent?.includes(tekst))
      if (ferdig && !ctx.avbrutt()) {
        const flyttet2 = await holdISyn(flate, ferdig, ctx)
        if (onsketPunkt) onsketPunkt = { x: onsketPunkt.x + flyttet2.dx, y: onsketPunkt.y + flyttet2.dy }
      }
      if (verktoy === 'Nytt tema') fjernMarkering()
      await vent(300)
  }
}

function animNyttKort(ctx: Ctx, verktoy: 'Nytt tema' | 'Nytt notat', tekst: string, lopp: DemoLag) {
  return animer(ctx, nyttKortRunde(ctx, verktoy, tekst), { lopp: { lag: lopp, paaNytt: true } })
}

const animNotat = (ctx: Ctx) => animNyttKort(ctx, 'Nytt notat', 'Sjekk dette mot intervjuguiden', 9)

const animUndertema = (ctx: Ctx) =>
  animer(
    ctx,
    async ({ peker, rydd }) => {
      await vent(300)
      const kort = temaKort('Førsteinntrykk')()[0]
      const mal = temaKort('Åpenhet')()[0]
      if (!kort || !mal) return
      await dra(peker, kort, mal, rydd)
    },
    { lopp: { lag: 8, paaNytt: true } },
  )

/** Knapper i verktøylinjen over lerretet som gjelder det som er valgt. */
const valgKnapp = (tekst: RegExp) => alle('.lerretside .flytende button').find((x) => tekst.test(x.textContent?.trim() ?? ''))

/** Velger undertemaet og trykker «Fjern som undertema», så det blir et eget tema igjen. */
const animFjernUndertema = (ctx: Ctx) =>
  animer(
    ctx,
    async ({ peker }) => {
      await vent(300)
      const barn = temaMedNavn('Førsteinntrykk')()[0]
      if (!barn) return
      await trykkPaa(peker, barn)
      velgKort(barn)
      await vent(900)
      const knapp = valgKnapp(/som undertema$/)
      if (!knapp) return
      const k = senter(knapp)
      await peker.flytt(k.x, k.y, 800)
      await peker.trykk()
      knapp.click()
      await vent(1800)
      fjernMarkering()
      await vent(300)
    },
    { lopp: { lag: 9, paaNytt: true } },
  )

/** Velger et tema og trykker «Skill ut», så vinduet for å velge det som skal flyttes over i et nytt tema vises. */
const animSkillUt = (ctx: Ctx) =>
  animer(ctx, async ({ peker }) => {
    await vent(300)
    const tema = temaMedNavn('Åpenhet')()[0]
    if (!tema) return
    await trykkPaa(peker, tema)
    velgKort(tema)
    await vent(900)
    const knapp = valgKnapp(/^Skill ut$/)
    if (!knapp) return
    const k = senter(knapp)
    await peker.flytt(k.x, k.y, 800)
    await peker.trykk()
    knapp.click()
  })

const stjerneKnapp = () => alle('li.ytringsrad button').filter((e) => /^(Fremhev sitatet|Fjern fremhevingen)/.test(e.getAttribute('aria-label') ?? ''))

/** Fremhever et sitat med et ekte trykk på stjernen, og tar det bort igjen, om og om igjen (ingen ombygging, så ingenting blinker). */
const animFremhev = (ctx: Ctx) =>
  animer(ctx, async ({ peker }) => {
    await vent(400)
    while (!ctx.avbrutt()) {
      const knapp = stjerneKnapp()[0]
      if (!knapp) return
      await trykkPaa(peker, knapp)
      knapp.click()
      await vent(2200)
    }
  })

/** Velger et kort på lerretet som en trykk med musen ville gjort (bare markering, ingenting endres). */
function velgKort(el: HTMLElement, tillegg = false): void {
  const c = senter(el)
  const nav = el.querySelector<HTMLElement>('.temanode__navn') ?? el
  const opts = { bubbles: true, button: 0, clientX: c.x, clientY: c.y, pointerId: 1, isPrimary: true, shiftKey: tillegg }
  nav.dispatchEvent(new PointerEvent('pointerdown', opts))
  window.dispatchEvent(new PointerEvent('pointerup', opts))
}

const fjernMarkering = () => alle('.lerretside')[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

const visTemaDetaljer = (ctx: Ctx) =>
  animer(ctx, async ({ peker, rydd }) => {
    await vent(300)
    const kort = temaKort('Åpenhet')()[0]
    if (!kort) return
    const c = senter(kort)
    peker.settVed(c.x - 120, c.y - 100)
    await peker.flytt(c.x, c.y - 20, 800)
    await peker.trykk()
    velgKort(kort)
    rydd(fjernMarkering)
    // Detaljene er åpne som standard; er de lukket, åpnes de.
    await vent(700)
    if (!ctx.avbrutt() && !document.querySelector('[aria-label^="Detaljer for"]')) knapp('Detaljer')()[0]?.click()
  })

const sitatKnapp = knappMedEtikett('Fremhevede sitater')

const visSitatPanel = (ctx: Ctx) =>
  animer(ctx, async ({ peker }) => {
    await vent(300)
    const knappen = sitatKnapp()[0]
    if (!knappen) return
    await trykkPaa(peker, knappen, { dx: 160, dy: -60 })
    knappen.click()
    await vent(700)
    alle('[role="tab"]').find((e) => e.textContent?.trim() === 'Fremhevede sitater')?.click()
  })

const sitatPanel = () => alle('.flytende--panel').filter((e) => e.textContent?.includes('Fremhevede sitater') && e.textContent?.includes('Kodede sitater'))

// ---- Avspilling og «Legg til utsagn» ------------------------------------------------------------

/** Spill-knappen ved det første utsagnet (samme knapp ringen og avspillingen bruker, uansett om den viser «Spill» eller «Pause»). */
const forsteSpillKnapp = () => alle('li.ytringsrad').slice(0, 1).flatMap((li) => [...li.querySelectorAll<HTMLElement>('button')].slice(0, 1))

const mediaElement = () => document.querySelector<HTMLMediaElement>('.editor__avspiller video, .editor__avspiller audio')

/** Spiller opptaket om og om igjen, så man ser at teksten følger med og at ordet som sies lyser opp. */
function spillOpptak(): () => void {
  let stoppet = false
  const start = () => {
    const m = mediaElement()
    if (!m || stoppet) return
    m.currentTime = 0
    void m.play().catch(() => undefined)
  }
  const id = window.setInterval(() => {
    const m = mediaElement()
    if (m && (m.ended || (m.paused && !stoppet))) start()
  }, 600)
  window.setTimeout(start, 300)
  return () => {
    stoppet = true
    window.clearInterval(id)
    const m = mediaElement()
    m?.pause()
    if (m) m.currentTime = 0
  }
}

/** Spiller ett utsagn av gangen (som spillknappen ved utsagnet), og starter på nytt når det er ferdig. */
function spillUtsagnLoop(): () => void {
  let stoppet = false
  const spill = () => {
    if (stoppet) return
    const knapp = forsteSpillKnapp()[0]
    if (knapp?.getAttribute('aria-label')?.startsWith('Spill')) knapp.click()
  }
  window.setTimeout(spill, 400)
  const id = window.setInterval(spill, 5200)
  return () => {
    stoppet = true
    window.clearInterval(id)
    mediaElement()?.pause()
  }
}

/** Står opptaket på et sted, legges utsagnet inn akkurat der: spoler opptaket og åpner dialogen, der tidspunktet er fylt inn. Dialogen blir stående åpen til steget forlates. */
function apneUtsagnDialog(): () => void {
  const m = mediaElement()
  if (m) m.currentTime = 7.6
  const id = window.setTimeout(() => knapp('Legg til utsagn')()[0]?.click(), 500)
  return () => window.clearTimeout(id)
}

/** Gjør en ekte endring (status på et tema), åpner «Siste endringer» og angrer endringen igjen når steget forlates. */
function visSisteEndringer(ctx: Ctx): () => void {
  let endret = false
  void (async () => {
    const demo = hentOnboardingTilstand().demo
    if (!demo) return
    const tema = (await hentTemaer(demo.prosjekt.id)).find((x) => x.navn === 'Åpenhet')
    if (!tema || ctx.avbrutt()) return
    await hentKommandoBehandler().utfor(byggSettTemaStatusKommando(demo.prosjekt.id, tema.id, tema.status, 'under_revisjon'))
    endret = true
    await vent(400)
    if (!ctx.avbrutt()) knappMedEtikett('Siste endringer')()[0]?.click()
  })()
  return () => {
    if (endret) void hentKommandoBehandler().angreSiste()
  }
}

const STEG: Record<string, StegInfo> = {
  velkommen: { fane: 'data-og-koding', lag: 0 },
  prosjekter: { fane: 'data-og-koding', lag: 0, merke: velg('.toppfelt__tilbake') },
  'data-fane': { fane: 'data-og-koding', lag: 0, merke: forsteHovedfane },
  'legg-til-data': { fane: 'data-og-koding', lag: 0, merke: knapp('Legg til data') },
  'legg-til-meny': { fane: 'data-og-koding', lag: 0, merke: dataMeny, apne: apneDataMeny, ressurs: 'data-meny', ressursStart: true },
  'last-opp-valg': { fane: 'data-og-koding', lag: 0, merke: knapp('Last opp filer'), apne: apneDataMeny, ressurs: 'data-meny' },
  'last-opp': { fane: 'data-og-koding', lag: 0, merke: velg('.importer__slippfelt'), apne: klikk(knapp('Last opp filer')), ressurs: 'last-opp', ressursStart: true },
  'last-opp-filer': { fane: 'data-og-koding', lag: 0, merke: velg('.importer__grupper'), apne: klikk(knapp('Last opp filer')), ressurs: 'last-opp' },
  'last-opp-transkriber': { fane: 'data-og-koding', lag: 0, merke: velg('.transkriberingspanel'), apne: klikk(knapp('Last opp filer')), ressurs: 'last-opp' },
  'last-opp-legg-til': { fane: 'data-og-koding', lag: 0, merke: () => alle('dialog[open] button').filter((e) => e.textContent?.includes('Legg til data')), apne: klikk(knapp('Last opp filer')), ressurs: 'last-opp' },
  'skriv-tekst-meny': { fane: 'data-og-koding', lag: 0, merke: knapp('Skriv eller lim inn tekst'), apne: apneDataMeny, ressurs: 'data-meny', ressursStart: true },
  'skriv-tekst': { fane: 'data-og-koding', lag: 0, merke: velg('dialog[open]'), apne: klikk(knapp('Skriv eller lim inn tekst')) },
  'data-liste': { fane: 'data-og-koding', lag: 1, merke: velg('.intervjuliste table') },
  ko: { fane: 'data-og-koding', lag: 1, merke: knapp('Transkriberingskø') },
  'ko-apen': { fane: 'data-og-koding', lag: 1, merke: velg('dialog[open]'), apne: klikk(knapp('Transkriberingskø')) },
  rad: { fane: 'data-og-koding', lag: 1, merke: radKnapp('P01') },
  gruppe: { fane: 'data-og-koding', lag: 1, sesjon: 'video', merke: () => [...gruppeMeny(), ...velg('.editor__merker')()], apne: apneGruppeMeny },
  'gruppe-satt': { fane: 'data-og-koding', lag: 2, sesjon: 'video', merke: velg('.editor__merker') },
  'video-data': { fane: 'data-og-koding', lag: 2, sesjon: 'video', merke: velg('.legg-til-transkripsjon') },
  transkriber: { fane: 'data-og-koding', lag: 2, sesjon: 'video', merke: velg('dialog[open]'), apne: klikk(knapp('Transkriber opptaket')) },
  'video-ferdig': { fane: 'data-og-koding', lag: 3, sesjon: 'video', merke: spillerEllerAktivRad, apne: spillOpptak },
  'spill-utsagn': { fane: 'data-og-koding', lag: 3, sesjon: 'video', merke: forsteSpillKnapp, apne: spillUtsagnLoop },
  'rett-tekst': { fane: 'data-og-koding', lag: 3, sesjon: 'video', merke: forste(velg('textarea.ytringsrad__tekstfelt'), velg('li.ytringsrad p.ytringsrad__tekst')), apne: visRetting },
  marker: { fane: 'data-og-koding', lag: 3, sesjon: 'video', merke: () => (markertTekst ? [markertTekst] : []), apne: holdMarkeringApen, ressurs: 'markering', ressursStart: true },
  'kod-velg': { fane: 'data-og-koding', lag: 3, sesjon: 'video', merke: velg('.kodemarkering'), apne: holdMarkeringApen, ressurs: 'markering' },
  kodet: { fane: 'data-og-koding', lag: 4, sesjon: 'video', merke: velg('.ytringsrad__kodechip') },
  fremhev: { fane: 'data-og-koding', lag: 4, sesjon: 'video', merke: forste(() => stjerneKnapp()), apne: animFremhev },
  sok: { fane: 'data-og-koding', lag: 5, sesjon: 'video', merke: knapp('Søk og erstatt') },
  'last-ned': { fane: 'data-og-koding', lag: 5, sesjon: 'video', merke: knapp('Last ned transkripsjon') },
  'legg-til-utsagn': { fane: 'data-og-koding', lag: 5, sesjon: 'video', merke: knapp('Legg til utsagn') },
  'legg-til-utsagn-dialog': { fane: 'data-og-koding', lag: 5, sesjon: 'video', merke: velg('dialog[open]'), apne: apneUtsagnDialog },
  status: { fane: 'data-og-koding', lag: 5, sesjon: 'video', merke: velg('.editor__status') },
  'lyd-data': { fane: 'data-og-koding', lag: 5, sesjon: 'lyd', merke: spillerEllerAktivRad, apne: spillOpptak },
  'tekst-data': { fane: 'data-og-koding', lag: 5, sesjon: 'tekst', merke: velg('.editor__tekstrulling') },
  'analyse-fane': { fane: 'analyse', lag: 5, merke: hovedfane('Analyse') },
  lerret: { fane: 'analyse', lag: 5, merke: velg('.lerretside'), apne: animFlyttRundt },
  'marker-flere': { fane: 'analyse', lag: 5, merke: velg('.lerretside'), apne: animMarkerFlere },
  'opprett-tema': { fane: 'analyse', lag: 5, merke: velg('.lerretside'), apne: animOpprettTema, skitner: true, lukk: avbrytVerktoy },
  kombiner: { fane: 'analyse', lag: 6, merke: velg('.lerretside'), apne: animKombiner, skitner: true },
  undertema: { fane: 'analyse', lag: 8, merke: velg('.lerretside'), apne: animUndertema, skitner: true },
  'undertema-fjern': { fane: 'analyse', lag: 9, merke: velg('.lerretside'), apne: animFjernUndertema, skitner: true },
  'skill-ut': { fane: 'analyse', lag: 9, merke: velg('.lerretside'), apne: animSkillUt, lukk: fjernMarkering },
  'tema-detaljer': { fane: 'analyse', lag: 9, merke: forste(() => alle('.flytende--panel').filter((e) => e.querySelector('[aria-label^="Detaljer for"]')), velg('[aria-label^="Detaljer for"]'), temaKort('Åpenhet')), apne: visTemaDetaljer, lukk: fjernMarkering },
  'sitater-panel': { fane: 'analyse', lag: 9, merke: forste(sitatPanel, sitatKnapp), apne: visSitatPanel, lukk: () => { if (sitatPanel().length) sitatKnapp()[0]?.click() } },
  notat: { fane: 'analyse', lag: 9, merke: forste(velg('[data-node^="notat:"]'), knappMedEtikett('Nytt notat')), apne: animNotat, skitner: true, lukk: avbrytVerktoy },
  'siste-endringer': { fane: 'rapport', lag: 11, merke: knappMedEtikett('Siste endringer') },
  endringslogg: { fane: 'rapport', lag: 11, merke: velg('dialog[open]'), apne: visSisteEndringer },
  liste: { fane: 'analyse', lag: 10, merke: velg('.flytende--visning') },
  'liste-visning': { fane: 'analyse', lag: 10, merke: velg('.listevisning'), apne: klikk(lerretListeKnapp), lukk: klikk(lerretKnapp) },
  versjon: { fane: 'analyse', lag: 10, merke: knapp('Ny versjon') },
  'versjon-dialog': { fane: 'analyse', lag: 10, merke: velg('dialog[open]'), apne: klikk(knapp('Ny versjon')) },
  'funn-fane': { fane: 'funn', lag: 10, merke: hovedfane('Funn') },
  'nytt-funn': { fane: 'funn', lag: 10, merke: knapp('Nytt funn') },
  'nytt-funn-dialog': { fane: 'funn', lag: 10, merke: velg('dialog[open]'), apne: klikk(knapp('Nytt funn')), ressurs: 'funn-skjema', ressursStart: true },
  // Samme dialog som forrige steg: «Lagre» trykkes på ekte, så funnet blir lagt til. Det bygges opp igjen når steget forlates.
  // Kommer man fra skjemaet, lagres funnet på ekte; kommer man tilbake fra et senere steg, er funnet allerede lagt til (og fjernes først når man går tilbake til skjemaet).
  'funn-lagret': { fane: 'funn', lag: 10, lagUtenDelt: 11, merke: velg('.funnkort'), videre: lagreFunnet, ressurs: 'funn-skjema' },
  'rapport-fane': { fane: 'rapport', lag: 11, merke: hovedfane('Rapport') },
  'rapport-formater': { fane: 'rapport', lag: 11, merke: velg('.rapportside__formater') },
  info: { fane: 'data-og-koding', lag: 11, merke: velg('.toppfelt__innstillinger') },
  klar: { fane: 'data-og-koding', lag: 11 },
}

/** Det et steg har åpnet og som neste steg kan bruke videre. */
let aktivRessurs: { nokkel: string; rydd?: () => void; lukk?: () => void } | null = null

export function lukkRessurs(): void {
  const r = aktivRessurs
  aktivRessurs = null
  if (!r) return
  r.rydd?.()
  r.lukk?.()
  lukkAlt()
}

/** Trykker «Lagre» i funnskjemaet, så dialogen lukkes og funnet kommer i oversikten. */
function lagreFunnet(): void {
  document.querySelector<HTMLElement>('dialog[open] button[type="submit"][form="funnskjema"]')?.click()
}

/** Lukker menyer og vinduer som steget åpnet. */
function lukkAlt() {
  for (const d of document.querySelectorAll<HTMLDialogElement>('dialog[open]')) d.close()
  // Gjennomgangens egne deler (kort, ring, nedtoning, konfetti) lukkes ikke.
  for (const p of document.querySelectorAll<HTMLElement>(':popover-open')) if (!/\bonboarding/.test(p.className)) p.hidePopover?.()
}

interface Ramme {
  x: number
  y: number
  b: number
  h: number
}

function elementFor(m: Maal): HTMLElement | null {
  if (m instanceof Range) {
    const n = m.commonAncestorContainer
    return n instanceof HTMLElement ? n : n.parentElement
  }
  return m as HTMLElement
}

/** Den delen av målet som faktisk er synlig (klippet mot rullbare foreldre og vinduet). */
function synligRamme(m: Maal): Ramme | null {
  const r = m.getBoundingClientRect()
  const el = elementFor(m)
  let venstre = Math.max(r.left, 0)
  let topp = Math.max(r.top, 0)
  let hoyre = Math.min(r.right, window.innerWidth)
  let bunn = Math.min(r.bottom, window.innerHeight)
  for (let forelder = el; forelder && forelder !== document.body; forelder = forelder.parentElement) {
    if (forelder === m) continue
    const stil = getComputedStyle(forelder)
    if (stil.overflowX === 'visible' && stil.overflowY === 'visible') continue
    const f = forelder.getBoundingClientRect()
    if (stil.overflowX !== 'visible') {
      venstre = Math.max(venstre, f.left)
      hoyre = Math.min(hoyre, f.right)
    }
    if (stil.overflowY !== 'visible') {
      topp = Math.max(topp, f.top)
      bunn = Math.min(bunn, f.bottom)
    }
  }
  if (hoyre - venstre < 4 || bunn - topp < 4) return null
  return { x: Math.round(venstre) - 4, y: Math.round(topp) - 4, b: Math.round(hoyre - venstre) + 8, h: Math.round(bunn - topp) + 8 }
}

/** Nærmeste rullbare forelder (eller null for selve siden). */
function rullbarForelder(el: HTMLElement): HTMLElement | null {
  for (let f: HTMLElement | null = el.parentElement; f; f = f.parentElement) {
    const stil = getComputedStyle(f)
    if ((stil.overflowY === 'auto' || stil.overflowY === 'scroll') && f.scrollHeight > f.clientHeight + 1) return f
  }
  return null
}

/** Ruller målet inn i bildet første gang det finnes: midt i bildet hvis det er lite, og til toppen av det hvis det er høyere enn området (så det ikke starter midt i det). */
function rullTilMaal(maal: Maal): void {
  const el = elementFor(maal)
  if (!el) return
  const r = maal.getBoundingClientRect()
  const forelder = rullbarForelder(el)
  const boks = forelder ? forelder.getBoundingClientRect() : { top: 0, bottom: window.innerHeight }
  const hoyde = boks.bottom - boks.top
  if (r.height > hoyde * 0.9) {
    if (r.top < boks.top || r.top > boks.bottom - 60) el.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'smooth' })
  } else if (r.top < boks.top + 4 || r.bottom > boks.bottom - 4) {
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
  }
}

/** Det ene målet steget peker på akkurat nå (brukes for å rulle det inn i bildet på mobil). */
let gjeldendeMaal: Maal | null = null

const erMobilVisning = () => window.innerWidth <= 720

/** Rammen rundt det ene målet steget peker på; følger det og klippes mot det synlige. */
function useMerke(merke: (() => Maal[]) | undefined, steg: string | null): Ramme | null {
  const [ramme, setRamme] = useState<Ramme | null>(null)
  useEffect(() => {
    let rafId = 0
    let forrige = ''
    let rullet: Maal | null = null
    const mal = () => {
      const maal = merke?.().find((e) => {
        const r = e.getBoundingClientRect()
        return r.width > 0 && r.height > 0
      })
      gjeldendeMaal = maal ?? null
      const ny = maal ? synligRamme(maal) : null
      // Målet rulles inn i bildet (midt i det rullbare området) første gang det finnes, hvis det ikke er helt synlig.
      // På mobil rulles det i stedet inn i området kortet ikke dekker (se rullMaalInnIFriSone).
      if (maal && maal !== rullet && !erMobilVisning()) {
        rullet = maal
        rullTilMaal(maal)
      }
      const nokkel = JSON.stringify(ny)
      if (nokkel !== forrige) {
        forrige = nokkel
        setRamme(ny)
      }
      rafId = requestAnimationFrame(mal)
    }
    rafId = requestAnimationFrame(mal)
    return () => cancelAnimationFrame(rafId)
  }, [merke, steg])
  return ramme
}

/** Ruller (på mobil) siden slik at det markerte havner i området kortet ikke dekker. Gir sant hvis det måtte rulles. */
function rullMaalInnIFriSone(kort: HTMLElement): boolean {
  const maal = gjeldendeMaal
  if (!maal) return false
  const el = elementFor(maal)
  if (!el) return false
  // Fastsittende deler (fanelinjen, topplinjen) rulles ikke. Ligger målet i innholdet til et vindu som kan rulles, er det innholdet som rulles,
  // selv om selve vinduet er fastsittende; derfor stopper sjekken ved første rullbare forelder.
  for (let f: HTMLElement | null = el; f; f = f.parentElement) {
    const stil = getComputedStyle(f)
    if ((stil.overflowY === 'auto' || stil.overflowY === 'scroll') && f.scrollHeight > f.clientHeight + 1) break
    if (stil.position === 'fixed') return false
  }
  // Skjult av en rullbar forelder (klippet bort): rull det frem først, så finner neste forsøk riktig plass.
  if (!synligRamme(maal)) {
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
    return true
  }
  const vh = window.innerHeight
  const kr = kort.getBoundingClientRect()
  const fanelinje = document.querySelector<HTMLElement>('.hovedfaner')?.getBoundingClientRect()
  const nedre = fanelinje && fanelinje.top > vh / 2 ? fanelinje.top - 8 : vh - 8
  const sone = kr.top > vh / 2 ? { topp: 72, bunn: kr.top - 12 } : { topp: kr.bottom + 12, bunn: nedre }
  const r = maal.getBoundingClientRect()
  if (r.top >= sone.topp - 2 && r.bottom <= sone.bunn + 2) return false
  const hoyde = sone.bunn - sone.topp
  // Et mål som er høyere enn området får stå, så lenge toppen av det er synlig.
  if (r.height > hoyde && r.top >= sone.topp - 2 && r.top < sone.bunn - 60) return false
  const delta = r.height > hoyde ? r.top - (sone.topp + 8) : r.top + r.height / 2 - (sone.topp + sone.bunn) / 2
  if (Math.abs(delta) < 6) return false
  let rulle: HTMLElement | null = null
  for (let f: HTMLElement | null = el; f; f = f.parentElement) {
    const stil = getComputedStyle(f)
    if ((stil.overflowY === 'auto' || stil.overflowY === 'scroll') && f.scrollHeight > f.clientHeight + 1) {
      rulle = f
      break
    }
  }
  if (rulle) rulle.scrollBy({ top: delta, behavior: 'smooth' })
  else window.scrollBy({ top: delta, behavior: 'smooth' })
  return true
}

/** Hvor kortet står: helst rett ved siden av det markerte, uten å dekke det, og aldri over fanelinjen nederst på mobil. */
function finnPlass(ramme: Ramme | null, b: number, h: number): { left: number; top: number } {
  const vb = window.innerWidth
  const vh = window.innerHeight
  const mobil = vb <= 720
  const m = mobil ? 20 : 16
  const fanelinje = document.querySelector<HTMLElement>('.hovedfaner')?.getBoundingClientRect()
  const nedre = fanelinje && fanelinje.top > vh / 2 ? fanelinje.top - 8 : vh - 8
  const klem = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))
  const venstreMaks = vb - b - m
  const toppMaks = nedre - h - m
  const topp = mobil ? 72 : m
  // På mobil står kortet alltid midtstilt, nederst eller øverst: der målet ikke er. Siden rulles så målet havner i den ledige delen.
  if (mobil) {
    const nede = { left: (vb - b) / 2, top: toppMaks }
    const oppe = { left: (vb - b) / 2, top: topp }
    if (!ramme) return nede
    const dekker = (k: { left: number; top: number }) => {
      const bb = Math.max(0, Math.min(k.left + b, ramme.x + ramme.b) - Math.max(k.left, ramme.x))
      const hh = Math.max(0, Math.min(k.top + h, ramme.y + ramme.h) - Math.max(k.top, ramme.y))
      return bb * hh
    }
    // Kortet står der det dekker minst av det markerte (ved likt: motsatt side av midten, som før).
    const dOppe = dekker(oppe)
    const dNede = dekker(nede)
    if (dOppe !== dNede) return dOppe < dNede ? oppe : nede
    return ramme.y + ramme.h / 2 > (topp + nedre) / 2 ? oppe : nede
  }
  const hjorner = mobil
    ? [
        { left: (vb - b) / 2, top: toppMaks },
        { left: (vb - b) / 2, top: topp },
      ]
    : [
        { left: venstreMaks, top: toppMaks },
        { left: m, top: toppMaks },
        { left: venstreMaks, top: Math.max(topp, 90) },
        { left: m, top: Math.max(topp, 90) },
      ]
  if (!ramme) return hjorner[0]
  const kandidater = [
    { left: ramme.x + ramme.b + m, top: klem(ramme.y, topp, toppMaks) },
    { left: klem(ramme.x, m, venstreMaks), top: ramme.y + ramme.h + m },
    { left: ramme.x - b - m, top: klem(ramme.y, topp, toppMaks) },
    { left: klem(ramme.x, m, venstreMaks), top: ramme.y - h - m },
    ...hjorner,
  ].map((k) => ({ left: klem(k.left, m, venstreMaks), top: klem(k.top, topp, toppMaks) }))
  const overlapp = (k: { left: number; top: number }) => {
    const bb = Math.max(0, Math.min(k.left + b, ramme.x + ramme.b) - Math.max(k.left, ramme.x))
    const hh = Math.max(0, Math.min(k.top + h, ramme.y + ramme.h) - Math.max(k.top, ramme.y))
    return bb * hh
  }
  // Første kandidat uten overlapp (rekkefølgen er høyre, under, venstre, over, hjørner); ellers den som dekker minst.
  return kandidater.find((k) => overlapp(k) === 0) ?? kandidater.reduce((best, k) => (overlapp(k) < overlapp(best) ? k : best))
}

export function harSettIntroduksjonen(): boolean {
  return localStorage.getItem(ONBOARDING_NOKKEL) === '1'
}

/** Avslutter gjennomgangen: åpner brukerens eget prosjekt igjen og sletter eksempeldataene. */
export async function avsluttOnboarding(byttProsjekt: (p: Prosjekt | null) => void, tilbakeTil?: Prosjekt): Promise<void> {
  const { demo, original } = hentOnboardingTilstand()
  localStorage.setItem(ONBOARDING_NOKKEL, '1')
  forrigeFane = null
  lukkRessurs()
  lukkAlt()
  window.getSelection()?.removeAllRanges()
  const mal = tilbakeTil ?? original
  // Kom man fra prosjektlisten (første besøk), går man tilbake dit.
  if (demo) byttProsjekt(mal ?? null)
  nullstillOnboardingTilstand()
  if (demo) {
    hentKommandoBehandler().glemProsjekt(demo.prosjekt.id)
    await fjernDemoProsjekt(demo.prosjekt.id)
  }
}

interface Props {
  /** Prosjektet man kom fra, eller null når gjennomgangen starter på prosjektlisten (første besøk). */
  aktivtProsjekt: Prosjekt | null
  byttProsjekt: (p: Prosjekt | null) => void
  onLukk: () => void
}

/** Hvilken versjon av eksempeldataene visningen sist ble varslet om. */
let visteDataVersjon = -1

export function Onboarding({ aktivtProsjekt, byttProsjekt, onLukk }: Props) {
  const { modus, i, dataVersjon } = useOnboardingTilstand()
  const [laster, setLaster] = useState(false)
  const [slutt, setSlutt] = useState(false)
  const steg = modus ? t.onboarding[modus] : []
  // `i` er steget man har bedt om. Kortet (tekst, teller, ramme) viser først det nye steget når appen bak er klar:
  // dataene er bygget, riktig fane og vindu er åpnet, og det markerte har falt på plass. Til da tones kortet ut.
  const [visI, setVisI] = useState(i)
  const gjeldende = modus ? steg[i] : null
  const info = gjeldende ? STEG[gjeldende.id] : undefined
  const vist = modus ? (steg[visI] ?? gjeldende) : null
  const bytter = visI !== i
  const vistStegRef = useRef<string | null>(null)
  vistStegRef.current = bytter ? null : (gjeldende?.id ?? null)
  const siste = modus !== null && visI === steg.length - 1
  const ramme = useMerke(info?.merke, gjeldende?.id ?? null)
  const rammeRef = useRef<Ramme | null>(null)
  rammeRef.current = ramme
  const oppsettFerdig = useRef(0)
  const byttetKl = useRef(0)
  const kortRef = useRef<HTMLElement>(null)
  const ringRef = useRef<HTMLDivElement>(null)
  const [plass, setPlass] = useState<{ left: number; top: number } | null>(null)
  const [skjult, setSkjult] = useState(false)
  const aktivPlass = useRef<{ left: number; top: number } | null>(null)
  const onsketPlass = useRef<{ left: number; top: number } | null>(null)
  const ventende = useRef(0)
  const stegStart = useRef(Date.now())

  // Steget bygger eksempeldataene opp (eller ned) til det som skal finnes, åpner dem i editoren, og trykker
  // etterpå på de ekte knappene eller viser en animasjon. Når man går videre ryddes menyer og vinduer.
  useEffect(() => {
    if (!gjeldende || !info || !modus) return
    stegStart.current = Date.now()
    oppsettFerdig.current = 0
    const forrigeFaneVedStart = forrigeFane
    forrigeFane = info.fane
    let avbrutt = false
    let rydd: void | (() => void)
    let timer = 0
    // Det forrige steget kan ha åpnet noe som dette steget skal bruke videre (en meny eller dialog som blir stående åpen).
    const delt = Boolean(info.ressurs) && aktivRessurs?.nokkel === info.ressurs && !info.ressursStart
    const lag = !delt && info.lagUtenDelt !== undefined ? info.lagUtenDelt : info.lag
    let skitnet = false
    if (aktivRessurs && !delt) lukkRessurs()
    const oppdaterTilLag = async (l: DemoLag, paaNytt = false): Promise<{ sesjoner: Awaited<ReturnType<typeof settDemoLag>>['sesjoner']; endret: boolean }> => {
      const resultat = await settDemoLag(l, paaNytt)
      // Et steg som ble avbrutt midt i en ombygging har endret dataene uten at visningen ble varslet; det tas igjen her.
      const endret = resultat.versjon !== visteDataVersjon
      if (!avbrutt) {
        visteDataVersjon = resultat.versjon
        const na = hentOnboardingTilstand()
        settOnboardingTilstand({
          demo: na.demo ? { ...na.demo, sesjoner: resultat.sesjoner } : null,
          dataVersjon: na.dataVersjon + (endret ? 1 : 0),
          // Bygges dataene om midt i et steg, får eksempelintervjuene nye id-er; det åpne intervjuet følger med.
          ...(info.sesjon ? { apneSesjonId: resultat.sesjoner[info.sesjon] } : {}),
        })
      }
      return { sesjoner: resultat.sesjoner, endret }
    }
    const ctx: Ctx = {
      avbrutt: () => avbrutt,
      settLag: async (l, paaNytt) => {
        if (avbrutt) return
        const { endret } = await oppdaterTilLag(l, paaNytt)
        if (endret) await vent(900)
      },
      vist: async () => {
        while (!avbrutt && vistStegRef.current !== gjeldende.id) await vent(60)
      },
    }
    settOnboardingTilstand({ stegId: gjeldende.id })
    void (async () => {
      const { sesjoner, endret } = await oppdaterTilLag(lag)
      if (avbrutt) return
      settOnboardingTilstand({ apneSesjonId: info.sesjon ? sesjoner[info.sesjon] : null })
      if (gjeldende.id !== 'marker' && gjeldende.id !== 'kod-velg') {
        window.getSelection()?.removeAllRanges()
        markertTekst = null
      }
      timer = window.setTimeout(() => {
        if (avbrutt) return
        // Lerretet glir på plass når det allerede er åpent; når det nettopp er åpnet, står det som det er tilpasset fra før.
        if (info.fane === 'analyse' && forrigeFaneVedStart === 'analyse') tilpassLerret()
        if (delt && info.videre) {
          skitnet = true
          info.videre(ctx)
        }
        if (!delt) {
          const r = info.apne?.(ctx)
          if (info.ressurs) aktivRessurs = { nokkel: info.ressurs, rydd: typeof r === 'function' ? r : undefined, lukk: info.lukk }
          else rydd = r
        }
        oppsettFerdig.current = Date.now()
      }, delt ? 120 : endret ? 700 : 350)
    })()
    return () => {
      avbrutt = true
      window.clearTimeout(timer)
      // Det som hører til en delt ressurs blir stående til et steg uten den (eller slutten) lukker det.
      if (info.skitner || skitnet) void settDemoLag(info.lag, true)
      if (info.ressurs) return
      if (typeof rydd === 'function') rydd()
      info.lukk?.()
      lukkAlt()
    }
  }, [gjeldende?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Siden kan endre seg uten at steget gjør det (prosjektet lastes, vinduet endres); plasseringen sjekkes jevnlig.
  const [, tikk] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => tikk((n) => n + 1), 400)
    return () => window.clearInterval(id)
  }, [])

  // Markeringen og kortet ligger i toppsjiktet (popover), så de ligger over menyer og vinduer. De løftes fram
  // på nytt når noe annet har åpnet seg i toppsjiktet.
  const andrePopovers = useRef('')
  useLayoutEffect(() => {
    const fremst = () => {
      for (const el of [ringRef.current, kortRef.current]) {
        if (!el) continue
        try {
          if (el.matches(':popover-open')) el.hidePopover()
          el.showPopover()
        } catch {
          /* ikke tilgjengelig */
        }
      }
    }
    const andre = alle(':popover-open').filter((e) => e !== ringRef.current && e !== kortRef.current).map((e) => e.id || e.className).join('|')
    const apent = Boolean(kortRef.current?.matches(':popover-open')) && (!ringRef.current || ringRef.current.matches(':popover-open') || !ramme)
    if (!apent || andre !== andrePopovers.current) {
      andrePopovers.current = andre
      fremst()
    }
  })

  // Kortet står ved siden av det som er markert. Når det må flytte langt (f.eks. fordi en meny åpnes), tones det ut, flyttes og tones inn.
  useLayoutEffect(() => {
    const kort = kortRef.current
    if (!kort || !vist || vist.id === 'velkommen' || vist.id === 'klar' || bytter) return
    const venterPaaMaal = Boolean(info?.merke) && !ramme && Date.now() - stegStart.current < 1800
    if (venterPaaMaal) return
    const forrige = aktivPlass.current
    // Kortet blir stående der det kom (det hopper ikke rundt mens det markerte endrer seg), så lenge det ikke dekker det markerte.
    if (forrige && !ventende.current) {
      const b = kort.offsetWidth
      const h = kort.offsetHeight
      const innenfor = forrige.left >= 0 && forrige.top >= 0 && forrige.left + b <= window.innerWidth && forrige.top + h <= window.innerHeight
      const dekker = ramme ? forrige.left < ramme.x + ramme.b && forrige.left + b > ramme.x && forrige.top < ramme.y + ramme.h && forrige.top + h > ramme.y : false
      if (innenfor && !dekker) return
    }
    const ny = finnPlass(ramme, kort.offsetWidth, kort.offsetHeight)
    onsketPlass.current = ny
    if (!forrige || Math.hypot(ny.left - forrige.left, ny.top - forrige.top) < 24) {
      aktivPlass.current = ny
      setPlass((p) => (p && p.left === ny.left && p.top === ny.top ? p : ny))
      if (!ventende.current) setSkjult(false)
      return
    }
    if (ventende.current) return
    setSkjult(true)
    ventende.current = window.setTimeout(() => {
      ventende.current = 0
      aktivPlass.current = onsketPlass.current
      setPlass(onsketPlass.current)
      setSkjult(false)
    }, 170)
  })

  useEffect(() => {
    if (!modus) return
    const f = info ? info.fane : 'data-og-koding'
    if (f) naviger(f)
  }, [info, modus])

  // Går til det nye steget i kortet først når appen bak er klar: oppsettet er gjort og det markerte har stått stille en stund.
  useEffect(() => {
    if (!bytter || !modus) return
    let stabile = 0
    let sist = '\u0000'
    const id = window.setInterval(() => {
      const na = Date.now()
      if (na - byttetKl.current < 200) return
      const nokkel = JSON.stringify(rammeRef.current)
      if (nokkel === sist) stabile++
      else {
        stabile = 0
        sist = nokkel
      }
      const oppsett = oppsettFerdig.current
      const maalOk = !info?.merke || rammeRef.current !== null || (oppsett > 0 && na - oppsett > 1500)
      const klar = !info || (oppsett > 0 && stabile >= 2 && maalOk)
      if (!klar && na - byttetKl.current < 6000) return
      window.clearInterval(id)
      if (ventende.current) {
        window.clearTimeout(ventende.current)
        ventende.current = 0
      }
      aktivPlass.current = null
      onsketPlass.current = null
      setPlass(null)
      setVisI(i)
      if (steg[i]?.id === 'velkommen' || steg[i]?.id === 'klar') setSkjult(false)
    }, 100)
    return () => window.clearInterval(id)
  }, [bytter, i, modus]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!modus) setVisI(0)
  }, [modus])

  // Under gjennomgangen slipper ikke kortet og skjoldet pekerhendelsene videre til appen. Ellers ville et trykk lukket menyer,
  // tatt fokus fra feltet som vises, og avsluttet markeringen, så ting forsvant et øyeblikk. Det som gjennomgangen gjør selv
  // (ikke ekte brukerhendelser) slippes gjennom.
  useEffect(() => {
    if (!modus) return
    const pekerTyper = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']
    const behandle = (e: Event) => {
      if (!e.isTrusted) return
      const mal = e.target as Node | null
      if (!mal) return
      if (kortRef.current?.contains(mal)) {
        // Fokus og markering blir stående; «klikk» på knappene virker som vanlig.
        if (e.type === 'mousedown') e.preventDefault()
        e.stopPropagation()
        return
      }
      e.stopPropagation()
      if (e.type !== 'touchstart' && e.type !== 'touchend') e.preventDefault()
    }
    const klikk = (e: Event) => {
      if (!e.isTrusted) return
      const mal = e.target as Node | null
      if (mal && kortRef.current?.contains(mal)) return
      e.stopPropagation()
      e.preventDefault()
    }
    for (const typ of pekerTyper) window.addEventListener(typ, behandle, true)
    window.addEventListener('click', klikk, true)
    window.addEventListener('dblclick', klikk, true)
    window.addEventListener('contextmenu', klikk, true)
    return () => {
      for (const typ of pekerTyper) window.removeEventListener(typ, behandle, true)
      window.removeEventListener('click', klikk, true)
      window.removeEventListener('dblclick', klikk, true)
      window.removeEventListener('contextmenu', klikk, true)
    }
  }, [modus])

  // Detaljpanelet for et tema skal bare vises i steget om detaljer; et valgt tema åpner det ellers av seg selv.
  const gjeldendeId = gjeldende?.id
  useEffect(() => {
    document.body.classList.toggle('onboarding-uten-detaljer', Boolean(modus) && gjeldendeId !== 'tema-detaljer')
    // Ingen sidepaneler (detaljer, sitater) dukker opp, ikke engang et øyeblikk, bortsett fra i stegene som viser dem.
    document.body.classList.toggle('onboarding-uten-paneler', Boolean(modus) && gjeldendeId !== 'tema-detaljer' && gjeldendeId !== 'sitater-panel')
    return () => document.body.classList.remove('onboarding-uten-detaljer', 'onboarding-uten-paneler')
  }, [modus, gjeldendeId])

  // Det et steg har åpnet og som er delt med neste, lukkes når gjennomgangen er borte.
  useEffect(() => () => lukkRessurs(), [])

  // Når lerretet tegnes opp under gjennomgangen, glir kameraet på plass (samme glid som ellers) i stedet for å hoppe.
  useEffect(() => {
    const glid = (verden: Element) => {
      verden.classList.add('lerret__verden--glatt')
      window.setTimeout(() => verden.classList.remove('lerret__verden--glatt'), 1000)
    }
    const observer = new MutationObserver((endringer) => {
      for (const e of endringer) {
        for (const n of e.addedNodes) {
          if (!(n instanceof Element)) continue
          const verden = n.matches('.lerret__verden') ? n : n.querySelector('.lerret__verden')
          if (verden) glid(verden)
        }
      }
    })
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  // Siste steg feires med konfetti (ikke for dem som har valgt reduserte animasjoner).
  const erKlar = vist?.id === 'klar'
  useEffect(() => {
    if (!erKlar || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const beholder = document.createElement('div')
    beholder.className = 'onboarding__konfetti'
    beholder.setAttribute('popover', 'manual')
    beholder.setAttribute('aria-hidden', 'true')
    const farger = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0891b2']
    // «Pop»-konfetti: to skudd fra bunnen som farer opp og faller tilbake raskt.
    for (let k = 0; k < 110; k++) {
      const bit = document.createElement('span')
      const venstre = k % 2 === 0
      const retning = venstre ? 1 : -1
      bit.style.left = venstre ? '4%' : '96%'
      bit.style.background = farger[k % farger.length]
      bit.style.animationDelay = `${(k < 55 ? 0 : 0.25) + Math.random() * 0.08}s`
      bit.style.animationDuration = `${1.3 + Math.random() * 0.7}s`
      bit.style.setProperty('--x', `${Math.round(retning * (60 + Math.random() * 38) * (window.innerWidth / 100) * 0.5)}px`)
      bit.style.setProperty('--opp', `${Math.round(window.innerHeight * (0.45 + Math.random() * 0.5))}px`)
      bit.style.setProperty('--vri', `${Math.round(Math.random() * 900 - 450)}deg`)
      beholder.appendChild(bit)
    }
    document.body.appendChild(beholder)
    try {
      beholder.showPopover()
    } catch {
      /* ikke tilgjengelig */
    }
    const id = window.setTimeout(() => beholder.remove(), 3200)
    return () => {
      window.clearTimeout(id)
      beholder.remove()
    }
  }, [erKlar])

  // På mobil rulles siden så det markerte havner i området kortet ikke dekker (noen få forsøk per steg).
  const rulleForsok = useRef({ steg: '', antall: 0, sist: 0 })
  useEffect(() => {
    const kort = kortRef.current
    if (!kort || bytter || !vist || vist.id === 'velkommen' || vist.id === 'klar' || !erMobilVisning() || !plass) return
    const f = rulleForsok.current
    // Bygges dataene om (i en løkke), starter visningen på toppen igjen, så det rulles på nytt.
    const nokkel = `${vist.id}:${dataVersjon}`
    if (f.steg !== nokkel) {
      f.steg = nokkel
      f.antall = 0
      f.sist = 0
    }
    if (f.antall >= 4 || Date.now() - f.sist < 1100) return
    if (rullMaalInnIFriSone(kort)) {
      f.antall++
      f.sist = Date.now()
    }
  })

  async function velgModus(valgt: Modus) {
    setLaster(true)
    try {
      const ny = await opprettDemoProsjekt()
      settOnboardingTilstand({ modus: valgt, i: 0, demo: ny, original: aktivtProsjekt })
      byttProsjekt(ny.prosjekt)
    } finally {
      setLaster(false)
    }
  }

  async function avslutt() {
    // Kortet skjules med en gang, så ikke «velg gjennomgang» blinker til mens eksempeldataene ryddes bort.
    setSlutt(true)
    // Lukkes først, så ikke en ny gjennomgang på prosjektlisten (der man havner) blinker til mens dataene ryddes.
    onLukk()
    await avsluttOnboarding(byttProsjekt)
  }

  const setI = (ny: number) => {
    if (bytter) return
    byttetKl.current = Date.now()
    if (ventende.current) {
      window.clearTimeout(ventende.current)
      ventende.current = 0
    }
    setSkjult(true)
    settOnboardingTilstand({ i: ny })
  }
  const midt = !vist || vist.id === 'velkommen' || vist.id === 'klar'
  if (slutt) return null
  const venterPaaPlass = !midt && !plass

  return (
    <>
      {!vist && <div className="onboarding__bakteppe" aria-hidden="true" />}
      {vist && <div className="onboarding__skjold" aria-hidden="true" />}
      {ramme && !bytter && <div ref={ringRef} popover="manual" className="onboarding__merke" style={{ left: ramme.x, top: ramme.y, width: ramme.b, height: ramme.h }} aria-hidden="true" />}
      <section
        ref={kortRef}
        popover="manual"
        className={`onboarding${midt ? ' onboarding--midt' : ''}${skjult || venterPaaPlass ? ' onboarding--skjult' : ''}`}
        role="region"
        aria-label={t.onboarding.region}
        style={!midt && plass ? { left: plass.left, top: plass.top } : undefined}
      >
        {!vist ? (
          <>
            <Heading level={2} data-size="sm">
              {t.onboarding.velgTittel}
            </Heading>
            <Paragraph>{t.onboarding.velgTekst}</Paragraph>
            <div className="onboarding__valg">
              <Button type="button" variant="primary" disabled={laster} onClick={() => void velgModus('rask')}>
                {t.onboarding.raskKnapp}
                <span className="onboarding__valghjelp">{t.onboarding.raskHjelp}</span>
              </Button>
              <Button type="button" variant="secondary" disabled={laster} onClick={() => void velgModus('detaljert')}>
                {t.onboarding.detaljertKnapp}
                <span className="onboarding__valghjelp">{t.onboarding.detaljertHjelp}</span>
              </Button>
            </div>
            <Paragraph data-size="sm" className="onboarding__notat">
              {t.onboarding.eksempelNotat}
            </Paragraph>
            {erMobilVisning() && (
              <Paragraph data-size="sm" className="onboarding__notat">
                {t.onboarding.mobilNotat}
              </Paragraph>
            )}
            <div className="onboarding__handlinger onboarding__handlinger--midt">
              <Button type="button" variant="tertiary" data-size="sm" onClick={() => void avslutt()}>
                {t.onboarding.hoppOver}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="onboarding__teller">{t.onboarding.steg(visI + 1, steg.length)}</p>
            <Heading level={2} data-size="xs">
              {vist.tittel}
            </Heading>
            <Paragraph data-size="sm" className="onboarding__tekst">{(erMobilVisning() && t.onboarding.mobilTekst[vist.id]) || vist.tekst}</Paragraph>
            <div className="onboarding__handlinger">
              {visI > 0 && (
                <Button type="button" variant="secondary" data-size="sm" onClick={() => setI(i - 1)}>
                  <ArrowLeftIcon aria-hidden="true" />
                  {t.onboarding.forrige}
                </Button>
              )}
              <Button type="button" variant="primary" data-size="sm" onClick={() => (siste ? void avslutt() : setI(i + 1))}>
                {siste ? t.onboarding.ferdig : t.onboarding.neste}
                {!siste && <ArrowRightIcon aria-hidden="true" />}
              </Button>
              {!siste && (
                <Button type="button" variant="tertiary" data-size="sm" onClick={() => void avslutt()}>
                  {t.onboarding.hoppOver}
                </Button>
              )}
            </div>
          </>
        )}
      </section>
    </>
  )
}
