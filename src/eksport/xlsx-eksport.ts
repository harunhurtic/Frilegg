// Eksport til XLSX. `xlsx`-pakken på npm har uløste
// sårbarheter med alvorlighetsgrad høy, så i
// stedet bygger vi selv det minimale OOXML-formatet et regneark trenger,
// med `fflate` som zip-container.
import { strToU8, zipSync } from 'fflate'

export type XlsxCelle = string | number
export interface XlsxArk {
  navn: string
  rader: XlsxCelle[][]
}

function xmlEscape(tekst: string): string {
  return tekst.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function kolonnebokstav(indeks: number): string {
  let n = indeks + 1
  let bokstav = ''
  while (n > 0) {
    const rest = (n - 1) % 26
    bokstav = String.fromCharCode(65 + rest) + bokstav
    n = Math.floor((n - 1) / 26)
  }
  return bokstav
}

function byggCelle(verdi: XlsxCelle, rad: number, kolonne: number): string {
  const ref = `${kolonnebokstav(kolonne)}${rad}`
  if (typeof verdi === 'number' && Number.isFinite(verdi)) {
    return `<c r="${ref}"><v>${verdi}</v></c>`
  }
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(String(verdi))}</t></is></c>`
}

function byggArkXml(ark: XlsxArk): string {
  const rader = ark.rader
    .map((rad, radIndeks) => {
      const celler = rad.map((celle, kolonneIndeks) => byggCelle(celle, radIndeks + 1, kolonneIndeks)).join('')
      return `<row r="${radIndeks + 1}">${celler}</row>`
    })
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rader}</sheetData></worksheet>`
}

function byggWorkbookXml(ark: XlsxArk[]): string {
  const sheets = ark.map((a, i) => `<sheet name="${xmlEscape(a.navn)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets}</sheets></workbook>`
}

function byggWorkbookRelsXml(ark: XlsxArk[]): string {
  const rels = ark
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`
}

function byggContentTypesXml(ark: XlsxArk[]): string {
  const overrides = ark
    .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${overrides}</Types>`
}

const ROT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`

export function genererXlsx(ark: XlsxArk[]): Blob {
  const filer: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(byggContentTypesXml(ark)),
    '_rels/.rels': strToU8(ROT_RELS_XML),
    'xl/workbook.xml': strToU8(byggWorkbookXml(ark)),
    'xl/_rels/workbook.xml.rels': strToU8(byggWorkbookRelsXml(ark)),
  }
  ark.forEach((a, i) => {
    filer[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(byggArkXml(a))
  })
  const zippet = zipSync(filer)
  return new Blob([zippet], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
