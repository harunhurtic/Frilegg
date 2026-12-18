/// <reference lib="webworker" />
// Kjører i en dedikert Web Worker fordi OPFS sine synkrone filhåndtak
// (createSyncAccessHandle) kun er tilgjengelig i workere, ikke på hovedtråden.
// VFS-en er «OPFS SAHPool», som ikke krever cross-origin isolation (COOP/COEP),
// og dermed fungerer uendret på GitHub Pages.

import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import type { Database, OpfsSAHPoolDatabase } from '@sqlite.org/sqlite-wasm'
import { SKJEMA_DDL, SKJEMAVERSJON } from './schema'
import { kjorMigrasjoner } from './migrasjoner'

type DbHandle = Database | OpfsSAHPoolDatabase

interface Rpc {
  id: number
  slag: 'init' | 'exec' | 'select' | 'batch'
  sql?: string
  parametre?: unknown[]
  setninger?: { sql: string; parametre?: unknown[] }[]
}

let db: DbHandle | null = null

async function init(): Promise<void> {
  const sqlite3 = await sqlite3InitModule()
  const poolUtil = await sqlite3.installOpfsSAHPoolVfs({ name: 'frilegg-opfs' })
  db = new poolUtil.OpfsSAHPoolDb('/frilegg.sqlite3')
  db.exec(SKJEMA_DDL)
  kjorMigrasjoner(db)
  const rad = db.selectObjects('SELECT versjon FROM skjemaversjon LIMIT 1')
  if (!rad) {
    db.exec({ sql: 'INSERT INTO skjemaversjon (versjon) VALUES (?)', bind: [SKJEMAVERSJON] })
  }
}

function select(sql: string, parametre: unknown[] = []): unknown[] {
  if (!db) throw new Error('Databasen er ikke initialisert')
  return db.selectObjects(sql, parametre as never[])
}

function exec(sql: string, parametre: unknown[] = []): void {
  if (!db) throw new Error('Databasen er ikke initialisert')
  db.exec({ sql, bind: parametre as never[] })
}

self.onmessage = async (ev: MessageEvent<Rpc>) => {
  const { id, slag } = ev.data
  try {
    switch (slag) {
      case 'init':
        await init()
        self.postMessage({ id, ok: true })
        break
      case 'select':
        self.postMessage({ id, ok: true, resultat: select(ev.data.sql!, ev.data.parametre) })
        break
      case 'exec':
        exec(ev.data.sql!, ev.data.parametre)
        self.postMessage({ id, ok: true })
        break
      case 'batch': {
        if (!db) throw new Error('Databasen er ikke initialisert')
        db.exec('BEGIN')
        try {
          for (const s of ev.data.setninger ?? []) exec(s.sql, s.parametre)
          db.exec('COMMIT')
        } catch (feil) {
          db.exec('ROLLBACK')
          throw feil
        }
        self.postMessage({ id, ok: true })
        break
      }
    }
  } catch (feil) {
    self.postMessage({ id, ok: false, feil: feil instanceof Error ? feil.message : String(feil) })
  }
}
