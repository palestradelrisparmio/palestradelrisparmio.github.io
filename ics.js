/* Palestra del Risparmio — generatore condiviso del promemoria calendario (.ics).
   SW v105: estratto da checkup-mensile.html, dove viveva inline dalla SW v102.
   Evento unico per tutti i punti di proposta: primo lunedì del mese successivo,
   18:30–18:45 ora locale, allarme 1 ora prima, nessun RRULE (evento singolo).
   Consumatori: checkup-mensile.html, la-tua-palestra.html, i 4 simulatori.
   Non scrive nello storico dei check-up né nei progressi: scrive solo il flag
   anti-duplicato che gli passa il chiamante (uno per punto: check-up, quiz, simulatori).
   La dashboard (la-mia-palestra.html:505) e home-widgets.js tengono le loro
   primoLunedi duplicate: fuori scope di questo pacchetto, NON unificate qui. */
(function () {
  "use strict";
  function pad2(n) { return String(n).padStart(2, "0"); }
  function primoLunedi(anno, mese) { /* mese 0-11: il 1º lunedì del mese */
    var d = new Date(anno, mese, 1);
    d.setDate(1 + ((8 - d.getDay()) % 7));
    return d;
  }
  function icsDataOra(d) { /* "AAAAMMGGTHHMMSSZ" in UTC, dall'ora locale:
                               i getUTC* leggono già l'istante in UTC, senza
                               nessuno spostamento (lo spostamento con
                               getTimezoneOffset() sbagliava di 1 ora). */
    return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + "T" +
           pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + pad2(d.getUTCSeconds()) + "Z";
  }
  function prossimoCheckup() {
    var ora = new Date();
    var anno = ora.getFullYear(), mese = ora.getMonth() + 1; /* mese successivo, 0-11 */
    if (mese === 12) { anno++; mese = 0; }
    var giorno = primoLunedi(anno, mese);
    return {
      inizio: new Date(giorno.getFullYear(), giorno.getMonth(), giorno.getDate(), 18, 30, 0),
      fine: new Date(giorno.getFullYear(), giorno.getMonth(), giorno.getDate(), 18, 45, 0),
      chiave: anno + "-" + pad2(mese + 1)
    };
  }
  function generaIcs(ev) {
      var ics = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Palestra del Risparmio//Check-up mensile//IT",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        "UID:checkup-" + ev.chiave + "@palestradelrisparmio.github.io",
        "DTSTAMP:" + icsDataOra(new Date()),
        "DTSTART:" + icsDataOra(ev.inizio),
        "DTEND:" + icsDataOra(ev.fine),
        "SUMMARY:Check-up mensile — Palestra del Risparmio",
        "DESCRIPTION:È il primo lunedì del mese: 15 minuti per il check-up finanziario (entrate\\, spese\\, fondo di emergenza e obiettivo).\\nhttps://palestradelrisparmio.github.io/checkup-mensile.html",
        "URL:https://palestradelrisparmio.github.io/checkup-mensile.html",
        "BEGIN:VALARM",
        "TRIGGER:-PT60M",
        "ACTION:DISPLAY",
        "DESCRIPTION:Check-up mensile — Palestra del Risparmio",
        "END:VALARM",
        "END:VEVENT",
        "END:VCALENDAR",
        ""
      ].join("\r\n");
    return ics;
  }
  function scaricaIcs(ev) {
    var ics = generaIcs(ev);
    var blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "checkup-mensile-" + ev.chiave + ".ics";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    return true;
  }
  window.PDR_ICS = {
    pad2: pad2, primoLunedi: primoLunedi, icsDataOra: icsDataOra,
    prossimoCheckup: prossimoCheckup, generaIcs: generaIcs, scaricaIcs: scaricaIcs
  };
})();
