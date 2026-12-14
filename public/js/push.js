/* Dashboard push notifications: turns on alerts for this device, and on
   iPhone explains the Add to Home Screen step first (iOS only delivers push
   to apps installed on the home screen). Written with textContent only. */
(function () {
  function isIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function isStandalone() { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; }
  function supported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }

  function urlBase64ToUint8Array(base64) {
    const padding = '='.repeat((4 - (base64.length % 4)) % 4);
    const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
  }

  function setStatus(btn, text) {
    const note = document.getElementById('pushStatus');
    if (note) note.textContent = text;
    if (btn) btn.disabled = false;
  }

  async function enable(btn) {
    btn.disabled = true;
    try {
      const cfg = await fetch(window.apiUrl ? apiUrl('/config') : '/api/config').then(r => r.json());
      if (!cfg.vapidPublicKey) return setStatus(btn, 'Notifications are not set up on this site yet.');
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') return setStatus(btn, 'Notifications are blocked. Allow them in your browser or phone settings to turn them on.');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(cfg.vapidPublicKey)
      });
      await window.Api.pushSubscribe(sub.toJSON());
      btn.hidden = true;
      setStatus(null, 'Notifications are on for this device.');
    } catch (err) {
      setStatus(btn, 'Could not turn notifications on. ' + (err && err.message ? err.message : ''));
    }
  }

  function init() {
    const btn = document.getElementById('pushEnableBtn');
    const iosHelp = document.getElementById('pushIosHelp');
    if (!btn || !window.Api || !window.Api.getToken()) return;
    // iPhone check comes first: in a normal Safari tab push is not available
    // at all, so the steps must show whether or not push is supported.
    if (isIOS() && !isStandalone()) {
      if (iosHelp) iosHelp.hidden = false;
      btn.hidden = true;
      return;
    }
    if (!supported()) return;
    btn.hidden = false;
    btn.addEventListener('click', () => enable(btn));
  }
  document.addEventListener('DOMContentLoaded', init);
})();
