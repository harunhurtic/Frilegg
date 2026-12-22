// Forhåndsvisning av rapporten slik den blir i PDF-en: samme rekkefølge og
// overskrifter, bygget av samme innhold. Oppdateres med en gang valgene endres.
import { RAPPORTNAVN, GENERERT_AV } from '../eksport/rapport-tekster'
import { t } from '../i18n'
import { gruppertEtterPrioritet, type Rapportinnhold, type RapportTema } from '../eksport/rapport-modell'

function Tema({ tema, nummer, niva }: { tema: RapportTema; nummer: string; niva: 2 | 3 | 4 | 5 }) {
  const Overskrift = `h${niva}` as 'h2' | 'h3' | 'h4' | 'h5'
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
        <Tema key={u.id} tema={u} nummer={`${nummer}.${i + 1}`} niva={niva === 2 ? 3 : niva === 3 ? 4 : 5} />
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
          {innhold.metodetekst.length > 0 && <li>{t.rapport.metode}</li>}
          {innhold.funn.length > 0 && (
            <li>
              {t.rapport.funnDel}
              <ol>
                {gruppertEtterPrioritet(innhold.funn).map((g) => (
                  <li key={g.prioritet}>
                    {g.tittel}
                    <ol>
                      {g.funn.map(({ funn: f, nummer }) => (
                        <li key={nummer}>
                          {t.rapport.funnNr(nummer)}: {f.tittel}
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ol>
            </li>
          )}
          {innhold.temaer.length > 0 && (
            <li>
              {innhold.funn.length > 0 ? t.rapport.ovrigeTemaer : t.rapport.temaer}
              <ol>
                {innhold.temaer.map((tema, i) => (
                  <li key={tema.id}>
                    {i + 1} {tema.navn}
                  </li>
                ))}
              </ol>
            </li>
          )}
          {innhold.tiltak.length > 0 && <li>{t.rapport.tiltakDel}</li>}
          {innhold.vedleggTemaer.length > 0 && <li>{t.rapport.vedleggTemaer}</li>}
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

      {innhold.metodetekst.length > 0 && (
        <>
          <h2>{t.rapport.metode}</h2>
          {innhold.metodetekst.map((m, i) => (
            <p key={i}>{m}</p>
          ))}
        </>
      )}

      {/* Funnene er fundamentet: tittel, beskrivelse og tiltak, og temaene funnet bygger på (med sitater) under hvert funn. */}
      {innhold.funn.length > 0 && (
        <>
          <h2>{t.rapport.funnDel}</h2>
          {gruppertEtterPrioritet(innhold.funn).map((g) => (
            <section key={g.prioritet} className="rapport__prioritet">
              <h3>{g.tittel}</h3>
              {g.funn.map(({ funn: f, nummer }) => (
                <section key={nummer} className="rapport__funn">
                  <h4>
                    <span className="rapport__nummer">{t.rapport.funnNr(nummer)}:</span> {f.tittel}
                  </h4>
                  <p className="rapport__meta">{[f.kategori, t.rapport.funnDeltakere(f.antallDeltakere)].filter(Boolean).join(' · ')}</p>
                  <p>{f.innsikt}</p>
                  {f.temaer.length > 0 && (
                    <p className="rapport__meta">
                      {f.temaer.length === 1 ? t.rapport.byggerPaaTema : t.rapport.byggerPaaTemaer}: {f.temaer.join(', ')}
                    </p>
                  )}
                  {f.anbefalinger.length > 0 && (
                    <>
                      <h5>{t.rapport.tiltakDel}</h5>
                      <ul>
                        {f.anbefalinger.map((a, j) => (
                          <li key={j}>{a}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  {f.sitater.map((sitat, j) => (
                    <blockquote key={j} className="rapport__sitat">
                      <p>«{sitat.renskeTekst}»</p>
                      {sitat.referanse && <cite>{sitat.referanse}</cite>}
                    </blockquote>
                  ))}
                  {f.temaDetaljer.map((tema, j) => (
                    <Tema key={tema.id} tema={tema} nummer={`${nummer}.${j + 1}`} niva={5} />
                  ))}
                </section>
              ))}
            </section>
          ))}
        </>
      )}

      {innhold.temaer.length > 0 && (
        <>
          <h2>{innhold.funn.length > 0 ? t.rapport.ovrigeTemaer : t.rapport.temaer}</h2>
          {innhold.temaer.map((tema, i) => (
            <Tema key={tema.id} tema={tema} nummer={String(i + 1)} niva={3} />
          ))}
        </>
      )}


      {innhold.tiltak.length > 0 && (
        <>
          <h2>{t.rapport.tiltakDel}</h2>
          {innhold.tiltak.map((tl) => (
            <section key={tl.funnNummer}>
              <h3>{t.rapport.tiltakForFunn(tl.funnNummer, tl.funnTittel)}</h3>
              <ul>
                {tl.punkter.map((a, j) => (
                  <li key={j}>{a}</li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {innhold.vedleggTemaer.length > 0 && (
        <>
          <h2>{t.rapport.vedleggTemaer}</h2>
          {innhold.vedleggTemaer.map((tema, i) => (
            <Tema key={tema.id} tema={tema} nummer={String(i + 1)} niva={3} />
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
