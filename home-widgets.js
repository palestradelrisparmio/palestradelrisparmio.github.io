(function () {
  "use strict";
  var dateNode = document.getElementById("homeDate");
  var timeNode = document.getElementById("homeTime");
  var weatherButton = document.getElementById("weatherButton");
  var weatherStatus = document.getElementById("weatherStatus");
  var weatherIcon = document.getElementById("weatherIcon");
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

  function weatherSymbol(code) {
    if (code === 0) return "☀️";
    if ([1, 2].includes(code)) return "🌤️";
    if (code === 3) return "☁️";
    if ([45, 48].includes(code)) return "🌫️";
    if ([51, 53, 55, 56, 57].includes(code)) return "🌦️";
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "🌧️";
    if ([71, 73, 75, 77, 85, 86].includes(code)) return "❄️";
    if ([95, 96, 99].includes(code)) return "⛈️";
    return "🌡️";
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
        weatherIcon.textContent = weatherSymbol(current.weather_code);
        weatherIcon.setAttribute("aria-label", weatherDescription(current.weather_code));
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

  var dailyTicker = document.getElementById("dailyTicker");
  var tickerTrack = document.getElementById("dailyTickerTrack");
  var tickerToggle = document.getElementById("tickerToggle");
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function fetchJson(url) {
    return fetch(url, { cache: "no-store" }).then(function (response) {
      if (!response.ok) throw new Error("feed non disponibile");
      return response.json();
    });
  }

  function addTickerLink(group, kind, title, url, source, dateLabel, license) {
    var link = document.createElement("a");
    link.className = "ticker-item";
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    var label = document.createElement("span");
    label.className = "ticker-kind";
    label.textContent = kind + " · " + source;
    var text = document.createElement("span");
    text.textContent = title;
    link.append(label, text);
    if (dateLabel) {
      var date = document.createElement("time");
      date.className = "ticker-separator";
      date.textContent = dateLabel;
      link.appendChild(date);
    }
    group.appendChild(link);
    if (license === "CC BY 4.0") {
      var licenseLink = document.createElement("a");
      licenseLink.className = "ticker-license";
      licenseLink.href = "https://creativecommons.org/licenses/by/4.0/";
      licenseLink.target = "_blank";
      licenseLink.rel = "noopener noreferrer";
      licenseLink.textContent = "CC BY 4.0";
      licenseLink.title = "Licenza Creative Commons Attribuzione 4.0";
      group.appendChild(licenseLink);
    }
  }

  Promise.allSettled([fetchJson("/news.json"), fetchJson("/agenda.json")]).then(function (results) {
    var news = results[0].status === "fulfilled" && Array.isArray(results[0].value.stories) ? results[0].value.stories : [];
    var events = results[1].status === "fulfilled" && Array.isArray(results[1].value.events) ? results[1].value.events : [];
    var group = document.createElement("div");
    group.className = "ticker-group";
    var today = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", day: "numeric", month: "short" }).format(new Date());

    events.slice(0, 4).forEach(function (event) {
      var starts = new Date(event.starts);
      if (!Number.isFinite(starts.getTime()) || !event.title || !event.url) return;
      var day = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", day: "numeric", month: "short" }).format(starts);
      var timeLabel = event.allDay ? "tutto il giorno" : new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" }).format(starts);
      addTickerLink(group, "Evento", event.title, event.url, event.source || "Istat", day === today ? "oggi · " + timeLabel : day + " · " + timeLabel, event.license);
    });
    news.slice(0, 5).forEach(function (story) {
      if (!story.title || !story.url) return;
      addTickerLink(group, "News", story.title, story.url, story.source || "Fonte", "", story.license);
    });

    if (!group.childElementCount) {
      var empty = document.createElement("span");
      empty.className = "ticker-item";
      empty.textContent = "Nessun evento o aggiornamento disponibile al momento.";
      group.appendChild(empty);
      tickerToggle.disabled = true;
      tickerTrack.replaceChildren(group);
      return;
    }

    tickerTrack.replaceChildren(group);
    if (!reduceMotion) {
      var duplicate = group.cloneNode(true);
      duplicate.setAttribute("aria-hidden", "true");
      duplicate.inert = true;
      tickerTrack.appendChild(duplicate);
    } else {
      dailyTicker.classList.add("is-paused");
      tickerToggle.textContent = "Movimento ridotto";
      tickerToggle.disabled = true;
      tickerToggle.title = "Lo scorrimento automatico rispetta la preferenza di movimento ridotto del browser.";
    }
  });

  tickerToggle.addEventListener("click", function () {
    var paused = dailyTicker.classList.toggle("is-paused");
    tickerToggle.setAttribute("aria-pressed", String(paused));
    tickerToggle.textContent = paused ? "Riprendi" : "Pausa";
  });

  var newsList = document.getElementById("economicNews");
  var newsUpdated = document.getElementById("newsUpdated");
  var newsDialog = document.getElementById("newsDialog");
  var newsDialogTitle = document.getElementById("newsDialogTitle");
  var newsDialogMeta = document.getElementById("newsDialogMeta");
  var newsDialogAttribution = document.getElementById("newsDialogAttribution");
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
    var cards = stories.slice(0, 9).map(function (story) {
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
        newsDialogAttribution.textContent = story.license
          ? "Titolo riprodotto con attribuzione secondo la licenza " + story.license + ". Consulta la fonte per il contenuto completo."
          : "Il titolo è mostrato con attribuzione alla testata. Per leggere il testo completo consulta la pagina originale.";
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
