// «Fremhevede sitater»: filtrerbar liste over de fremhevede sitatene i prosjektet (på tema, kode, deltaker og gruppe, likt som «Kodede sitater»).
// Fremhev og fjern fremhevingen med stjernen.
import { useState } from 'react'
import { t } from '../i18n'
import { hentKommandoBehandler } from '../core/commands'
import { byggSettStjernemerkeKommando } from '../core/sitat-kommandoer'
import { gaTilSitat } from './ga-til-sitat'
import { SitatFilter } from './SitatFilter'
import { SitatKortVisning } from './SitatKortVisning'
import { fremhevedeElementer, filtrerSitater, TOMT_SITATFILTER, useSitatData, type SitatFilterVerdi } from './sitat-data'

interface SitatbibliotekProps {
  prosjektId: string
  versjon: number
  onEndret: () => void
  utenTittel?: boolean
}

export function Sitatbibliotek({ prosjektId, versjon, onEndret, utenTittel }: SitatbibliotekProps) {
  const data = useSitatData(prosjektId, versjon)
  const [filter, setFilter] = useState<SitatFilterVerdi>(TOMT_SITATFILTER)
  const synlige = filtrerSitater(fremhevedeElementer(data), filter, data.grupper)

  async function fjernFremheving(sitat: NonNullable<(typeof synlige)[number]['sitat']>) {
    await hentKommandoBehandler().utfor(byggSettStjernemerkeKommando(prosjektId, sitat, !sitat.stjernemerket))
    data.last()
    onEndret()
  }

  return (
    <div className="sitatbibliotek">
      {!utenTittel && <h3>{t.kart.sitatbibliotekTittel}</h3>}
      <SitatFilter data={data} verdi={filter} onEndre={setFilter} />
      {synlige.length === 0 && <p>{t.kart.ingenSitater}</p>}
      <ul className="sitatbibliotek__liste">
        {synlige.map((e) => (
          <SitatKortVisning
            key={e.segmentId}
            referanse={e.referanse}
            tekst={e.tekst}
            koder={e.koder}
            stjernemerket={e.stjernemerket}
            stjerneEtikett={t.editor.fjernFremheving(e.tekst.slice(0, 30))}
            stjerneTittel={t.editor.fremhevet}
            onStjerne={() => void fjernFremheving(e.sitat!)}
            onGaTil={() => gaTilSitat(prosjektId, e.sesjonId, e.segmentId)}
          />
        ))}
      </ul>
    </div>
  )
}
