// Hierarkivisningen er den tastatur- og skjermleser-tilgjengelige
// måten å gjøre lerretets strukturendringer på: flytte koder inn i
// temaer, flytte temaer inn i temaer og starte sammenslåing/splitting.
// Bygget med vanlige lister/knapper/select i stedet for et
// egendefinert ARIA-tre-widget, for å unngå feil i en selvbygget
// tastaturnavigasjon.
import { VisIkon } from '../components/ikonvalg'
import { KodeMerke } from '../components/KodeMerke'
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { hentKommandoBehandler, type Kommando } from '../core/commands'
import { byggFlyttKodeTilTemaKommando, byggFlyttTemaKommando, byggOppdaterTemaKommando } from '../core/tema-struktur-kommandoer'
import { samleKommandoer } from '../core/lerret-kommandoer'
import { byggSettTemaStatusKommando } from '../core/tema-kommandoer'
import { hentTemaer, hentTemaSegmentTellinger, type TemaTelling } from '../data/tema-repo'
import { hentKoder } from '../data/kode-repo'
import { byggTemaTre, erSyklisk, finnEtterkommere, regnUtSegmentTellingerRekursivt, type TemaTreNode } from './kart-modell'
import { SlaSammenDialog } from './SlaSammenDialog'
import { SkillUtDialog } from './SkillUtDialog'
import type { Kode, Tema, TemaStatus } from '../domain/types'
import { Button, Checkbox, Field, Heading, Label, Select, Tag, Textarea, Textfield } from '@digdir/designsystemet-react'
import { CheckmarkIcon, HexagonGridIcon, PencilIcon, BranchingIcon, XMarkIcon, MinusIcon, TableCellsMergeIcon } from '@navikt/aksel-icons'

const STATUSER: TemaStatus[] = ['initielt', 'under_revisjon', 'endelig', 'forkastet']

interface HierarkivisningProps {
  prosjektId: string
  versjon: number
  valgtTemaId: string | null
  onVelgTema: (id: string | null) => void
  onEndret: () => void
}

