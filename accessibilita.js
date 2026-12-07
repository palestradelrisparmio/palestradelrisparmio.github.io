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
