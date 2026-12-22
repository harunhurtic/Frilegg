// Kodebok: opprette, redigere og (mykt) slette koder, med antall
// forekomster per deltaker. Import/eksport av kodeboken (csv/xlsx/REFI-QDA)
// er utsatt.
import { UtseendeValg } from '../components/ikonvalg'
import { KodeMerke } from '../components/KodeMerke'
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { hentKommandoBehandler } from '../core/commands'
import { byggOppdaterKodeKommando, byggOpprettKodeKommando, byggSlettKodeKommando, type KodeInput } from '../core/kode-kommandoer'
import { hentKoder, hentKodeForekomster, type KodeForekomst } from '../data/kode-repo'
import { nesteFarge } from './fargepalett'
import type { Kode } from '../domain/types'
import { Button, Field, Label, Textarea, Textfield } from '@digdir/designsystemet-react'
import { Dialogvindu } from '../components/Dialogvindu'
import { BekreftDialog } from '../components/BekreftDialog'
import { CheckmarkIcon, ChevronDownIcon, ChevronUpIcon, PlusIcon, XMarkIcon } from '@navikt/aksel-icons'

const TOM_INPUT: KodeInput = {
  navn: '',
  definisjon: '',
  inklusjonskriterier: '',
  eksklusjonskriterier: '',
  farge: '#2563eb',
  ikon: null,
  eksempel: '',
}

interface KodebokProps {
  prosjektId: string
}

