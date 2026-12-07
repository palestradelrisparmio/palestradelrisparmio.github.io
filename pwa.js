(function () {
  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/service-worker.js")
        .catch(function (error) {
          console.error("Registrazione del service worker non riuscita:", error);
        });
    });
  }

  var installButton = document.getElementById("installApp");
  var installInstructions = document.getElementById("installInstructions");
  if (!installButton || !installInstructions) return;

  var deferredPrompt = null;
  var standalone = window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  if (standalone) installButton.hidden = true;

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferredPrompt = event;
  });

  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    installButton.hidden = true;
  });

  installButton.addEventListener("click", async function () {
    if (!deferredPrompt) {
      installInstructions.open = true;
      installInstructions.querySelector("summary").focus();
      return;
    }

    try {
      deferredPrompt.prompt();
      var choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (choice.outcome === "accepted") {
        installButton.hidden = true;
      } else {
        installInstructions.open = true;
      }
    } catch (error) {
      deferredPrompt = null;
      console.error("Richiesta di installazione non riuscita:", error);
      installInstructions.open = true;
    }
  });
})();
