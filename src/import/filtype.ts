// Hva slags fil det er, slik at importdialogen kan si «Lydfil», «Video», «Transkripsjon» osv.
// i stedet for bare «Medie».
const VIDEO = ['.mp4', '.mov', '.webm', '.mkv']
const LYD = ['.mp3', '.wav', '.m4a']

function endelse(navn: string): string {
  const i = navn.lastIndexOf('.')
  return i === -1 ? '' : navn.slice(i).toLowerCase()
}

export type MedieSlag = 'video' | 'lyd'

export function medieSlag(fil: File): MedieSlag {
  if (fil.type.startsWith('video/')) return 'video'
  if (fil.type.startsWith('audio/')) return 'lyd'
  return VIDEO.includes(endelse(fil.name)) ? 'video' : LYD.includes(endelse(fil.name)) ? 'lyd' : 'video'
}

export type TekstSlag = 'transkripsjon' | 'tekst' | 'word'

export function tekstSlag(fil: File): TekstSlag {
  const e = endelse(fil.name)
  if (e === '.txt') return 'tekst'
  if (e === '.docx') return 'word'
  return 'transkripsjon'
}
