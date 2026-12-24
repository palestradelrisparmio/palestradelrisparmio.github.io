/* Palestra del Risparmio — toggle tema chiaro/scuro + selettore lingua (pacchetto pubblicazione SW v93).
   Tema in localStorage "pdr-tema-v1" ("light"/"dark"); senza scelta salvata segue
   prefers-color-scheme. Lingua in localStorage "pdr-lingua-v1" (gestita da i18n.js). */
(function () {
  "use strict";
  var THEME_KEY = "pdr-tema-v1";

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") || "dark";
  }
  function applyTheme(th) {
    if (th !== "light" && th !== "dark") th = "dark";
    document.documentElement.setAttribute("data-theme", th);
    try { localStorage.setItem(THEME_KEY, th); } catch (e) {}
    var b = document.getElementById("themeToggle");
    if (b) {
      var I = window.PDR_I18N;
      b.setAttribute("aria-label", I ? I.t(th === "dark" ? "nav.theme.light" : "nav.theme.dark") : (th === "dark" ? "Passa al tema chiaro" : "Passa al tema scuro"));
      b.setAttribute("aria-pressed", th === "light" ? "true" : "false");
      b.classList.toggle("is-light", th === "light");
    }
  }
  function init() {
    var b = document.getElementById("themeToggle");
    if (b) b.addEventListener("click", function () {
      applyTheme(currentTheme() === "light" ? "dark" : "light");
    });
    var s = document.getElementById("langSelect");
    var I = window.PDR_I18N;
    if (s && I) {
      s.value = I.lang();
      s.addEventListener("change", function () { I.setLang(s.value); });
    }
    applyTheme(currentTheme());
    document.addEventListener("pdr:langchange", function () {
      applyTheme(currentTheme());
      var s2 = document.getElementById("langSelect");
      if (s2 && window.PDR_I18N) s2.value = window.PDR_I18N.lang();
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
