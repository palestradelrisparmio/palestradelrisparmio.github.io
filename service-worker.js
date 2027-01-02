var CACHE_NAME = "palestra-risparmio-v115";
var APP_SHELL = [
  "/",
  "/index.html",
  "/articoli.html",
  "/attrezzi.html",
  "/budget-e-debiti-costosi.html",
  "/chi-siamo.html",
  "/fondo-emergenza.html",
  "/fondo-pensione-2027.html",
  "/glossario.html",
  "/isee-da-soli.html",
  "/buoni-fruttiferi-postali.html",
  "/educazione-finanziaria-scuola.html",
  "/interesse-composto.html",
  "/livello-avanzato.html",
  "/metodo-editoriale.html",
  "/laboratorio-value.html",
  "/modello-730-2027.html",
  "/mutuo-prima-casa-under-36.html",
  "/conto-deposito-2027.html",
  "/simulatore-piccoli-investimenti.html",
  "/simulatore-finanziamento.html",
  "/checklist-fondo-emergenza.html",
  "/simulatore-potere-acquisto.html",
  "/confronto-bfp-conto-deposito.html",
  "/checkup-mensile.html",
  "/la-tua-palestra.html",
  "/la-mia-palestra.html",
  "/mini-gioco-priorita.html",
  "/mini-gioco-indovina-quanto-costa.html",
  "/mini-gioco-scegli-conseguenze.html",
  "/pac-piano-accumulo.html",
  "/percorso-da-zero.html",
  "/piramide.html",
  "/privacy-cookie.html",
  "/note-legali.html",
  "/agenda.json",
  "/cosa-cambia.json",
  "/archivio-cosa-cambia.html",
  "/rischio-e-diversificazione.html",
  "/risorse.html",
  "/risparmiare-o-investire.html",
  "/quanto-costa-un-cane.html",
  "/riconoscere-truffa-finanziaria.html",
  "/scheda-liquidita.html",
  "/etf-all-world-pac/",
  "/etf-all-world-pac/index.html",
  "/site.webmanifest",
  "/pwa.js",
  "/accessibilita.css",
  "/accessibilita.js",
  "/articolo.css",
  "/navbar.css",
  "/privacy.css",
  "/privacy.js",
  "/home-widgets.js",
  "/ics.js",
  "/salva-progressi.js",
  "/i18n.js",
  "/theme-lang.js",
  "/tema.css",
  "/modello.css",
  "/illustrazioni.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/favicon.ico",
  "/checklist-5-passi.pdf",
  "/foglio-budget-mensile.xlsx",
  "/kit-docenti.pdf",
  "/robots.txt",
  "/videos.json"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (cacheNames) {
        return Promise.all(cacheNames
          .filter(function (cacheName) {
            return cacheName.indexOf("palestra-risparmio-") === 0 && cacheName !== CACHE_NAME;
          })
          .map(function (cacheName) { return caches.delete(cacheName); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var request = event.request;
  var requestUrl = new URL(request.url);
  if (request.method !== "GET" || requestUrl.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(function (response) {
          if (response.ok) {
            var copy = response.clone();
            return caches.open(CACHE_NAME)
              .then(function (cache) { return cache.put(request, copy); })
              .then(function () { return response; });
          }
          return response;
        })
        .catch(function () {
          return caches.match(request).then(function (cachedPage) {
            return cachedPage || caches.match("/index.html");
          });
        })
    );
    return;
  }

  if (requestUrl.pathname === "/videos.json" || requestUrl.pathname === "/agenda.json" || requestUrl.pathname === "/cosa-cambia.json" || requestUrl.pathname === "/feed.xml") {
    event.respondWith(
      fetch(request)
        .then(function (response) {
          if (response.ok) {
            var copy = response.clone();
            caches.open(CACHE_NAME).then(function (cache) { return cache.put(request, copy); });
          }
          return response;
        })
        .catch(function () { return caches.match(request); })
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (cachedResource) {
      if (cachedResource) return cachedResource;
      return fetch(request).then(function (response) {
        if (response.ok) {
          var copy = response.clone();
          return caches.open(CACHE_NAME)
            .then(function (cache) { return cache.put(request, copy); })
            .then(function () { return response; });
        }
        return response;
      });
    })
  );
});
