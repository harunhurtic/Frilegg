// Eksporterer et prosjekt som zip (med video og lyd) og laster det ned, og noterer at sikkerhetskopi er tatt.
import { eksporterProsjektZip } from './prosjekt-zip-eksport'
import { registrerSikkerhetskopiTatt } from './sikkerhetskopi-pamin'
import { nullstillAktivitet } from '../lagring/aktivitet'
import { lastNedFil } from '../eksport/nedlasting'

export async function eksporterOgLastNed(prosjektId: string, navn: string): Promise<void> {
  const blob = await eksporterProsjektZip(prosjektId, { medMediefiler: true })
  lastNedFil(blob, `${navn}.zip`)
  registrerSikkerhetskopiTatt(prosjektId)
  // Alt arbeid til nå er sikret; neste påminnelse trenger nytt arbeid.
  nullstillAktivitet(prosjektId)
}
