/* Classifica — Fase 4 (punti quiz + serie settimanale, MAI rendimenti).
   Partecipazione OPT-IN: l'SDK Firebase si carica SOLO quando l'utente
   sceglie di partecipare (o di vedere la classifica). Chi non aderisce
   non carica nulla da Google e non invia nulla.
   Struttura dati: collezione "leaderboard", un documento per uid anonimo
   con campi {nickname, punti, streak, data}.
   Punti quiz: 1 punto per risposta giusta, 3 domande per livello,
   5 livelli -> massimo teorico 15 (letto dal codice dell'hub).
   Serie settimanale (streak): settimane consecutive con esercizio
   completato, massimo 104 (2 anni).
   La classifica e' honor-based per costruzione: su un sito statico non
   e' possibile verificare i punteggi. Le Security Rules (firestore.rules)
   validano i campi lato server, ma non possono impedire a un utente
   tecnico di inviare un punteggio falso entro i limiti consentiti.
   Se Firebase non e' raggiungibile o la configurazione e' il segnaposto,
   la sezione mostra "Classifica non ancora attiva" e il resto della
   pagina funziona normalmente. */
(function () {
  "use strict";

  /* --- Configurazione Firebase: SEGNAPOSTO ---
     Non esiste ancora un progetto Firebase per il sito. Finche' questa
     variabile resta null, la classifica resta "non ancora attiva" e il
     sito non contatta Firebase. Dopo la creazione del progetto (vedi
     GUIDA-FIREBASE.md), sostituire null con la configurazione web vera:
       var FIREBASE_CONFIG = {
         apiKey: "...", authDomain: "...", projectId: "...",
         storageBucket: "...", messagingSenderId: "...", appId: "..."
       };
     L'apiKey Firebase e' un identificatore pubblico, non un segreto: la
     vera protezione sono le Security Rules (firestore.rules). */
  var FIREBASE_CONFIG = null;

  var ATTIVA = !!(FIREBASE_CONFIG && typeof FIREBASE_CONFIG === "object"
    && FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.apiKey !== "SEGNAPOSTO"
    && FIREBASE_CONFIG.projectId);
  var SDK_VERSIONE = "10.14.1";
  var SDK_BASE = "https://www.gstatic.com/firebasejs/" + SDK_VERSIONE + "/";
  var COLLEZIONE = "leaderboard";
  var MAX_PUNTI = 15;    /* 5 livelli x 3 domande, 1 punto per risposta giusta */
  var MAX_STREAK = 104;  /* 2 anni di settimane */
  var TOP_N = 20;
  var KEY_OPTIN = "pdr-classifica-v1";
  var KEY_PALESTRA = "pdr-palestra-v1";

  var stato = document.getElementById("classificaStato");
  var mioPunteggio = document.getElementById("classificaMioPunteggio");
  var notaEl = document.getElementById("classificaNota");
  var tabella = document.getElementById("classificaTabella");
  var corpo = document.getElementById("classificaCorpo");
  var form = document.getElementById("classificaForm");
  var mioBox = document.getElementById("classificaMio");
  var mioNickname = document.getElementById("classificaMioNickname");
  var nickInput = document.getElementById("classificaNickname");
  var consensoInput = document.getElementById("classificaConsenso");
  if (!stato || !mioPunteggio || !notaEl) return; /* sezione assente: niente da fare */

  var db = null;
  var uid = null;
  var sdkPronto = null;
  var optin = null;
  try { optin = JSON.parse(localStorage.getItem(KEY_OPTIN) || "null"); } catch (e) { optin = null; }
  if (!optin || typeof optin !== "object" || optin.partecipa !== true) optin = null;

  function mostraStato(testo) { stato.textContent = testo; }
  function nota(testo, errore) {
    notaEl.textContent = testo || "";
    notaEl.className = "classifica-nota" + (errore ? " errore" : "");
  }
  function intero(n, min, max) {
    if (typeof n !== "number" || isNaN(n)) return min;
    return Math.max(min, Math.min(max, Math.floor(n)));
  }

  /* Punteggi locali: letti dall'hub (window.PDR_PALESTRA), con ripiego
     diretto su localStorage se l'API non fosse disponibile. */
  function punteggiLocali() {
    if (window.PDR_PALESTRA && typeof window.PDR_PALESTRA.puntiQuiz === "function"
        && typeof window.PDR_PALESTRA.streakSettimanale === "function") {
      return {
        punti: intero(window.PDR_PALESTRA.puntiQuiz(), 0, MAX_PUNTI),
        streak: intero(window.PDR_PALESTRA.streakSettimanale(), 0, MAX_STREAK)
      };
    }
    var punti = 0;
    try {
      var s = JSON.parse(localStorage.getItem(KEY_PALESTRA) || "null");
      if (s && typeof s === "object") {
        var passati = Array.isArray(s.passati) ? s.passati : [];
        var risp = (s.risposte && typeof s.risposte === "object") ? s.risposte : {};
        passati.forEach(function (n) {
          var v = risp[n];
          if (typeof v === "number" && v >= 0 && v <= 3) punti += Math.floor(v);
        });
      }
    } catch (e) { punti = 0; }
    return { punti: intero(punti, 0, MAX_PUNTI), streak: 0 };
  }

  function aggiornaMioPunteggio() {
    var p = punteggiLocali();
    mioPunteggio.textContent = "Il tuo punteggio: " + p.punti + " punti quiz su " + MAX_PUNTI +
      " · Serie settimanale: " + p.streak + (p.streak === 1 ? " settimana" : " settimane") + "." +
      (p.punti === 0 && p.streak === 0 ? " Completa i quiz e l'esercizio della settimana per salire in classifica." : "");
    return p;
  }

  function validaNickname(nick) {
    if (typeof nick !== "string") return "Scegli un nickname.";
    nick = nick.trim();
    if (nick.length < 1) return "Scegli un nickname (almeno 1 carattere).";
    if (nick.length > 20) return "Il nickname deve avere al massimo 20 caratteri.";
    if (nick.indexOf("@") !== -1) return "Il nickname non può contenere «@»: non inserire email o altri dati personali.";
    if (/[\u0000-\u001F\u007F]/.test(nick)) return "Il nickname contiene caratteri non validi.";
    return null;
  }

  function caricaSdk() {
    if (sdkPronto) return sdkPronto;
    sdkPronto = new Promise(function (risolvi, rifiuta) {
      if (window.firebase && window.firebase.firestore) { risolvi(); return; }
      function carica(src) {
        return new Promise(function (ok, no) {
          var s = document.createElement("script");
          s.src = src;
          s.onload = ok;
          s.onerror = function () { no(new Error("SDK non raggiungibile: " + src)); };
          document.head.appendChild(s);
        });
      }
      carica(SDK_BASE + "firebase-app-compat.js")
        .then(function () { return carica(SDK_BASE + "firebase-auth-compat.js"); })
        .then(function () { return carica(SDK_BASE + "firebase-firestore-compat.js"); })
        .then(risolvi, rifiuta);
    });
    return sdkPronto;
  }

  function inizializza() {
    if (!ATTIVA) return Promise.reject(new Error("non-attiva"));
    return caricaSdk().then(function () {
      if (!window.firebase.apps.length) window.firebase.initializeApp(FIREBASE_CONFIG);
      var auth = window.firebase.auth();
      var utente = auth.currentUser;
      var accesso = utente ? Promise.resolve(utente) : auth.signInAnonymously();
      return accesso.then(function (cred) {
        uid = (cred.user && cred.user.uid) || (auth.currentUser && auth.currentUser.uid) || null;
        if (!uid) throw new Error("accesso anonimo non riuscito");
        db = window.firebase.firestore();
      });
    });
  }

  function disegnaClassifica(righe) {
    corpo.innerHTML = "";
    if (!righe.length) {
      tabella.hidden = true;
      mostraStato("Classifica attiva: ancora nessuno in classifica. Partecipa per primo!");
      return;
    }
    righe.forEach(function (r, i) {
      var tr = document.createElement("tr");
      if (uid && r.id === uid) tr.className = "mio";
      var pos = document.createElement("td"); pos.textContent = String(i + 1);
      var nick = document.createElement("td"); nick.textContent = r.nickname;
      var punti = document.createElement("td"); punti.className = "num"; punti.textContent = String(r.punti);
      var streak = document.createElement("td"); streak.className = "num"; streak.textContent = String(r.streak);
      tr.appendChild(pos); tr.appendChild(nick); tr.appendChild(punti); tr.appendChild(streak);
      corpo.appendChild(tr);
    });
    tabella.hidden = false;
    mostraStato("Classifica attiva: i migliori " + righe.length + " punteggi. Solo punti quiz e serie settimanale — mai rendimenti.");
  }

  function leggiClassifica() {
    return inizializza().then(function () {
      return db.collection(COLLEZIONE).orderBy("punti", "desc").limit(TOP_N).get();
    }).then(function (snap) {
      var righe = [];
      snap.forEach(function (doc) {
        var d = doc.data() || {};
        righe.push({ id: doc.id,
          nickname: typeof d.nickname === "string" ? d.nickname : "—",
          punti: intero(d.punti, 0, MAX_PUNTI),
          streak: intero(d.streak, 0, MAX_STREAK) });
      });
      disegnaClassifica(righe);
    }).catch(function (e) {
      if (e && e.message === "non-attiva") {
        mostraStato("Classifica non ancora attiva: il servizio sarà attivato prossimamente. I tuoi progressi restano salvati solo in questo browser.");
      } else {
        mostraStato("Classifica non disponibile al momento: riprova più tardi. I tuoi progressi restano salvati solo in questo browser.");
      }
    });
  }

  function pubblica(aggiornamento) {
    if (!ATTIVA) {
      nota("Classifica non ancora attiva: il servizio sarà attivato prossimamente.", true);
      return;
    }
    var nick = nickInput ? nickInput.value : "";
    var errore = validaNickname(nick);
    if (errore) { nota(errore, true); return; }
    if (!aggiornamento && (!consensoInput || !consensoInput.checked)) {
      nota("Per partecipare devi dare il consenso con la spunta qui sopra.", true);
      return;
    }
    var p = punteggiLocali();
    nota(aggiornamento ? "Aggiornamento del punteggio in corso…" : "Pubblicazione del punteggio in corso…");
    inizializza().then(function () {
      return db.collection(COLLEZIONE).doc(uid).set({
        nickname: nick.trim(),
        punti: p.punti,
        streak: p.streak,
        data: window.firebase.firestore.FieldValue.serverTimestamp()
      });
    }).then(function () {
      try {
        localStorage.setItem(KEY_OPTIN, JSON.stringify({
          partecipa: true, nickname: nick.trim(),
          aggiornato: new Date().toISOString()
        }));
      } catch (e) { /* memoria bloccata: l'adesione resta solo in Firebase */ }
      optin = { partecipa: true, nickname: nick.trim() };
      if (form) form.hidden = true;
      if (mioBox) mioBox.hidden = false;
      if (mioNickname) mioNickname.textContent = nick.trim();
      nota(aggiornamento
        ? "Punteggio aggiornato: " + p.punti + " punti quiz, serie di " + p.streak + (p.streak === 1 ? " settimana." : " settimane.")
        : "Sei in classifica come «" + nick.trim() + "»: " + p.punti + " punti quiz, serie di " + p.streak + (p.streak === 1 ? " settimana." : " settimane."));
      return leggiClassifica();
    }).catch(function (e) {
      if (e && e.message === "non-attiva") {
        nota("Classifica non ancora attiva: il servizio sarà attivato prossimamente.", true);
      } else {
        nota("Pubblicazione non riuscita: controlla la connessione e riprova.", true);
      }
    });
  }

  function revoca() {
    if (!ATTIVA) {
      nota("Classifica non ancora attiva: non c'è nulla da cancellare.", true);
      return;
    }
    nota("Cancellazione del punteggio in corso…");
    inizializza().then(function () {
      return db.collection(COLLEZIONE).doc(uid).delete();
    }).then(function () {
      try { localStorage.removeItem(KEY_OPTIN); } catch (e) {}
      optin = null;
      if (mioBox) mioBox.hidden = true;
      if (form) form.hidden = false;
      if (nickInput) nickInput.value = "";
      if (consensoInput) consensoInput.checked = false;
      nota("Sei uscito dalla classifica: il tuo punteggio è stato cancellato.");
      return leggiClassifica();
    }).catch(function () {
      nota("Cancellazione non riuscita: riprova più tardi.", true);
    });
  }

  /* --- Cablaggio --- */
  var btnMostra = document.getElementById("classificaMostra");
  var btnPartecipa = document.getElementById("classificaPartecipa");
  var btnAggiorna = document.getElementById("classificaAggiorna");
  var btnEsci = document.getElementById("classificaEsci");
  if (btnMostra) btnMostra.addEventListener("click", function () { nota(""); leggiClassifica(); });
  if (btnPartecipa) btnPartecipa.addEventListener("click", function () { pubblica(false); });
  if (btnAggiorna) btnAggiorna.addEventListener("click", function () {
    if (optin && nickInput) nickInput.value = optin.nickname || "";
    pubblica(true);
  });
  if (btnEsci) btnEsci.addEventListener("click", function () {
    if (window.confirm("Vuoi uscire dalla classifica? Il tuo punteggio verrà cancellato.")) revoca();
  });
  document.addEventListener("pdr-progressi-cambiati", function () {
    var prima = punteggiLocali();
    aggiornaMioPunteggio();
    if (optin) nota("Il tuo punteggio è cambiato (" + prima.punti + " punti quiz): premi «Aggiorna il mio punteggio» per pubblicarlo.");
  });

  /* --- Stato iniziale --- */
  aggiornaMioPunteggio();
  if (optin) {
    if (form) form.hidden = true;
    if (mioBox) mioBox.hidden = false;
    if (mioNickname) mioNickname.textContent = optin.nickname || "";
    if (nickInput) nickInput.value = optin.nickname || "";
    if (ATTIVA) leggiClassifica();
    else mostraStato("Classifica non ancora attiva: hai già aderito, il tuo punteggio sarà pubblicato appena il servizio sarà attivo.");
  } else if (!ATTIVA) {
    mostraStato("Classifica non ancora attiva: il servizio sarà attivato prossimamente. I tuoi progressi restano salvati solo in questo browser.");
   } else {
    mostraStato("Classifica attiva: premi «Mostra la classifica» per vedere i migliori punteggi.");
  }

  /* API per l'hub (aggiornamento del punteggio mostrato). */
  window.PDR_CLASSIFICA = {
    aggiorna: aggiornaMioPunteggio,
    attiva: function () { return ATTIVA; }
  };
})();
