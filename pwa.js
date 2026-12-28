/* pwa.js — registrazione del service worker + pulsante "Installa l'app"
   (solo homepage).
   Base: pwa.js live SW v99 (registrazione SW + gestione beforeinstallprompt
   con #installApp / #installInstructions, mai collegata a nessuna pagina).
   Questa versione sostituisce il vecchio percorso <details> con un modale
   <dialog> con istruzioni per sistema operativo, e inietta il pulsante
   dopo l'H1 dell'hero, nello stesso punto dove accessibilita.js metteva
   "Salva articolo" (soppresso in home). */
(function () {
  /* Registrazione del service worker (invariata rispetto al live). */
  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/service-worker.js")
        .catch(function (error) {
          console.error("Registrazione del service worker non riuscita:", error);
        });
    });
  }

  /* Il pulsante esiste solo in homepage. */
  var path = window.location.pathname || "/";
  if (path !== "/" && path !== "/index.html") return;

  /* App già installata: nessun pulsante, niente modale. */
  var standalone = (window.matchMedia &&
    window.matchMedia("(display-mode: standalone)").matches) ||
    window.navigator.standalone === true;
  if (standalone) return;

  var deferredPrompt = null;

  function t(key, fallback) {
    try {
      if (window.PDR_I18N && typeof window.PDR_I18N.t === "function") {
        var v = window.PDR_I18N.t(key);
        if (v && v !== key) return v;
      }
    } catch (e) { /* resta il testo italiano */ }
    return fallback;
  }

  /* --- Rilevamento del sistema operativo (funzione pura, testabile) ---
     Ordine: iOS prima (su iOS tutti i browser usano WebKit e l'installazione
     è sempre manuale), poi Android, poi Firefox desktop, poi desktop. */
  function rilevaSO(ua, platform, touch) {
    ua = ua || "";
    platform = platform || "";
    touch = touch || 0;
    var isIOS = /iPhone|iPad|iPod/i.test(ua) ||
      (platform === "MacIntel" && touch > 1); /* iPadOS 13+: UA da Mac */
    if (isIOS) return "ios";
    if (/Android/i.test(ua)) return "android";
    if (/Firefox/i.test(ua)) return "firefox";
    if (/Windows|Macintosh|Linux/i.test(ua) || /Win|Mac|Linux/i.test(platform)) return "desktop";
    return "altro";
  }

  var TESTI = {
    ios: {
      titolo: "Su iPhone o iPad",
      nota: "Su iPhone e iPad l'installazione è sempre manuale: Safari non propone il pulsante automatico. Le istruzioni valgono anche se usi Chrome su iOS.",
      passi: [
        "Tocca l'icona Condividi (il quadrato con la freccia verso l'alto) nella barra di Safari.",
        "Scorri l'elenco e tocca «Aggiungi a Home».",
        "Tocca «Aggiungi» in alto a destra: l'icona «Palestra» compare nella schermata Home."
      ]
    },
    android: {
      titolo: "Su Android",
      nota: "Su Samsung Internet: menu → «Aggiungi pagina a» → «Schermata Home». Su Firefox per Android: menu ⋮ → «Installa».",
      passi: [
        "Se vedi il pulsante «Installa ora» qui sopra, toccalo e conferma.",
        "Altrimenti apri il menu ⋮ di Chrome e tocca «Installa app» (oppure «Aggiungi a schermata Home»).",
        "Conferma con «Installa»: l'icona «Palestra» compare nella schermata Home."
      ]
    },
    desktop: {
      titolo: "Su Windows o Mac",
      nota: "L'app si apre in una finestra a sé, senza la barra del browser, e funziona anche offline.",
      passi: [
        "Se vedi il pulsante «Installa ora» qui sopra, cliccalo e conferma.",
        "Altrimenti clicca l'icona Installa nella barra degli indirizzi (un monitor con una freccia verso il basso) oppure apri il menu ⋮ e scegli «Installa Palestra del Risparmio».",
        "Conferma con «Installa»."
      ]
    },
    firefox: {
      titolo: "Su Firefox",
      nota: "Firefox non offre l'installazione diretta di questa app.",
      passi: [
        "Per installarla, apri il sito con Chrome o Microsoft Edge e usa il pulsante «Installa l'app».",
        "In alternativa puoi aggiungere la pagina ai segnalibri (Ctrl+D su Windows, Cmd+D su Mac)."
      ]
    },
    altro: {
      titolo: "Su un altro sistema",
      nota: "",
      passi: [
        "Apri il menu del browser e cerca «Installa app» o «Aggiungi a schermata Home».",
        "Se il tuo browser non offre queste voci, puoi continuare a usare il sito dal browser come sempre: funziona uguale, solo senza icona."
      ]
    }
  };

  /* --- Stili di pulsante e modale (iniettati, come fa accessibilita.js
     per "Salva articolo"). Il pulsante riusa .btn-install, già definita
     nella homepage. In tema chiaro --gold diventa #92600a: il testo scuro
     #1c1603 resterebbe a ~3,4:1, quindi qui diventa bianco (5,4:1).
     Il modale è centrato in modo esplicito (position:fixed + inset:0 +
     margin:auto): il reset globale "*{margin:0}" della homepage azzera
     il margin:auto del foglio di stile del browser, e senza queste regole
     il <dialog> si aprirebbe in alto a sinistra (stesso difetto latente
     dei .youtube-dialog e .news-dialog del sito). La regola [hidden] è
     esplicita perché .btn imposta display:inline-flex, che altrimenti
     sovrascriverebbe il display:none dell'attributo hidden. --- */
  var style = document.createElement("style");
  style.textContent =
    ".pdr-install-wrap{margin:10px 0 4px;}" +
    "#installApp svg{flex:0 0 auto;}" +
    "html[data-theme=\"light\"] .btn-install{color:#fff;}" +
    ".pdr-install-dialog{position:fixed;inset:0;margin:auto;height:fit-content;" +
    "width:min(520px,calc(100vw - 32px));max-height:calc(100vh - 48px);overflow:auto;" +
    "padding:22px 22px 18px;border:1px solid rgba(255,255,255,.25);border-radius:16px;" +
    "background:#061426;color:#f8fafc;box-shadow:0 12px 48px rgba(0,0,0,.55);}" +
    ".pdr-install-dialog::backdrop{background:rgba(2,12,36,.65);}" +
    ".pdr-install-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}" +
    ".pdr-install-head h2{font-size:1.25rem;line-height:1.3;margin:0;}" +
    ".pdr-install-close{min-width:44px;min-height:44px;padding:0 10px;border:1px solid rgba(255,255,255,.35);" +
    "border-radius:999px;background:transparent;color:#f8fafc;font-size:1.4rem;line-height:1;cursor:pointer;}" +
    ".pdr-install-sub{margin:10px 0 14px;color:#cbd5e1;font-size:.95rem;line-height:1.5;}" +
    ".pdr-install-now{width:100%;min-height:48px;margin:0 0 14px;}" +
    ".pdr-install-os h3{font-size:1rem;margin:0 0 8px;color:#fbbf24;}" +
    ".pdr-install-os ol{margin:0 0 8px;padding-left:22px;line-height:1.55;}" +
    ".pdr-install-os li{margin-bottom:6px;}" +
    ".pdr-install-note{margin:0 0 12px;color:#cbd5e1;font-size:.9rem;line-height:1.5;}" +
    ".pdr-install-altri{margin-top:6px;border-top:1px solid rgba(255,255,255,.18);padding-top:10px;}" +
    ".pdr-install-altri summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:700;}" +
    ".pdr-install-altri .pdr-install-altri-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;}" +
    ".pdr-install-altri button{min-height:44px;padding:8px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.35);" +
    "background:transparent;color:#f8fafc;font:inherit;font-weight:700;cursor:pointer;}" +
    "#installApp[hidden],#pdrInstallNow[hidden]{display:none;}";
  document.head.appendChild(style);

  /* --- Pulsante (dopo l'H1 dell'hero: stesso punto di "Salva articolo") --- */
  var h1 = document.querySelector("h1");
  if (!h1) return;
  var wrap = document.createElement("div");
  wrap.className = "pdr-install-wrap";
  var btn = document.createElement("button");
  btn.type = "button";
  btn.id = "installApp";
  btn.className = "btn btn-install";
  btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 3v12"/><path d="m6 11 6 6 6-6"/><path d="M4 21h16"/></svg>' +
    "<span>" + t("install.btn", "Installa l'app") + "</span>";
  wrap.appendChild(btn);
  h1.insertAdjacentElement("afterend", wrap);

  /* --- Modale --- */
  var dialog = document.createElement("dialog");
  dialog.id = "pdrInstallDialog";
  dialog.className = "pdr-install-dialog";
  dialog.setAttribute("aria-labelledby", "pdrInstallTitle");
  var html = '<div class="pdr-install-head">' +
    '<h2 id="pdrInstallTitle">' + t("install.title", "Installa la Palestra del Risparmio") + '</h2>' +
    '<button type="button" class="pdr-install-close" aria-label="' +
    t("install.close", "Chiudi") + '">&times;</button></div>' +
    '<p class="pdr-install-sub">' +
    t("install.sub", "Aggiungi il sito alla schermata Home: si apre a tutto schermo, come un'app, e funziona anche offline.") + '</p>' +
    '<button type="button" id="pdrInstallNow" class="btn btn-primary pdr-install-now" hidden>' +
    t("install.now", "Installa ora") + '</button>';
  var order = ["ios", "android", "desktop", "firefox", "altro"];
  order.forEach(function (os) {
    var s = TESTI[os];
    html += '<div class="pdr-install-os" data-os="' + os + '" hidden>' +
      "<h3>" + s.titolo + "</h3><ol>";
    s.passi.forEach(function (p) { html += "<li>" + p + "</li>"; });
    html += "</ol>";
    if (s.nota) html += '<p class="pdr-install-note">' + s.nota + "</p>";
    html += "</div>";
  });
  html += '<details class="pdr-install-altri"><summary>' +
    t("install.others", "Vedi le istruzioni per altri sistemi") + "</summary>" +
    '<div class="pdr-install-altri-btns">' +
    '<button type="button" data-os-link="ios">iPhone o iPad</button>' +
    '<button type="button" data-os-link="android">Android</button>' +
    '<button type="button" data-os-link="desktop">Windows o Mac</button>' +
    '<button type="button" data-os-link="firefox">Firefox</button>' +
    '<button type="button" data-os-link="altro">Altro sistema</button>' +
    "</div></details>";
  dialog.innerHTML = html;
  document.body.appendChild(dialog);

  var installNow = dialog.querySelector("#pdrInstallNow");
  var closeBtn = dialog.querySelector(".pdr-install-close");

  function mostraSezione(os) {
    dialog.querySelectorAll(".pdr-install-os").forEach(function (el) {
      el.hidden = el.getAttribute("data-os") !== os;
    });
  }

  function apriModale() {
    var so = rilevaSO(window.navigator.userAgent, window.navigator.platform,
      window.navigator.maxTouchPoints || 0);
    mostraSezione(so);
    if (deferredPrompt) installNow.hidden = false;
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
      (installNow.hidden ? closeBtn : installNow).focus();
    }
  }

  btn.addEventListener("click", apriModale);
  closeBtn.addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("click", function (e) {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", function () {
    btn.focus();
  });
  dialog.querySelectorAll("[data-os-link]").forEach(function (b) {
    b.addEventListener("click", function () {
      mostraSezione(b.getAttribute("data-os-link"));
    });
  });

  installNow.addEventListener("click", async function () {
    if (!deferredPrompt) return;
    try {
      deferredPrompt.prompt();
      var choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      installNow.hidden = true;
      if (choice && choice.outcome === "accepted") {
        dialog.close();
        btn.hidden = true;
      }
      /* Se rifiuta, il modale resta aperto con le istruzioni manuali. */
    } catch (error) {
      deferredPrompt = null;
      installNow.hidden = true;
      console.error("Richiesta di installazione non riuscita:", error);
    }
  });

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferredPrompt = event;
    if (installNow) installNow.hidden = false;
  });

  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    btn.hidden = true;
  });

  /* Espone il rilevatore per i test (nessun effetto sul sito). */
  window.PDRInstall = { rilevaSO: rilevaSO };
})();
