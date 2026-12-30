/* Barra di avanzamento lettura: inizializzata per prima, così un problema
   nei controlli del testo non può bloccarla. Stilata in articolo.css / index.html. */
(function () {
  try {
    if (!document.body) return;
    var bar = document.createElement("div");
    bar.className = "reading-progress";
    bar.setAttribute("aria-hidden", "true");
    var fill = document.createElement("span");
    bar.appendChild(fill);
    document.body.appendChild(bar);
    var ticking = false;
    function update() {
      ticking = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      fill.style.width = (p * 100).toFixed(2) + "%";
      bar.style.display = max > 200 ? "" : "none";
    }
    function request() {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    update();
  } catch (e) { /* la barra resta assente, la pagina funziona comunque */ }
})();

(function () {
  try {
    var controls = document.querySelector(".reading-controls");
    if (!controls) return;

    var decrease = controls.querySelector("[data-font-decrease]");
    var increase = controls.querySelector("[data-font-increase]");
    var output = controls.querySelector("output");
    var scale = 100;
    function applyScale() {
      document.documentElement.style.setProperty("--reader-text-scale", scale + "%");
      output.value = scale + "%";
      output.textContent = scale + "%";
      decrease.disabled = scale === 80;
      increase.disabled = scale === 150;
    }

    decrease.addEventListener("click", function () {
      scale = Math.max(80, scale - 10);
      applyScale();
    });
    increase.addEventListener("click", function () {
      scale = Math.min(150, scale + 10);
      applyScale();
    });
    applyScale();
  } catch (e) { /* i controlli restano inattivi, la pagina funziona comunque */ }
})();

/* Pulsante unico per i controlli flottanti su mobile: raggruppa i controlli
   di lettura e "Privacy e cookie" dietro un solo pulsante "Aa" in basso a
   sinistra, così su telefono non coprono più hero, ricerca e titoli. Il
   pulsante resta sempre visibile; il pannello si apre solo su richiesta.
   Se questo script non gira, i pulsanti restano visibili come oggi: il CSS
   li nasconde su mobile solo quando esiste la classe has-floating-toggle. */
(function () {
  try {
    if (!document.body) return;
    var toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "floating-toggle";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", PDR_I18N.t("a11y.toggle.show"));
    toggle.textContent = "Aa";
    document.body.appendChild(toggle);
    document.documentElement.classList.add("has-floating-toggle");

    function setOpen(open) {
      document.body.classList.toggle("floating-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? PDR_I18N.t("a11y.toggle.hide") : PDR_I18N.t("a11y.toggle.show"));
      toggle.textContent = open ? "✕" : "Aa";
    }
    toggle.addEventListener("click", function () {
      setOpen(!document.body.classList.contains("floating-open"));
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && document.body.classList.contains("floating-open")) setOpen(false);
    });
    /* Quando si apre il pannello privacy, il cassetto flottante si richiude:
       le impostazioni restano raggiungibili dal toggle. */
    document.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target.closest(".privacy-manage") : null;
      if (t) setOpen(false);
    });
  } catch (err) { /* i pulsanti restano visibili come oggi */ }
})();

/* Ultime visite ("Riprendi da dove eri rimasto", parte 5): cronologia SOLO locale (localStorage),
   max 5 pagine, nessun tracciamento. Il box #ultimeVisite esiste solo in
   index.html e articoli.html; la registrazione avviene su tutte le pagine che
   caricano questo file (31/32: archivio-cosa-cambia.html non lo carica). */
