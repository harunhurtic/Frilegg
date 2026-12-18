import { useEffect, useId, useRef, useState } from 'react'
import { t } from '../i18n'
import { naviger } from '../core/router'
import { DEMO_NOKKEL } from '../onboarding/demo-prosjekt'
import { formaterDato } from '../core/format'
import { hentKommandoBehandler } from '../core/commands'
import {
  dupliserProsjekt,
  giProsjektNyttNavn,
  opprettProsjekt,
  settProsjektArkivert,
  slettProsjekt,
} from '../core/prosjekt-kommandoer'
import { hentProsjekter, hentProsjekt } from '../data/prosjekt-repo'
import { abonnerPaaEndringerUtenfra } from '../data/db-client'
import { eksporterProsjektZip } from '../arkiv/prosjekt-zip-eksport'
import { lesProsjektManifestFraZip, importerProsjektZip, type ImportModus } from '../arkiv/prosjekt-zip-import'
import { registrerSikkerhetskopiTatt } from '../arkiv/sikkerhetskopi-pamin'
import { lastNedFil } from '../eksport/nedlasting'
import { ImporterProsjektDialog } from './ImporterProsjektDialog'
import type { Prosjekt } from '../domain/types'
import { useInstallerApp } from '../components/useInstallerApp'
import { InstallerDialog } from '../components/InstallerDialog'
import { MobilInfoDialog, skalViseMobilInfo } from '../components/MobilInfoDialog'
import { Button, Dropdown, Heading, Paragraph, Tabs, Tag, Textfield, Tooltip } from '@digdir/designsystemet-react'
import { ArchiveIcon, CheckmarkCircleIcon, DownloadIcon, FilesIcon, FolderIcon, MenuElipsisVerticalIcon, PencilIcon, PlusIcon, TrashIcon, UploadIcon, InformationSquareIcon } from '@navikt/aksel-icons'
import { VelgLagringDialog } from './VelgLagringDialog'
import { finnProsjektmapper, importerProsjektFraMappe, ryddProsjektmappe, velgUndermappenavn } from '../arkiv/mappe-speil'
import { lagreKobling, nettleserStotterMappe, stotterMappelagring, velgMappe, varsleKoblingEndret } from '../lagring/mappe-lager'
import { MappeInfoDialog, MAPPEINFO_SETT_NOKKEL } from './MappeInfoDialog'
import { ApneFraMappeDialog, type ApneFraMappeHandling } from './ApneFraMappeDialog'
import { Dialogvindu } from '../components/Dialogvindu'
import { RedigerNavn } from '../components/RedigerNavn'
import { Merkevare } from '../components/Merkevare'
import { visVarsel } from '../components/varsler'

interface ProsjektoversiktProps {
  /** Prosjektet som er åpent akkurat nå (merkes i listen), om noe. */
  aktivtProsjektId?: string | null
  /** `nyttFoerste` er satt når prosjektet nettopp ble opprettet og det er det aller første prosjektet. */
  onProsjektApnet: (prosjekt: Prosjekt, nyttProsjekt?: boolean) => void
  /** Åpner Info (Om, Transkribering, Lisenser) fra forsiden. */
  onApneInfo?: () => void
}

/** Logoen animeres bare første gang forsiden vises etter at siden er lastet, ikke når man kommer tilbake til den fra et prosjekt. */
let forsideLogoVist = false

