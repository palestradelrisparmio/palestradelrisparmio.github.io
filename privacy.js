(function () {
  "use strict";
  var KEY = "pdr-privacy-choice-v1";
  var MAX_AGE = 180 * 24 * 60 * 60 * 1000;
  var stored = null;

  function readChoice() {
    try {
      var value = JSON.parse(localStorage.getItem(KEY) || "null");
      if (value && value.expires > Date.now()) return value;
      localStorage.removeItem(KEY);
    } catch (ignore) {}
    return null;
  }
  function saveChoice(external) {
    // I consensi salvati prima del 23 dic 2026 possono contenere un campo in più
    // (la vecchia categoria rimossa): viene ignorato, mai letto, e sparisce
    // al primo salvataggio successivo. Nessun errore, nessun reload.
    var revokeExternal = stored && stored.external && !external;
    var choice = { external: !!external, updated: new Date().toISOString(), expires: Date.now() + MAX_AGE };
    try { localStorage.setItem(KEY, JSON.stringify(choice)); } catch (ignore) {}
    stored = choice;
    applyChoice(choice);
    hideBanner();
    if (revokeExternal && window.__pdrSteadyLoaded) window.location.reload();
  }
  function applyChoice(choice) {
    // Nessun caricamento di script di tracciamento, in nessuno stato di
    // consenso. I campi extra di vecchi consensi salvati vengono ignorati.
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
      document.getElementById("privacyExternal").checked = !!stored.external;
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
  function bannerHtml() {
    return '<h2 id="privacyTitle">' + PDR_I18N.t("pv.title") + '</h2><p>' + PDR_I18N.t("pv.body") + '</p><div class="privacy-actions"><button type="button" id="privacyAccept">' + PDR_I18N.t("pv.accept") + '</button><button type="button" id="privacyReject">' + PDR_I18N.t("pv.reject") + '</button><button type="button" class="secondary" id="privacyCustomize">' + PDR_I18N.t("pv.custom") + '</button></div><div class="privacy-settings" id="privacySettings" hidden><label><input id="privacyExternal" type="checkbox"><span><strong>' + PDR_I18N.t("pv.ext.title") + '</strong> ' + PDR_I18N.t("pv.ext.body") + '</span></label><div class="privacy-actions"><button type="button" id="privacySave">' + PDR_I18N.t("pv.save") + '</button></div></div>';
  }
  function renderBanner() {
    var wasOpen = document.getElementById("privacySettings") ? !document.getElementById("privacySettings").hidden : false;
    banner.innerHTML = bannerHtml();
    var panel = document.getElementById("privacySettings");
    panel.hidden = !wasOpen;
    if (wasOpen && stored) document.getElementById("privacyExternal").checked = !!stored.external;
    bindBannerButtons();
  }
  function bindBannerButtons() {
    document.getElementById("privacyAccept").addEventListener("click", function () { saveChoice(true); });
    document.getElementById("privacyReject").addEventListener("click", function () { saveChoice(false); });
    document.getElementById("privacyCustomize").addEventListener("click", function () {
      var panel = document.getElementById("privacySettings");
      showBanner(panel.hidden);
    });
    document.getElementById("privacySave").addEventListener("click", function () {
      saveChoice(document.getElementById("privacyExternal").checked);
    });
  }
  banner.innerHTML = bannerHtml();
  document.addEventListener("pdr:langchange", function () { renderBanner(); manage.textContent = PDR_I18N.t("pv.manage"); });
  document.body.appendChild(banner);
  var manage = document.createElement("button");
  manage.type = "button";
  manage.className = "privacy-manage";
  manage.textContent = PDR_I18N.t("pv.manage");
  manage.setAttribute("aria-label", "Apri le preferenze privacy e cookie");
  document.body.appendChild(manage);

  stored = readChoice();
  if (stored) applyChoice(stored); else showBanner(false);
  bindBannerButtons();
  manage.addEventListener("click", function () { showBanner(true); });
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
    button.textContent = PDR_I18N.t("nl.steady.loading");
    status.textContent = PDR_I18N.t("nl.steady.connecting");
    var failed = false;
    var timeout = window.setTimeout(showFailure, 15000);
    function showFailure() {
      if (failed || window.__pdrSteadyLoaded) return;
      failed = true;
      window.clearTimeout(timeout);
      window.__pdrSteadyLoading = false;
      button.disabled = false;
      button.textContent = PDR_I18N.t("nl.steady.retry");
      status.textContent = PDR_I18N.t("nl.steady.noresponse");
      var fallback = document.createElement("a");
      fallback.href = "https://steady.page/it/palestra-del-risparmio/newsletter/sign_up";
      fallback.target = "_blank";
      fallback.rel = "noopener noreferrer";
      fallback.textContent = PDR_I18N.t("nl.steady.open");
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
      status.textContent = PDR_I18N.t("nl.steady.loaded");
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
        button.textContent = PDR_I18N.t("nl.steady.retry");
        status.textContent = PDR_I18N.t("nl.steady.blocked");
        var fallback = document.createElement("a");
        fallback.href = "https://steady.page/it/palestra-del-risparmio/newsletter/sign_up";
        fallback.target = "_blank";
        fallback.rel = "noopener noreferrer";
        fallback.textContent = PDR_I18N.t("nl.steady.open");
        status.appendChild(document.createTextNode(" "));
        status.appendChild(fallback);
        script.remove();
      }, 8000);
    }, { once: true });
    document.head.appendChild(script);
  });
})();
