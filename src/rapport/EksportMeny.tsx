// Last ned-knappen for det valgte formatet. Før noe lastes ned sjekkes
// innholdet for personopplysninger.
import { useState } from 'react'
import { Button, Paragraph } from '@digdir/designsystemet-react'
import { DownloadIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { Dialogvindu } from '../components/Dialogvindu'
import { genererRapportPdf } from '../eksport/pdf-eksport'
import { genererRapportPptx } from '../eksport/pptx-eksport'
import { genererXlsx } from '../eksport/xlsx-eksport'
import { genererRapportMarkdown, genererRapportHtml } from '../eksport/md-html-eksport'
import { byggLerretSvg, genererLerretPng, genererLerretPdf } from '../eksport/lerret-eksport'
import { lastNedFil } from '../eksport/nedlasting'
import { nesteEksportVersjon } from '../eksport/eksportversjon'
import { finnMuligPii, type PersonvernFunn } from '../eksport/personvernsjekk'
import { byggRapportinnhold, type RapportGrunnlag, type Rapportvalg } from '../eksport/rapport-bygger'
import type { Rapportinnhold, RapportTema } from '../eksport/rapport-modell'
import { formatInfo, hentLerretData, hentXlsxArk, type Format } from './format'

interface Props {
  prosjektId: string
  prosjektNavn: string
  grunnlag: RapportGrunnlag
  valg: Rapportvalg
  format: Format
  /** Visuelt kart: ta med sitatene som vises på temaene og kodene. */
  kartMedSitater?: boolean
}

function tekstUtvalg(innhold: Rapportinnhold): string[] {
  const tekster = [innhold.sammendrag.innledning, ...innhold.sammendrag.punkter.map((p) => p.tekst), ...innhold.metodetekst]
  function tema(tm: RapportTema) {
    tekster.push(tm.navn, tm.beskrivelse, ...tm.sitater.map((s) => s.tekst))
    tm.undertemaer.forEach(tema)
  }
  innhold.temaer.forEach(tema)
  innhold.vedleggTemaer.forEach(tema)
  for (const f of innhold.funn) {
    tekster.push(f.tittel, f.innsikt, ...f.anbefalinger, ...f.sitater.map((s) => s.renskeTekst))
    f.temaDetaljer.forEach(tema)
  }
  for (const k of innhold.vedleggKodebok) tekster.push(k.navn, k.definisjon)
  return tekster
}

export function EksportMeny({ prosjektId, prosjektNavn, grunnlag, valg, format, kartMedSitater = false }: Props) {
  const [venter, setVenter] = useState<boolean>(false)
  const [funn, setFunn] = useState<PersonvernFunn[] | null>(null)
  const [laster, setLaster] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const info = formatInfo(format)

  const filnavn = (etternavn: string) => `${prosjektNavn.replace(/[^\p{L}\p{N}_-]+/gu, '-')}-${etternavn}`

  async function utfor() {
    setLaster(true)
    setFeil(null)
    try {
      const innhold = byggRapportinnhold(grunnlag, valg, nesteEksportVersjon(prosjektId))
      switch (format) {
        case 'pdf':
          lastNedFil(genererRapportPdf(innhold), filnavn('rapport.pdf'))
          break
        case 'pptx':
          lastNedFil(await genererRapportPptx(innhold), filnavn('rapport.pptx'))
          break
        case 'markdown':
          lastNedFil(new Blob([genererRapportMarkdown(innhold)], { type: 'text/markdown' }), filnavn('rapport.md'))
          break
        case 'html':
          lastNedFil(new Blob([genererRapportHtml(innhold)], { type: 'text/html' }), filnavn('rapport.html'))
          break
          break
        case 'xlsx':
          lastNedFil(genererXlsx(await hentXlsxArk(prosjektId)), filnavn('data.xlsx'))
          break
        case 'kart-png':
          lastNedFil(await genererLerretPng(byggLerretSvg(await hentLerretData(prosjektId), { medSitater: kartMedSitater })), filnavn('visuelt-kart.png'))
          break
        case 'kart-pdf':
          lastNedFil(await genererLerretPdf(byggLerretSvg(await hentLerretData(prosjektId), { medSitater: kartMedSitater })), filnavn('visuelt-kart.pdf'))
          break
      }
    } catch (e) {
      setFeil(e instanceof Error ? e.message : String(e))
    } finally {
      setLaster(false)
      setVenter(false)
      setFunn(null)
    }
  }

  async function start() {
    // Kart og regneark bygges av hele prosjektet; rapportformatene av det som er valgt.
    if (!info.brukerValg) return utfor()
    setLaster(true)
    try {
      const innhold = byggRapportinnhold(grunnlag, valg, null)
      const treff = finnMuligPii(tekstUtvalg(innhold))
      if (treff.length === 0) {
        await utfor()
      } else {
        setFunn(treff)
        setVenter(true)
        setLaster(false)
      }
    } catch (e) {
      setFeil(e instanceof Error ? e.message : String(e))
      setLaster(false)
    }
  }

  return (
    <div className="eksportmeny">
      <Button type="button" variant="primary" disabled={laster} onClick={() => void start()}>
        <DownloadIcon aria-hidden="true" />
        {t.rapport.lastNedFormat(info.navn)}
      </Button>
      {feil && (
        <Paragraph role="alert" className="personvernsjekk__feilmelding">
          {feil}
        </Paragraph>
      )}

      {funn && venter && (
        <Dialogvindu
          tittel={t.rapport.personvernTittel}
          onLukk={() => {
            setFunn(null)
            setVenter(false)
          }}
          handlinger={
            <>
              <Button type="button" variant="primary" onClick={() => void utfor()}>
                <DownloadIcon aria-hidden="true" />
                {t.rapport.personvernBekreft}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setFunn(null)
                  setVenter(false)
                }}
              >
                {t.app.avbryt}
              </Button>
            </>
          }
        >
          <Paragraph className="personvernsjekk__feilmelding">{t.rapport.personvernTekst}</Paragraph>
          <ul className="personvernsjekk__liste">
            {funn.map((f, i) => (
              <li key={i}>{f.beskrivelse}</li>
            ))}
          </ul>
        </Dialogvindu>
      )}
    </div>
  )
}
