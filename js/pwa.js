(() => {
  const button = document.querySelector('#install-game');
  const appMode = matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui)');
  let installPrompt;
  let installed = false;

  function inInstalledApp() {
    return installed || appMode.matches || navigator.standalone === true;
  }

  function refreshButton() {
    if (inInstalledApp()) installPrompt = null;
    button.hidden = !installPrompt;
  }

  addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    if (!inInstalledApp()) installPrompt = event;
    refreshButton();
  });

  button.addEventListener('click', async () => {
    if (!installPrompt || inInstalledApp()) return;
    const prompt = installPrompt;
    installPrompt = null;
    refreshButton();
    const choice = await prompt.prompt();
    if (choice?.outcome === 'accepted') installed = true;
    refreshButton();
  });

  addEventListener('appinstalled', () => {
    installed = true;
    refreshButton();
  });
  appMode.addEventListener('change', refreshButton);
  refreshButton();

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Pixel Eaters PWA registration:', error));
  }
})();
