// Lager fargetemaet til Frilegg (src/tema.css) ut fra de tre fargene i logoen, med samme tokens som Designsystemet bruker
// (--ds-color-<farge>-<rolle>), for lys og mørk modus. Kontrasten kontrolleres her (WCAG), og skriptet feiler hvis den ikke holder.
// Kjøres med: node scripts/lag-tema.mjs
import { writeFileSync } from 'node:fs'

// Fargene i logoen. Teal er hovedfargen (accent), de to andre er tilleggsfarger.
const FARGER = {
  accent: '#0B6259', // teal: hovedfargen, også i tekst
  brand1: '#224579', // blå
  brand2: '#573874', // lilla
}

// ---------- fargematematikk (sRGB <-> OKLab) ----------
const hexTilRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
const tilLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const fraLinear = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
function rgbTilOklch(rgb) {
  const [r, g, b] = rgb.map(tilLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { L, C: Math.hypot(a, bb), h: Math.atan2(bb, a) }
}
function oklchTilRgb({ L, C, h }) {
  const a = C * Math.cos(h)
  const b = C * Math.sin(h)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
}
const iGamut = (rgb) => rgb.every((c) => c >= -0.0005 && c <= 1.0005)
function tilHex({ L, C, h }) {
  let c = C
  let rgb = oklchTilRgb({ L, C: c, h })
  while (!iGamut(rgb) && c > 0) {
    c -= 0.002
    rgb = oklchTilRgb({ L, C: Math.max(c, 0), h })
  }
  return '#' + rgb.map((x) => Math.round(Math.min(1, Math.max(0, fraLinear(Math.min(1, Math.max(0, x))))) * 255).toString(16).padStart(2, '0')).join('')
}
const lum = (hex) => {
  const [r, g, b] = hexTilRgb(hex).map(tilLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const kontrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const kort = (h) => (h[1] === h[2] && h[3] === h[4] && h[5] === h[6] ? `#${h[1]}${h[3]}${h[5]}` : h)

/** Justerer lysheten til en farge til den har minst `min` i kontrast mot alle bakgrunnene (mørkere i lys modus, lysere i mørk). */
function sikreKontrast(farge, bakgrunner, min, retning) {
  let { L, C, h } = farge
  for (let i = 0; i < 400; i++) {
    const hex = tilHex({ L, C, h })
    if (bakgrunner.every((b) => kontrast(hex, b) >= min)) return { L, C, h }
    L += retning === 'morkere' ? -0.004 : 0.004
    if (L > 1 || L < 0) break
  }
  throw new Error('Fant ikke en farge med nok kontrast')
}

function lagLys(base) {
  const o = rgbTilOklch(hexTilRgb(base))
  const c = o.C
  const f = (L, C) => ({ L, C, h: o.h })
  const bgT = tilHex(f(0.975, Math.min(c * 0.2, 0.022)))
  const sT = tilHex(f(0.94, Math.min(c * 0.3, 0.035)))
  const sH = tilHex(f(0.9, Math.min(c * 0.4, 0.05)))
  const sA = tilHex(f(0.86, Math.min(c * 0.5, 0.06)))
  const bS = tilHex(f(0.8, c * 0.55))
  const bD = tilHex(sikreKontrast(f(0.62, c * 0.9), ['#ffffff', bgT], 3.2, 'morkere'))
  // Hovedfargen er logoens farge; teksten og den sterke kanten er den samme fargen (eller litt mørkere hvis kontrasten krever det).
  const base_ = tilHex(sikreKontrast({ ...o }, ['#ffffff', sT], 4.6, 'morkere'))
  const txtD = tilHex(sikreKontrast(f(0.28, c * 0.6), ['#ffffff', bgT, sT], 10, 'morkere'))
  const oB = rgbTilOklch(hexTilRgb(base_))
  return {
    'background-default': '#ffffff', 'background-tinted': bgT, 'surface-default': '#ffffff', 'surface-tinted': sT, 'surface-hover': sH, 'surface-active': sA,
    'border-subtle': bS, 'border-default': bD, 'border-strong': base_, 'text-subtle': base_, 'text-default': txtD,
    'base-default': base_, 'base-hover': tilHex({ ...oB, L: oB.L - 0.06 }), 'base-active': tilHex({ ...oB, L: oB.L - 0.12 }),
    'base-contrast-subtle': tilHex(f(0.94, Math.min(c * 0.3, 0.035))), 'base-contrast-default': '#ffffff',
  }
}

function lagMork(base) {
  const o = rgbTilOklch(hexTilRgb(base))
  const c = o.C
  const f = (L, C) => ({ L, C, h: o.h })
  const bg = tilHex(f(0.2, Math.min(c * 0.35, 0.04)))
  const bgT = tilHex(f(0.235, Math.min(c * 0.4, 0.05)))
  const sD = tilHex(f(0.27, Math.min(c * 0.45, 0.055)))
  const sT = tilHex(f(0.3, Math.min(c * 0.5, 0.06)))
  const sH = tilHex(f(0.34, Math.min(c * 0.55, 0.065)))
  const sA = tilHex(f(0.4, Math.min(c * 0.6, 0.07)))
  const bS = tilHex(f(0.45, c * 0.6))
  const bD = tilHex(sikreKontrast(f(0.6, c * 0.8), [bg, bgT, sT], 3.2, 'lysere'))
  const bSt = tilHex(sikreKontrast(f(0.75, c * 0.7), [bg, bgT, sT, sA], 4.6, 'lysere'))
  const txtD = tilHex(sikreKontrast(sikreKontrast(f(0.94, Math.min(c * 0.12, 0.02)), [bg, bgT], 10, 'lysere'), [sT, sA], 7, 'lysere'))
  const baseD = tilHex(sikreKontrast(f(0.66, c * 1.1), ['#000000'], 6, 'lysere'))
  const oB = rgbTilOklch(hexTilRgb(baseD))
  return {
    'background-default': bg, 'background-tinted': bgT, 'surface-default': sD, 'surface-tinted': sT, 'surface-hover': sH, 'surface-active': sA,
    'border-subtle': bS, 'border-default': bD, 'border-strong': bSt, 'text-subtle': bSt, 'text-default': txtD,
    'base-default': baseD, 'base-hover': tilHex({ ...oB, L: oB.L + 0.06 }), 'base-active': tilHex({ ...oB, L: oB.L + 0.12 }),
    'base-contrast-subtle': tilHex(f(0.2, Math.min(c * 0.3, 0.04))), 'base-contrast-default': '#000000',
  }
}

function kontrollerLys(navn, t) {
  const sjekk = (tekst, a, b, min) => {
    const k = kontrast(a, b)
    if (k < min) throw new Error(`${navn} (lys): ${tekst} har kontrast ${k.toFixed(2)} (minst ${min})`)
  }
  sjekk('text-default på background', t['text-default'], t['background-default'], 10)
  sjekk('text-default på surface-tinted', t['text-default'], t['surface-tinted'], 10)
  sjekk('text-subtle på background', t['text-subtle'], t['background-default'], 4.5)
  sjekk('text-subtle på surface-tinted', t['text-subtle'], t['surface-tinted'], 4.5)
  sjekk('border-default på background', t['border-default'], t['background-default'], 3)
  for (const k of ['base-default', 'base-hover', 'base-active']) sjekk(`contrast-default på ${k}`, t['base-contrast-default'], t[k], 4.5)
  sjekk('contrast-subtle på base-default', t['base-contrast-subtle'], t['base-default'], 4.5)
}
function kontrollerMork(navn, t) {
  const sjekk = (tekst, a, b, min) => {
    const k = kontrast(a, b)
    if (k < min) throw new Error(`${navn} (mørk): ${tekst} har kontrast ${k.toFixed(2)} (minst ${min})`)
  }
  sjekk('text-default på background', t['text-default'], t['background-default'], 10)
  sjekk('text-default på surface-active', t['text-default'], t['surface-active'], 7)
  sjekk('text-subtle på background', t['text-subtle'], t['background-default'], 4.5)
  sjekk('text-subtle på surface-tinted', t['text-subtle'], t['surface-tinted'], 4.5)
  sjekk('border-default på background', t['border-default'], t['background-default'], 3)
  for (const k of ['base-default', 'base-hover', 'base-active']) sjekk(`contrast-default på ${k}`, t['base-contrast-default'], t[k], 4.5)
  sjekk('contrast-subtle på base-default', t['base-contrast-subtle'], t['base-default'], 4.5)
}

const decl = (navn, t) => Object.entries(t).map(([rolle, v]) => `--ds-color-${navn}-${rolle}:${kort(v)}`).join(';')
let lys = ''
let mork = ''
const tabell = []
for (const [navn, base] of Object.entries(FARGER)) {
  const l = lagLys(base)
  const m = lagMork(base)
  kontrollerLys(navn, l)
  kontrollerMork(navn, m)
  lys += (lys ? ';' : '') + decl(navn, l)
  mork += (mork ? ';' : '') + decl(navn, m)
  tabell.push(`${navn}: lys base ${l['base-default']} / tekst ${l['text-default']}, mørk base ${m['base-default']} / tekst ${m['text-default']}`)
}

const css = `/* Fargetema for Frilegg, laget av scripts/lag-tema.mjs ut fra fargene i logoen (ikke rediger for hånd).
   accent = teal ${FARGER.accent} (hovedfargen), brand1 = blå ${FARGER.brand1}, brand2 = lilla ${FARGER.brand2}. Grå, svart, rød osv. er Designsystemets egne.
   Kontrasten er kontrollert: tekst mot bakgrunn minst 10:1 (default) og 4,5:1 (subtle), kanter 3:1, tekst på fylte flater 4,5:1. */
@layer ds.theme.color-scheme.light {
  :root,
  [data-color-scheme='light'] {
    ${lys.split(';').join(';\n    ')};
  }
  @media (prefers-color-scheme: light) {
    [data-color-scheme='auto'] {
      ${lys.split(';').join(';\n      ')};
    }
  }
}
@layer ds.theme.color-scheme.dark {
  [data-color-scheme='dark'] {
    ${mork.split(';').join(';\n    ')};
  }
  @media (prefers-color-scheme: dark) {
    [data-color-scheme='auto'] {
      ${mork.split(';').join(';\n      ')};
    }
  }
}
`
writeFileSync(new URL('../src/tema.css', import.meta.url), css)
console.log(tabell.join('\n'))
