{{flutter_js}}
{{flutter_build_config}}

// Use the previous game's worker URL and the document's actual Pages scope.
async function start() {
  if ('serviceWorker' in navigator && window.isSecureContext) {
    const url = new URL('sw.js', document.baseURI);
    url.searchParams.set('v', {{flutter_service_worker_version}});
    try {
      const workers = navigator.serviceWorker;
      await workers.register(url, {updateViaCache: 'none'});
      if (workers.controller?.scriptURL !== url.href) {
        await new Promise(resolve => {
          function done() {
            clearTimeout(timer);
            workers.removeEventListener('controllerchange', done);
            resolve();
          }
          const timer = setTimeout(done, 3500);
          workers.addEventListener('controllerchange', done);
        });
      }
    } catch (error) {
      console.warn('Offline storage unavailable', error);
    }
  }
  await _flutter.loader.load();
}
start();
