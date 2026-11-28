// Keep the original media on the device that uploaded it for timestamped replay.
function openRecordings(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("clueless-recordings", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("recordings");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export async function saveRecording(lectureId: string, file: File) {
  const db = await openRecordings();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("recordings", "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.objectStore("recordings").put(file, lectureId);
    });
  } finally {
    db.close();
  }
}

export async function readRecording(lectureId: string): Promise<Blob | null> {
  const db = await openRecordings();
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      const request = db.transaction("recordings").objectStore("recordings").get(lectureId);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