export function Hierarkivisning({ prosjektId, versjon, valgtTemaId, onVelgTema, onEndret }: HierarkivisningProps) {
  const [temaer, setTemaer] = useState<Tema[]>([])
  const [koder, setKoder] = useState<Kode[]>([])
  const [direkteTellinger, setDirekteTellinger] = useState<Map<string, TemaTelling>>(new Map())
  const [valgtForSammenslaing, setValgtForSammenslaing] = useState<Set<string>>(new Set())
  const [redigererTemaId, setRedigererTemaId] = useState<string | null>(null)
  const [redigerNavn, setRedigerNavn] = useState('')
  const [redigerBeskrivelse, setRedigerBeskrivelse] = useState('')
  const [skillUtTemaId, setSkillUtTemaId] = useState<string | null>(null)
  const [sammenslaingApen, setSammenslaingApen] = useState(false)

  useEffect(() => {
    hentTemaer(prosjektId).then(setTemaer)
    hentKoder(prosjektId).then(setKoder)
    hentTemaSegmentTellinger(prosjektId).then(setDirekteTellinger)
  }, [prosjektId, versjon])

  const tellinger = regnUtSegmentTellingerRekursivt(temaer, direkteTellinger)
  const tre = byggTemaTre(temaer)
  const koderUtenTema = koder.filter((k) => !k.temaId)

  async function kjor(kommando: Kommando) {
    await hentKommandoBehandler().utfor(kommando)
    onEndret()
  }

  async function flyttKode(kode: Kode, nyTemaId: string) {
    await kjor(byggFlyttKodeTilTemaKommando(prosjektId, kode, nyTemaId === '' ? null : nyTemaId))
  }

  async function flyttTema(tema: Tema, nyOverordnetId: string) {
    const mal = nyOverordnetId === '' ? null : nyOverordnetId
    if (mal && erSyklisk(temaer, tema.id, mal)) return
    await kjor(byggFlyttTemaKommando(prosjektId, tema, mal))
  }

  async function fjernAlleUndertema(liste: Tema[]) {
    const kommandoer = liste.map((tm) => byggFlyttTemaKommando(prosjektId, tm, null))
    await kjor(kommandoer.length === 1 ? kommandoer[0] : samleKommandoer(t.kart.fjernAlleUndertema, prosjektId, kommandoer))
  }

  async function endreStatus(tema: Tema, nyStatus: TemaStatus) {
    await kjor(byggSettTemaStatusKommando(prosjektId, tema.id, tema.status, nyStatus))
  }

  function startRediger(tema: Tema) {
    setRedigererTemaId(tema.id)
    setRedigerNavn(tema.navn)
    setRedigerBeskrivelse(tema.beskrivelse)
  }

  async function lagreRediger(tema: Tema) {
    if (!redigerNavn.trim()) return
    await kjor(byggOppdaterTemaKommando(prosjektId, tema, redigerNavn.trim(), redigerBeskrivelse))
    setRedigererTemaId(null)
  }

  function toggleSammenslaingsvalg(temaId: string) {
    setValgtForSammenslaing((forrige) => {
      const ny = new Set(forrige)
      if (ny.has(temaId)) ny.delete(temaId)
      else ny.add(temaId)
      return ny
    })
  }

  function temaerSomIkkeErSykliske(temaId: string): Tema[] {
    const etterkommere = new Set(finnEtterkommere(temaer, temaId).map((t) => t.id))
    return temaer.filter((t) => t.id !== temaId && !etterkommere.has(t.id))
  }

  function renderNode(node: TemaTreNode, niva: number): React.ReactNode {
    const { tema } = node
    const telling = tellinger.get(tema.id) ?? { totalt: 0, perDeltaker: {} }
    const koderITema = koder.filter((k) => k.temaId === tema.id)

    return (
      <li key={tema.id} className={`hierarki__node${niva > 0 ? ' hierarki__node--under' : ''}`}>
        <div className="hierarki__kort" style={tema.farge ? { ['--temafarge' as string]: tema.farge } : undefined}>
          <div className="hierarki__hode">
            <Checkbox
              aria-label={t.kart.velgForSammenslaing(tema.navn)}
              checked={valgtForSammenslaing.has(tema.id)}
              onChange={() => toggleSammenslaingsvalg(tema.id)}
            />
            {redigererTemaId === tema.id ? (
              <div className="hierarki__redigering">
                <Textfield label={t.kart.temaNavn} value={redigerNavn} onChange={(e) => setRedigerNavn(e.target.value)} autoFocus />
                <Field>
                  <Label>{t.kart.temaBeskrivelse}</Label>
                  <Textarea rows={2} value={redigerBeskrivelse} onChange={(e) => setRedigerBeskrivelse(e.target.value)} />
                </Field>
                <div className="hierarki__knapper">
                  <Button type="button" variant="primary" data-size="sm" onClick={() => lagreRediger(tema)} disabled={!redigerNavn.trim()}>
                    <CheckmarkIcon aria-hidden="true" />
                    {t.koding.lagre}
                  </Button>
                  <Button type="button" variant="secondary" data-size="sm" onClick={() => setRedigererTemaId(null)}>
                    <XMarkIcon aria-hidden="true" />
                    {t.app.avbryt}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <Button
                  type="button"
                  variant={valgtTemaId === tema.id ? 'primary' : 'tertiary'}
                  className="hierarki__navn"
                  onClick={() => onVelgTema(valgtTemaId === tema.id ? null : tema.id)}
                  aria-pressed={valgtTemaId === tema.id}
                >
                  <VisIkon ikon={tema.ikon} reserve={<HexagonGridIcon aria-hidden="true" />} />
                  {tema.navn}
                </Button>
                <Tag data-size="sm" data-color="neutral">
                  {t.kart.antallSegmenter(telling.totalt)}
                </Tag>
                <span className="hierarki__mellomrom" />
                <Button type="button" variant="tertiary" data-size="sm" onClick={() => startRediger(tema)}>
                  <PencilIcon aria-hidden="true" />
                  {t.koding.rediger}
                </Button>
                {node.barn.length > 0 && (
                  <Button type="button" variant="tertiary" data-size="sm" onClick={() => void fjernAlleUndertema(node.barn.map((b) => b.tema))}>
                    <MinusIcon aria-hidden="true" />
                    {t.kart.fjernAlleUndertema}
                  </Button>
                )}
                {tema.overordnetTemaId && (
                  <Button type="button" variant="tertiary" data-size="sm" onClick={() => void flyttTema(tema, '')}>
                    <MinusIcon aria-hidden="true" />
                    {t.kart.fjernSomUndertema}
                  </Button>
                )}
                {(koderITema.length > 0 || node.barn.length > 0) && (
                  <Button type="button" variant="tertiary" data-size="sm" onClick={() => setSkillUtTemaId(tema.id)}>
                    <BranchingIcon aria-hidden="true" />
                    {t.kart.skillUt}
                  </Button>
                )}
              </>
            )}
          </div>

          {tema.beskrivelse && redigererTemaId !== tema.id && <p className="hierarki__beskrivelse">{tema.beskrivelse}</p>}

          <div className="hierarki__felt">
            <Field>
              <Label>{t.editor.status}</Label>
              <Select value={tema.status} onChange={(e) => endreStatus(tema, e.target.value as TemaStatus)}>
                {STATUSER.map((s) => (
                  <option key={s} value={s}>
                    {t.koding.temaStatus[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field>
              <Label>{t.kart.flyttTemaTil}</Label>
              <Select value={tema.overordnetTemaId ?? ''} onChange={(e) => flyttTema(tema, e.target.value)}>
                <option value="">{t.kart.toppniva}</option>
                {temaerSomIkkeErSykliske(tema.id).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.navn}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {koderITema.length > 0 && (
            <ul className="hierarki__koder" aria-label={t.kart.koderITema}>
              {koderITema.map((kode) => (
                <li key={kode.id} className="hierarki__kode">
                  <span className="hierarki__kodenavn">
                    <KodeMerke farge={kode.farge} ikon={kode.ikon} />
                    {kode.navn}
                  </span>
                  <Select aria-label={`${t.kart.flyttKodeTil}: ${kode.navn}`} data-size="sm" value={kode.temaId ?? ''} onChange={(e) => flyttKode(kode, e.target.value)}>
                    <option value="">{t.kart.utenTema}</option>
                    {temaer.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.navn}
                      </option>
                    ))}
                  </Select>
                </li>
              ))}
            </ul>
          )}
        </div>

        {node.barn.length > 0 && <ul className="hierarki__barn">{node.barn.map((barn) => renderNode(barn, niva + 1))}</ul>}
      </li>
    )
  }

  const skillUtTema = temaer.find((t) => t.id === skillUtTemaId) ?? null

  return (
    <div className="hierarkivisning">
      <div className="hierarkivisning__header">
        <h4>{t.kart.hierarkiTittel}</h4>
        {valgtForSammenslaing.size >= 1 && (
          <div className="hierarki__valgte" role="group" aria-label={t.kart.valgteTemaer(valgtForSammenslaing.size)}>
            {valgtForSammenslaing.size >= 2 && (
              <Button type="button" variant="primary" onClick={() => setSammenslaingApen(true)}>
                <TableCellsMergeIcon aria-hidden="true" />
                {t.kart.slaSammenValgte(valgtForSammenslaing.size)}
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={() => setValgtForSammenslaing(new Set())}>
              <XMarkIcon aria-hidden="true" />
              {t.lerret.handlinger.fjernValg}
            </Button>
          </div>
        )}
      </div>

      {tre.length === 0 && koderUtenTema.length === 0 && <p>{t.kart.ingenTemaerEnna}</p>}

      <ul className="hierarki__rot">{tre.map((node) => renderNode(node, 0))}</ul>

      {koderUtenTema.length > 0 && (
        <div className="hierarki__uten-tema">
          <Heading level={5} data-size="2xs">{t.kart.koderUtenTema}</Heading>
          <ul className="hierarki__koder">
            {koderUtenTema.map((kode) => (
              <li key={kode.id} className="hierarki__kode">
                <span className="hierarki__kodenavn">
                  <KodeMerke farge={kode.farge} ikon={kode.ikon} />
                  {kode.navn}
                </span>
                <Select aria-label={`${t.kart.flyttKodeTil}: ${kode.navn}`} data-size="sm" value="" onChange={(e) => flyttKode(kode, e.target.value)}>
                  <option value="">{t.kart.utenTema}</option>
                  {temaer.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.navn}
                    </option>
                  ))}
                </Select>
              </li>
            ))}
          </ul>
        </div>
      )}

      {sammenslaingApen && (
        <SlaSammenDialog
          prosjektId={prosjektId}
          kildeTemaer={temaer.filter((t) => valgtForSammenslaing.has(t.id))}
          alleTemaer={temaer}
          alleKoder={koder}
          onLukk={() => setSammenslaingApen(false)}
          onFerdig={() => {
            setSammenslaingApen(false)
            setValgtForSammenslaing(new Set())
            onEndret()
          }}
        />
      )}

      {skillUtTema && (
        <SkillUtDialog
          prosjektId={prosjektId}
          kildeTema={skillUtTema}
          alleTemaer={temaer}
          alleKoder={koder}
          onLukk={() => setSkillUtTemaId(null)}
          onFerdig={() => {
            setSkillUtTemaId(null)
            onEndret()
          }}
        />
      )}
    </div>
  )
}

