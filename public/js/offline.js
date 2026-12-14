/* Offline store for the app. Two things live here:
   - pending sales: recorded on the phone while there is no connection, then sent
     once it returns (each sale carries an ID, so a retry is never recorded twice);
   - a cache of the last stock list, so the sell page still works offline.
   Uses IndexedDB, which is available in the Android WebView. */
(function () {
  var DB_NAME = 'an-offline';
  var DB_VERSION = 1;
  var dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('sales')) db.createObjectStore('sales', { keyPath: 'clientId' });
        if (!db.objectStoreNames.contains('cache')) db.createObjectStore('cache', { keyPath: 'key' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbPromise;
  }

  function run(store, mode, fn) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(store, mode);
        var st = tx.objectStore(store);
        var result = fn(st);
        tx.oncomplete = function () { resolve(result && result.result !== undefined ? result.result : result); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function queueSale(clientId, payload) {
    return run('sales', 'readwrite', function (st) {
      st.put({ clientId: clientId, payload: payload, status: 'pending', queuedAt: new Date().toISOString(), error: null });
    });
  }

  function listSales() {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var req = db.transaction('sales', 'readonly').objectStore('sales').getAll();
        req.onsuccess = function () {
          resolve((req.result || []).sort(function (a, b) { return a.queuedAt < b.queuedAt ? -1 : 1; }));
        };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function removeSale(clientId) {
    return run('sales', 'readwrite', function (st) { st.delete(clientId); });
  }

  function markFailed(clientId, message) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('sales', 'readwrite');
        var st = tx.objectStore('sales');
        var get = st.get(clientId);
        get.onsuccess = function () {
          var row = get.result;
          if (row) { row.status = 'failed'; row.error = message; st.put(row); }
        };
        tx.oncomplete = resolve;
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  // Sends queued sales one at a time, oldest first. A connection problem stops
  // the run (it will resume later). A refusal from the server (for example, not
  // enough stock now) marks that sale as failed for the user to review.
  var flushing = false;
  function flush(send) {
    if (flushing) return Promise.resolve({ sent: 0, failed: 0, skipped: true });
    flushing = true;
    var sent = 0, failed = 0;
    return listSales().then(function (rows) {
      var pending = rows.filter(function (r) { return r.status === 'pending'; });
      var step = function (i) {
        if (i >= pending.length) return Promise.resolve();
        var row = pending[i];
        return send(row.payload, row.clientId).then(function () {
          sent++;
          return removeSale(row.clientId);
        }, function (err) {
          if (err && err.network) return Promise.reject({ stop: true });
          failed++;
          return markFailed(row.clientId, (err && err.message) || 'Could not record this sale.');
        }).then(function () { return step(i + 1); });
      };
      return step(0).catch(function (e) { if (!(e && e.stop)) throw e; });
    }).then(function () {
      flushing = false;
      return { sent: sent, failed: failed };
    }, function (err) {
      flushing = false;
      throw err;
    });
  }

  function cacheSet(key, value) {
    return run('cache', 'readwrite', function (st) {
      st.put({ key: key, value: value, savedAt: new Date().toISOString() });
    });
  }

  function cacheGet(key) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var req = db.transaction('cache', 'readonly').objectStore('cache').get(key);
        req.onsuccess = function () { resolve(req.result ? req.result.value : null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  window.Offline = { queueSale: queueSale, listSales: listSales, removeSale: removeSale, flush: flush, cacheSet: cacheSet, cacheGet: cacheGet };
})();
