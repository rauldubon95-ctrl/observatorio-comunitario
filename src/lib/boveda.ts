import { deleteDB, openDB, type IDBPDatabase } from 'idb'

// Todo lo que la aplicación guarda en el teléfono de quien recolecta pasa por aquí, cifrado
// con una clave que solo esa persona conoce. La clave nunca sale del teléfono ni se guarda.
const NOMBRE = 'observatorio'
const VUELTAS = 600_000
export const INTENTOS_MAXIMOS = 10
export const LARGO_MINIMO = 8

type Cifrado = { iv: Uint8Array<ArrayBuffer>; datos: ArrayBuffer }

const abrirBase = () => openDB(NOMBRE, 1, { upgrade: (db) => void db.createObjectStore('kv') })

async function derivar(clave: string, sal: Uint8Array<ArrayBuffer>, vueltas: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: vueltas }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export class Boveda {
  private constructor(private db: IDBPDatabase, private llave: CryptoKey) {}

  static async existe(): Promise<boolean> {
    const db = await abrirBase()
    const sal = await db.get('kv', 'sal')
    db.close()
    return sal !== undefined
  }

  static async crear(clave: string, vueltas = VUELTAS): Promise<Boveda> {
    if (clave.length < LARGO_MINIMO) throw new Error(`Use al menos ${LARGO_MINIMO} letras o números.`)
    await borrarTodo()
    const sal = crypto.getRandomValues(new Uint8Array(16))
    const db = await abrirBase()
    const b = new Boveda(db, await derivar(clave, sal, vueltas))
    await db.put('kv', { sal, vueltas }, 'sal')
    await db.put('kv', 0, 'intentos')
    await b.escribir('prueba', true)
    return b
  }

  /** Devuelve la bóveda abierta, o cuántos intentos quedan. Al agotarlos se borra todo. */
  static async abrir(clave: string): Promise<Boveda | number> {
    const db = await abrirBase()
    const { sal, vueltas } = await db.get('kv', 'sal')
    const intentos = ((await db.get('kv', 'intentos')) ?? 0) + 1
    await db.put('kv', intentos, 'intentos')
    const b = new Boveda(db, await derivar(clave, sal, vueltas))
    if ((await b.leer('prueba').catch(() => false)) === true) {
      await db.put('kv', 0, 'intentos')
      return b
    }
    db.close()
    if (intentos >= INTENTOS_MAXIMOS) await borrarTodo()
    return INTENTOS_MAXIMOS - intentos
  }

  async leer<T>(nombre: string): Promise<T | undefined> {
    const c: Cifrado | undefined = await this.db.get('kv', `c:${nombre}`)
    if (!c) return undefined
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: c.iv, additionalData: new TextEncoder().encode(nombre) }, this.llave, c.datos)
    return JSON.parse(new TextDecoder().decode(claro))
  }

  async escribir(nombre: string, valor: unknown): Promise<void> {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const datos = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(nombre) }, this.llave, new TextEncoder().encode(JSON.stringify(valor)))
    await this.db.put('kv', { iv, datos } satisfies Cifrado, `c:${nombre}`)
  }

  async quitar(nombre: string): Promise<void> {
    await this.db.delete('kv', `c:${nombre}`)
  }

  cerrar(): void {
    this.db.close()
  }
}

export async function borrarTodo(): Promise<void> {
  await deleteDB(NOMBRE)
}
