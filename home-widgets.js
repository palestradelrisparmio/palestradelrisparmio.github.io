(function () {
  "use strict";
  var dateNode = document.getElementById("homeDate");
  var timeNode = document.getElementById("homeTime");
  var weatherButton = document.getElementById("weatherButton");
  var weatherStatus = document.getElementById("weatherStatus");
  var weatherIcon = document.getElementById("weatherIcon");
  var weatherCredit = document.getElementById("weatherCredit");
  var weatherDetails = document.createElement("div");
  weatherDetails.className = "wx-details";
  weatherDetails.id = "weatherDetails";
  if (weatherButton && weatherButton.parentElement) weatherButton.parentElement.appendChild(weatherDetails);

  // Widget meteo animato: CSS iniettato qui, così non serve modificare index.html.
  // Le animazioni sono solo CSS, rispettano prefers-reduced-motion e non
  // aggiungono librerie né richieste esterne: i dati restano quelli di Open-Meteo.
  var weatherStyle = document.createElement("style");
  weatherStyle.textContent = [
    ".weather-result .weather-icon{display:inline-flex;width:52px;height:52px;min-width:52px;flex:0 0 auto;vertical-align:middle;font-size:0;line-height:0}",
    ".weather-result .weather-icon svg{width:52px;height:52px;overflow:visible}",
    ".home-clock{display:grid;grid-template-columns:1fr auto;grid-template-areas:\"time weather\" \"ticker ticker\";align-items:center;gap:12px 18px}",
    ".home-clock-time{grid-area:time}",
    ".home-ticker{grid-area:ticker;min-width:0;border-top:1px solid rgba(255,255,255,.12);padding-top:10px}",
    ".home-weather{grid-area:weather;display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px;background:rgba(74,222,128,.08);border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:10px 14px;justify-items:stretch}",
    ".home-weather button{order:2;flex:0 0 auto}",
    ".weather-result{order:1;flex:1 1 200px;max-width:340px;margin:0}",
    ".home-weather-status{display:grid;gap:2px;max-width:300px;text-align:left;overflow-wrap:break-word}",
    ".wx-temp{display:block;font-size:1.55rem;font-weight:800;line-height:1.1;color:#fff}",
    ".wx-cond{display:block;font-size:.82rem;line-height:1.35}",
    ".home-weather-credit{order:4;flex-basis:100%;text-align:right;margin:0}",
    ".home-weather{min-width:min(560px,100%)}",
    ".wx-details{order:3;flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;border-top:1px solid rgba(255,255,255,.12);padding-top:10px;font-size:.82rem;color:#cbd5e1}",
    ".wx-chip{white-space:nowrap}",
    ".wx-hours{display:flex;gap:16px;flex-wrap:wrap;margin-left:auto}",
    ".wx-hour{display:grid;justify-items:center;gap:2px;min-width:52px;text-align:center;font-size:.78rem;color:#cbd5e1}",
    ".wx-hour strong{font-size:.85rem;color:#fff}",
    ".wx-hour-icon{display:inline-flex;width:28px;height:28px}",
    ".wx-hour-icon svg{width:28px;height:28px;overflow:visible}",
    "@media (max-width:720px){.home-clock{grid-template-columns:1fr;grid-template-areas:\"time\" \"weather\" \"ticker\"}.home-weather{width:100%}}",
    ".wx-sun-rays{transform-box:fill-box;transform-origin:center;animation:pdr-sun-spin 10s linear infinite}",
    ".wx-sun-core{transform-box:fill-box;transform-origin:center;animation:pdr-sun-pulse 2.5s ease-in-out infinite}",
    ".wx-cloud,.wx-cloud-slow,.wx-drop,.wx-flake,.wx-fog,.wx-bolt{transform-box:fill-box}",
    ".wx-cloud{animation:pdr-drift 4s ease-in-out infinite}",
    ".wx-cloud-slow{animation:pdr-drift 6s ease-in-out infinite}",
    ".wx-drop{animation:pdr-rain 1.2s ease-in infinite}",
    ".wx-drop:nth-child(2){animation-delay:.4s}",
    ".wx-drop:nth-child(3){animation-delay:.8s}",
    ".wx-flake{animation:pdr-snow 2s linear infinite}",
    ".wx-flake:nth-child(2){animation-delay:.65s}",
    ".wx-flake:nth-child(3){animation-delay:1.3s}",
    ".wx-fog{animation:pdr-fog 3.5s ease-in-out infinite}",
    ".wx-bolt{animation:pdr-flash 2s ease-in-out infinite}",
    "@keyframes pdr-sun-spin{to{transform:rotate(360deg)}}",
    "@keyframes pdr-sun-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}",
    "@keyframes pdr-drift{0%,100%{transform:translateX(0)}50%{transform:translateX(4px)}}",
    "@keyframes pdr-rain{0%{transform:translateY(0);opacity:0}30%{opacity:1}100%{transform:translateY(8px);opacity:0}}",
    "@keyframes pdr-snow{0%{transform:translateY(0) rotate(0deg);opacity:0}30%{opacity:1}100%{transform:translateY(8px) rotate(120deg);opacity:0}}",
    "@keyframes pdr-fog{0%,100%{transform:translateX(-3px);opacity:.6}50%{transform:translateX(3px);opacity:1}}",
    "@keyframes pdr-flash{0%,55%,100%{opacity:0}60%,70%{opacity:1}}",
    "@media (prefers-reduced-motion: reduce){.weather-icon svg *{animation:none !important}}"
  ].join("\n");
  document.head.appendChild(weatherStyle);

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

  function weatherCategory(code) {
    if (code === 0) return "clear";
    if ([1, 2].includes(code)) return "partly";
    if (code === 3) return "overcast";
    if ([45, 48].includes(code)) return "fog";
    if ([51, 53, 55, 56, 57].includes(code)) return "drizzle";
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "rain";
    if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
    if ([95, 96, 99].includes(code)) return "storm";
    return "unknown";
  }

  function weatherScene(code, isDay) {
    var sun = '<g class="wx-sun-rays" stroke="#fbbf24" stroke-width="3" stroke-linecap="round"><line x1="32" y1="6" x2="32" y2="12"/><line x1="32" y1="40" x2="32" y2="46"/><line x1="12" y1="26" x2="18" y2="26"/><line x1="46" y1="26" x2="52" y2="26"/><line x1="18" y1="12" x2="22" y2="16"/><line x1="42" y1="36" x2="46" y2="40"/><line x1="46" y1="12" x2="42" y2="16"/><line x1="18" y1="40" x2="22" y2="36"/></g><circle class="wx-sun-core" cx="32" cy="26" r="10" fill="#fbbf24"/>';
    var moon = '<path d="M40 8a20 20 0 1 0 8 36 16 16 0 0 1-8-36z" fill="#e2e8f0"/>';
    var cloud = '<g class="wx-cloud" fill="#e2e8f0"><ellipse cx="34" cy="42" rx="18" ry="10"/><ellipse cx="24" cy="38" rx="11" ry="8"/><ellipse cx="44" cy="38" rx="11" ry="8"/></g>';
    var cloudSmall = '<g class="wx-cloud-slow" fill="#cbd5e1"><ellipse cx="42" cy="44" rx="13" ry="7"/><ellipse cx="34" cy="41" rx="8" ry="6"/><ellipse cx="49" cy="41" rx="8" ry="6"/></g>';
    var drops = '<g class="wx-drops" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"><line class="wx-drop" x1="24" y1="52" x2="24" y2="58"/><line class="wx-drop" x1="34" y1="52" x2="34" y2="58"/><line class="wx-drop" x1="44" y1="52" x2="44" y2="58"/></g>';
    var flakes = '<g fill="#fff"><circle class="wx-flake" cx="24" cy="52" r="2.5"/><circle class="wx-flake" cx="34" cy="52" r="2.5"/><circle class="wx-flake" cx="44" cy="52" r="2.5"/></g>';
    var fog = '<g class="wx-fog" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"><line x1="18" y1="52" x2="46" y2="52"/><line x1="22" y1="58" x2="50" y2="58"/></g>';
    var bolt = '<path class="wx-bolt" d="M34 48l-6 10h5l-3 10 8-12h-5l3-8z" fill="#fbbf24"/>';
    var category = weatherCategory(code);
    var inner = "";
    if (category === "clear") inner = isDay === 0 ? moon : sun;
    else if (category === "partly") inner = (isDay === 0 ? moon : sun) + cloudSmall;
    else if (category === "overcast") inner = cloud;
    else if (category === "fog") inner = cloud + fog;
    else if (category === "drizzle") inner = cloud + drops;
    else if (category === "rain") inner = cloud + drops;
    else if (category === "snow") inner = cloud + flakes;
    else if (category === "storm") inner = cloud + bolt + drops;
    else inner = cloud;
    return '<svg viewBox="0 0 64 64" role="img" aria-label="' + weatherDescription(code) + '">' + inner + "</svg>";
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
      var url = "https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(latitude) + "&longitude=" + encodeURIComponent(longitude) + "&current=temperature_2m,apparent_temperature,weather_code,is_day,relative_humidity_2m,wind_speed_10m&hourly=temperature_2m,weather_code,precipitation_probability&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto";
      fetch(url).then(function (response) {
        if (!response.ok) throw new Error("meteo non disponibile");
        return response.json();
      }).then(function (data) {
        var current = data.current;
        var high = data.daily && data.daily.temperature_2m_max && data.daily.temperature_2m_max[0];
        var low = data.daily && data.daily.temperature_2m_min && data.daily.temperature_2m_min[0];
        weatherIcon.innerHTML = weatherScene(current.weather_code, current.is_day);
        weatherIcon.setAttribute("aria-label", weatherDescription(current.weather_code));
        weatherStatus.innerHTML = '<span class="wx-temp">' + Math.round(current.temperature_2m) + '°C</span><span class="wx-cond">' + weatherDescription(current.weather_code).charAt(0).toUpperCase() + weatherDescription(current.weather_code).slice(1) + ' · percepiti ' + Math.round(current.apparent_temperature) + '°C · oggi ' + Math.round(low) + '°–' + Math.round(high) + '°</span>';
        var chips = [];
        if (typeof current.wind_speed_10m === "number") chips.push('<span class="wx-chip">Vento ' + Math.round(current.wind_speed_10m) + ' km/h</span>');
        if (typeof current.relative_humidity_2m === "number") chips.push('<span class="wx-chip">Umidità ' + Math.round(current.relative_humidity_2m) + '%</span>');
        var hoursHtml = "";
        if (data.hourly && Array.isArray(data.hourly.time)) {
          var start = 0;
          var nowHour = (current.time || "").slice(0, 13);
          for (var i = 0; i < data.hourly.time.length; i++) {
            if (data.hourly.time[i].slice(0, 13) >= nowHour) { start = i; break; }
            start = i;
          }
          var items = [];
          for (var j = start; j < Math.min(start + 4, data.hourly.time.length); j++) {
            var hh = parseInt(data.hourly.time[j].slice(11, 13), 10);
            var day = (hh >= 7 && hh < 19) ? 1 : 0;
            var prob = data.hourly.precipitation_probability && typeof data.hourly.precipitation_probability[j] === "number" ? data.hourly.precipitation_probability[j] : null;
            items.push('<span class="wx-hour"><span>' + hh + ':00</span><span class="wx-hour-icon">' + weatherScene(data.hourly.weather_code[j], day) + '</span><strong>' + Math.round(data.hourly.temperature_2m[j]) + '°</strong>' + (prob !== null ? '<span>' + prob + '% pioggia</span>' : '') + '</span>');
            if (j === start && prob !== null) chips.push('<span class="wx-chip">Pioggia ' + prob + '%</span>');
          }
          hoursHtml = '<span class="wx-hours">' + items.join("") + '</span>';
        }
        weatherDetails.innerHTML = chips.join("") + hoursHtml;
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
