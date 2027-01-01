/* IBIA public demo — page shell. Static replacement for the real app shell: same header, tabs, scene panel and
   activity feed as the original views, but fed by mock.js instead of the server. No network calls. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var raiz = $('.ibia');
  if (location.hash === '#embed') document.documentElement.classList.add('embebido');
  var vista = raiz.getAttribute('data-vista');   // 'vivo' | 'espacio' | 'oficina'
  var Mock = window.IbiaMock;

  var VISTAS = {
    vivo: {
      titulo: 'Live', clase: function () { return window.IbiaEscena; },
      ayuda: 'What the agents are doing right now: IBIA receives each question, calls the right agent and the agent fetches the data ' +
        '(Power BI, IT tickets, knowledge base…). Scheduled tasks come in from the left and go straight to their agent, without going through IBIA. ' +
        'Agents in grey are drafts, not active yet.'
    },
    espacio: {
      titulo: 'Neural network', clase: function () { return window.IbiaEspacio; },
      ayuda: 'How IBIA works inside, drawn as a neural network: each question enters on the left split into tokens, goes through the layers of the ' +
        'model (gpt-oss-120b, running on-premises on an NVIDIA DGX Spark) and comes out on the right, token by token, as the answer. ' +
        'At the top IBIA acts as the router and picks the agent; at the bottom are the data sources the agents query with tools. ' +
        'Press «Explain step by step» for a guided walkthrough, or click any node to see what it is.'
    },
    oficina: {
      titulo: 'Office', clase: function () { return window.IbiaOficina; },
      ayuda: 'Each area has its office and each agent is a minifigure wearing its colour. With no work they have a coffee, sit down or rest on the sofa; ' +
        'when IBIA (at reception) passes them a request they run to their desk, and the data travels between their computer and the source’s rack. ' +
        'Click an agent to see what it is doing and follow it with the camera, or click an office to zoom in. Try the «Guided tour».'
    }
  };
  var cfg = VISTAS[vista];

  /* ---- Header, demo label and tabs (relative links, so it works under any sub-path) ---- */
  raiz.innerHTML =
    '<header class="ibia-cab"><img src="../assets/ibia.svg" alt="" class="ibia-logo">' +
    '<div class="ibia-titulo"><span class="ibia-nombre">MAS · Multi-agent system</span><span class="ibia-sub">IBIA · the company’s AI assistant</span></div>' +
    '<div class="ibia-cab-acciones"><a class="demo-volver" href="../../index.html#live">← Back to the project</a><span class="demo-etq" title="Nothing here is real: agents, questions and answers are invented and replayed in a loop">Simulated demo · synthetic data</span></div></header>' +
    '<nav class="ibia-areas" aria-label="Views">' +
    '<a href="../vivo/index.html" class="ibia-areas-pend' + (vista === 'vivo' ? ' activa' : '') + '"' + (vista === 'vivo' ? ' aria-current="page"' : '') + '>● Live</a>' +
    '<a href="../red/index.html"' + (vista === 'espacio' ? ' class="activa" aria-current="page"' : '') + '>🧠 Neural network</a>' +
    '<a href="../oficina/index.html"' + (vista === 'oficina' ? ' class="activa" aria-current="page"' : '') + '>🏢 Office</a></nav>' +
    '<main class="ibia-main" id="main" tabindex="-1">' +
    '<div class="ibia-bloque-cab"><h2>' + cfg.titulo + '</h2><p class="ibia-ayuda">' + cfg.ayuda +
    ' In the real system the question text and who asked are never shown; here every question is synthetic.</p>' +
    '<button type="button" class="ibia-btn demo-sim" id="sim-pregunta" title="Plays one more synthetic question">▶ Simulate question</button> ' +
    '<button type="button" class="ibia-btn ibia-btn-discreto" id="sim-tarea" title="Plays one more synthetic scheduled task">Simulate scheduled task</button></div>' +
    '<div class="ibia-vivo"><section class="ibia-panel' + (vista === 'vivo' ? ' ibia-vivo-escena' : '') + '" id="escena"' + (vista === 'vivo' ? '' : ' style="padding:0;overflow:hidden"') + '></section>' +
    '<aside class="ibia-panel ibia-vivo-feed"><h3 class="ibia-h3">Activity</h3><ol id="feed"><li class="ibia-mudo">Waiting for questions…</li></ol></aside></div>' +
    '</main>';

  var Clase = cfg.clase();
  if (!Clase) { $('#escena').innerHTML = '<p class="ibia-mudo">The view could not be loaded.</p>'; return; }

  /* ---- Activity feed: same wording rules as the real one, in English ---- */
  var DISPARO = { reloj: 'on schedule', correo: 'by e-mail', evento: 'on event' };
  var FASE = {
    inicio: function (e) {
      return e.origen === 'tarea'
        ? '<span class="ibia-prog">⏱ Scheduled task' + (e.tarea ? ' «' + esc(e.tarea) + '»' : '') + '</span> ' + esc(DISPARO[e.disparador] || '')
        : 'A question reaches IBIA' + (e.pregunta ? ': <em>«' + esc(e.pregunta) + '»</em>' : '');
    },
    memoria: function () { return 'IBIA reviews earlier conversations'; },
    agente: function (e) { return e.agente === 'IBIA' ? 'IBIA answers personally' : 'IBIA calls <b>' + esc(e.agente) + '</b>'; },
    piensa: function (e) { return '<b>' + esc(e.agente || 'IBIA') + '</b> thinks'; },
    herramienta: function (e) { return '<b>' + esc(e.agente) + '</b> goes to <b>' + esc(e.conector || e.fuente) + '</b> · ' + esc(e.herramienta || ''); },
    dato: function (e) {
      return e.ok === false ? '<span class="ibia-ko">✕ ' + esc(e.herramienta || '') + ' failed</span>'
        : '✓ data from ' + esc(e.herramienta || e.fuente) + (e.ms ? ' (' + (e.ms / 1000).toFixed(1) + ' s)' : '');
    },
    fin: function (e) {
      if (e.bloqueado) return '<span class="ibia-ko">⛔ Blocked by permissions</span> before reaching the model' + (e.respuesta ? ' · ' + esc(e.respuesta) : '');
      return (e.ok === false ? '⚠ Unresolved answer' : '✓ Answer delivered') + ' by <b>' + esc(e.agente) + '</b>' +
        (e.ms ? ' · ' + (e.ms / 1000).toFixed(1) + ' s' : '') + (e.respuesta ? '<br><span class="demo-resp">→ ' + esc(e.respuesta) + '</span>' : '');
    }
  };

  var agentes = Mock.agentes();
  var escena = new Clase($('#escena'), {
    modo: 'vivo', areas: Mock.areas,
    agentes: vista === 'vivo' ? agentes.map(function (a) { return { Nombre: a.Nombre, Estado: a.Estado, Area: a.Area }; }) : agentes,
    simular: function (agente) { Mock.simularPregunta(emitir, agente); }
  });
  var feed = $('#feed'), tareas = {};
  function anotar(e) {
    var t = FASE[e.fase];
    if (!t) return;
    var mudo = $('.ibia-mudo', feed);
    if (mudo) mudo.remove();
    var li = document.createElement('li');
    li.innerHTML = '<time>' + new Date(e.t * 1000).toLocaleTimeString('en-GB') + '</time> ' +
      (e.dep && e.fase === 'inicio' ? '<span class="ibia-area-chip">' + esc(e.dep) + '</span> ' : '') +
      (e.simulacion ? '<span class="ibia-etq">simulation</span> ' : '') + t(e);
    if (e.fase === 'inicio' && e.origen === 'tarea') tareas[e.id] = 1;
    if (tareas[e.id]) li.classList.add('ibia-vivo-prog');
    else li.style.borderLeftColor = escena.color(e.id);
    feed.insertBefore(li, feed.firstChild);
    while (feed.children.length > 60) feed.lastChild.remove();
  }
  function emitir(e) {
    anotar(e);
    try { escena.evento(e); } catch (err) { if (window.console) console.error(err); }
  }

  $('#sim-pregunta').addEventListener('click', function () { Mock.simularPregunta(emitir); });
  $('#sim-tarea').addEventListener('click', function () { Mock.simularTarea(emitir); });
  Mock.iniciar(emitir);
})();
