/* Esercizi della settimana — file condiviso da la-tua-palestra.html (hub),
   index.html (homepage) e la-mia-palestra.html (dashboard).
   Per cambiare settimana basta aggiungere una voce in cima all'elenco
   (la prima e quella corrente). Campi: id (lunedì della settimana,
   AAAA-MM-GG), settimana (etichetta), titolo, testo.
   Aggiornato il 24 dicembre 2026: aggiunta la settimana
   28 dicembre 2026 – 3 gennaio 2027 (bilancio di fine anno).
   NON va in precache del service worker: cambia ogni settimana e viene
   sempre scaricato fresco. */
(function () {
  "use strict";
  var ESERCIZI = [
    { id: "2026-12-28", settimana: "28 dicembre 2026 – 3 gennaio 2027",
      titolo: "Chiudi l'anno con un numero: quanto hai risparmiato nel 2026?",
      testo: "Apri gli estratti conto o l'app della banca e somma tutto quello che hai messo da parte nel 2026: fondo di emergenza, risparmi, investimenti. Dividi il totale per 12: è il tuo risparmio medio al mese. Se il numero ti piace, tienilo come base per il 2027; se è zero, il primo passo è il percorso da zero." },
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
