// Keeps uploaded slides on the device so they can be shown beside the conversation, even offline.

function openSlides(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("clueless-slides", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("slides");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

/** Stores the slides PDF in IndexedDB. */
export async function saveSlides(lectureId: string, file: File): Promise<void> {
  const db = await openSlides();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("slides", "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.objectStore("slides").put(file, lectureId);
    });
  } finally {
    db.close();
  }
}

/** The stored slides as a viewable URL, or null. */
export async function readSlides(lectureId: string): Promise<Blob | null> {
  const db = await openSlides();
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      const request = db.transaction("slides").objectStore("slides").get(lectureId);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
