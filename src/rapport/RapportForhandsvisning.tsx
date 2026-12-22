// Forhåndsvisning av rapporten slik den blir i PDF-en: samme rekkefølge og
// overskrifter, bygget av samme innhold. Oppdateres med en gang valgene endres.
import { RAPPORTNAVN, GENERERT_AV } from '../eksport/rapport-tekster'
import { Fragment } from 'react'
import { t } from '../i18n'
import type { Rapportinnhold, RapportTema } from '../eksport/rapport-modell'

function Tema({ tema, nummer, niva }: { tema: RapportTema; nummer: string; niva: 2 | 3 | 4 }) {
  const Overskrift = `h${niva}` as 'h2' | 'h3' | 'h4'
  return (
    <section className="rapport__tema">
      <Overskrift>
        <span className="rapport__nummer">{nummer}</span> {tema.navn}
      </Overskrift>
      {tema.beskrivelse.trim() && <p>{tema.beskrivelse.trim()}</p>}
      <p className="rapport__meta">
        {t.rapport.utdragFra(tema.antallUtdrag, tema.antallDeltakere)}
        {tema.koder.length > 0 && ` · ${t.rapport.koder}: ${tema.koder.join(', ')}`}
      </p>
      {tema.sitater.map((s, i) => (
        <blockquote key={i} className={s.fremhevet ? 'rapport__sitat rapport__sitat--fremhevet' : 'rapport__sitat'}>
          <p>«{s.tekst}»</p>
          {s.referanse && <cite>{s.referanse}</cite>}
        </blockquote>
      ))}
      {tema.undertemaer.map((u, i) => (
        <Tema key={u.id} tema={u} nummer={`${nummer}.${i + 1}`} niva={niva === 2 ? 3 : 4} />
      ))}
    </section>
  )
}

export function RapportForhandsvisning({ innhold }: { innhold: Rapportinnhold }) {
  return (
    <article className="rapport" aria-label={t.rapport.forhandsvisningEtikett}>
      <header className="rapport__forside">
        <h1>{innhold.metadata.prosjektNavn}</h1>
        {innhold.metadata.forskningssporsmal && <p className="rapport__sporsmal">{innhold.metadata.forskningssporsmal}</p>}
        <p className="rapport__meta">{RAPPORTNAVN}</p>
        <p className="rapport__meta">{GENERERT_AV}</p>
      </header>

      {/* Innholdsfortegnelsen står på en egen side etter forsiden i PDF-en (med sidetall). */}
      <nav className="rapport__innhold" aria-label={t.rapport.innholdsfortegnelse}>
        <h2>{t.rapport.innholdsfortegnelse}</h2>
        <ol>
          <li>{t.rapport.sammendrag}</li>
          {innhold.temaer.length > 0 && (
            <li>
              {t.rapport.temaer}
              <ol>
                {innhold.temaer.map((tema, i) => (
                  <li key={tema.id}>
                    {i + 1} {tema.navn}
                  </li>
                ))}
              </ol>
            </li>
          )}
          {innhold.funn.length > 0 && (
            <li>
              {t.rapport.funnDel}
              <ol>
                {innhold.funn.map((f, i) => (
                  <li key={i}>
                    {t.rapport.funnNr(i + 1)}: {f.tittel}
                  </li>
                ))}
              </ol>
            </li>
          )}
          {innhold.tiltak.length > 0 && <li>{t.rapport.tiltakDel}</li>}
          {innhold.metodetekst.length > 0 && <li>{t.rapport.metode}</li>}
          {innhold.vedleggKodebok.length > 0 && <li>{t.rapport.vedleggKodebok}</li>}
        </ol>
      </nav>

      <h2>{t.rapport.sammendrag}</h2>
      <p>{innhold.sammendrag.innledning}</p>
      {innhold.sammendrag.punkter.length > 0 && (
        <ul>
          {innhold.sammendrag.punkter.map((p) => (
            <li key={p.tittel}>
              <strong>{p.tittel}.</strong> {p.tekst}
            </li>
          ))}
        </ul>
      )}

      {innhold.temaer.length > 0 && (
        <>
          <h2>{t.rapport.temaer}</h2>
          {innhold.temaer.map((tema, i) => (
            <Tema key={tema.id} tema={tema} nummer={String(i + 1)} niva={3} />
          ))}
        </>
      )}

      {innhold.funn.length > 0 && (
        <>
          <h2>{t.rapport.funnDel}</h2>
          {innhold.funn.map((f, i) => (
            <Fragment key={i}>
              <h3>{t.rapport.funnNr(i + 1)}</h3>
              <p>
                <strong>{f.tittel}</strong>
              </p>
              <p className="rapport__meta">
                {f.kategori} · {t.rapport.prioritet}: {t.funn.prioritetNavn[f.prioritet]}
              </p>
              <p>{f.innsikt}</p>
            </Fragment>
          ))}
        </>
      )}

      {innhold.tiltak.length > 0 && (
        <>
          <h2>{t.rapport.tiltakDel}</h2>
          {innhold.tiltak.map((tl) => (
            <Fragment key={tl.funnNummer}>
              <h3>{t.rapport.tiltakForFunn(tl.funnNummer, tl.funnTittel)}</h3>
              <ul>
                {tl.punkter.map((a, j) => (
                  <li key={j}>{a}</li>
                ))}
              </ul>
            </Fragment>
          ))}
        </>
      )}

      {innhold.metodetekst.length > 0 && (
        <>
          <h2>{t.rapport.metode}</h2>
          {innhold.metodetekst.map((m, i) => (
            <p key={i}>{m}</p>
          ))}
        </>
      )}

      {innhold.vedleggKodebok.length > 0 && (
        <>
          <h2>{t.rapport.vedleggKodebok}</h2>
          <ul>
            {innhold.vedleggKodebok.map((k) => (
              <li key={k.navn}>
                <strong>{k.navn}</strong>
                {k.definisjon && `: ${k.definisjon}`}
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  )
}
