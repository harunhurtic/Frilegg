// Små hjelpere til animasjonene i gjennomgangen: en «mus» som beveger seg og trykker, kort som flyttes med
// Web Animations (visuelt, uten å røre dataene), og en markeringsboks som tegnes opp.

export const vent = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms))

export function senter(el: Element): { x: number; y: number } {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

export interface Peker {
  settVed(x: number, y: number): void
  flytt(x: number, y: number, ms: number): Promise<void>
  trykk(): Promise<void>
  /** Hvordan pekeren ser ut: vanlig pil, eller et sikte når et verktøy er valgt (som på lerretet). */
  stil(type: 'pil' | 'kryss'): void
  /** Tonar pekeren ut (tilbakestilling mellom to runder); den vises igjen når den plasseres på nytt. */
  skjul(): Promise<void>
  fjern(): void
}

/** En synlig «musepeker» som kan flyttes og trykke. Ligger over lerretet, men under kortet og markeringen. */
export function lagPeker(avbrutt: () => boolean = () => false): Peker {
  const el = document.createElement('div')
  el.className = 'onboarding__peker'
  const PIL =
    '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M6 3l12 8-5.2 1.3L15.5 19l-2.6 1.2-2.7-6.6L6 17z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>'
  const KRYSS =
    '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M12 3v18M3 12h18" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/><path d="M12 3v18M3 12h18" stroke="#111" stroke-width="2" stroke-linecap="round"/></svg>'
  el.innerHTML = PIL
  // Pekeren vises først når den er plassert, så den ikke står i hjørnet av siden før den kommer inn på lerretet.
  el.style.visibility = 'hidden'
  document.body.appendChild(el)
  const settVed = (x: number, y: number) => {
    el.style.transition = 'none'
    el.style.visibility = 'visible'
    el.style.opacity = '1'
    el.style.transform = `translate(${x}px, ${y}px)`
  }
  return {
    settVed,
    async flytt(x, y, ms) {
      if (avbrutt()) throw new Error('avbrutt')
      if (el.style.visibility === 'hidden') settVed(x, y)
      el.getBoundingClientRect()
      el.style.transition = `transform ${ms}ms ease-in-out`
      el.style.transform = `translate(${x}px, ${y}px)`
      await vent(ms + 40)
      if (avbrutt()) throw new Error('avbrutt')
    },
    async trykk() {
      if (avbrutt()) throw new Error('avbrutt')
      el.classList.add('onboarding__peker--trykk')
      await vent(260)
      el.classList.remove('onboarding__peker--trykk')
    },
    stil(type) {
      el.innerHTML = type === 'kryss' ? KRYSS : PIL
      el.classList.toggle('onboarding__peker--kryss', type === 'kryss')
    },
    async skjul() {
      el.style.transition = 'opacity 250ms ease-out'
      el.style.opacity = '0'
      await vent(300)
      el.style.visibility = 'hidden'
    },
    fjern() {
      el.remove()
    },
  }
}

/** Flytter et kort visuelt (uten å endre dataene) og returnerer animasjonen, som må avbrytes når den er brukt. */
export function flyttKort(kort: HTMLElement, dx: number, dy: number, ms: number): Animation {
  return kort.animate([{ transform: 'translate(0px, 0px)' }, { transform: `translate(${dx}px, ${dy}px)` }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' })
}

/** Tegner opp en markeringsboks (som når man drar et rektangel på lerretet) fra ett hjørne til et annet. */
export async function tegnMarkeringsboks(fra: { x: number; y: number }, til: { x: number; y: number }, ms: number, rydd: (f: () => void) => void): Promise<void> {
  const boks = document.createElement('div')
  boks.className = 'onboarding__markeringsboks'
  boks.style.left = `${Math.min(fra.x, til.x)}px`
  boks.style.top = `${Math.min(fra.y, til.y)}px`
  boks.style.width = '0px'
  boks.style.height = '0px'
  document.body.appendChild(boks)
  rydd(() => boks.remove())
  boks.getBoundingClientRect()
  boks.style.transition = `width ${ms}ms ease-in-out, height ${ms}ms ease-in-out`
  boks.style.width = `${Math.abs(til.x - fra.x)}px`
  boks.style.height = `${Math.abs(til.y - fra.y)}px`
  await vent(ms + 40)
}
