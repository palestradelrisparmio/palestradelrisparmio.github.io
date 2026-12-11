(function () {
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
})();

/* Barra di avanzamento lettura (v21): creata qui, stilata in articolo.css / index.html. */
(function () {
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
})();
