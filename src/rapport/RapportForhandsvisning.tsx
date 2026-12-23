// Forhåndsvisning av rapporten slik den blir i PDF-en: samme rekkefølge og
// overskrifter, bygget av samme innhold. Oppdateres med en gang valgene endres.
import { RAPPORTNAVN, GENERERT_AV } from '../eksport/rapport-tekster'
import { t } from '../i18n'
import { kapittel as kapittelFor, nummerertFunngrupper, type Rapportinnhold, type RapportTema } from '../eksport/rapport-modell'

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
  // Kapitlene og underkapitlene er nummerert («3. Funn», «3.1 Kritisk»), likt i alle formater.
  const kap = (id: Parameters<typeof kapittelFor>[1]) => kapittelFor(innhold, id)
  const funnGrupper = nummerertFunngrupper(innhold)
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
          <li>{kap('sammendrag').tittel}</li>
          {innhold.metodetekst.length > 0 && <li>{kap('metode').tittel}</li>}
          {innhold.funn.length > 0 && (
            <li>
              {kap('funn').tittel}
              <ol>
                {funnGrupper.map((g) => (
                  <li key={g.prioritet}>
                    {g.tittelMedNr}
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
              {kap('ovrige').tittel}
              <ol>
                {innhold.temaer.map((tema, i) => (
                  <li key={tema.id}>
                    {kap('ovrige').nr}.{i + 1} {tema.navn}
                  </li>
                ))}
              </ol>
            </li>
          )}
          {innhold.tiltak.length > 0 && <li>{kap('tiltak').tittel}</li>}
          {innhold.vedleggTemaer.length > 0 && <li>{kap('vedleggTemaer').tittel}</li>}
          {innhold.vedleggKodebok.length > 0 && <li>{kap('vedleggKodebok').tittel}</li>}
        </ol>
      </nav>

      <h2>{kap('sammendrag').tittel}</h2>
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
          <h2>{kap('metode').tittel}</h2>
          {innhold.metodetekst.map((m, i) => (
            <p key={i}>{m}</p>
          ))}
        </>
      )}

      {/* Funnene er fundamentet: tittel, beskrivelse og tiltak, og temaene funnet bygger på (med sitater) under hvert funn. */}
      {innhold.funn.length > 0 && (
        <>
          <h2>{kap('funn').tittel}</h2>
          {funnGrupper.map((g) => (
            <section key={g.prioritet} className="rapport__prioritet">
              <h3>{g.tittelMedNr}</h3>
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
          <h2>{kap('ovrige').tittel}</h2>
          {innhold.temaer.map((tema, i) => (
            <Tema key={tema.id} tema={tema} nummer={`${kap('ovrige').nr}.${i + 1}`} niva={3} />
          ))}
        </>
      )}


      {innhold.tiltak.length > 0 && (
        <>
          <h2>{kap('tiltak').tittel}</h2>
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
          <h2>{kap('vedleggTemaer').tittel}</h2>
          {innhold.vedleggTemaer.map((tema, i) => (
            <Tema key={tema.id} tema={tema} nummer={`${kap('vedleggTemaer').nr}.${i + 1}`} niva={3} />
          ))}
        </>
      )}

      {innhold.vedleggKodebok.length > 0 && (
        <>
          <h2>{kap('vedleggKodebok').tittel}</h2>
          <ul>
            {innhold.vedleggKodebok.map((k) => (
              <li key={k.navn}>{k.navn}</li>
            ))}
          </ul>
        </>
      )}
    </article>
  )
}
