/* Where the API lives.
   On the web the site and the API share one origin, so the API is /api.
   In the Android app the pages are bundled on the phone, so API calls must
   go to the live site. Set NETLIFY_ORIGIN to your deployed address. */
(function () {
  var NETLIFY_ORIGIN = 'https://all-needs.netlify.app';
  var native = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
  var apiBase = native ? NETLIFY_ORIGIN + '/api' : '/api';
  window.AppConfig = { native: native, apiBase: apiBase };
  window.apiUrl = function (path) { return apiBase + path; };
})();
