function openSlides(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("clueless-slides", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("slides");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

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
