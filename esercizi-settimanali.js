/* Esercizi della settimana — file condiviso da la-tua-palestra.html (hub),
   index.html (homepage) e la-mia-palestra.html (dashboard).
   Per cambiare settimana basta aggiungere una voce in cima all'elenco
   (la prima e quella corrente). Campi: id (lunedì della settimana,
   AAAA-MM-GG), settimana (etichetta), titolo, testo.
   Contenuto identico a quello live al 24 dicembre 2026.
   NON va in precache del service worker: cambia ogni settimana e viene
   sempre scaricato fresco. */
(function () {
  "use strict";
  var ESERCIZI = [
    { id: "2026-12-22", settimana: "22–28 dicembre 2026",
      titolo: "Controlla un abbonamento che non usi: quanto ti costa in un anno?",
      testo: "Apri l'elenco degli abbonamenti (streaming, palestra, app, riviste) e trova quello che non usi da almeno un mese. Moltiplica il costo mensile per 12: è quello che ti costa in un anno. Se non ti serve, disdillo e metti da parte la cifra." }
  ];
  function corrente() { return ESERCIZI[0]; }
  function settimanale() {
    var e = ESERCIZI[0];
    return { settimana: e.settimana, titolo: e.titolo, testo: e.testo,
             link: "la-tua-palestra.html#esercizioBox" };
  }
  window.PDR_ESERCIZI = ESERCIZI;
  window.PDR_ESERCIZIO_CORRENTE = corrente;
  window.PDR_ESERCIZIO_SETTIMANALE = settimanale;
})();
