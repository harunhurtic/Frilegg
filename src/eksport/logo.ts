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

/** Logoen som SVG-tekst (til nettsiden). */
export function logoSvg(hoyde: number): string {
  const rektangler = LOGO_FIRKANTER.map((f) => `<rect x="${f.x}" y="${f.y}" width="${LOGO_FIRKANT_STORRELSE}" height="${LOGO_FIRKANT_STORRELSE}" rx="12" fill="#${f.farge}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 288" height="${hoyde}" role="img" aria-label="Frilegg">${rektangler}</svg>`
}