(function () {
  try {
    var KEY = "pdr-ultime-visite-v1";
    var MAX = 5;
    if (!window.localStorage) return;
    var path = window.location.pathname || "/";
    var title = (document.title || "")
      .replace(/^\s*Palestra del Risparmio\s*\|\s*/, "")
      .replace(/\s*\|\s*Palestra del Risparmio\s*$/, "").trim() || path;
    var now = new Date();
    var stored = [];
    try { stored = JSON.parse(window.localStorage.getItem(KEY) || "[]") || []; } catch (e) { stored = []; }
    if (!Array.isArray(stored)) stored = [];
    stored = stored.filter(function (v) { return v && v.u !== path; });
    stored.unshift({ t: title, u: path, d: now.toISOString() });
    stored = stored.slice(0, MAX);
    try { window.localStorage.setItem(KEY, JSON.stringify(stored)); } catch (e) { return; }

    var box = document.getElementById("ultimeVisite");
    if (!box) return;
    var list = document.getElementById("ultimeVisiteLista");
    var clearBtn = document.getElementById("ultimeVisiteCancella");
    if (!list) return;
    var MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
    function dataRelativa(iso) {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "";
      var startOf = function (x) { var y = new Date(x); y.setHours(0, 0, 0, 0); return y; };
      var diff = Math.round((startOf(now) - startOf(d)) / 86400000);
      if (diff <= 0) return "oggi";
      if (diff === 1) return "ieri";
      return "il " + d.getDate() + " " + MESI[d.getMonth()];
    }
    function render() {
      var items = [];
      try { items = JSON.parse(window.localStorage.getItem(KEY) || "[]") || []; } catch (e) { items = []; }
      if (!Array.isArray(items)) items = [];
      /* Prima visita: la cronologia contiene solo la pagina corrente -> box nascosto.
         Il box compare solo quando c'e almeno un'altra pagina gia letta. */
      var others = items.filter(function (v) { return v && v.u && v.u !== path; });
      if (others.length === 0) { box.hidden = true; return; }
      list.textContent = "";
      items.slice(0, MAX).forEach(function (v) {
        if (!v || !v.u || !v.t) return;
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.href = v.u;
        a.textContent = v.t;
        var span = document.createElement("span");
        span.className = "pdr-ultime-visite-data";
        span.textContent = dataRelativa(v.d);
        li.appendChild(a);
        li.appendChild(span);
        list.appendChild(li);
      });
      box.hidden = list.childNodes.length === 0;
    }
    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        try { window.localStorage.removeItem(KEY); } catch (e) { /* resta nascosto comunque */ }
        list.textContent = "";
        box.hidden = true;
      });
    }
    render();
  } catch (e) { /* il box resta nascosto, la pagina funziona comunque */ }
})();

/* Pulsante "Salva articolo" (dashboard "La mia Palestra"): iniettato dopo
   l'H1 su ogni pagina, tranne la dashboard stessa (che mostra l'elenco).
   Salvataggio SOLO locale (localStorage), max 50 articoli, nessun duplicato
   per URL. Non tocca la logica esistente (ultime visite, accessibilità,
   consenso): è un blocco indipendente in coda al file. */
