(function () {
  "use strict";
  var dateNode = document.getElementById("homeDate");
  var timeNode = document.getElementById("homeTime");

  function updateClock() {
    var now = new Date();
    dateNode.textContent = new Intl.DateTimeFormat((window.PDR_I18N ? PDR_I18N.locale() : "it-IT"), { timeZone: "Europe/Rome", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
    timeNode.textContent = new Intl.DateTimeFormat((window.PDR_I18N ? PDR_I18N.locale() : "it-IT"), { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now);
    timeNode.dateTime = now.toISOString();
  }
  updateClock();
  window.setInterval(updateClock, 1000);
  document.addEventListener("pdr:langchange", updateClock);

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

  var lastAgenda = null;
  function buildTicker(events) {
    var group = document.createElement("div");
    group.className = "ticker-group";
    var today = new Intl.DateTimeFormat((window.PDR_I18N ? PDR_I18N.locale() : "it-IT"), { timeZone: "Europe/Rome", day: "numeric", month: "short" }).format(new Date());

    events.slice(0, 8).forEach(function (event) {
      var starts = new Date(event.starts);
      if (!Number.isFinite(starts.getTime()) || !event.title || !event.url) return;
      var day = new Intl.DateTimeFormat((window.PDR_I18N ? PDR_I18N.locale() : "it-IT"), { timeZone: "Europe/Rome", day: "numeric", month: "short" }).format(starts);
      var timeLabel = event.allDay ? PDR_I18N.t("clock.ticker.allday") : new Intl.DateTimeFormat((window.PDR_I18N ? PDR_I18N.locale() : "it-IT"), { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" }).format(starts);
      addTickerLink(group, PDR_I18N.t("clock.ticker.event"), event.title, event.url, event.source || "Istat", day === today ? PDR_I18N.t("clock.ticker.today") + " · " + timeLabel : day + " · " + timeLabel, null);
    });
    if (!group.childElementCount) {
      var empty = document.createElement("span");
      empty.className = "ticker-item";
      empty.textContent = PDR_I18N.t("clock.ticker.empty");
      group.appendChild(empty);
      tickerToggle.disabled = true;
      tickerTrack.replaceChildren(group);
      return;
    }

    tickerTrack.replaceChildren(group);
    var groupWidth = group.offsetWidth || group.scrollWidth || 0;
    if (groupWidth > 0 && !reduceMotion) tickerTrack.style.animationDuration = Math.max(18, Math.min(40, Math.round(groupWidth / 90))) + "s";
    if (!reduceMotion) {
      var duplicate = group.cloneNode(true);
      duplicate.setAttribute("aria-hidden", "true");
      duplicate.inert = true;
      tickerTrack.appendChild(duplicate);
    } else {
      dailyTicker.classList.add("is-paused");
      tickerToggle.textContent = PDR_I18N.t("clock.ticker.reduced");
      tickerToggle.disabled = true;
      tickerToggle.title = PDR_I18N.t("clock.ticker.reduced.title");
    }
  }
  fetchJson("/agenda.json").then(function (data) {
    var events = Array.isArray(data.events) ? data.events : [];
    lastAgenda = events;
    buildTicker(events);
  });
  document.addEventListener("pdr:langchange", function () {
    if (lastAgenda) buildTicker(lastAgenda);
  });

  tickerToggle.addEventListener("click", function () {
    var paused = dailyTicker.classList.toggle("is-paused");
    tickerToggle.setAttribute("aria-pressed", String(paused));
    tickerToggle.textContent = paused ? PDR_I18N.t("clock.ticker.resume") : PDR_I18N.t("clock.ticker.pause");
  });

  // "Cosa cambia per te" dinamico: ogni giorno la voce segue l'agenda Istat
  // già aggiornata dal flusso automatico (agenda.json, ogni 4 ore).
  // Nessuna IA, nessun testo inventato: a ogni tipo di evento corrisponde un
  // commento scritto in anticipo; se oggi non c'è nessun evento, mostra il
  // prossimo in agenda oppure un consiglio a rotazione per giorno dell'anno.
  // Se il caricamento fallisce, resta la voce statica già presente in pagina.
  var cosaCambia = document.getElementById("cosaCambiaContent");
  var COMMENTS = [
    { keys: ["lavor", "occup", "disoccup"], title: "Lavoro: cosa guardare nei dati di oggi", body: "Oggi Istat pubblica i dati sul mercato del lavoro. Se il tasso di disoccupazione sale o gli occupati calano, il segnale per te non è il numero in sé, ma la stabilità del tuo reddito: chi ha un contratto a termine o è autonomo sente prima un rallentamento. In quei momenti il fondo di emergenza viene prima di qualsiasi investimento. Se invece hai un contratto stabile, è il momento di consolidare la riserva, non di allargare le spese fisse.", link: "fondo-emergenza.html", linkText: "Vedi come costruire il fondo di emergenza →" },
    { keys: ["commercio", "import", "export"], title: "Commercio estero: perché ti riguarda", body: "Oggi Istat pubblica i dati sul commercio estero. Import ed export muovono prezzi ed energia, e quindi anche le tue bollette e la spesa. Non serve seguire ogni dato: serve sapere che, quando i prezzi dell'energia salgono, il primo passo è rivedere le spese variabili, non cercare un investimento che li compensi.", link: "risparmiare-o-investire.html", linkText: "Risparmiare o investire? Leggi la guida →" },
    { keys: ["abitazioni"], title: "Case: cosa dicono i prezzi delle abitazioni", body: "Oggi Istat pubblica i prezzi delle abitazioni: quanto costano le case. Se i prezzi salgono, comprare casa costa di più; se scendono, chi vende incassa meno. Un singolo dato non dice se è il momento di comprare o di vendere: quello che conta è il tuo budget, quanto puoi permetterti di rata e la riserva per gli imprevisti.", link: "budget-e-debiti-costosi.html", linkText: "Vedi la guida al budget →" },
    { keys: ["prezzi al consumo", "prezzi alla produzione", "inflaz"], title: "Prezzi: cosa cambia quando l'inflazione si muove", body: "Oggi Istat pubblica i prezzi al consumo. Quando i prezzi salgono, con gli stessi soldi compri meno: è il potere d'acquisto che si assottiglia, e il fondo di emergenza va ricalcolato sulle spese reali, non su quelle di un anno fa. Un aumento dei prezzi non è di per sé un motivo per investire di più, ma è un motivo per rivedere il budget e distinguere spese fisse da spese che puoi tagliare.", link: "glossario.html", linkText: "Rileggi cos'è l'inflazione nel glossario →" },
    { keys: ["costruzioni"], title: "Costruzioni: cosa dice la produzione edilizia", body: "Oggi Istat pubblica i dati sulla produzione nelle costruzioni: quanto costruiscono le imprese edili. Se la produzione cresce, i cantieri lavorano di più; se cala, il settore rallenta e chi lavora in edilizia lo sente per primo: in quei momenti il fondo di emergenza viene prima di qualsiasi investimento.", link: "fondo-emergenza.html", linkText: "Vedi come costruire il fondo di emergenza →" },
    { keys: ["fatturat"], title: "Fatturato: quanto vendono industria e servizi?", body: "Oggi Istat pubblica il fatturato dell'industria e dei servizi: quanto vendono le imprese. Se il fatturato cresce, le imprese vendono di più e l'economia gira; se cala, il giro d'affari si restringe. Per te è un'informazione di contesto, non un segnale per investire: il fatturato delle imprese non dice come sta il tuo stipendio. Quello che conta resta il budget mensile e la riserva per gli imprevisti.", link: "risparmiare-o-investire.html", linkText: "Risparmiare o investire? Leggi la guida →" },
    { keys: ["produzione", "industr"], title: "Produzione: l'economia accelera o frena?", body: "Oggi Istat pubblica i dati sulla produzione. Se la produzione cresce piano o cala, l'economia non accelera: non è un motivo per scommettere su aumenti o bonus, né per cambiare un PAC in corso. Un piano di accumulo regolare ha più senso di una scommessa sul momento giusto, proprio quando i dati sono deboli e incerti.", link: "pac-piano-accumulo.html", linkText: "Vedi la guida al PAC →" },
    { keys: ["pil", "conti nazionali"], title: "PIL: cosa dice della tua situazione", body: "Oggi Istat pubblica i dati sul PIL. Il PIL descrive l'economia nel suo insieme, non il tuo stipendio: può crescere mentre il tuo potere d'acquisto resta fermo. Usalo come contesto, non come segnale per investire. Quello che conta per te resta il budget mensile e la riserva per gli imprevisti.", link: "budget-e-debiti-costosi.html", linkText: "Vedi la guida al budget →" }
  ];
  // Edizione mensile "Cosa cambia" — voci datate (scadenze e cambiamenti),
  // NON legate all'agenda Istat: cosa-cambia.json viene riscritto dal flusso
  // automatico ogni 4 ore, quindi l'edizione vive qui, identica in
  // home-widgets.js e in archivio-cosa-cambia.html. Aggiornare in entrambi.
  var EDIZIONE = [
    { date: "2026-12-29", title: "Buoni fruttiferi postali Premium: la sottoscrizione ha chiuso il 29 dicembre", body: "La sottoscrizione del Buono Premium 4 anni ha chiuso il 29 dicembre 2026: la serie non è più sottoscrivibile. Rendeva il 4,00% lordo (3,52% netto) ed era riservato a chi portava nuova liquidità. Chi lo ha sottoscritto in tempo mantiene le condizioni fino alla scadenza del quarto anno. Per chi cerca un'alternativa, il confronto va fatto con le altre serie di buoni in collocamento e con il conto deposito: tra lordo e netto la differenza è grande.", link: "buoni-fruttiferi-postali.html", linkText: "Leggi la guida ai buoni fruttiferi postali →" },
    { date: "2026-12-23", title: "BCE: dal 23 dicembre il tasso sui depositi è al 2,75%", body: "Dopo il rialzo di 25 punti base del 17 dicembre — il terzo del 2026 — dal 23 dicembre il tasso BCE sui depositi sale al 2,75% (rifinanziamento principale 2,90%, marginale 3,15%). La rata in corso non cambia da sola, ma è il riferimento da cui partono i tassi di mutui e depositi: se stai valutando un mutuo, il TAN medio di ottobre (3,70%) resta il punto di confronto, non il tasso BCE.", link: "mutuo-prima-casa-under-36.html", linkText: "Leggi la guida al mutuo prima casa →" },
    { date: "2026-12-22", title: "Manovra 2027: è legge (Gazzetta Ufficiale n. 302 del 30 dicembre 2026)", body: "Il Senato ha approvato definitivamente la Manovra il 29 dicembre (fiducia 112 voti favorevoli, 66 contrari; voto finale 107-60) e la legge 30 dicembre 2026, n. 242 è pubblicata in Gazzetta Ufficiale n. 302 del 30 dicembre 2026, in vigore dal 1° gennaio 2027. Sono legge la proroga della garanzia Consap al 31 dicembre 2029 (art. 1, commi 2-4), Quota 64 (art. 1, commi 212-221) e il Fondo “Valore nuovi nati” presso l'INPS (art. 1, commi 251-259). La Manovra non tocca deducibilità, TFR o tassazione dei fondi pensione.", link: "mutuo-prima-casa-under-36.html", linkText: "Leggi la guida al mutuo prima casa →" },
    { date: "2026-12-21", title: "Conti deposito: in arrivo le medie ABI di novembre", body: "Le medie ABI di novembre sono attese intorno al 21 dicembre. Le ultime medie note sono quelle di ottobre 2026: depositi vincolati al 2,72% lordo. Su 10.000 euro vincolati un anno a quel tasso, dopo la ritenuta del 26% e il bollo dello 0,20%, restano 181,28 euro netti (1,81% effettivo). Quando escono le medie di novembre questa guida verrà aggiornata: il numero che conta è il netto, non il lordo.", link: "conto-deposito-2027.html", linkText: "Leggi la guida al conto deposito →" },
    { date: "2026-12-20", title: "Modello 730/2027: il modello ufficiale arriva in primavera", body: "Il modello e le istruzioni ufficiali del 730/2027 saranno pubblicati dall'Agenzia delle Entrate nella primavera 2027: fino ad allora le date di dettaglio non sono note. Intanto le regole per i redditi 2026 sono già in vigore: il secondo scaglione IRPEF è sceso dal 35% al 33% (da 28.000 a 50.000 euro), con il 23% fino a 28.000 euro e il 43% oltre 50.000 euro.", link: "modello-730-2027.html", linkText: "Leggi la guida al Modello 730 2027 →" }
  ];
  var TIPS = [
    { title: "Il consiglio di oggi: automatizza un piccolo versamento", body: "Anche 20 o 50 euro al mese, spostati in automatico il giorno dello stipendio, costruiscono l'abitudine prima ancora del capitale. La cifra conta meno della regolarità.", link: "percorso-da-zero.html", linkText: "Inizia dal percorso da zero →" },
    { title: "Il consiglio di oggi: controlla una sola spesa ricorrente", body: "Abbonamenti, app e servizi che si rinnovano da soli sono le uscite più facili da dimenticare. Controllarne uno al mese è un esercizio da dieci minuti che spesso vale più di un aumento di stipendio.", link: "budget-e-debiti-costosi.html", linkText: "Vedi la guida al budget →" },
    { title: "Il consiglio di oggi: il fondo di emergenza non è un investimento", body: "La riserva per gli imprevisti deve stare in uno strumento liquido e accessibile, non in qualcosa che può scendere proprio quando ti serve. Il suo rendimento è la tranquillità, non il guadagno.", link: "fondo-emergenza.html", linkText: "Vedi la guida al fondo di emergenza →" }
  ];
  function escapeHtml(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function commentFor(title) {
    var low = (title || "").toLowerCase();
    for (var i = 0; i < COMMENTS.length; i++) {
      for (var j = 0; j < COMMENTS[i].keys.length; j++) {
        if (low.indexOf(COMMENTS[i].keys[j]) !== -1) return COMMENTS[i];
      }
    }
    return null;
  }
  function renderCosaCambia(dateLabel, sourceTitle, sourceUrl, title, body, link, linkText) {
    return '<article class="glass-card" style="padding:20px 22px">'
      + '<p style="color:var(--muted);font-size:.85rem;margin-bottom:8px"><time>' + escapeHtml(dateLabel) + '</time> · Fonte: <a href="' + sourceUrl + '" target="_blank" rel="noopener noreferrer" style="color:var(--green-light)">' + escapeHtml(sourceTitle) + '</a></p>'
      + '<h3 style="font-size:1.2rem;margin-bottom:10px">' + escapeHtml(title) + '</h3>'
      + '<p style="color:var(--muted);line-height:1.6">' + escapeHtml(body) + '</p>'
      + '<p style="color:var(--muted);line-height:1.6;margin-top:10px"><a href="' + link + '" style="color:var(--green-light)">' + escapeHtml(linkText) + '</a></p>'
      + '</article>';
  }
  function formatItalianDate(isoDate) {
    try {
      return new Intl.DateTimeFormat((window.PDR_I18N ? PDR_I18N.locale() : "it-IT"), { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(isoDate + "T12:00:00Z"));
    } catch (e) { return isoDate; }
  }
  // --- Banda compatta "Cosa cambia per te" ---------------------------------
  // La sezione mostra: voce in evidenza (la prima dell'edizione, la più
  // importante secondo la redazione) con countdown dinamico, timeline
  // grafica delle 5 scadenze e righe compatte; sotto, le ultime 2 notizie
  // Istat come righe compatte. I contenuti non cambiano: stessa EDIZIONE,
  // stessi commenti, stessi link. Solo la presentazione è nuova.
  function todayKeyRome() {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    } catch (e) {
      var d = new Date();
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    }
  }
  function daysUntil(isoDate) {
    var today = new Date(todayKeyRome() + "T12:00:00Z").getTime();
    var target = new Date(String(isoDate || "").slice(0, 10) + "T12:00:00Z").getTime();
    if (!Number.isFinite(today) || !Number.isFinite(target)) return null;
    return Math.round((target - today) / 86400000);
  }
  function countdownLabel(diff) {
    if (diff === null || diff === undefined) return "";
    if (diff < 0) return PDR_I18N.t("cc.countdown.past");
    if (diff === 0) return PDR_I18N.t("cc.countdown.today");
    if (diff === 1) return PDR_I18N.t("cc.countdown.tomorrow");
    return PDR_I18N.t("cc.countdown.days", { n: diff });
  }
  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  // --- Riga rituale "primo lunedì: check-up" (sotto "Il tuo prossimo
  // allenamento", #nwCheckupRituale in index.html) -------------------------
  // Riusa todayKeyRome() / daysUntil() / countdownLabel() della banda
  // "Cosa cambia" e il chip .cc-countdown già in pagina. Nessun CSS nuovo:
  // il giorno stesso il link diventa un pulsante .btn-primary (verde).
  function primoLunedi(y, m) { /* m: 0-11; primo lunedì del mese */
    var d = new Date(Date.UTC(y, m, 1, 12));
    var dow = (d.getUTCDay() + 6) % 7; /* lunedì = 0, stesso idioma di lunediCorrente() */
    return new Date(Date.UTC(y, m, 1 + ((7 - dow) % 7), 12));
  }
  function prossimoCheckupISO() { /* "AAAA-MM-GG" del primo lunedì corrente o successivo */
    var oggi = todayKeyRome();
    var n = new Date();
    var t = primoLunedi(n.getFullYear(), n.getMonth());
    if (t.toISOString().slice(0, 10) < oggi)
      t = primoLunedi(n.getMonth() === 11 ? n.getFullYear() + 1 : n.getFullYear(), (n.getMonth() + 1) % 12);
    return t.toISOString().slice(0, 10);
  }
  function formatRitualDate(isoDate) { /* "4 gennaio 2027" nella lingua corrente, senza giorno della settimana (il "lunedì" è già nella chiave ritual.done) */
    try {
      return new Intl.DateTimeFormat((window.PDR_I18N ? PDR_I18N.locale() : "it-IT"), { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(isoDate + "T12:00:00Z"));
    } catch (e) { return isoDate; }
  }
  function checkupFattoQuestoMese() {
    try {
      var v = JSON.parse(localStorage.getItem("pdr-checkup-v1") || "null");
      if (!v || !Array.isArray(v.storico)) return false;
      var chiave = todayKeyRome().slice(0, 7);
      for (var i = 0; i < v.storico.length; i++) {
        if (v.storico[i] && v.storico[i].chiave === chiave) return true;
      }
    } catch (e) {}
    return false;
  }
  var nwRituale = document.getElementById("nwCheckupRituale");
  function renderCheckupRituale() {
    if (!nwRituale || !window.PDR_I18N) return;
    var iso = prossimoCheckupISO();
    var diff = daysUntil(iso);
    if (diff === null) return;
    var target = new Date(iso + "T12:00:00Z");
    var oggi = new Date(todayKeyRome() + "T12:00:00Z");
    var meseCorrente = PDR_I18N.monthName(oggi);
    var chip, testo, cta;
    if (checkupFattoQuestoMese()) {
      /* Già fatto: il conto alla rovescia punta al primo lunedì del mese
         successivo; la frase parla del mese appena chiuso. */
      var y = oggi.getUTCFullYear(), m = oggi.getUTCMonth();
      target = primoLunedi(m === 11 ? y + 1 : y, (m + 1) % 12);
      iso = target.toISOString().slice(0, 10);
      diff = daysUntil(iso);
      chip = capFirst(countdownLabel(diff));
      testo = PDR_I18N.t("ritual.done", { mese: meseCorrente, data: formatRitualDate(iso), label: countdownLabel(diff) });
      cta = '<a href="checkup-mensile.html">' + escapeHtml(PDR_I18N.t("ritual.cta.review", { mese: meseCorrente })) + '</a>';
      nwRituale.innerHTML = '<span class="cc-countdown">' + escapeHtml(chip) + '</span> ' + escapeHtml(testo) + ' · ' + cta;
      return;
    }
    var meseTarget = PDR_I18N.monthName(target);
    if (diff === 0) {
      chip = capFirst(countdownLabel(0));
      testo = PDR_I18N.t("ritual.today");
      cta = '<a class="btn btn-primary btn-sm" href="checkup-mensile.html">' + escapeHtml(PDR_I18N.t("ritual.cta.today", { mese: meseTarget })) + '</a>';
      nwRituale.innerHTML = '<span class="cc-countdown is-today">' + escapeHtml(chip) + '</span> ' + escapeHtml(testo) + ' · ' + cta;
      return;
    }
    chip = capFirst(countdownLabel(diff));
    testo = PDR_I18N.t("ritual.next", { label: countdownLabel(diff) });
    cta = '<a href="checkup-mensile.html">' + escapeHtml(PDR_I18N.t("ritual.cta", { mese: meseTarget })) + '</a>';
    nwRituale.innerHTML = '<span class="cc-countdown">' + escapeHtml(chip) + '</span> ' + escapeHtml(testo) + ' · ' + cta;
  }
  renderCheckupRituale();
  document.addEventListener("pdr:langchange", renderCheckupRituale);
  function shortDayMonth(isoDate) {
    try {
      return new Intl.DateTimeFormat((window.PDR_I18N ? PDR_I18N.locale() : "it-IT"), { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(isoDate + "T12:00:00Z")).replace(".", "");
    } catch (e) { return isoDate; }
  }
  function shortTitle(title) {
    var head = String(title || "").split(":")[0].trim();
    if (head.length >= 10) return head;
    return String(title || "");
  }
  function firstSentence(body, maxLen) {
    var s = String(body || "");
    var cut = s.indexOf(". ");
    var first = cut === -1 ? s : s.slice(0, cut + 1);
    if (first.length > maxLen) {
      var t = first.slice(0, maxLen);
      var sp = t.lastIndexOf(" ");
      first = (sp > 40 ? t.slice(0, sp) : t) + " …";
    }
    return first;
  }
  // Icona per voce dell'edizione, per parola chiave di titolo/link.
  // Simboli esistenti di illustrazioni.svg; se nessuno corrisponde,
  // l'icona neutra "articles". La regola è per parole chiave, non per
  // posizione: resta valida quando cambia l'edizione.
  function editionIcon(ed) {
    var t = ((ed.title || "") + " " + (ed.link || "")).toLowerCase();
    if (t.indexOf("buoni") !== -1) return "buoni";
    if (t.indexOf("730") !== -1) return "730";
    if (t.indexOf("conti deposito") !== -1 || t.indexOf("conto-deposito") !== -1) return "conto-deposito";
    if (t.indexOf("bce") !== -1) return "growth";
    if (t.indexOf("manovra") !== -1) return "budget";
    return "articles";
  }
  function renderCcBand(entries) {
    var today = todayKeyRome();
    var lead = EDIZIONE[0];
    var leadDiff = lead ? daysUntil(lead.date) : null;
    var leadPast = leadDiff !== null && leadDiff < 0;
    var leadNote = lead ? firstSentence(lead.body, 140) : "";
    var html = '<div class="cc-band glass-card">';
    var leadDate = lead ? new Date(lead.date + "T12:00:00Z") : null;
    var nextDate = leadDate ? new Date(Date.UTC(leadDate.getUTCFullYear(), leadDate.getUTCMonth() + 1, 1)) : null;
    html += '<p class="cc-edition">' + escapeHtml(PDR_I18N.t("cc.edition", { month: leadDate ? PDR_I18N.monthName(leadDate) : "", year: leadDate ? leadDate.getUTCFullYear() : "", nextMonth: nextDate ? PDR_I18N.monthName(nextDate) : "", nextYear: nextDate ? nextDate.getUTCFullYear() : "" })) + '</p>';
    // Voce in evidenza: prima dell'edizione, con countdown dinamico.
    if (lead) {
      var chipClass = leadPast ? " is-past" : (leadDiff === 0 ? " is-today" : "");
      html += '<div class="cc-feature' + (leadPast ? ' is-past' : '') + '">'
        + '<svg class="cc-feature-ico" viewBox="0 0 160 110" aria-hidden="true"><use href="illustrazioni.svg#' + editionIcon(lead) + '"></use></svg>'
        + '<span class="cc-countdown' + chipClass + '">' + escapeHtml(capFirst(countdownLabel(leadDiff))) + '</span>'
        + '<h3>' + escapeHtml(lead.title) + '</h3>'
        + (leadNote ? '<p>' + escapeHtml(leadNote) + '</p>' : '')
        + '<a href="' + escapeHtml(lead.link) + '">' + escapeHtml(lead.linkText) + '</a>'
        + '</div>';
    }
    // Timeline grafica, in ordine cronologico.
    var chrono = EDIZIONE.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var currentIdx = -1;
    for (var ti = 0; ti < chrono.length; ti++) { if (String(chrono[ti].date) >= today) { currentIdx = ti; break; } }
    html += '<div class="cc-timeline" role="list" aria-label="' + escapeHtml(PDR_I18N.t("cc.timeline.label", { month: leadDate ? PDR_I18N.monthName(leadDate) : "", year: leadDate ? leadDate.getUTCFullYear() : "" })) + '">';
    for (var i = 0; i < chrono.length; i++) {
      var ed = chrono[i];
      var past = String(ed.date) < today;
      var isCurrent = i === currentIdx;
      var tag = "";
      if (isCurrent) tag = String(ed.date) === today ? PDR_I18N.t("cc.timeline.today") : PDR_I18N.t("cc.timeline.next");
      html += '<a class="cc-tl-item' + (past ? ' is-past' : '') + (isCurrent ? ' is-current' : '') + '" role="listitem" href="' + escapeHtml(ed.link) + '" title="' + escapeHtml(shortTitle(ed.title)) + '">'
        + '<span class="cc-tl-tag">' + escapeHtml(tag) + '</span>'
        + '<span class="cc-tl-dot"></span>'
        + '<span class="cc-tl-date">' + escapeHtml(shortDayMonth(ed.date)) + '</span>'
        + '</a>';
    }
    html += '</div>';
    // Righe compatte, nell'ordine dell'edizione (voce principale prima).
    html += '<ul class="cc-rows">';
    for (var ei = 0; ei < EDIZIONE.length; ei++) {
      var e2 = EDIZIONE[ei];
      var ePast = String(e2.date) < today;
      var eCurrent = currentIdx >= 0 && e2 === chrono[currentIdx];
      html += '<li><a class="cc-row' + (ePast ? ' is-past' : '') + (eCurrent ? ' is-current' : '') + '" href="' + escapeHtml(e2.link) + '">'
        + '<svg class="cc-ico" viewBox="0 0 160 110" aria-hidden="true"><use href="illustrazioni.svg#' + editionIcon(e2) + '"></use></svg>'
        + '<span class="cc-chip">' + escapeHtml(shortDayMonth(e2.date)) + '</span>'
        + '<span class="cc-row-title">' + escapeHtml(shortTitle(e2.title)) + '</span>'
        + '<span class="cc-arrow" aria-hidden="true">→</span>'
        + '</a></li>';
    }
    html += '</ul>';
    // Notizie Istat: righe compatte, stesso commento della scheda grande.
    var seenTitles = {};
    var istat = "";
    for (var k = 0; k < entries.length && k < 2; k++) {
      var entry = entries[k];
      var c = commentFor(entry.title);
      var title = c ? c.title : "Istat pubblica: " + entry.title;
      var seenCount = seenTitles[title] || 0;
      seenTitles[title] = seenCount + 1;
      if (seenCount > 0) { title += " — " + String(entry.title || "").split(" | ")[0]; }
      var link = c ? c.link : "fondo-emergenza.html";
      istat += '<div class="cc-istat-row">'
        + '<svg class="cc-ico" viewBox="0 0 160 110" aria-hidden="true"><use href="illustrazioni.svg#tools"></use></svg>'
        + '<span class="cc-chip">' + escapeHtml(shortDayMonth(entry.date) + " " + String(entry.date || "").slice(0, 4)) + '</span>'
        + '<a class="cc-istat-title" href="' + escapeHtml(link) + '">' + escapeHtml(title) + ' <span aria-hidden="true">→</span></a>'
        + '<a class="cc-istat-source" href="' + escapeHtml(entry.url || "https://www.istat.it/") + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(PDR_I18N.t("cc.istat.source")) + '</a>'
        + '</div>';
    }
    if (istat) html += '<div class="cc-istat"><p class="cc-istat-label">' + escapeHtml(PDR_I18N.t("cc.istat.label")) + '</p>' + istat + '</div>';
    html += '</div>';
    cosaCambia.innerHTML = html;
  }
  // Rende la banda compatta dell'edizione mensile e fino a 2 voci
  // dell'archivio (le più recenti per prime). Stesso commento che usava
  // la voce singola: dipende solo dal tipo di evento.
  var lastEntries = null;
  function renderCosaCambiaList(entries) {
    lastEntries = entries;
    renderCcBand(entries);
  }
  document.addEventListener("pdr:langchange", function () {
    if (lastEntries) renderCcBand(lastEntries);
  });
  function commentPriority(title) {
    var c = commentFor(title);
    return c ? COMMENTS.indexOf(c) : COMMENTS.length;
  }
  if (cosaCambia) {
    // Prima l'archivio: la scheda dell'edizione mensile e le ultime
    // 2 voci restano in sezione, le altre vivono nella pagina
    // archivio-cosa-cambia.html.
    fetchJson("/cosa-cambia.json").then(function (data) {
      var entries = Array.isArray(data.entries) ? data.entries.slice() : [];
      if (!entries.length) throw new Error("empty archive");
      entries.sort(function (a, b) {
        var d = String(b.date || "").localeCompare(String(a.date || ""));
        return d !== 0 ? d : commentPriority(a.title) - commentPriority(b.title);
      });
      renderCosaCambiaList(entries);
    }).catch(function () {
      // Archivio non ancora disponibile: voce del giorno dall'agenda.
      return fetchJson("/agenda.json").then(function (data) {
      var events = Array.isArray(data.events) ? data.events.slice() : [];
      if (!events.length) return;
      events.sort(function (a, b) { return String(a.starts || "").localeCompare(String(b.starts || "")); });
      var today = new Intl.DateTimeFormat((window.PDR_I18N ? PDR_I18N.locale() : "it-IT"), { timeZone: "Europe/Rome", day: "numeric", month: "long", year: "numeric" }).format(new Date());
      var todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      var todays = events.filter(function (ev) { return String(ev.starts || "").slice(0, 10) === todayKey; });
      var chosen = null;
      for (var ci = 0; ci < COMMENTS.length && !chosen; ci++) {
        for (var ti = 0; ti < todays.length; ti++) {
          if (commentFor(todays[ti].title) === COMMENTS[ci]) { chosen = todays[ti]; break; }
        }
      }
      if (!chosen && todays.length) chosen = todays[0];
      if (chosen) {
        var c = commentFor(chosen.title);
        if (c) {
          cosaCambia.innerHTML = renderCosaCambia(today, chosen.title, chosen.url || "https://www.istat.it/", c.title, c.body, c.link, c.linkText);
        } else {
          cosaCambia.innerHTML = renderCosaCambia(today, chosen.title, chosen.url || "https://www.istat.it/", "Oggi Istat pubblica: " + chosen.title, "Oggi Istat diffonde questo dato. Da solo non dice come devi gestire i tuoi soldi: è un'informazione di contesto. Quello che conta resta il budget mensile e la riserva per gli imprevisti.", "fondo-emergenza.html", "Vedi come costruire il fondo di emergenza →");
        }
        return;
      }
      var next = events[0];
      var dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000);
      var tip = TIPS[dayOfYear % TIPS.length];
      cosaCambia.innerHTML = renderCosaCambia("Prossimo appuntamento: " + (next.title || "Agenda Istat"), next.title || "Agenda Istat", next.url || "https://www.istat.it/", tip.title, tip.body, tip.link, tip.linkText);
    }).catch(function () { /* resta la voce statica in pagina */ });
    });
  }

})();