export function Kodebok({ prosjektId }: KodebokProps) {
  const [koder, setKoder] = useState<Kode[] | null>(null)
  const [forekomster, setForekomster] = useState<Map<string, KodeForekomst>>(new Map())
  const [redigererId, setRedigererId] = useState<'ny' | string | null>(null)
  const [input, setInput] = useState<KodeInput>(TOM_INPUT)
  const [slettBekreftId, setSlettBekreftId] = useState<string | null>(null)
  const [lukkede, setLukkede] = useState<Set<string>>(new Set())

  function veksleKode(id: string) {
    setLukkede((n) => {
      const ny = new Set(n)
      if (!ny.delete(id)) ny.add(id)
      return ny
    })
  }
  const alleLukket = !!koder?.length && koder.every((k) => lukkede.has(k.id))

  function lastInn() {
    hentKoder(prosjektId).then(setKoder)
    hentKodeForekomster(prosjektId).then(setForekomster)
  }

  useEffect(lastInn, [prosjektId])

  function startNy() {
    setInput({ ...TOM_INPUT, farge: nesteFarge(koder?.length ?? 0) })
    setRedigererId('ny')
  }

  function startRediger(kode: Kode) {
    setInput({
      navn: kode.navn,
      definisjon: kode.definisjon,
      inklusjonskriterier: kode.inklusjonskriterier,
      eksklusjonskriterier: kode.eksklusjonskriterier,
      farge: kode.farge,
      ikon: kode.ikon,
      eksempel: kode.eksempel,
    })
    setRedigererId(kode.id)
  }

  async function lagre() {
    if (!input.navn.trim()) return
    if (redigererId === 'ny') {
      const { kommando } = byggOpprettKodeKommando(prosjektId, input)
      await hentKommandoBehandler().utfor(kommando)
    } else if (redigererId) {
      const kode = koder?.find((k) => k.id === redigererId)
      if (kode) await hentKommandoBehandler().utfor(byggOppdaterKodeKommando(prosjektId, kode, input))
    }
    setRedigererId(null)
    lastInn()
  }

  async function slett(kode: Kode) {
    await hentKommandoBehandler().utfor(byggSlettKodeKommando(prosjektId, kode))
    setSlettBekreftId(null)
    lastInn()
  }

  return (
    <div className="kodebok">
      <div className="kodebok__header">
        <h3>{t.koding.kodebokTittel}</h3>
        <div className="kodebok__verktoy">
          {!!koder?.length && (
            <Button type="button" variant="secondary" onClick={() => setLukkede(alleLukket ? new Set() : new Set(koder.map((k) => k.id)))}>
              {alleLukket ? <ChevronDownIcon aria-hidden="true" /> : <ChevronUpIcon aria-hidden="true" />}
              {alleLukket ? t.koding.visAlle : t.koding.skjulAlle}
            </Button>
          )}
          <Button type="button" variant="primary" onClick={startNy}>
            <PlusIcon aria-hidden="true" />
            {t.koding.nyKode}
          </Button>
        </div>
      </div>

      {koder?.length === 0 && redigererId === null && <p>{t.koding.ingenKoder}</p>}

      <ul className="kodebok__liste">
        {koder?.map((kode) => (
          <li key={kode.id} className={`kodekort${lukkede.has(kode.id) ? ' kodekort--lukket' : ''}`}>
            {(
              <>
                <div className="kodekort__header">
                  <button
                    type="button"
                    className="kodekort__veksle"
                    aria-expanded={!lukkede.has(kode.id)}
                    aria-label={lukkede.has(kode.id) ? t.koding.visKode(kode.navn) : t.koding.skjulKode(kode.navn)}
                    onClick={() => veksleKode(kode.id)}
                  >
                    {lukkede.has(kode.id) ? <ChevronDownIcon aria-hidden="true" /> : <ChevronUpIcon aria-hidden="true" />}
                  </button>
                  <KodeMerke farge={kode.farge} ikon={kode.ikon} />
                  <strong>{kode.navn}</strong>
                  <span className="kodekort__forekomster">
                    {t.koding.forekomster(forekomster.get(kode.id)?.totalt ?? 0)}
                  </span>
                </div>
                {!lukkede.has(kode.id) && kode.definisjon && <p className="kodekort__definisjon">{kode.definisjon}</p>}
                {!lukkede.has(kode.id) && Object.keys(forekomster.get(kode.id)?.perDeltaker ?? {}).length > 0 && (
                  <p className="kodekort__per-deltaker">
                    {Object.entries(forekomster.get(kode.id)!.perDeltaker)
                      .map(([deltaker, antall]) => `${deltaker}: ${antall}`)
                      .join(' · ')}
                  </p>
                )}
                <div className="kodekort__handlinger">
                  <Button type="button" variant="secondary" data-size="sm" onClick={() => startRediger(kode)}>
                    {t.koding.rediger}
                  </Button>
                  <Button type="button" variant="secondary" data-size="sm" data-color="danger" onClick={() => setSlettBekreftId(kode.id)}>
                    {t.koding.slettKode}
                  </Button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>

      {slettBekreftId && koder?.find((k) => k.id === slettBekreftId) && (
        <BekreftDialog
          tittel={t.koding.slettKodeTittel(koder.find((k) => k.id === slettBekreftId)!.navn)}
          tekst={t.koding.slettKodeTekst}
          bekreftTekst={t.koding.slettKodeBekreft}
          onBekreft={() => void slett(koder.find((k) => k.id === slettBekreftId)!)}
          onAvbryt={() => setSlettBekreftId(null)}
        />
      )}

      {redigererId !== null && (
        <Dialogvindu
          tittel={redigererId === 'ny' ? t.koding.nyKode : t.koding.redigerKode}
          onLukk={() => setRedigererId(null)}
          handlinger={
            <>
              <Button type="button" variant="primary" onClick={() => void lagre()} disabled={!input.navn.trim()}>
                {redigererId === 'ny' ? <PlusIcon aria-hidden="true" /> : <CheckmarkIcon aria-hidden="true" />}
                {redigererId === 'ny' ? t.koding.opprettKodeKnapp : t.koding.lagre}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setRedigererId(null)}>
                {t.app.avbryt}
              </Button>
            </>
          }
        >
          <KodeSkjema input={input} setInput={setInput} onLagre={() => void lagre()} onAvbryt={() => setRedigererId(null)} utenKnapper />
        </Dialogvindu>
      )}
    </div>
  )
}

interface KodeSkjemaProps {
  input: KodeInput
  setInput: (input: KodeInput) => void
  onLagre: () => void
  onAvbryt: () => void
  /** Knappene ligger da i dialogen rundt skjemaet. */
  utenKnapper?: boolean
}

export function KodeSkjema({ input, setInput, onLagre, onAvbryt, utenKnapper }: KodeSkjemaProps) {
  return (
    <div className="kodeskjema">
      <Textfield label={t.koding.navnPaaKode} value={input.navn} onChange={(e) => setInput({ ...input, navn: e.target.value })} autoFocus />
      <Field>
        <Label>{t.koding.definisjon}</Label>
        <Field.Description>{t.koding.definisjonHjelp}</Field.Description>
        <Textarea rows={2} value={input.definisjon} onChange={(e) => setInput({ ...input, definisjon: e.target.value })} />
      </Field>
      <UtseendeValg gruppe="kode" farge={input.farge} ikon={input.ikon} onFarge={(farge) => setInput({ ...input, farge })} onFargeLive={(farge) => setInput({ ...input, farge })} onIkon={(ikon) => setInput({ ...input, ikon })} />
      <details className="kodeskjema__mer">
        <summary>{t.koding.flereFelt}</summary>
        <div className="kodeskjema__mer-innhold">
          <Field>
            <Label>{t.koding.inklusjonskriterier}</Label>
            <Textarea rows={2} value={input.inklusjonskriterier} onChange={(e) => setInput({ ...input, inklusjonskriterier: e.target.value })} />
          </Field>
          <Field>
            <Label>{t.koding.eksklusjonskriterier}</Label>
            <Textarea rows={2} value={input.eksklusjonskriterier} onChange={(e) => setInput({ ...input, eksklusjonskriterier: e.target.value })} />
          </Field>
          <Field>
            <Label>{t.koding.eksempel}</Label>
            <Textarea rows={2} value={input.eksempel} onChange={(e) => setInput({ ...input, eksempel: e.target.value })} />
          </Field>
        </div>
      </details>
      {!utenKnapper && (
        <div className="kodeskjema__handlinger">
          <Button type="button" variant="primary" onClick={onLagre} disabled={!input.navn.trim()}>
            <CheckmarkIcon aria-hidden="true" />
            {t.koding.lagre}
          </Button>
          <Button type="button" variant="secondary" onClick={onAvbryt}>
            <XMarkIcon aria-hidden="true" />
            {t.app.avbryt}
          </Button>
        </div>
      )}
    </div>
  )
}
