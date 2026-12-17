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
    toggle.setAttribute("aria-label", "Mostra i controlli di accessibilità e privacy");
    toggle.textContent = "Aa";
    document.body.appendChild(toggle);
    document.documentElement.classList.add("has-floating-toggle");

    function setOpen(open) {
      document.body.classList.toggle("floating-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Nascondi i controlli di accessibilità e privacy" : "Mostra i controlli di accessibilità e privacy");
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