export function Prosjektoversikt({ onProsjektApnet, onApneInfo }: ProsjektoversiktProps) {
  const animerLogo = useRef(!forsideLogoVist).current
  useEffect(() => {
    forsideLogoVist = true
  }, [])
  const installer = useInstallerApp()
  const [installerVeiledning, setInstallerVeiledning] = useState(false)
  // Første gang på en mobiltelefon: Frilegg er laget for PC.
  const [mobilInfo, setMobilInfo] = useState(skalViseMobilInfo)
  const [prosjekter, setProsjekter] = useState<Prosjekt[] | null>(null)
  const [liste, setListe] = useState<'aktive' | 'arkiverte'>('aktive')
  const [nyttNavn, setNyttNavn] = useState('')
  const [redigerer, setRedigerer] = useState<{ id: string } | null>(null)
  const [slettBekreft, setSlettBekreft] = useState<string | null>(null)
  const [eksporterendeId, setEksporterendeId] = useState<string | null>(null)
  const [eksportStatus, setEksportStatus] = useState<string | null>(null)
  const [importStatus, setImportStatus] = useState<string | null>(null)
  const [importValg, setImportValg] = useState<{ fil: File; prosjektId: string; prosjektNavn: string; finnesLokalt: boolean } | null>(null)
  // Steget mellom navnet og selve opprettelsen: velg en mappe på maskinen (bare i nettlesere som kan det).
  const [velgerLagring, setVelgerLagring] = useState<string | null>(null)
  // Første gang i en nettleser uten mappelagring: en forklaring på hvordan prosjektet lagres, før det opprettes.
  const [viserMappeinfo, setViserMappeinfo] = useState<string | null>(null)
  // Prosjektet i en valgt mappe finnes allerede her: brukeren velger mellom kopi og å erstatte det.
  const [apneFraMappeValg, setApneFraMappeValg] = useState<{ mappe: FileSystemDirectoryHandle; eksisterende: Prosjekt } | null>(null)
  const [arkivFeil, setArkivFeil] = useState<string | null>(null)
  const filInputRef = useRef<HTMLInputElement>(null)

  async function lastProsjekter() {
    // Et midlertidig eksempelprosjekt fra onboardingen vises aldri i listen.
    const demoId = localStorage.getItem(DEMO_NOKKEL)
    setProsjekter((await hentProsjekter()).filter((p) => p.id !== demoId))
  }

  useEffect(() => {
    lastProsjekter()
    // Prosjekter som er opprettet eller endret i en annen fane.
    return abonnerPaaEndringerUtenfra(() => void lastProsjekter())
  }, [])

  function handterOpprett(ev: React.FormEvent) {
    ev.preventDefault()
    const navn = nyttNavn.trim()
    if (!navn) return
    if (stotterMappelagring()) setVelgerLagring(navn)
    else if (!nettleserStotterMappe() && !localStorage.getItem(MAPPEINFO_SETT_NOKKEL)) setViserMappeinfo(navn)
    else void opprettMedLagring(navn, null)
  }

  /** Oppretter prosjektet, kobler det til mappen brukeren valgte (om noen), og åpner det. */
  async function opprettMedLagring(navn: string, rot: FileSystemDirectoryHandle | null, overskriv = false) {
    setVelgerLagring(null)
    // Gjennomgangen tilbys bare når det er det aller første prosjektet.
    const forsteProsjekt = (prosjekter?.length ?? 1) === 0
    const { kommando, prosjekt } = opprettProsjekt(navn)
    await hentKommandoBehandler().utfor(kommando)
    if (rot) {
      try {
        if (overskriv) {
          // Brukeren har bekreftet at et annet prosjekt i mappen overskrives.
          await ryddProsjektmappe(rot)
          await lagreKobling(prosjekt.id, { rot, undermappe: '' })
        } else await lagreKobling(prosjekt.id, { rot, undermappe: await velgUndermappenavn(rot, prosjekt.navn, prosjekt.id) })
      } catch (feil) {
        setArkivFeil(t.mappelagring.feilVedValg(feil instanceof Error ? feil.message : String(feil)))
      }
    }
    setNyttNavn('')
    await lastProsjekter()
    // Et nytt prosjekt starter alltid på «Data og koding», uansett hvilken fane som sist var åpen.
    naviger('data-og-koding')
    onProsjektApnet(prosjekt, forsteProsjekt)
  }

  /** Utfører valget for et prosjekt i en mappe som allerede finnes i nettleseren: importer som kopi, eller erstatt. */
  async function utforApneFraMappe(handling: ApneFraMappeHandling, mappe: FileSystemDirectoryHandle) {
    setArkivFeil(null)
    try {
      setImportStatus('Starter …')
      const resultat = await importerProsjektFraMappe(mappe, handling === 'kopi' ? 'kopi' : 'erstatt', (status) => setImportStatus(status))
      if (handling === 'erstatt') {
        await lagreKobling(resultat.prosjektId, { rot: mappe, undermappe: '' })
        varsleKoblingEndret(resultat.prosjektId)
      }
      registrerSikkerhetskopiTatt(resultat.prosjektId)
      await lastProsjekter()
      const hentet = await hentProsjekt(resultat.prosjektId)
      if (hentet) {
        visVarsel({
          tittel: t.prosjektoversikt.importFerdigTittel,
          tekst: handling === 'kopi' ? t.mappelagring.kopiTekst(hentet.navn) : t.mappelagring.erstattetTekst(hentet.navn),
          handling: { tekst: t.transkribering.varselApne, utfor: () => onProsjektApnet(hentet) },
        })
      }
    } catch (feil) {
      setArkivFeil(t.prosjektoversikt.importFeil(feil instanceof Error ? feil.message : String(feil)))
    } finally {
      setImportStatus(null)
    }
  }

  async function handterApneFraMappe() {
    setArkivFeil(null)
    try {
      const valgt = await velgMappe()
      if (!valgt) return
      const funnet = await finnProsjektmapper(valgt)
      if (funnet.length === 0) return setArkivFeil(t.mappelagring.fantIngenProsjekt)
      if (funnet.length > 1) return setArkivFeil(t.mappelagring.fantFlere(funnet.length))
      const { mappe, manifest } = funnet[0]
      const eksisterende = await hentProsjekt(manifest.prosjektId)
      if (eksisterende && !eksisterende.slettet) {
        setApneFraMappeValg({ mappe, eksisterende })
        return
      }
      // Prosjektet finnes ikke her (for eksempel etter at nettleserdata er slettet): hentes tilbake fra mappen.
      setImportStatus('Starter …')
      const resultat = await importerProsjektFraMappe(mappe, 'erstatt', (status) => setImportStatus(status))
      await lagreKobling(resultat.prosjektId, { rot: mappe, undermappe: '' })
      registrerSikkerhetskopiTatt(resultat.prosjektId)
      await lastProsjekter()
      const hentet = await hentProsjekt(resultat.prosjektId)
      setListe(hentet?.arkivert ? 'arkiverte' : 'aktive')
      if (hentet) {
        visVarsel({
          tittel: t.prosjektoversikt.importFerdigTittel,
          tekst: t.mappelagring.hentetTekst(hentet.navn),
          handling: { tekst: t.transkribering.varselApne, utfor: () => onProsjektApnet(hentet) },
        })
      }
    } catch (feil) {
      setArkivFeil(t.prosjektoversikt.importFeil(feil instanceof Error ? feil.message : String(feil)))
    } finally {
      setImportStatus(null)
    }
  }

  async function handterGiNyttNavn(prosjekt: Prosjekt, nytt: string) {
    setRedigerer(null)
    if (!nytt || nytt === prosjekt.navn) return
    await hentKommandoBehandler().utfor(giProsjektNyttNavn(prosjekt.id, prosjekt.navn, nytt))
    await lastProsjekter()
  }

  async function handterArkiver(prosjekt: Prosjekt) {
    await hentKommandoBehandler().utfor(settProsjektArkivert(prosjekt.id, prosjekt.navn, !prosjekt.arkivert))
    await lastProsjekter()
  }

  async function handterDupliser(prosjekt: Prosjekt) {
    const { kommando } = dupliserProsjekt(prosjekt)
    await hentKommandoBehandler().utfor(kommando)
    await lastProsjekter()
  }

  async function handterSlett(prosjekt: Prosjekt) {
    await hentKommandoBehandler().utfor(slettProsjekt(prosjekt.id, prosjekt.navn))
    setSlettBekreft(null)
    await lastProsjekter()
  }

  async function handterEksporter(prosjekt: Prosjekt, medMediefiler: boolean) {
    setArkivFeil(null)
    setEksporterendeId(prosjekt.id)
    setEksportStatus('Starter …')
    try {
      const blob = await eksporterProsjektZip(prosjekt.id, {
        medMediefiler,
        onFremdrift: (status) => setEksportStatus(status),
      })
      lastNedFil(blob, `${prosjekt.navn}.zip`)
      registrerSikkerhetskopiTatt(prosjekt.id)
    } catch (feil) {
      setArkivFeil(t.prosjektoversikt.eksportFeil(feil instanceof Error ? feil.message : String(feil)))
    } finally {
      setEksporterendeId(null)
      setEksportStatus(null)
    }
  }

  async function handterFilValgt(ev: React.ChangeEvent<HTMLInputElement>) {
    const fil = ev.target.files?.[0]
    ev.target.value = ''
    if (!fil) return
    setArkivFeil(null)
    try {
      const manifest = await lesProsjektManifestFraZip(fil)
      const eksisterende = await hentProsjekt(manifest.prosjektId)
      setImportValg({ fil, prosjektId: manifest.prosjektId, prosjektNavn: manifest.prosjektNavn, finnesLokalt: Boolean(eksisterende) })
    } catch (feil) {
      setArkivFeil(t.prosjektoversikt.importFeil(feil instanceof Error ? feil.message : String(feil)))
    }
  }

  async function handterImportModusValgt(modus: ImportModus) {
    if (!importValg) return
    const { fil } = importValg
    setImportValg(null)
    setImportStatus('Starter …')
    try {
      const resultat = await importerProsjektZip(fil, modus, (status) => setImportStatus(status))
      registrerSikkerhetskopiTatt(resultat.prosjektId)
      await lastProsjekter()
      const importert = await hentProsjekt(resultat.prosjektId)
      // Prosjektet åpnes ikke av seg selv: det dukker opp i listen, med et varsel der man kan åpne det.
      setListe(importert?.arkivert ? 'arkiverte' : 'aktive')
      if (importert) {
        visVarsel({
          tittel: t.prosjektoversikt.importFerdigTittel,
          tekst: t.prosjektoversikt.importFerdig(importert.navn),
          handling: { tekst: t.transkribering.varselApne, utfor: () => onProsjektApnet(importert) },
        })
      }
      if (resultat.hashAvvik.length > 0) setArkivFeil(t.prosjektoversikt.importHashAvvik(resultat.hashAvvik.length))
    } catch (feil) {
      setArkivFeil(t.prosjektoversikt.importFeil(feil instanceof Error ? feil.message : String(feil)))
    } finally {
      setImportStatus(null)
    }
  }

  const aktive = (prosjekter ?? []).filter((p) => !p.arkivert)
  const arkiverte = (prosjekter ?? []).filter((p) => p.arkivert)
  const synlige = liste === 'aktive' ? aktive : arkiverte
  const slettKandidat = prosjekter?.find((p) => p.id === slettBekreft) ?? null

  return (
    <div className="prosjektoversikt" aria-labelledby="prosjektoversikt-tittel" role="region">
      <div className="prosjektoversikt__header">
        <div className="prosjektoversikt__titler">
          <Merkevare animer={animerLogo} />
          <Heading level={1} data-size="md" id="prosjektoversikt-tittel" className="skjult-visuelt">
            {t.prosjektoversikt.tittel}
          </Heading>
        </div>
        <div className="prosjektoversikt__verktoy">
          {!installer.erInstallert && installer.stotterInstallering && (
            <Button type="button" variant="tertiary" data-size="sm" onClick={() => (installer.kanInstallere ? void installer.installer() : setInstallerVeiledning(true))}>
              <DownloadIcon aria-hidden="true" />
              {t.installer.knapp}
            </Button>
          )}
          {onApneInfo && (
            <Tooltip content={t.app.innstillinger}>
              <Button type="button" icon variant="tertiary" className="prosjektoversikt__info" aria-label={t.app.innstillinger} onClick={onApneInfo}>
                <InformationSquareIcon aria-hidden="true" />
              </Button>
            </Tooltip>
          )}
        </div>
      </div>

      <section className="prosjektoversikt__start" aria-label={t.prosjektoversikt.kom_i_gang}>
        <form className="prosjektoversikt__nytt" onSubmit={handterOpprett}>
          <Textfield
            aria-label={t.prosjektoversikt.nyttProsjektPlassholder}
            placeholder={t.prosjektoversikt.nyttProsjektPlassholder}
            value={nyttNavn}
            onChange={(ev) => setNyttNavn(ev.target.value)}
          />
          <Button type="submit" variant="primary" disabled={!nyttNavn.trim()}>
            <PlusIcon aria-hidden="true" />
            {t.prosjektoversikt.opprett}
          </Button>
        </form>
        <p className="prosjektoversikt__eller" aria-hidden="true">
          <span>{t.prosjektoversikt.eller}</span>
        </p>
        <div className="prosjektoversikt__import">
          {stotterMappelagring() && (
            <Button type="button" variant="secondary" onClick={() => void handterApneFraMappe()} disabled={importStatus !== null} title={t.mappelagring.apneFraMappeHjelp}>
              <FolderIcon aria-hidden="true" />
              {t.mappelagring.apneFraMappe}
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={() => filInputRef.current?.click()} disabled={importStatus !== null}>
            <UploadIcon aria-hidden="true" />
            {t.prosjektoversikt.importerProsjekt}
          </Button>
        </div>
        <input ref={filInputRef} type="file" accept=".zip" aria-label={t.prosjektoversikt.velgZipFil} className="skjult-visuelt" onChange={handterFilValgt} />
      </section>

      {importStatus && <p role="status">{t.prosjektoversikt.importerer(importStatus)}</p>}
      {arkivFeil && (
        <p role="alert" className="personvernsjekk__feilmelding">
          {arkivFeil}
        </p>
      )}

      <Tabs value={liste} onChange={(v) => setListe(v as 'aktive' | 'arkiverte')} className="prosjektoversikt__faner">
        <Tabs.List>
          <Tabs.Tab value="aktive">{t.prosjektoversikt.aktive(aktive.length)}</Tabs.Tab>
          <Tabs.Tab value="arkiverte">{t.prosjektoversikt.arkiverte(arkiverte.length)}</Tabs.Tab>
        </Tabs.List>
        {(['aktive', 'arkiverte'] as const).map((valgt) => (
          <Tabs.Panel key={valgt} value={valgt}>
            {valgt === liste && (
              <>
                {prosjekter && synlige.length === 0 && <p>{valgt === 'aktive' ? t.prosjektoversikt.ingenProsjekter : t.prosjektoversikt.ingenArkiverte}</p>}
                <ul className="prosjektoversikt__liste">
                  {synlige.map((prosjekt) => (
                    <ProsjektKort
                      key={prosjekt.id}
                      prosjekt={prosjekt}
                      redigerer={redigerer?.id === prosjekt.id}
                      opptatt={eksporterendeId !== null}
                      eksportStatus={eksporterendeId === prosjekt.id ? eksportStatus : null}
                      onLagreNavn={(navn) => handterGiNyttNavn(prosjekt, navn)}
                      onAvbrytRediger={() => setRedigerer(null)}
                      onApne={() => onProsjektApnet(prosjekt)}
                      onStartRediger={() => setRedigerer({ id: prosjekt.id })}
                      onDupliser={() => handterDupliser(prosjekt)}
                      onEksporter={(medMedia) => handterEksporter(prosjekt, medMedia)}
                      onArkiver={() => handterArkiver(prosjekt)}
                      onSlett={() => setSlettBekreft(prosjekt.id)}
                    />
                  ))}
                </ul>
              </>
            )}
          </Tabs.Panel>
        ))}
      </Tabs>


      {apneFraMappeValg && (
        <ApneFraMappeDialog
          navn={apneFraMappeValg.eksisterende.navn}
          onVelg={(handling) => {
            const v = apneFraMappeValg
            setApneFraMappeValg(null)
            void utforApneFraMappe(handling, v.mappe)
          }}
          onAvbryt={() => setApneFraMappeValg(null)}
        />
      )}

      {viserMappeinfo && (
        <MappeInfoDialog
          onFortsett={() => {
            localStorage.setItem(MAPPEINFO_SETT_NOKKEL, '1')
            const navn = viserMappeinfo
            setViserMappeinfo(null)
            void opprettMedLagring(navn, null)
          }}
          onAvbryt={() => setViserMappeinfo(null)}
        />
      )}

      {velgerLagring && <VelgLagringDialog prosjektNavn={velgerLagring} onVelg={(rot, overskriv) => void opprettMedLagring(velgerLagring, rot, overskriv)} onAvbryt={() => setVelgerLagring(null)} />}

      {importValg && (
        <ImporterProsjektDialog
          prosjektNavn={importValg.prosjektNavn}
          finnesLokalt={importValg.finnesLokalt}
          onVelg={handterImportModusValgt}
          onAvbryt={() => setImportValg(null)}
        />
      )}

      {slettKandidat && (
        <Dialogvindu
          tittel={t.prosjektoversikt.slettTittel(slettKandidat.navn)}
          onLukk={() => setSlettBekreft(null)}
          handlinger={
            <>
              <Button type="button" variant="primary" data-color="danger" onClick={() => handterSlett(slettKandidat)}>
                <TrashIcon aria-hidden="true" />
                {t.prosjektoversikt.slett}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setSlettBekreft(null)}>
                {t.app.avbryt}
              </Button>
            </>
          }
        >
          <Paragraph>{t.prosjektoversikt.bekreftSlett(slettKandidat.navn)}</Paragraph>
        </Dialogvindu>
      )}

      {mobilInfo && <MobilInfoDialog onLukk={() => setMobilInfo(false)} />}
      {installerVeiledning && <InstallerDialog nettleser={installer.nettleser} plattform={installer.plattform} onLukk={() => setInstallerVeiledning(false)} />}
    </div>
  )
}

interface ProsjektKortProps {
  prosjekt: Prosjekt
  redigerer: boolean
  opptatt: boolean
  eksportStatus: string | null
  onLagreNavn: (navn: string) => void
  onAvbrytRediger: () => void
  onApne: () => void
  onStartRediger: () => void
  onDupliser: () => void
  onEksporter: (medMedia: boolean) => void
  onArkiver: () => void
  onSlett: () => void
}

function ProsjektKort(p: ProsjektKortProps) {
  const menyId = useId()
  const lukk = () => document.getElementById(menyId)?.hidePopover?.()
  const valg = (handling: () => void) => () => {
    lukk()
    handling()
  }
  return (
    <li className="prosjektkort">
      <div className="prosjektkort__hoved">
        {p.redigerer ? (
          <RedigerNavn startverdi={p.prosjekt.navn} etikett={t.prosjektoversikt.giNyttNavn} onLagre={p.onLagreNavn} onAvbryt={p.onAvbrytRediger} />
        ) : (
          <Button type="button" variant="tertiary" className="prosjektkort__navn" onClick={p.onApne}>
            <FolderIcon aria-hidden="true" />
            {p.prosjekt.navn}
          </Button>
        )}
        <span className="prosjektkort__meta">
          {t.prosjektoversikt.sistEndret}: {formaterDato(p.prosjekt.endret)}
        </span>
        <span className="prosjektkort__merker">
          {p.prosjekt.arkivert ? (
            <Tag data-size="sm" data-color="neutral">
              <ArchiveIcon aria-hidden="true" />
              {t.prosjektoversikt.arkivertMerke}
            </Tag>
          ) : (
            <Tag data-size="sm" data-color="success">
              <CheckmarkCircleIcon aria-hidden="true" />
              {t.prosjektoversikt.aktivtMerke}
            </Tag>
          )}
        </span>
        {p.eksportStatus && <p role="status">{t.prosjektoversikt.eksporterer(p.eksportStatus)}</p>}
      </div>
      <div className="prosjektkort__handlinger">
        <Button type="button" variant="primary" onClick={p.onApne}>
          {t.prosjektoversikt.apne}
        </Button>
        <Tooltip content={t.prosjektoversikt.flereValg(p.prosjekt.navn)}>
          <Button type="button" icon variant="secondary" aria-label={t.prosjektoversikt.flereValg(p.prosjekt.navn)} popovertarget={menyId}>
            <MenuElipsisVerticalIcon aria-hidden="true" />
          </Button>
        </Tooltip>
        <Dropdown id={menyId} placement="bottom-end">
          <Dropdown.List>
            <Dropdown.Item>
              <Dropdown.Button onClick={valg(p.onStartRediger)}>
                <PencilIcon aria-hidden="true" />
                {t.prosjektoversikt.giNyttNavn}
              </Dropdown.Button>
            </Dropdown.Item>
            <Dropdown.Item>
              <Dropdown.Button onClick={valg(p.onDupliser)}>
                <FilesIcon aria-hidden="true" />
                {t.prosjektoversikt.dupliser}
              </Dropdown.Button>
            </Dropdown.Item>
            <Dropdown.Item>
              <Dropdown.Button disabled={p.opptatt} onClick={valg(() => p.onEksporter(true))}>
                <DownloadIcon aria-hidden="true" />
                {t.prosjektoversikt.eksporterTittel}
              </Dropdown.Button>
            </Dropdown.Item>
            <Dropdown.Item>
              <Dropdown.Button disabled={p.opptatt} onClick={valg(() => p.onEksporter(false))}>
                <DownloadIcon aria-hidden="true" />
                {t.prosjektoversikt.eksporterLettTittel}
              </Dropdown.Button>
            </Dropdown.Item>
            <Dropdown.Item>
              <Dropdown.Button onClick={valg(p.onArkiver)}>
                <ArchiveIcon aria-hidden="true" />
                {p.prosjekt.arkivert ? t.prosjektoversikt.gjenapne : t.prosjektoversikt.arkiver}
              </Dropdown.Button>
            </Dropdown.Item>
            <Dropdown.Item>
              <Dropdown.Button data-color="danger" onClick={valg(p.onSlett)}>
                <TrashIcon aria-hidden="true" />
                {t.prosjektoversikt.slett}
              </Dropdown.Button>
            </Dropdown.Item>
          </Dropdown.List>
        </Dropdown>
      </div>
    </li>
  )
}
