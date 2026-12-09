const DB_NAME = 'notenest_pdf_storage_v1';
const STORE_NAME = 'pdf_blobs';
const DB_VERSION = 1;

interface StoredPdfRecord {
  storagePath: string;
  blob: Blob;
  fileName: string;
  sizeBytes: number;
  updatedAt: number;
}

function openPdfDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'storagePath' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB.'));
  });
}

export async function savePdfBlob(storagePath: string, file: Blob, fileName: string): Promise<void> {
  const db = await openPdfDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record: StoredPdfRecord = {
      storagePath,
      blob: file,
      fileName,
      sizeBytes: file.size,
      updatedAt: Date.now(),
    };
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Failed to store PDF blob in IndexedDB.'));
    tx.oncomplete = () => db.close();
  });
}

export async function getPdfBlob(storagePath: string): Promise<Blob | null> {
  if (!storagePath) return null;
  try {
    const db = await openPdfDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(storagePath);
      req.onsuccess = () => {
        const rec = req.result as StoredPdfRecord | undefined;
        resolve(rec?.blob || null);
      };
      req.onerror = () => reject(req.error || new Error('Failed to load PDF blob from IndexedDB.'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function deletePdfBlob(storagePath: string): Promise<void> {
  if (!storagePath) return;
  try {
    const db = await openPdfDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(storagePath);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error || new Error('Failed to delete PDF blob.'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    // ignore cleanup failures
  }
}
