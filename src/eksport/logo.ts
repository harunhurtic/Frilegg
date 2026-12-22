// Frilegg-logoen som tolv avrundede firkanter i logoens tre farger, i et rutenett på 330 × 288 enheter. Brukes på forsiden og i bunnen av PowerPoint, og på forsiden av nettsiden.
const LILLA = '573874'
const TEAL = '0B6259'
const BLAA = '224579'

export const LOGO_FIRKANTER: { x: number; y: number; farge: string }[] = [
  ...[[0, 0], [74.4546, 0], [0, 74.4545], [74.4546, 74.4545]].map(([x, y]) => ({ x, y, farge: LILLA })),
  ...[[63.8182, 148.909], [21.2727, 223.364]].map(([x, y]) => ({ x, y, farge: TEAL })),
  ...[[191.273, 0], [265.727, 0], [191.273, 74.4545], [265.727, 74.4545]].map(([x, y]) => ({ x, y, farge: BLAA })),
  ...[[255.091, 148.909], [212.545, 223.364]].map(([x, y]) => ({ x, y, farge: TEAL })),
]
export const LOGO_FIRKANT_STORRELSE = 63.8182
export const LOGO_HOYDE = 288
export const LOGO_BREDDE = 330
/** Hjørneradius på firkantene (som i selve logoen og i PDF-en). */
export const LOGO_RADIUS = 10.6364

/** Logoen som SVG-tekst (til nettsiden). */
export function logoSvg(hoyde: number): string {
  const rektangler = LOGO_FIRKANTER.map((f) => `<rect x="${f.x}" y="${f.y}" width="${LOGO_FIRKANT_STORRELSE}" height="${LOGO_FIRKANT_STORRELSE}" rx="${LOGO_RADIUS}" fill="#${f.farge}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LOGO_BREDDE} ${LOGO_HOYDE}" height="${hoyde}" role="img" aria-label="Frilegg">${rektangler}</svg>`
}

/**
 * Logoen som PNG (data-URL), tegnet på et lerret: PowerPoint tegner avrundede firkanter fra figurer feil (de blir runde), så filen bruker et bilde.
 * Gir null når nettleseren ikke kan tegne på lerret (da brukes enkle firkanter).
 */
export function logoPng(skala = 4): string | null {
  try {
    if (typeof document === 'undefined') return null
    const lerret = document.createElement('canvas')
    lerret.width = LOGO_BREDDE * skala
    lerret.height = LOGO_HOYDE * skala
    const ctx = lerret.getContext('2d')
    if (!ctx) return null
    const r = LOGO_RADIUS * skala
    const b = LOGO_FIRKANT_STORRELSE * skala
    for (const f of LOGO_FIRKANTER) {
      const x = f.x * skala
      const y = f.y * skala
      ctx.fillStyle = `#${f.farge}`
      ctx.beginPath()
      ctx.moveTo(x + r, y)
      ctx.arcTo(x + b, y, x + b, y + b, r)
      ctx.arcTo(x + b, y + b, x, y + b, r)
      ctx.arcTo(x, y + b, x, y, r)
      ctx.arcTo(x, y, x + b, y, r)
      ctx.closePath()
      ctx.fill()
    }
    const url = lerret.toDataURL('image/png')
    return url.startsWith('data:image/png') ? url : null
  } catch {
    return null
  }
}
