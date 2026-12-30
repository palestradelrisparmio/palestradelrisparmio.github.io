/* Salva i progressi con email — link magico (SW v106).
   Firebase Authentication (accesso con link via email, senza password) +
   Cloud Firestore, collezione "progressi/{uid}".
   Partecipazione OPT-IN: l'SDK Firebase si carica SOLO quando l'utente
   usa questa funzione (o ha gia collegato un'email). Chi non la usa non
   carica nulla da Google e non invia nulla.
   Struttura dati: documento "progressi/{uid}" con
   {app, versione: 2, esportato: ISO, dati: {chiave: stringa JSON}}.
   Le 14 chiavi sono le stesse dell'export v2 della dashboard
   (window.PDR_BACKUP.CHIAVI_EXPORT); i valori sono stringhe JSON cosi
   le Security Rules possono validarli (solo le 14 chiavi attese, valori
   stringa, al massimo 7.000 caratteri per sezione).
   Merge al ripristino: per chiave vince il cloud se la chiave c'e nel
   cloud; le chiavi solo-locali si tengono e vengono ricaricate.
   Se dopo il ripristino il telefono ha una voce in classifica sotto un
   altro UID anonimo, la voce viene spostata sotto l'UID ripristinato
   (stesso nickname, stessi punti e serie) per non duplicare il nickname.
   Se Firebase non e raggiungibile o la configurazione e il segnaposto,
   la sezione mostra un errore e il resto della pagina funziona
   normalmente. Nessun dato viene cancellato in locale dall'eliminazione:
   "Elimina i miei dati" cancella solo la copia nel cloud e l'account
   collegato all'email. */
