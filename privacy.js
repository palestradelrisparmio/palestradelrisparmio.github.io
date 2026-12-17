(function () {
  "use strict";
  var KEY = "pdr-privacy-choice-v1";
  var MAX_AGE = 180 * 24 * 60 * 60 * 1000;
  var GTM_ID = "GTM-PQHJDW39";
  var stored = null;

  function readChoice() {
    try {
      var value = JSON.parse(localStorage.getItem(KEY) || "null");
      if (value && value.expires > Date.now()) return value;
      localStorage.removeItem(KEY);
    } catch (ignore) {}
    return null;
  }
  function saveChoice(analytics, external) {
    var revokeAnalytics = stored && stored.analytics && !analytics;
    var revokeExternal = stored && stored.external && !external;
    var choice = { analytics: !!analytics, external: !!external, updated: new Date().toISOString(), expires: Date.now() + MAX_AGE };
    try { localStorage.setItem(KEY, JSON.stringify(choice)); } catch (ignore) {}
    stored = choice;
    applyChoice(choice);
    hideBanner();
    if ((revokeAnalytics && window.__pdrGtmLoaded) || (revokeExternal && (window.__pdrTradingViewLoaded || window.__pdrSteadyLoaded))) window.location.reload();
  }
  function applyChoice(choice) {
    if (choice.analytics && !window.__pdrGtmLoaded) {
      window.__pdrGtmLoaded = true;
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      var script = document.createElement("script");
      script.async = true;
      script.src = "https://www.googletagmanager.com/gtm.js?id=" + GTM_ID;
      document.head.appendChild(script);
    }
    document.documentElement.dataset.externalContent = choice.external ? "allowed" : "blocked";
    document.querySelectorAll("img[data-external-src]").forEach(function (image) {
      if (choice.external && image.complete && image.naturalWidth === 0) image.src = image.dataset.externalSrc;
      else if (!choice.external && image.src.indexOf("i.ytimg.com") >= 0) image.src = image.dataset.localSrc;
    });
  }
  function hideBanner() { var banner = document.getElementById("privacyBanner"); if (banner) banner.hidden = true; }
  function showBanner(settings) {
    var banner = document.getElementById("privacyBanner");
    if (!banner) return;
    banner.hidden = false;
    var panel = document.getElementById("privacySettings");
    panel.hidden = !settings;
    if (settings && stored) {
      document.getElementById("privacyAnalytics").checked = stored.analytics;
      document.getElementById("privacyExternal").checked = stored.external;
    }
    document.getElementById("privacyAccept").focus({ preventScroll: true });
  }

  var style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = "/privacy.css";
  document.head.appendChild(style);
  var banner = document.createElement("section");
  banner.className = "privacy-banner";
  banner.id = "privacyBanner";
  banner.setAttribute("role", "region");
  banner.setAttribute("aria-labelledby", "privacyTitle");
  banner.hidden = true;
  banner.innerHTML = '<h2 id="privacyTitle">La tua privacy</h2><p>Google Analytics raccoglie statistiche solo se lo autorizzi. Il widget TradingView invia dati tecnici al suo fornitore. Il modulo della newsletter Steady si carica solo quando lo richiedi e invia l\'email di iscrizione a Steady. I video YouTube si caricano quando li selezioni. Puoi modificare la scelta in qualsiasi momento. <a href="/privacy-cookie.html">Informativa privacy e cookie</a>.</p><div class="privacy-actions"><button type="button" id="privacyAccept">Accetta Analytics</button><button type="button" id="privacyReject">Rifiuta gli opzionali</button><button type="button" class="secondary" id="privacyCustomize">Personalizza</button></div><div class="privacy-settings" id="privacySettings" hidden><label><input id="privacyAnalytics" type="checkbox"><span><strong>Google Analytics</strong> — statistiche di utilizzo del sito.</span></label><label><input id="privacyExternal" type="checkbox"><span><strong>Servizi esterni</strong> — miniature YouTube di riserva, widget TradingView e modulo newsletter Steady. I video YouTube si aprono solo se li selezioni; il modulo Steady si carica solo se lo richiedi.</span></label><div class="privacy-actions"><button type="button" id="privacySave">Salva le preferenze</button></div></div>';
  document.body.appendChild(banner);
  var manage = document.createElement("button");
  manage.type = "button";
  manage.className = "privacy-manage";
  manage.textContent = "Privacy e cookie";
  manage.setAttribute("aria-label", "Apri le preferenze privacy e cookie");
  document.body.appendChild(manage);

  stored = readChoice();
  if (stored) applyChoice(stored); else showBanner(false);
  document.getElementById("privacyAccept").addEventListener("click", function () { saveChoice(true, false); });
  document.getElementById("privacyReject").addEventListener("click", function () { saveChoice(false, false); });
  document.getElementById("privacyCustomize").addEventListener("click", function () {
    var panel = document.getElementById("privacySettings");
    showBanner(panel.hidden);
  });
  document.getElementById("privacySave").addEventListener("click", function () {
    saveChoice(document.getElementById("privacyAnalytics").checked, document.getElementById("privacyExternal").checked);
  });
  manage.addEventListener("click", function () { showBanner(true); });
  document.addEventListener("click", function (event) {
    var button = event.target.closest("[data-load-tradingview]");
    if (!button) return;
    if (!stored || !stored.external) { showBanner(true); document.getElementById("privacyExternal").focus({ preventScroll: true }); return; }
    if (window.__pdrTradingViewLoaded || window.__pdrTradingViewLoading) return;
    var container = document.querySelector("[data-tradingview-container]");
    var status = container.querySelector("[data-tradingview-status]");
    var script = document.createElement("script");
    script.type = "module";
    script.src = "https://widgets.tradingview-widget.com/w/it/tv-screener.js";
    window.__pdrTradingViewLoading = true;
    button.disabled = true;
    button.textContent = "Caricamento dello screener…";
    status.textContent = "Connessione a TradingView in corso…";

    var failed = false;
    var timeout = window.setTimeout(showFailure, 15000);
    function showFailure() {
      if (failed || window.__pdrTradingViewLoaded) return;
      failed = true;
      window.clearTimeout(timeout);
      window.__pdrTradingViewLoading = false;
      button.disabled = false;
      button.textContent = "Riprova a caricare lo screener";
      status.textContent = "TradingView non ha risposto. Controlla la connessione oppure apri il suo screener in una nuova scheda.";
      var fallback = document.createElement("a");
      fallback.href = "https://www.tradingview.com/screener/";
      fallback.target = "_blank";
      fallback.rel = "noopener noreferrer";
      fallback.textContent = "Apri TradingView Screener ↗";
      status.appendChild(document.createTextNode(" "));
      status.appendChild(fallback);
      script.remove();
    }
    script.addEventListener("error", showFailure, { once: true });
    script.addEventListener("load", function () {
      if (!window.customElements || !window.customElements.whenDefined) {
        showFailure();
        return;
      }
      window.customElements.whenDefined("tv-screener").then(function () {
        if (failed) return;
        window.clearTimeout(timeout);
        var widget = document.createElement("tv-screener");
        widget.setAttribute("screener-type", "stock");
        widget.setAttribute("market", "europe");
        widget.setAttribute("columns", "overview");
        widget.setAttribute("screen", "most_capitalized");
        widget.setAttribute("theme", "dark");
        widget.setAttribute("locale", "it");
        container.replaceChildren(widget);
        window.__pdrTradingViewLoaded = true;
        window.__pdrTradingViewLoading = false;
        button.textContent = "Screener caricato";
      }).catch(showFailure);
    }, { once: true });
    document.head.appendChild(script);
  });

  document.addEventListener("click", function (event) {
    var button = event.target.closest("[data-load-steady]");
    if (!button) return;
    if (!stored || !stored.external) { showBanner(true); document.getElementById("privacyExternal").focus({ preventScroll: true }); return; }
    if (window.__pdrSteadyLoaded || window.__pdrSteadyLoading) return;
    var container = document.querySelector("[data-steady-container]");
    var status = container.querySelector("[data-steady-status]");
    var script = document.createElement("script");
    script.type = "text/javascript";
    script.src = "https://steady.page/widget_loader/8dabc338-9af0-409b-a5d2-94e6f9a7ec79";
    window.__pdrSteadyLoading = true;
    button.disabled = true;
    button.textContent = "Caricamento del modulo…";
    status.textContent = "Connessione a Steady in corso…";
    var failed = false;
    var timeout = window.setTimeout(showFailure, 15000);
    function showFailure() {
      if (failed || window.__pdrSteadyLoaded) return;
      failed = true;
      window.clearTimeout(timeout);
      window.__pdrSteadyLoading = false;
      button.disabled = false;
      button.textContent = "Riprova a caricare il modulo";
      status.textContent = "Steady non ha risposto. Controlla la connessione oppure iscriviti direttamente dalla pagina Steady.";
      var fallback = document.createElement("a");
      fallback.href = "https://steady.page/it/palestra-del-risparmio/newsletter/sign_up";
      fallback.target = "_blank";
      fallback.rel = "noopener noreferrer";
      fallback.textContent = "Iscriviti su Steady ↗";
      status.appendChild(document.createTextNode(" "));
      status.appendChild(fallback);
      script.remove();
    }
    script.addEventListener("error", showFailure, { once: true });
    script.addEventListener("load", function () {
      window.clearTimeout(timeout);
      window.__pdrSteadyLoaded = true;
      window.__pdrSteadyLoading = false;
      button.style.display = "none";
      status.textContent = "Modulo caricato: compila i campi qui sopra per iscriverti.";
      window.setTimeout(function () {
        var embed = document.getElementById("steady_newsletter_signup_embed");
        if (embed && embed.children.length > 0) {
          embed.style.display = "";
          return;
        }
        window.__pdrSteadyLoaded = false;
        window.__pdrSteadyLoading = false;
        button.style.display = "";
        button.disabled = false;
        button.textContent = "Riprova a caricare il modulo";
        status.textContent = "Il modulo non si è caricato: il tuo browser potrebbe bloccare Steady. Puoi iscriverti direttamente dalla pagina Steady.";
        var fallback = document.createElement("a");
        fallback.href = "https://steady.page/it/palestra-del-risparmio/newsletter/sign_up";
        fallback.target = "_blank";
        fallback.rel = "noopener noreferrer";
        fallback.textContent = "Iscriviti su Steady ↗";
        status.appendChild(document.createTextNode(" "));
        status.appendChild(fallback);
        script.remove();
      }, 8000);
    }, { once: true });
    document.head.appendChild(script);
  });
})();
