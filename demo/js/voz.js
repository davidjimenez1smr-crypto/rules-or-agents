/* Browser voice (speechSynthesis) for the IBIA guided tours: window.IbiaVoz. Public demo version: English voices only.
   One sentence per utterance (Chrome cuts long ones with its remote voices) plus guards against its known bugs:
   utterances collected by the GC, «onend» never arriving (watchdog), stuck queue after a tab switch (cancel before each speak)
   and network/synthesis errors (the caller falls back to subtitles only).
   IbiaVoz.disponible() · .voces() → Promise<list> · .elegir(list) → {IBIA, 'Soporte IT', Pedidos} (internal role keys) or null ·
   .decir(text, role, {escala}) → {promesa, cancelar} · .estimar(text) → seconds. No dependencies. */
(function () {
  'use strict';
  if (window.IbiaVoz) return;

  // Gender hint from the voice name (Edge, Windows, Chrome): only a preference
  var MUJER = /\b(sonia|libby|maisie|hazel|susan|mia|abbie|bella|hollie|olivia|aria|jenny|michelle|emma|ava|ana|zira|samantha|karen|moira|tessa|serena|natasha|female)\b/i;
  var HOMBRE = /\b(ryan|thomas|george|alfie|elliot|ethan|noah|oliver|guy|brian|andrew|christopher|eric|roger|steffan|mark|daniel|arthur|male)\b/i;
  // Papeles: género preferido y tono si hay que repetir voz (las «Natural» de Edge casi ignoran el tono)
  var PAPELES = [['IBIA', 'm', 1], ['Soporte IT', 'h', .9], ['Pedidos', 'm', 1.1]];
  var CORTE = /network|synthesis-failed|synthesis-unavailable|not-allowed|audio-busy|audio-hardware|language-unavailable|voice-unavailable/;

  function sinTildes(t) { t = String(t || ''); return t.normalize ? t.normalize('NFD').replace(/[̀-ͯ]/g, '') : t; }
  function sintetizador() { return 'speechSynthesis' in window && window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null; }

  /** Voice score: en-GB +100, other English +40 (none: not usable), «Online (Natural)» +30, Google +20. */
  function puntos(v) {
    var lang = String(v.lang || '').replace('_', '-').toLowerCase(), p;
    if (lang === 'en-gb') p = 100;
    else if (/^en(-|$)/.test(lang)) p = 40;
    else return -1;
    if (/online \(natural\)/i.test(v.name)) p += 30;
    else if (/google/i.test(v.name)) p += 20;
    return p;
  }
  function genero(v) { var n = sinTildes(v.name); return MUJER.test(n) ? 'm' : HOMBRE.test(n) ? 'h' : ''; }

  var IbiaVoz = {
    disponible: function () { return !!sintetizador(); },

    /** Lista de voces; si sale vacía (Chrome las carga después; las «Natural» de Edge llegan tarde) espera a voiceschanged hasta 1,5 s. */
    voces: function () {
      var s = sintetizador();
      if (!s) return Promise.resolve([]);
      var l = [];
      try { l = s.getVoices() || []; } catch (e) { l = []; }
      if (l.length) return Promise.resolve(l);
      return new Promise(function (ok) {
        var hecho = false;
        var fin = function () {
          if (hecho) return;
          hecho = true;
          clearTimeout(tmr);
          if (s.removeEventListener) s.removeEventListener('voiceschanged', fin);
          var x = [];
          try { x = s.getVoices() || []; } catch (e) { x = []; }
          ok(x);
        };
        var tmr = setTimeout(fin, 1500);
        if (s.addEventListener) s.addEventListener('voiceschanged', fin);
      });
    },

    /** Voz de cada papel: IBIA femenina, Soporte IT masculina y Pedidos una tercera distinta, por puntos (+15 si encaja el género,
       −10 si es el contrario). Con menos voces que papeles se repite la mejor libre con otro tono. Ninguna en español: null. */
    elegir: function (voces) {
      var es = (voces || []).map(function (v, i) { return { v: v, p: puntos(v), g: genero(v), i: i }; }).filter(function (x) { return x.p >= 0; });
      if (!es.length) return null;
      var usadas = [], r = {};
      PAPELES.forEach(function (pp) {
        var nota = function (x) { return x.p + (x.g === pp[1] ? 15 : x.g ? -10 : 0); };
        var libres = es.filter(function (x) { return usadas.indexOf(x) < 0; });
        var lista = (libres.length ? libres : es).slice().sort(function (a, b) { return nota(b) - nota(a) || a.i - b.i; });
        var x = lista[0];
        usadas.push(x);
        r[pp[0]] = { voz: x.v, nombre: x.v.name, lang: x.v.lang, pitch: 1, rate: 1 };
      });
      // Si una voz se repite, cada papel lleva su tono (IBIA 1, Soporte IT 0,9, Pedidos 1,1)
      PAPELES.forEach(function (pp) {
        var n = PAPELES.filter(function (q) { return r[q[0]].voz === r[pp[0]].voz; }).length;
        r[pp[0]].pitch = n > 1 ? pp[2] : 1;
      });
      return r;
    },

    /** Segundos que dura una frase sin voz (y lo que se espera de ella con voz): 0,067 s por carácter + 0,6, entre 1,8 y 9. */
    estimar: function (texto) { return Math.max(1.8, Math.min(9, String(texto || '').length * .067 + .6)); },

    /** Dice una frase. promesa → {ok} al acabar, {error} si falla, {vigilante} si «onend» no llegó a tiempo (estimado × 1,8 + 2,5 s,
       dividido por escala). cancelar() la corta sin cumplir la promesa. papel: lo que devuelve elegir para ese papel. */
    decir: function (texto, papel, op) {
      var s = sintetizador(), escala = (op && op.escala) || 1, fuera = false, vig = 0, listo;
      var h = { promesa: new Promise(function (ok) { listo = ok; }), cancelar: null, u: null };
      var acabar = function (r) { if (fuera) return; fuera = true; clearTimeout(vig); listo(r); };
      h.cancelar = function () { if (fuera) return; fuera = true; clearTimeout(vig); try { s.cancel(); } catch (e) { /* nada */ } };
      if (!s || !papel) { acabar({ error: 'sin-voz' }); return h; }
      try {
        s.cancel();   // cola atascada (cambio de pestaña, otra visita): siempre se empieza de cero
        var u = h.u = new window.SpeechSynthesisUtterance(texto);   // la referencia se guarda: si no, Chrome puede perder «onend»
        u.voice = papel.voz;
        u.lang = papel.lang || 'en-GB';
        u.pitch = papel.pitch || 1;
        u.rate = papel.rate || 1;
        u.onend = function () { acabar({ ok: true }); };
        u.onerror = function (e) { acabar({ error: (e && e.error) || 'error', corta: CORTE.test((e && e.error) || '') }); };
        vig = setTimeout(function () { try { s.cancel(); } catch (e) { /* nada */ } acabar({ vigilante: true }); }, (IbiaVoz.estimar(texto) * 1.8 + 2.5) * 1000 / escala);
        s.speak(u);
      } catch (e) { acabar({ error: 'synthesis-failed', corta: true }); }
      return h;
    },

    /** Calla lo que se esté diciendo. */
    callar: function () { var s = sintetizador(); if (s) try { s.cancel(); } catch (e) { /* nada */ } }
  };

  window.IbiaVoz = IbiaVoz;
})();