(function () {
  try {
    if (!window.localStorage) return;
    var path = window.location.pathname || "/";
    /* Esclusione dashboard: è lei a mostrare gli articoli salvati. */
    if (/(^|\/)la-mia-palestra\.html$/.test(path)) return;
    /* Esclusione 404 (SW v105): una pagina di errore non è un articolo salvabile. */
    if (/(^|\/)404\.html$/.test(path)) return;
    /* Esclusione homepage: lì "Salva articolo" è sostituito dal pulsante
       "Installa l'app" (iniettato da pwa.js dopo l'H1 dell'hero).
       Confronto esatto: la pagina ETF è /etf-all-world-pac/index.html
       e deve tenere "Salva articolo". */
    if (path === "/" || path === "/index.html") return;
    var h1 = document.querySelector("h1");
    if (!h1) return;

    var KEY = "pdr-articoli-salvati-v1";
    var MAX = 50;
    var url = path.replace(/^\//, "") || "index.html";
    if (url === "") url = "index.html";

    function leggi() {
      var v = [];
      try { v = JSON.parse(window.localStorage.getItem(KEY) || "[]") || []; } catch (e) { v = []; }
      if (!Array.isArray(v)) v = [];
      return v;
    }
    function scrivi(v) {
      try { window.localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* resta invariato */ }
    }
    function titoloPagina() {
      var t = (h1.textContent || "").trim();
      if (t) return t;
      return (document.title || "")
        .replace(/^\s*Palestra del Risparmio\s*\|\s*/, "")
        .replace(/\s*\|\s*Palestra del Risparmio\s*$/, "").trim() || url;
    }
    function dataOdierna() {
      var d = new Date();
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" +
        String(d.getDate()).padStart(2, "0");
    }
    function isSalvato() {
      return leggi().some(function (a) { return a && a.url === url; });
    }

    /* Stile del pulsante: coerente col sito (pill oro outline, come il CTA
       secondario della banda #palestra in index.html). */
    var style = document.createElement("style");
    style.textContent =
      ".pdr-salva-wrap{margin:10px 0 4px;}" +
      ".pdr-salva-btn{display:inline-block;padding:10px 16px;min-height:44px;border-radius:999px;" +
      "border:1px solid #FBBF24;background:transparent;color:#FBBF24;" +
      "font-weight:700;font-size:.92rem;cursor:pointer;font-family:inherit;}" +
      ".pdr-salva-btn:hover{background:rgba(251,191,36,.12);}" +
      ".pdr-salva-btn.salvato{border-color:#4ADE80;color:#4ADE80;}" +
      ".pdr-salva-btn.salvato:hover{background:rgba(74,222,128,.12);}" +
      ".pdr-salva-nota{margin-left:10px;font-size:.9rem;color:#CBD5E1;}";
    document.head.appendChild(style);

    var wrap = document.createElement("div");
    wrap.className = "pdr-salva-wrap";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pdr-salva-btn";
    var nota = document.createElement("span");
    nota.className = "pdr-salva-nota";
    nota.setAttribute("role", "status");
    wrap.appendChild(btn);
    wrap.appendChild(nota);
    /* Copertina (SW v97): se la pagina ha una .pdr-cover, il pulsante
       "Salva articolo" va dopo la copertina, non tra H1 e copertina. */
    var anchor = document.querySelector(".pdr-cover") || h1;
    anchor.insertAdjacentElement("afterend", wrap);

    function aggiorna() {
      var salvato = isSalvato();
      btn.classList.toggle("salvato", salvato);
      btn.textContent = salvato ? PDR_I18N.t("save.btn.saved") : PDR_I18N.t("save.btn");
      btn.setAttribute("aria-pressed", salvato ? "true" : "false");
      btn.setAttribute("aria-label", salvato ? PDR_I18N.t("save.aria.remove") : PDR_I18N.t("save.aria.save"));
      if (!salvato) nota.textContent = "";
    }

    btn.addEventListener("click", function () {
      var lista = leggi();
      var i = -1;
      for (var k = 0; k < lista.length; k++) {
        if (lista[k] && lista[k].url === url) { i = k; break; }
      }
      if (i !== -1) {
        lista.splice(i, 1);
        scrivi(lista);
        nota.textContent = PDR_I18N.t("save.note.removed");
      } else {
        if (lista.length >= MAX) {
          nota.textContent = PDR_I18N.t("save.note.max");
          return;
        }
        lista.unshift({ url: url, titolo: titoloPagina(), data: dataOdierna() });
        scrivi(lista);
        nota.textContent = PDR_I18N.t("save.note.saved");
      }
      aggiorna();
    });

    aggiorna();
    document.addEventListener("pdr:langchange", function () { aggiorna(); });
  } catch (e) { /* il pulsante resta assente, la pagina funziona comunque */ }
})();

/* Clic verso l'iscrizione alla newsletter (Umami, SW v105): un solo listener
   delegato per tutte le ancore Steady del sito (13 in 8 pagine). Umami è fuori
   dal consenso per design dichiarato (privacy-cookie.html:226), quindi niente
   gating. L'iframe Steady incorporato NON è tracciabile (dominio diverso):
   qui si conta solo il clic verso la pagina Steady. */
document.addEventListener("click", function (e) {
  try {
    var t = e.target && e.target.closest ? e.target.closest('a[href*="steady.page"]') : null;
    if (t && window.umami) window.umami.track('newsletter-click');
  } catch (err) { /* il clic resta funzionante comunque */ }
});
