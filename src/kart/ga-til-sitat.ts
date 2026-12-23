// «Gå til sitat»: åpner datasettet sitatet er kodet i, ved utsagnet sitatet begynner i.
import { naviger } from '../core/router'
import { onskSesjon } from '../transkribering/apne-sesjon'

export function gaTilSitat(prosjektId: string, sesjonId: string, segmentId: string): void {
  onskSesjon(prosjektId, sesjonId, segmentId)
  naviger('data-og-koding')
}
