// Fanene «Om Frilegg» og «Lisenser» i Info-dialogen.
import { useState } from 'react'
import { Button, Heading, Link, Paragraph } from '@digdir/designsystemet-react'
import { ChatIcon, ChevronDownIcon, CodeIcon, ChevronUpIcon, CoffeeFillIcon, ExternalLinkIcon, PadlockLockedIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'

import designsystemetLisens from '../../node_modules/@digdir/designsystemet-react/LICENSE?raw'
import reactLisens from '../../node_modules/react/LICENSE?raw'
import transformersLisens from '../../node_modules/@huggingface/transformers/LICENSE?raw'
import jspdfLisens from '../../node_modules/jspdf/LICENSE?raw'
import pptxLisens from '../../node_modules/pptxgenjs/LICENSE?raw'
import interLisens from '../../node_modules/@fontsource-variable/inter/LICENSE?raw'
import fflateLisens from '../../node_modules/fflate/LICENSE?raw'
import workboxLisens from '../../node_modules/workbox-core/LICENSE?raw'
import html2canvasLisens from '../../node_modules/html2canvas/LICENSE?raw'
import canvgLisens from '../../node_modules/canvg/LICENSE?raw'
import coreJsLisens from '../../node_modules/core-js/LICENSE?raw'

interface Bibliotek {
  navn: string
  lisens: string
  eier: string
  lenke: string
  /** Lisensteksten slik den følger med pakken. Mangler den i pakken, vises en henvisning i stedet. */
  tekst?: string
  /** Lenke til lisensen i prosjektets kildekode når pakken ikke inneholder lisensteksten. */
  lisenslenke?: string
  /** Forklaring i stedet for standardteksten om at pakken mangler lisensteksten (f.eks. for modeller som lastes ned og ikke følger med appen). */
  merknad?: string
}

const BIBLIOTEKER: Bibliotek[] = [
  { navn: 'Designsystemet (@digdir/designsystemet-css og -react)', lisens: 'MIT', eier: 'Digitaliseringsdirektoratet (Digdir)', lenke: 'https://designsystemet.no', tekst: designsystemetLisens },
  { navn: 'Aksel-ikoner (@navikt/aksel-icons)', lisens: 'MIT', eier: 'Nav', lenke: 'https://aksel.nav.no', lisenslenke: 'https://github.com/navikt/aksel/blob/main/LICENSE' },
  { navn: 'Inter (skrifttype, via Fontsource)', lisens: 'SIL Open Font License 1.1', eier: 'The Inter Project Authors', lenke: 'https://rsms.me/inter/', tekst: interLisens },
  { navn: 'React og React DOM', lisens: 'MIT', eier: 'Meta Platforms, Inc.', lenke: 'https://react.dev', tekst: reactLisens },
  { navn: 'Transformers.js (lokal transkribering)', lisens: 'Apache-2.0', eier: 'Hugging Face', lenke: 'https://huggingface.co/docs/transformers.js', tekst: transformersLisens },
  { navn: 'ONNX Runtime Web', lisens: 'MIT', eier: 'Microsoft', lenke: 'https://onnxruntime.ai', lisenslenke: 'https://github.com/microsoft/onnxruntime/blob/main/LICENSE' },
  { navn: 'SQLite (via @sqlite.org/sqlite-wasm)', lisens: 'SQLite er i public domain; innpakningen er Apache-2.0', eier: 'SQLite-prosjektet og bidragsyterne til pakken', lenke: 'https://sqlite.org', lisenslenke: 'https://github.com/sqlite/sqlite-wasm/blob/main/LICENSE' },
  { navn: 'jsPDF (PDF-eksport)', lisens: 'MIT', eier: 'Bidragsyterne til jsPDF', lenke: 'https://github.com/parallax/jsPDF', tekst: jspdfLisens },
  { navn: 'PptxGenJS (PowerPoint-eksport)', lisens: 'MIT', eier: 'Brent Ely', lenke: 'https://gitbrent.github.io/PptxGenJS/', tekst: pptxLisens },
  { navn: 'fflate (zip)', lisens: 'MIT', eier: 'Arjun Barrett', lenke: 'https://github.com/101arrowz/fflate', tekst: fflateLisens },
  { navn: 'Workbox (frakoblet bruk)', lisens: 'MIT', eier: 'Google', lenke: 'https://developer.chrome.com/docs/workbox', tekst: workboxLisens },
  { navn: 'jsPDF-avhengigheter: html2canvas', lisens: 'MIT', eier: 'Niklas von Hertzen', lenke: 'https://html2canvas.hertzen.com', tekst: html2canvasLisens },
  { navn: 'jsPDF-avhengigheter: canvg', lisens: 'MIT', eier: 'Gabe Lerner og bidragsyterne', lenke: 'https://github.com/canvg/canvg', tekst: canvgLisens },
  { navn: 'jsPDF-avhengigheter: core-js', lisens: 'MIT', eier: 'Denis Pushkarev og CoreJS Company', lenke: 'https://github.com/zloirock/core-js', tekst: coreJsLisens },
  { navn: 'jsPDF-avhengigheter: DOMPurify', lisens: 'MPL-2.0 eller Apache-2.0 (Frilegg bruker Apache-2.0)', eier: 'Cure53 og bidragsyterne', lenke: 'https://github.com/cure53/DOMPurify', lisenslenke: 'https://github.com/cure53/DOMPurify/blob/main/LICENSE' },
  { navn: 'JSZip (brukt av PptxGenJS)', lisens: 'MIT eller GPL-3.0 (Frilegg bruker MIT)', eier: 'Stuart Knightley og bidragsyterne', lenke: 'https://stuk.github.io/jszip/', lisenslenke: 'https://github.com/Stuk/jszip/blob/main/LICENSE.markdown' },
  { navn: 'Paraphrase-multilingual-MiniLM-L12-v2 (forslag til temaer, ONNX-versjon fra Xenova)', lisens: 'Apache-2.0', eier: 'Nils Reimers og UKP Lab (sentence-transformers)', lenke: 'https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2', lisenslenke: 'https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2', merknad: 'Modellen følger ikke med appen: den lastes ned til nettleseren din første gang du ber om forslag til temaer, og brukes bare der.' },
  { navn: 'Gemma 3 1B (skriver temanavn og utkast til funn, ONNX-versjon fra onnx-community)', lisens: 'Gemma Terms of Use', eier: 'Google', lenke: 'https://ai.google.dev/gemma', lisenslenke: 'https://ai.google.dev/gemma/terms', merknad: 'Modellen følger ikke med appen: den lastes ned til nettleseren din første gang du ber om temanavn eller funnforslag, og brukes bare der. Teksten du gir den blir ikke sendt noe sted. Svarene er forslag som kan være feil og må leses gjennom.' },
  { navn: 'NB-Whisper (norsk talegjenkjenning, ONNX-versjon fra Xenova)', lisens: 'CC BY 4.0 (krever navngivelse)', eier: 'Nasjonalbiblioteket (NbAiLab)', lenke: 'https://huggingface.co/NbAiLab', lisenslenke: 'https://creativecommons.org/licenses/by/4.0/deed.no', merknad: 'Modellen følger ikke med appen: den lastes ned til nettleseren din første gang du transkriberer, og brukes bare der.' },
  { navn: 'Whisper (flerspråklig talegjenkjenning, ONNX-versjon fra Xenova)', lisens: 'Apache-2.0', eier: 'OpenAI', lenke: 'https://github.com/openai/whisper', lisenslenke: 'https://huggingface.co/openai/whisper-base', merknad: 'Modellen følger ikke med appen: den lastes ned til nettleseren din første gang du transkriberer, og brukes bare der.' },
]

export function OmFane() {
  return (
    <>
      <Heading level={3} data-size="xs">{t.info.omTittel}</Heading>
      <div className="info__lokalt" role="note">
        <PadlockLockedIcon aria-hidden="true" />
        <div>
          <strong>{t.info.lokaltTittel}</strong>
          <Paragraph data-size="sm">{t.info.lokaltTekst}</Paragraph>
        </div>
      </div>
      <Paragraph>{t.info.omTekst}</Paragraph>
      <section className="info__seksjon">
        <Heading level={3} data-size="2xs">{t.info.navnTittel}</Heading>
        <Paragraph>{t.info.navnTekst}</Paragraph>
        <Paragraph data-size="sm">
          <Link href={t.info.navnLenke} target="_blank" rel="noreferrer">{t.info.navnKilde}</Link>
        </Paragraph>
      </section>
      <section className="info__seksjon">
        <Heading level={3} data-size="2xs">{t.info.lagetAvTittel}</Heading>
        <Paragraph>
          {t.info.lagetAv} (<Link href={t.info.lagetAvLenke} target="_blank" rel="noreferrer">{t.info.lagetAvLenkeTekst}</Link>).
        </Paragraph>
      </section>
      <section className="info__seksjon">
        <Heading level={3} data-size="2xs">{t.info.personvernTittel}</Heading>
        <Paragraph>{t.info.personvernTekst}</Paragraph>
      </section>
      <section className="info__seksjon">
        <Heading level={3} data-size="2xs">{t.info.lisensTittel}</Heading>
        <Paragraph>{t.info.lisensTekst}</Paragraph>
      </section>
    </>
  )
}

export function StottFane() {
  return (
    <>
      <Heading level={3} data-size="xs">{t.info.stottFaneTittel}</Heading>
      <Paragraph>{t.info.stottFaneIngress}</Paragraph>
      <section className="info__seksjon">
        <Heading level={3} data-size="2xs">{t.info.tilbakemeldingTittel}</Heading>
        <Paragraph>{t.info.tilbakemeldingTekst}</Paragraph>
        <Button asChild variant="secondary" className="infoknapp">
          <a href={t.info.tilbakemeldingLenke} target="_blank" rel="noopener noreferrer">
            <ChatIcon aria-hidden="true" />
            {t.info.tilbakemeldingLenkeTekst}
            <ExternalLinkIcon aria-hidden="true" />
            <span className="skjult-visuelt">{t.info.nyFane}</span>
          </a>
        </Button>
      </section>
      <section className="info__seksjon">
        <Heading level={3} data-size="2xs">{t.info.kildekodeTittel}</Heading>
        <Paragraph>{t.info.kildekodeTekst}</Paragraph>
        <Button asChild variant="secondary" className="infoknapp">
          <a href={t.info.kildekodeLenke} target="_blank" rel="noopener noreferrer">
            <CodeIcon aria-hidden="true" />
            {t.info.kildekodeLenkeTekst}
            <ExternalLinkIcon aria-hidden="true" />
            <span className="skjult-visuelt">{t.info.nyFane}</span>
          </a>
        </Button>
      </section>
      <section className="info__seksjon info__stott">
        <Heading level={3} data-size="2xs">{t.info.stottTittel}</Heading>
        <Paragraph>{t.info.stottTekst}</Paragraph>
        {/* Designsystemets knapp (som lenke), i Buy Me a Coffee sine farger. */}
        <Button asChild variant="secondary" className="kaffeknapp">
          <a href={t.info.stottLenke} target="_blank" rel="noopener noreferrer">
            <CoffeeFillIcon aria-hidden="true" />
            <span className="kaffeknapp__tekst">
              <strong>{t.info.stottLenkeTekst}</strong>
              <small>{t.info.stottLenkeUnder}</small>
            </span>
            <ExternalLinkIcon aria-hidden="true" className="kaffeknapp__ekstern" />
            <span className="skjult-visuelt">{t.info.nyFane}</span>
          </a>
        </Button>
      </section>
    </>
  )
}

export function OnboardingFane({ onVisIntro }: { onVisIntro?: () => void }) {
  return (
    <>
      <Heading level={3} data-size="xs">{t.info.onboardingTittel}</Heading>
      <Paragraph>{t.info.onboardingTekst}</Paragraph>
      {onVisIntro ? (
        <div className="info__seksjon">
          <Button type="button" variant="primary" onClick={onVisIntro}>
            {t.info.visIntro}
          </Button>
        </div>
      ) : (
        <Paragraph data-size="sm">{t.info.onboardingKreverProsjekt}</Paragraph>
      )}
    </>
  )
}

/** Lisensteksten bak en knapp som viser og skjuler den, som «Vis alle sitater» ellers i appen. */
function Lisenstekst({ tekst }: { tekst: string }) {
  const [apen, setApen] = useState(false)
  return (
    <div className="info__lisenstekst">
      <Button type="button" variant="tertiary" data-size="sm" aria-expanded={apen} onClick={() => setApen((v) => !v)}>
        {apen ? <ChevronUpIcon aria-hidden="true" /> : <ChevronDownIcon aria-hidden="true" />}
        {apen ? t.info.skjulLisenstekst : t.info.visLisenstekst}
      </Button>
      {apen && <pre>{tekst}</pre>}
    </div>
  )
}

export function LisensFane() {
  return (
    <>
      <Paragraph>{t.info.lisenserIntro}</Paragraph>
      <Paragraph data-size="sm">{t.info.lisenserHvorfor}</Paragraph>
      <ul className="info__lisenser">
        {BIBLIOTEKER.map((b) => (
          <li key={b.navn}>
            <strong>
              <Link href={b.lenke} target="_blank" rel="noreferrer">{b.navn}</Link>
            </strong>
            <span>{b.lisens} · {b.eier}</span>
            {b.tekst ? (
              <Lisenstekst tekst={b.tekst.trim()} />
            ) : (
              <span>
                {b.merknad ?? t.info.lisensIkkeIPakken}{' '}
                <Link href={b.lisenslenke} target="_blank" rel="noreferrer">{t.info.lesLisensen}</Link>
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
