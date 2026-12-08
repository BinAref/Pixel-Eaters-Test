(() => {
  const button = document.querySelector('#install-game');
  let installPrompt;

  addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    button.hidden = false;
  });

  button.addEventListener('click', async () => {
    if (!installPrompt) return;
    const prompt = installPrompt;
    installPrompt = null;
    button.hidden = true;
    await prompt.prompt();
  });

  addEventListener('appinstalled', () => {
    installPrompt = null;
    button.hidden = true;
  });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Pixel Eaters PWA registration:', error));
  }
})();
