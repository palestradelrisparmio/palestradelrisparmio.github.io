(function () {
  "use strict";
  var dateNode = document.getElementById("homeDate");
  var timeNode = document.getElementById("homeTime");
  var weatherButton = document.getElementById("weatherButton");
  var weatherStatus = document.getElementById("weatherStatus");
  var weatherCredit = document.getElementById("weatherCredit");

  function updateClock() {
    var now = new Date();
    dateNode.textContent = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
    timeNode.textContent = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now);
    timeNode.dateTime = now.toISOString();
  }
  updateClock();
  window.setInterval(updateClock, 1000);

  function weatherDescription(code) {
    if (code === 0) return "sereno";
    if ([1, 2].includes(code)) return "poco nuvoloso";
    if (code === 3) return "coperto";
    if ([45, 48].includes(code)) return "nebbia";
    if ([51, 53, 55, 56, 57].includes(code)) return "pioviggine";
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "pioggia";
    if ([71, 73, 75, 77, 85, 86].includes(code)) return "neve";
    if ([95, 96, 99].includes(code)) return "temporale";
    return "condizioni variabili";
  }

  weatherButton.addEventListener("click", function () {
    if (document.documentElement.dataset.externalContent !== "allowed") {
      var customize = document.getElementById("privacyCustomize");
      if (customize) customize.click();
      weatherStatus.textContent = "Per usare il meteo abilita i contenuti esterni nelle preferenze.";
      return;
    }
    if (!navigator.geolocation) {
      weatherStatus.textContent = "La geolocalizzazione non è disponibile in questo browser.";
      return;
    }
    weatherButton.disabled = true;
    weatherStatus.textContent = "Richiesta della posizione…";
    navigator.geolocation.getCurrentPosition(function (position) {
      var latitude = position.coords.latitude;
      var longitude = position.coords.longitude;
      weatherStatus.textContent = "Carico le previsioni per la tua posizione…";
      var url = "https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(latitude) + "&longitude=" + encodeURIComponent(longitude) + "&current=temperature_2m,apparent_temperature,weather_code&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto";
      fetch(url).then(function (response) {
        if (!response.ok) throw new Error("meteo non disponibile");
        return response.json();
      }).then(function (data) {
        var current = data.current;
        var high = data.daily && data.daily.temperature_2m_max && data.daily.temperature_2m_max[0];
        var low = data.daily && data.daily.temperature_2m_min && data.daily.temperature_2m_min[0];
        weatherStatus.textContent = weatherDescription(current.weather_code) + ", " + Math.round(current.temperature_2m) + "°C (percepiti " + Math.round(current.apparent_temperature) + "°C); oggi " + Math.round(low) + "° / " + Math.round(high) + "°.";
        weatherCredit.hidden = false;
        weatherButton.textContent = "Aggiorna il meteo";
      }).catch(function () {
        weatherStatus.textContent = "Previsioni non disponibili al momento. Riprova più tardi.";
      }).finally(function () { weatherButton.disabled = false; });
    }, function () {
      weatherStatus.textContent = "Posizione non condivisa o non disponibile. Puoi riprovare quando vuoi.";
      weatherButton.disabled = false;
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
  });

  var newsList = document.getElementById("economicNews");
  var newsUpdated = document.getElementById("newsUpdated");
  var newsDialog = document.getElementById("newsDialog");
  var newsDialogTitle = document.getElementById("newsDialogTitle");
  var newsDialogMeta = document.getElementById("newsDialogMeta");
  var newsDialogSource = document.getElementById("newsDialogSource");
  var newsDialogClose = document.getElementById("newsDialogClose");
  fetch("/news.json", { cache: "no-store" }).then(function (response) {
    if (!response.ok) throw new Error("notizie non disponibili");
    return response.json();
  }).then(function (data) {
    var stories = Array.isArray(data.stories) ? data.stories : [];
    if (!stories.length) {
      newsList.innerHTML = "<p class=\"youtube-status\">Al momento non ci sono articoli che superano i controlli di accessibilità gratuita e completezza.</p>";
      return;
    }
    var cards = stories.slice(0, 12).map(function (story) {
      var card = document.createElement("article");
      card.className = "news-card";
      var meta = document.createElement("div");
      meta.className = "news-meta";
      var source = document.createElement("span");
      source.className = "news-source";
      source.textContent = story.source;
      var time = document.createElement("time");
      var published = new Date(story.published);
      time.dateTime = published.toISOString();
      time.textContent = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(published);
      meta.append(source, time);
      var link = document.createElement("button");
      link.type = "button";
      link.className = "news-open";
      link.textContent = story.title;
      link.addEventListener("click", function () {
        newsDialogTitle.textContent = story.title;
        newsDialogMeta.textContent = story.source + " · " + new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeStyle: "short" }).format(published);
        newsDialogSource.href = story.url;
        newsDialogSource.textContent = "Leggi la notizia sul sito originale ↗";
        newsDialog.showModal();
      });
      var sourceLink = document.createElement("a");
      sourceLink.href = story.sourceInfo;
      sourceLink.target = "_blank";
      sourceLink.rel = "noopener noreferrer";
      sourceLink.textContent = "Feed e condizioni della fonte ↗";
      card.append(meta, link, sourceLink);
      return card;
    });
    newsList.replaceChildren.apply(newsList, cards);
    if (data.updated) newsUpdated.textContent = "Aggiornato " + new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeStyle: "short" }).format(new Date(data.updated)) + ". Gli articoli sono selezionati automaticamente; verifica sempre la pagina originale.";
  }).catch(function () {
    newsList.innerHTML = "<p class=\"youtube-status\">Le notizie non sono disponibili al momento.</p>";
  });

  if (newsDialog && newsDialogClose) {
    newsDialogClose.addEventListener("click", function () { newsDialog.close(); });
    newsDialog.addEventListener("click", function (event) {
      if (event.target === newsDialog) newsDialog.close();
    });
  }
})();
