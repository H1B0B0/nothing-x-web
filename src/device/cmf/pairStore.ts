import type { Bytes } from "./frames.ts"

// Keep the non-exportable wrapping key and sealed owner credentials local to this origin.
const database = "nxw.cmf"
const store = "pairings"
const wrappingKey = "wrapping-key"

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 1)
    let blocked = false
    request.onupgradeneeded = () => request.result.createObjectStore(store)
    request.onblocked = () => {
      blocked = true
      reject(Error("Stockage CMF bloqué."))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      if (blocked) request.result.close()
      else resolve(request.result)
    }
  })
}

async function run<T>(
  mode: IDBTransactionMode,
  operation: (entries: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode)
      const request = operation(tx.objectStore(store))
      // An individual write can succeed before a quota or disk error aborts the transaction.
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error ?? Error("Stockage CMF indisponible."))
    })
  } finally {
    db.close()
  }
}

async function localKey(create: boolean): Promise<CryptoKey> {
  const read = () => run("readonly", (entries) => entries.get(wrappingKey))
  let key: unknown = await read()
  if (key === undefined && create) {
    const fresh = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
      "encrypt",
      "decrypt",
    ])
    try {
      await run("readwrite", (entries) => entries.add(fresh, wrappingKey))
    } catch (error) {
      // Another tab may have created the key first. Never overwrite it.
      if (!(error instanceof DOMException && error.name === "ConstraintError")) throw error
    }
    key = await read()
  }
  if (
    !(key instanceof CryptoKey) ||
    key.extractable ||
    key.algorithm.name !== "AES-GCM" ||
    !key.usages.includes("encrypt") ||
    !key.usages.includes("decrypt")
  )
    throw Error("Clé locale CMF indisponible.")
  return key
}

function watch(id: string) {
  if (typeof id !== "string" || !id.trim()) throw Error("Identifiant Bluetooth manquant.")
  return "watch:" + id
}

function params(entry: string, iv: Bytes): AesGcmParams {
  return { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(entry) }
}

export async function preparePairStore(): Promise<void> {
  await localKey(true)
}

export async function savePairing(id: string, key: Bytes): Promise<void> {
  const entry = watch(id)
  if (!(key instanceof Uint8Array) || key.length !== 16) throw Error("Clé CMF invalide.")
  const iv = crypto.getRandomValues(new Uint8Array(12))
  // The pairing session may clear its buffer while IndexedDB opens.
  const owner = new Uint8Array(key)
  let ciphertext: ArrayBuffer
  try {
    ciphertext = await crypto.subtle.encrypt(params(entry, iv), await localKey(true), owner)
  } finally {
    owner.fill(0)
  }
  await run("readwrite", (entries) => entries.add({ iv, ciphertext }, entry))
}

export async function loadPairing(id: string): Promise<Bytes> {
  const entry = watch(id)
  const data = await run("readonly", (entries) => entries.get(entry))
  if (
    !(data?.iv instanceof Uint8Array) ||
    data.iv.length !== 12 ||
    !(data.ciphertext instanceof ArrayBuffer) ||
    data.ciphertext.byteLength !== 32
  )
    throw Error("Association CMF indisponible.")
  return new Uint8Array(
    await crypto.subtle.decrypt(params(entry, data.iv), await localKey(false), data.ciphertext),
  )
}

export async function hasPairing(id: string): Promise<boolean> {
  // Only a successful read can establish that no association exists.
  const entry = watch(id)
  return (await run("readonly", (entries) => entries.count(entry))) > 0
}

export async function forgetPairing(id: string): Promise<void> {
  const entry = watch(id)
  await run("readwrite", (entries) => entries.delete(entry))
}
