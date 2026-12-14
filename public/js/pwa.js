/* Registers the service worker and wires up an "Install app" button that
   only appears when the browser actually offers native installability
   (Chrome/Edge/Android). Safari/iOS has no beforeinstallprompt event —
   users add to home screen manually via the share sheet, which the
   apple-touch-icon and apple-mobile-web-app meta tags in <head> support. */
(function () {
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Non-fatal — the site still works fully online without it.
      });
    });
  }

  function initInstallPrompt() {
    const btn = document.getElementById('installAppBtn');
    if (!btn) return;

    let deferredPrompt = null;

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      btn.hidden = false;
    });

    btn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      btn.hidden = true;
      deferredPrompt.prompt();
      try {
        await deferredPrompt.userChoice;
      } catch {
        // ignore
      }
      deferredPrompt = null;
    });

    window.addEventListener('appinstalled', () => {
      btn.hidden = true;
      deferredPrompt = null;
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    registerServiceWorker();
    initInstallPrompt();
  });
})();
