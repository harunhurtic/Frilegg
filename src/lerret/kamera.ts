// Kameraet på det uendelige lerretet: `x`/`y` er hvor lerretets origo ligger
// på skjermen (piksler), `zoom` er skaleringen. Alt her er rene funksjoner,
// slik at navigasjonen kan enhetstestes uten nettleser.
export interface Kamera {
  x: number
  y: number
  zoom: number
}

export interface Punkt {
  x: number
  y: number
}

export interface Boks {
  x: number
  y: number
  bredde: number
  hoyde: number
}

export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 3
export const STANDARD_KAMERA: Kamera = { x: 0, y: 0, zoom: 1 }

export function begrensZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}

export function skjermTilLerret(k: Kamera, p: Punkt): Punkt {
  return { x: (p.x - k.x) / k.zoom, y: (p.y - k.y) / k.zoom }
}

export function lerretTilSkjerm(k: Kamera, p: Punkt): Punkt {
  return { x: p.x * k.zoom + k.x, y: p.y * k.zoom + k.y }
}

/** Zoomer slik at punktet under markøren (skjermkoordinat) blir stående stille. */
export function zoomRundt(k: Kamera, skjermPunkt: Punkt, nyZoom: number): Kamera {
  const zoom = begrensZoom(nyZoom)
  const lerretPunkt = skjermTilLerret(k, skjermPunkt)
  return { zoom, x: skjermPunkt.x - lerretPunkt.x * zoom, y: skjermPunkt.y - lerretPunkt.y * zoom }
}

export function panorer(k: Kamera, dx: number, dy: number): Kamera {
  return { ...k, x: k.x + dx, y: k.y + dy }
}

/** Setter lerretspunktet midt i visningen uten å endre zoom. */
export function sentrerPaa(k: Kamera, lerretPunkt: Punkt, visning: { bredde: number; hoyde: number }): Kamera {
  return { ...k, x: visning.bredde / 2 - lerretPunkt.x * k.zoom, y: visning.hoyde / 2 - lerretPunkt.y * k.zoom }
}

/** Kamera som viser hele boksen med litt luft rundt. Tom boks gir standardkameraet. */
export function tilpassTilBoks(boks: Boks | null, visning: { bredde: number; hoyde: number }, marg = 80): Kamera {
  if (!boks || visning.bredde <= 0 || visning.hoyde <= 0) return STANDARD_KAMERA
  const zoom = begrensZoom(
    Math.min((visning.bredde - marg * 2) / Math.max(boks.bredde, 1), (visning.hoyde - marg * 2) / Math.max(boks.hoyde, 1), 1.25),
  )
  const midte = { x: boks.x + boks.bredde / 2, y: boks.y + boks.hoyde / 2 }
  return sentrerPaa({ x: 0, y: 0, zoom }, midte, visning)
}

export function omslutendeBoks(bokser: Boks[]): Boks | null {
  if (bokser.length === 0) return null
  const minX = Math.min(...bokser.map((b) => b.x))
  const minY = Math.min(...bokser.map((b) => b.y))
  const maksX = Math.max(...bokser.map((b) => b.x + b.bredde))
  const maksY = Math.max(...bokser.map((b) => b.y + b.hoyde))
  return { x: minX, y: minY, bredde: maksX - minX, hoyde: maksY - minY }
}

export function boksSkjaerHverandre(a: Boks, b: Boks): boolean {
  return a.x < b.x + b.bredde && a.x + a.bredde > b.x && a.y < b.y + b.hoyde && a.y + a.hoyde > b.y
}

/** Rektangel mellom to punkter, uavhengig av dragretning. */
export function boksFraPunkter(a: Punkt, b: Punkt): Boks {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), bredde: Math.abs(a.x - b.x), hoyde: Math.abs(a.y - b.y) }
}