(function () {
  "use strict";

  /* --- Configurazione Firebase (progetto attivo, stessa di classifica.js) --
     L'apiKey Firebase e' un identificatore pubblico, non un segreto: la
     vera protezione sono la restrizione per dominio/API e le Security
     Rules (firestore.rules). */
  var FIREBASE_CONFIG = {
    apiKey: "AIzaSyCPWKpRkf_-heRs29kwV5t9Cdz1Fo165jg",
    authDomain: "palestra-del-risparmio.firebaseapp.com",
    projectId: "palestra-del-risparmio",
    storageBucket: "palestra-del-risparmio.firebasestorage.app",
    messagingSenderId: "1066930963124",
    appId: "1:1066930963124:web:66d42079d9f62c66b28de1"
  };
  var ATTIVA = !!(FIREBASE_CONFIG && typeof FIREBASE_CONFIG === "object"
    && FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.apiKey !== "SEGNAPOSTO"
    && FIREBASE_CONFIG.projectId);
  var SDK_VERSIONE = "10.14.1";
  var SDK_BASE = "https://www.gstatic.com/firebasejs/" + SDK_VERSIONE + "/";
  var COLLEZIONE = "progressi";
  var COLLEZIONE_CLASSIFICA = "leaderboard";
  var KEY_STATO = "pdr-salva-cloud-v1";
  var KEY_EMAIL_LINK = "emailForSignIn";
  var KEY_CLASSIFICA_OPTIN = "pdr-classifica-v1";
  var URL_RITORNO = "https://palestradelrisparmio.github.io/la-mia-palestra.html";
  var MAX_DOC_BYTE = 100000;
  var MAX_VALORE_CARATTERI = 7000;
  var POLL_MS = 30000;
  var DEBOUNCE_MS = 2000;

  var box = document.getElementById("spBox");
  if (!box) return; /* sezione assente: niente da fare */
  var emailInput = document.getElementById("spEmail");
  var consensoInput = document.getElementById("spConsenso");
  var consensoWrap = document.getElementById("spConsensoWrap");
  var btnSalva = document.getElementById("spBtnSalva");
  var btnRipristina = document.getElementById("spBtnRipristina");
  var btnElimina = document.getElementById("spBtnElimina");
  var statoEl = document.getElementById("spStato");
  var dettaglioEl = document.getElementById("spDettaglio");
  if (!emailInput || !btnSalva || !btnRipristina || !btnElimina || !statoEl) return;
  if (!window.PDR_BACKUP) {
    statoEl.textContent = "Funzione non disponibile al momento: ricarica la pagina.";
    return;
  }

  var sdkPronto = null;
  var auth = null;
  var db = null;
  var stato = leggiStato();
  var timerSync = null;
  var timerPoll = null;
  var ultimoHash = null;
  var inizializzazione = null;

  function t(chiave, vars, fallback) {
    var v = null;
    try {
      if (window.PDR_I18N && typeof window.PDR_I18N.t === "function")
        v = window.PDR_I18N.t(chiave, vars);
    } catch (e) { v = null; }
    if (v === null || v === undefined || v === chiave) return fallback;
    return v;
  }
  function mostraStato(testo) { statoEl.textContent = testo || ""; }
  function mostraDettaglio(testo) { if (dettaglioEl) dettaglioEl.textContent = testo || ""; }
  function fmtDataOra(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso || "");
      var lang = (document.documentElement && document.documentElement.lang) || "it-IT";
      return d.toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric" }) +
        ", ore " + d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
    } catch (e) { return String(iso || ""); }
  }
  function leggiStato() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY_STATO) || "null");
      if (v && typeof v === "object") return v;
    } catch (e) {}
    return null;
  }
  function scriviStato(s) {
    stato = s;
    try {
      if (s) localStorage.setItem(KEY_STATO, JSON.stringify(s));
      else localStorage.removeItem(KEY_STATO);
    } catch (e) {}
  }
  function emailValida(email) {
    return typeof email === "string" && email.length >= 3 && email.length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  }
  function hashTesto(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return String(h) + ":" + s.length;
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
    if (inizializzazione) return inizializzazione;
    inizializzazione = new Promise(function (risolvi, rifiuta) {
      if (!ATTIVA) { rifiuta(new Error("non-attiva")); return; }
      caricaSdk().then(function () {
        if (!window.firebase.apps.length) window.firebase.initializeApp(FIREBASE_CONFIG);
        auth = window.firebase.auth();
        db = window.firebase.firestore();
        risolvi();
      }, rifiuta);
    });
    return inizializzazione;
  }

  /* --- Payload cloud: stesso formato dell'export v2, valori stringificati --- */
  function payloadCloud() {
    var exp = window.PDR_BACKUP.buildExport();
    var dati = {};
    Object.keys(exp.dati || {}).forEach(function (k) {
      var s = JSON.stringify(exp.dati[k]);
      if (s.length > MAX_VALORE_CARATTERI) return; /* sezione troppo grande: scartata */
      dati[k] = s;
    });
    return { app: exp.app, versione: exp.versione, esportato: exp.esportato, dati: dati };
  }
  function validaPayloadCloud(doc) {
    /* Ricostruisce l'oggetto export e riusa la validazione della dashboard. */
    if (!doc || doc.app !== "palestra-del-risparmio" || doc.versione !== 2) return null;
    if (typeof doc.esportato !== "string" || !doc.dati || typeof doc.dati !== "object") return null;
    var dati = {};
    var chiavi = Object.keys(doc.dati);
    for (var i = 0; i < chiavi.length; i++) {
      var k = chiavi[i];
      if (window.PDR_BACKUP.CHIAVI_EXPORT.indexOf(k) === -1) continue;
      if (typeof doc.dati[k] !== "string") return null;
      try { dati[k] = JSON.parse(doc.dati[k]); }
      catch (e) { return null; }
    }
    var esito = window.PDR_BACKUP.validaImport({ app: "palestra-del-risparmio", versione: 2, dati: dati });
    if (esito.errore) return null;
    return { esportato: doc.esportato, dati: dati, importabili: esito.importabili };
  }
  function mergeCloud(valido) {
    /* Per chiave vince il cloud; le chiavi solo-locali restano intatte. */
    valido.importabili.forEach(function (k) {
      window.PDR_BACKUP.scrivi(k, valido.dati[k]);
    });
    window.PDR_BACKUP.render();
  }

  function uidCorrente() {
    return (auth && auth.currentUser && auth.currentUser.uid) || null;
  }
  function upload() {
    if (!stato || !stato.attivo || !uidCorrente()) return Promise.resolve(false);
    var payload = payloadCloud();
    var testo = JSON.stringify(payload);
    if (testo.length > MAX_DOC_BYTE) {
      mostraStato(t("sp.status.error", null, "Non \u00e8 stato possibile completare l'operazione: riprova pi\u00f9 tardi."));
      return Promise.resolve(false);
    }
    return db.collection(COLLEZIONE).doc(uidCorrente()).set(payload).then(function () {
      ultimoHash = hashTesto(testo);
      stato.ultimoUpload = payload.esportato;
      scriviStato(stato);
      window.PDR_BACKUP.registraBackup();
      mostraDettaglio(t("sp.status.linked", { email: stato.email, data: fmtDataOra(stato.ultimoUpload) },
        "Progressi collegati a " + stato.email + ". Ultimo salvataggio: " + fmtDataOra(stato.ultimoUpload) + "."));
      return true;
    });
  }
  function scarica() {
    if (!uidCorrente()) return Promise.resolve(null);
    return db.collection(COLLEZIONE).doc(uidCorrente()).get().then(function (snap) {
      if (!snap.exists) return null;
      var valido = validaPayloadCloud(snap.data() || {});
      if (!valido) return { malformato: true };
      return valido;
    });
  }
  function programmaUpload() {
    if (timerSync) window.clearTimeout(timerSync);
    timerSync = window.setTimeout(function () { upload().catch(function () {}); }, DEBOUNCE_MS);
  }
  function controllaModifiche() {
    /* Poll: rileva anche le modifiche fatte nella stessa scheda (import
       dalla dashboard, quiz dall'hub in un'altra scheda via storage). */
    if (!stato || !stato.attivo || !uidCorrente()) return;
    var testo = JSON.stringify(payloadCloud());
    if (ultimoHash === null) { ultimoHash = hashTesto(testo); return; }
    if (hashTesto(testo) !== ultimoHash) programmaUpload();
  }
  function avviaAutoSync() {
    if (timerPoll) return;
    window.addEventListener("storage", function (ev) {
      if (ev && window.PDR_BACKUP.CHIAVI_EXPORT.indexOf(ev.key) !== -1) programmaUpload();
    });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) controllaModifiche();
    });
    timerPoll = window.setInterval(controllaModifiche, POLL_MS);
  }

  /* --- Classifica: sposta la voce anonima sotto l'UID ripristinato --- */
  function leggiVoceClassificaAnonima() {
    var uid = uidCorrente();
    if (!uid) return Promise.resolve(null);
    return db.collection(COLLEZIONE_CLASSIFICA).doc(uid).get().then(function (snap) {
      if (!snap.exists) return null;
      var d = snap.data() || {};
      if (typeof d.nickname !== "string" || typeof d.punti !== "number" || typeof d.streak !== "number") return null;
      return { nickname: d.nickname, punti: d.punti, streak: d.streak };
    }).catch(function () { return null; });
  }
  function cancellaVoceClassificaAnonima() {
    var uid = uidCorrente();
    if (!uid) return Promise.resolve();
    return db.collection(COLLEZIONE_CLASSIFICA).doc(uid).delete().catch(function () {});
  }
  function migraVoceClassifica(voce) {
    if (!voce) return Promise.resolve();
    var uid = uidCorrente();
    if (!uid) return Promise.resolve();
    return db.collection(COLLEZIONE_CLASSIFICA).doc(uid).get().then(function (snap) {
      if (snap.exists) return; /* l'UID ripristinato ha gia la sua voce: tienila */
      return db.collection(COLLEZIONE_CLASSIFICA).doc(uid).set({
        nickname: voce.nickname,
        punti: Math.max(0, Math.min(15, Math.floor(voce.punti))),
        streak: Math.max(0, Math.min(104, Math.floor(voce.streak))),
        data: window.firebase.firestore.FieldValue.serverTimestamp()
      });
    }).catch(function () {});
  }

  function erroreTesto(e) {
    if (!e) return "";
    if (e.code === "auth/invalid-email") return "l'indirizzo email non \u00e8 valido";
    if (e.code === "auth/user-disabled") return "questo account \u00e8 disattivato";
    if (e.code === "auth/too-many-requests") return "troppe richieste: riprova tra qualche minuto";
    if (e.code === "auth/network-request-failed") return "connessione non riuscita";
    if (e.code === "auth/expired-action-code" || e.code === "auth/invalid-action-code")
      return "il link \u00e8 scaduto o non \u00e8 valido: richiedine uno nuovo";
    if (e.code === "auth/user-not-found") return "nessun account per questa email";
    return "";
  }

  function sincronizzaDopoAccesso() {
    /* Scarica il cloud e unisce: il cloud vince per chiave, le chiavi
       solo-locali si tengono e vengono ricaricate. */
    return scarica().then(function (valido) {
      if (!valido) {
        /* Nessun documento nel cloud: salva lo stato locale. Se l'utente
           voleva ripristinare, diglielo: non c'era niente da ripristinare. */
        return upload().then(function () {
          if (stato.intento === "ripristina") {
            mostraStato(t("sp.status.nothing", null, "Nessun salvataggio trovato per questa email."));
          } else {
            mostraStato(t("sp.status.uploaded", null, "Progressi salvati nel cloud."));
          }
        });
      }
      if (valido.malformato) {
        mostraStato(t("sp.status.error", null, "Non \u00e8 stato possibile completare l'operazione: riprova pi\u00f9 tardi."));
        return;
      }
      mergeCloud(valido);
      stato.ultimoDownload = valido.esportato;
      scriviStato(stato);
      return upload().then(function () {
        if (stato.intento === "ripristina") {
          mostraStato(t("sp.status.restored", { email: stato.email },
            "Progressi ripristinati da " + stato.email + "."));
        } else {
          mostraStato(t("sp.status.uploaded", null, "Progressi salvati nel cloud."));
        }
      });
    });
  }

  function completaAccesso(email) {
    /* Chiamata quando la pagina si apre con un link di accesso Firebase. */
    return inizializza().then(function () {
      var href = window.location.href;
      if (!auth.isSignInWithEmailLink(href)) return false;
      var cred = window.firebase.auth.EmailAuthProvider.credentialWithLink(email, href);
      var utente = auth.currentUser;
      var dopoLink = function () {
        stato = stato || {};
        stato.email = email;
        stato.uid = uidCorrente();
        stato.attivo = true;
        stato.inAttesa = false;
        scriviStato(stato);
        try { localStorage.removeItem(KEY_EMAIL_LINK); } catch (e) {}
        try { history.replaceState(null, "", window.location.pathname); } catch (e) {}
        disegnaStato();
        return sincronizzaDopoAccesso();
      };
      if (utente && utente.isAnonymous) {
        return utente.linkWithCredential(cred).then(dopoLink, function (e) {
          if (e && e.code === "auth/credential-already-in-use") {
            /* L'email appartiene a un altro account (es. link aperto su
               un altro dispositivo): prima sposta la voce in classifica
               dell'anonimo, poi entra con l'account esistente. */
            return leggiVoceClassificaAnonima().then(function (voce) {
              return cancellaVoceClassificaAnonima().then(function () {
                return auth.signInWithEmailLink(email, href).then(function () {
                  return migraVoceClassifica(voce).then(dopoLink);
                });
              });
            });
          }
          throw e;
        });
      }
      if (utente) return dopoLink();
      return auth.signInWithEmailLink(email, href).then(dopoLink);
    });
  }

  function inviaLink(email, intento) {
    mostraStato(t("sp.status.saving", null, "Salvataggio in corso\u2026"));
    return inizializza().then(function () {
      var utente = auth.currentUser;
      var pronto = utente ? Promise.resolve(utente) : auth.signInAnonymously();
      return pronto.then(function () {
        return auth.sendSignInLinkToEmail(email, {
          url: URL_RITORNO,
          handleCodeInApp: true
        });
      }).then(function () {
        try { localStorage.setItem(KEY_EMAIL_LINK, email); } catch (e) {}
        stato = stato || {};
        stato.email = email;
        stato.inAttesa = true;
        stato.intento = intento;
        scriviStato(stato);
        mostraStato(t("sp.status.link.sent", { email: email },
          "Link inviato a " + email + ": aprilo per completare il salvataggio."));
      });
    }).catch(function (e) {
      var dett = erroreTesto(e);
      mostraStato(t("sp.status.error", null, "Non \u00e8 stato possibile completare l'operazione: riprova pi\u00f9 tardi.") +
        (dett ? " (" + dett + ")" : ""));
    });
  }

  function disegnaStato() {
    var collegato = !!(stato && stato.attivo && stato.email);
    emailInput.value = collegato ? stato.email : (stato && stato.email ? stato.email : emailInput.value);
    emailInput.readOnly = collegato;
    if (consensoWrap) consensoWrap.hidden = collegato;
    btnElimina.hidden = !collegato;
    if (collegato) {
      mostraDettaglio(t("sp.status.linked", { email: stato.email, data: fmtDataOra(stato.ultimoUpload || stato.ultimoDownload || "") },
        "Progressi collegati a " + stato.email + "."));
    } else if (stato && stato.inAttesa && stato.email) {
      mostraDettaglio(t("sp.status.link.sent", { email: stato.email },
        "Link inviato a " + stato.email + ": aprilo per completare il salvataggio."));
    } else {
      mostraDettaglio(t("sp.status.notlinked", null, "Salvataggio con email non attivo."));
    }
  }

  function gestisciInvio(intento) {
    var email = (emailInput.value || "").trim();
    /* Link in attesa di completamento: il pulsante completa l'accesso
       se questa pagina si e aperta con il link, altrimenti rimanda
       un nuovo link alla stessa email. */
    if (stato && stato.inAttesa && !stato.attivo) {
      if (!emailValida(email)) {
        mostraStato(t("sp.status.needemail", null, "Inserisci la tua email."));
        emailInput.focus();
        return;
      }
      mostraStato(t("sp.status.saving", null, "Salvataggio in corso\u2026"));
      inizializza().then(function () {
        if (auth.isSignInWithEmailLink(window.location.href)) {
          return completaAccesso(email).then(function (fatto) {
            if (fatto) avviaAutoSync();
          });
        }
        return inviaLink(email, intento);
      }).catch(function (e) {
        var dett = erroreTesto(e);
        mostraStato(t("sp.status.error", null, "Non \u00e8 stato possibile completare l'operazione: riprova pi\u00f9 tardi.") +
          (dett ? " (" + dett + ")" : ""));
      });
      return;
    }
    if (stato && stato.attivo) {
      mostraStato(t("sp.status.saving", null, "Salvataggio in corso\u2026"));
      if (intento === "ripristina") {
        inizializza().then(sincronizzaDopoAccesso).catch(function (e) {
          mostraStato(t("sp.status.error", null, "Non \u00e8 stato possibile completare l'operazione: riprova pi\u00f9 tardi."));
        });
      } else {
        inizializza().then(upload).then(function (ok) {
          if (ok) mostraStato(t("sp.status.uploaded", null, "Progressi salvati nel cloud."));
        }).catch(function (e) {
          mostraStato(t("sp.status.error", null, "Non \u00e8 stato possibile completare l'operazione: riprova pi\u00f9 tardi."));
        });
      }
      return;
    }
    if (!emailValida(email)) {
      mostraStato(t("sp.status.needemail", null, "Inserisci la tua email."));
      emailInput.focus();
      return;
    }
    if (!consensoInput.checked) {
      mostraStato(t("sp.status.needconsent", null, "Spunta il consenso per continuare."));
      consensoInput.focus();
      return;
    }
    inviaLink(email, intento);
  }

  btnSalva.addEventListener("click", function () { gestisciInvio("salva"); });
  btnRipristina.addEventListener("click", function () { gestisciInvio("ripristina"); });
  btnElimina.addEventListener("click", function () {
    if (!stato || !stato.attivo || !stato.email) return;
    if (!window.confirm("Eliminare la copia dei progressi salvata con " + stato.email + "? I progressi in questo browser non cambiano.")) return;
    mostraStato(t("sp.status.saving", null, "Salvataggio in corso\u2026"));
    inizializza().then(function () {
      var utente = auth.currentUser;
      if (!utente || utente.uid !== stato.uid) {
        mostraStato(t("sp.status.sessionexpired", null, "La sessione \u00e8 scaduta: richiedi un nuovo link con la stessa email."));
        return;
      }
      var uid = utente.uid;
      return db.collection(COLLEZIONE).doc(uid).delete().catch(function () {}).then(function () {
        return utente.delete();
      }).then(function () {
        try { localStorage.removeItem(KEY_EMAIL_LINK); } catch (e) {}
        scriviStato(null);
        ultimoHash = null;
        disegnaStato();
        mostraStato(t("sp.status.deleted", null, "Dati salvati eliminati. I progressi in questo browser non sono cambiati."));
      });
    }).catch(function (e) {
      if (e && e.code === "auth/requires-recent-login") {
        mostraStato(t("sp.status.sessionexpired", null, "La sessione \u00e8 scaduta: richiedi un nuovo link con la stessa email."));
      } else {
        mostraStato(t("sp.status.error", null, "Non \u00e8 stato possibile completare l'operazione: riprova pi\u00f9 tardi."));
      }
    });
  });

  /* --- Avvio --- */
  disegnaStato();
  if (stato && stato.attivo) {
    /* Sessione gia collegata: ripristina la sincronizzazione automatica. */
    inizializza().then(function () {
      var utente = auth.currentUser;
      if (!utente || utente.uid !== stato.uid) {
        mostraStato(t("sp.status.sessionexpired", null, "La sessione \u00e8 scaduta: richiedi un nuovo link con la stessa email."));
        return;
      }
      ultimoHash = hashTesto(JSON.stringify(payloadCloud()));
      avviaAutoSync();
      return scarica().then(function (valido) {
        if (valido && !valido.malformato && valido.esportato &&
            (!stato.ultimoUpload || valido.esportato > stato.ultimoUpload)) {
          mergeCloud(valido);
          stato.ultimoDownload = valido.esportato;
          scriviStato(stato);
        }
      }).catch(function () {});
    }).catch(function () {});
  } else {
    /* La pagina si e aperta con un link di accesso? */
    var emailSalvata = null;
    try { emailSalvata = localStorage.getItem(KEY_EMAIL_LINK); } catch (e) {}
    if (emailSalvata && emailValida(emailSalvata)) {
      emailInput.value = emailSalvata;
      completaAccesso(emailSalvata).then(function (fatto) {
        if (fatto) avviaAutoSync();
      }).catch(function (e) {
        var dett = erroreTesto(e);
        mostraStato(t("sp.status.error", null, "Non \u00e8 stato possibile completare l'operazione: riprova pi\u00f9 tardi.") +
          (dett ? " (" + dett + ")" : ""));
      });
    } else {
      /* Controllo sull'URL senza caricare l'SDK: il link di accesso
         Firebase contiene mode=signIn. Solo in quel caso si inizializza. */
      var sembraLink = /[?&]mode=signIn(&|$)/.test(window.location.href);
      if (sembraLink) {
        mostraStato(t("sp.status.checkemail", null, "Per completare l'accesso, inserisci l'email a cui \u00e8 stato inviato il link."));
        emailInput.focus();
      }
    }
  }

  window.PDR_SALVA = {
    stato: function () { return stato; },
    upload: upload,
    scarica: scarica,
    completaAccesso: completaAccesso,
    inviaLink: inviaLink
  };
})();
