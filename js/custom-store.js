(() => {
  let connection;
  function database() {
    connection ??= new Promise((resolve, reject) => {
      const request = indexedDB.open('pixel-eaters-custom', 1);
      request.onupgradeneeded = () => {
        const entries = request.result.createObjectStore('levels', { keyPath: 'id' });
        entries.createIndex('slot', 'slot', { unique: true });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return connection;
  }

  async function run(mode, operation) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('levels', mode);
      const request = operation(transaction.objectStore('levels'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(request.error || transaction.error);
    });
  }

  async function update(id, change) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('levels', 'readwrite');
      const store = transaction.objectStore('levels');
      const request = store.get(id);
      let entry;
      request.onsuccess = () => {
        if (!request.result) {
          transaction.abort();
          return;
        }
        entry = request.result;
        change(entry);
        store.put(entry);
      };
      transaction.oncomplete = () => resolve(entry);
      transaction.onabort = () => reject(transaction.error || Error('Stage unavailable'));
    });
  }

  window.PixelCustomStore = {
    all: () => run('readonly', store => store.getAll()),
    add: entry => run('readwrite', store => store.add(entry)),
    place: (id, slot) => update(id, entry => {
      if (slot === undefined) delete entry.slot;
      else entry.slot = slot;
    }),
    edit: (id, fields) => update(id, entry => Object.assign(entry, fields)),
    replacePuzzle: (id, level) => update(id, entry => { entry.level = level; }),
    rate: (id, stars) => update(id, entry => { entry.stars = Math.max(entry.stars || 0, stars); }),
  };
})();
