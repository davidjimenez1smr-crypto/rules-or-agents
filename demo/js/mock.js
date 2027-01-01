/* IBIA public demo — mock back end.
   Replaces every server call of the real system. It holds a synthetic list of areas and agents and replays a synthetic
   script of activity events, in a loop, with the SAME shape the real live-activity endpoint returns:
     { t: unix seconds, id, dep, fase: 'inicio'|'memoria'|'agente'|'piensa'|'herramienta'|'dato'|'fin',
       origen, tarea, disparador, agente, area, fuente, conector, herramienta, ok, ms }
   Demo-only extra fields (never sent by the real system, which does not expose question text):
     pregunta (synthetic question), respuesta (synthetic answer), bloqueado (stopped by permissions before the model).
   No network, no storage: everything below is invented for the demo. */
(function () {
  'use strict';
  if (window.IbiaMock) return;

  var AREAS = ['IT', 'Administration', 'HR', 'R&D', 'Operations', 'Quality', 'Controlling', 'General'];

  // Estado: internal values of the real system ('Activo' = active, 'Borrador' = draft, drawn in grey)
  var AGENTES = [
    { Id: 1, Nombre: 'IT support', Area: 'IT', Estado: 'Activo' },
    { Id: 12, Nombre: 'ERP expert', Area: 'IT', Estado: 'Activo' },
    { Id: 11, Nombre: 'Power BI analyst', Area: 'IT', Estado: 'Activo' },
    { Id: 13, Nombre: 'IT developer', Area: 'IT', Estado: 'Activo' },
    { Id: 15, Nombre: 'Labelling', Area: 'IT', Estado: 'Activo' },
    { Id: 14, Nombre: 'Orders', Area: 'Administration', Estado: 'Activo' },
    { Id: 7, Nombre: 'Invoicing', Area: 'Administration', Estado: 'Borrador' },
    { Id: 10, Nombre: 'HR', Area: 'HR', Estado: 'Activo' },
    { Id: 5, Nombre: 'Raw materials', Area: 'R&D', Estado: 'Activo' },
    { Id: 2, Nombre: 'Formulation', Area: 'R&D', Estado: 'Borrador' },
    { Id: 3, Nombre: 'Regulatory files', Area: 'R&D', Estado: 'Borrador' },
    { Id: 6, Nombre: 'Production', Area: 'Operations', Estado: 'Borrador' },
    { Id: 8, Nombre: 'Quality control', Area: 'Quality', Estado: 'Borrador' },
    { Id: 9, Nombre: 'Controlling', Area: 'Controlling', Estado: 'Borrador' },
    { Id: 16, Nombre: 'General', Area: 'General', Estado: 'Activo' }
  ].map(function (a) { a.Avatar = null; return a; });   // Avatar null → default look generated from the Id

  function areaDe(nombre) { for (var i = 0; i < AGENTES.length; i++) if (AGENTES[i].Nombre === nombre) return AGENTES[i].Area; return null; }

  /* A question from a person: IBIA receives it, checks memory, routes it, the agent calls its tools and answers. */
  function pregunta(dep, texto, agente, herramientas, respuesta) {
    var p = [
      [0, { fase: 'inicio', origen: 'persona', dep: dep, pregunta: texto }],
      [700, { fase: 'memoria' }],
      [1300, { fase: 'piensa', agente: 'IBIA' }],
      [2600, { fase: 'agente', agente: agente, area: areaDe(agente) }],
      [3300, { fase: 'piensa', agente: agente }]
    ];
    var ms = 4300;
    herramientas.forEach(function (h) {
      p.push([ms, { fase: 'herramienta', agente: agente, fuente: h[0], conector: h[1], herramienta: h[2] }]);
      p.push([ms + 2200, { fase: 'dato', agente: agente, fuente: h[0], herramienta: h[2], ok: true, ms: h[3] }]);
      ms += 3400;
    });
    p.push([ms, { fase: 'piensa', agente: agente }]);
    p.push([ms + 1800, { fase: 'fin', agente: agente, ok: true, ms: ms + 1800, respuesta: respuesta }]);
    return p;
  }

  /* A scheduled task: it enters on the left and goes straight to its agent, without going through IBIA. */
  function tarea(nombre, disparador, agente, herramientas, respuesta) {
    var p = [
      [0, { fase: 'inicio', origen: 'tarea', tarea: nombre, disparador: disparador, dep: 'IT' }],
      [900, { fase: 'agente', agente: agente, area: areaDe(agente) }],
      [1600, { fase: 'piensa', agente: agente }]
    ];
    var ms = 2600;
    herramientas.forEach(function (h) {
      p.push([ms, { fase: 'herramienta', agente: agente, fuente: h[0], conector: h[1], herramienta: h[2] }]);
      p.push([ms + 2200, { fase: 'dato', agente: agente, fuente: h[0], herramienta: h[2], ok: true, ms: h[3] }]);
      ms += 3400;
    });
    p.push([ms, { fase: 'piensa', agente: agente }]);
    p.push([ms + 1800, { fase: 'fin', agente: agente, ok: true, ms: ms + 1800, respuesta: respuesta }]);
    return p;
  }

  var KB = ['conocimiento', 'Knowledge base'];
  var GUION = [
    pregunta('Logistics', 'Cost to send a pallet to postcode 16001?', 'Orders',
      [KB.concat(['lookup_tariff', 640])], '52 € per pallet (synthetic tariff).'),
    pregunta('Administration', 'My screen goes black whenever I plug the laptop into the dock', 'IT support',
      [KB.concat(['search_knowledge', 520]), ['invgate', 'IT tickets', 'classify_ticket', 1380]],
      'Known dock issue: steps sent, ticket classified as Hardware › Docking station.'),
    pregunta('Administration', 'Order PDF in a new layout… (attached)', 'Orders',
      [['ax', 'AX', 'validate_customer', 910], ['ax', 'AX', 'validate_item', 1060]],
      'Customer and items validated in the ERP (read-only); order draft ready for review.'),
    pregunta('Operations', 'How many days of holiday do I have a year?', 'HR',
      [KB.concat(['search_knowledge', 480])], '22 working days a year (synthetic policy).'),
    [   // asked from Logistics, outside that person's permissions: stopped before it reaches the model
      [0, { fase: 'inicio', origen: 'persona', dep: 'Logistics', pregunta: 'What was group turnover last month?' }],
      [1400, { fase: 'fin', agente: 'IBIA', ok: false, bloqueado: true, ms: 90, respuesta: 'Blocked by permissions before the model: finance data is not available to this department.' }]
    ],
    tarea('Review incomplete items', 'reloj', 'Power BI analyst',
      [['ax', 'AX', 'incomplete_items', 1240]], '3 items with missing data reported (synthetic).')
  ];
  var PAUSA = 3500;   // ms between two conversations

  function nuevoId() { return 'demo' + Math.floor(Math.random() * 0xffffffff).toString(16); }

  /** Plays one script (list of [ms, event]) and sends each event to onEvento with t/id filled in. Returns total ms. */
  function reproducir(pasos, onEvento, extra) {
    var id = nuevoId(), timers = [];
    pasos.forEach(function (p) {
      timers.push(setTimeout(function () {
        var e = { t: Date.now() / 1000, id: id };
        var d = p[1], k;
        for (k in d) e[k] = d[k];
        if (extra) for (k in extra) e[k] = extra[k];
        onEvento(e);
      }, p[0]));
    });
    return { ms: pasos[pasos.length - 1][0], cancelar: function () { timers.forEach(clearTimeout); } };
  }

  /** Endless loop over the scripted scenarios. Waits while the tab is hidden (like the real view, which does not animate then). */
  function iniciar(onEvento) {
    var i = 0, vivo = true, actual = null, tmr = 0;
    function siguiente() {
      if (!vivo) return;
      if (document.hidden) { tmr = setTimeout(siguiente, 1000); return; }
      actual = reproducir(GUION[i++ % GUION.length], onEvento);
      tmr = setTimeout(siguiente, actual.ms + PAUSA);
    }
    tmr = setTimeout(siguiente, 800);
    return { parar: function () { vivo = false; clearTimeout(tmr); if (actual) actual.cancelar(); } };
  }

  // Tools used when a question is simulated for one specific agent (from the Office agent card)
  var HERR = {
    'IT support': ['invgate', 'IT tickets', 'search_tickets'], 'ERP expert': ['ax', 'AX', 'read_only_query'],
    'Power BI analyst': ['powerbi', 'Power BI', 'dax_query'], 'IT developer': ['invgate', 'IT tickets', 'register_request'],
    'Labelling': ['conocimiento', 'Knowledge base', 'print_status'], 'Orders': ['ax', 'AX', 'validate_customer'],
    'HR': ['conocimiento', 'Knowledge base', 'search_knowledge'], 'Raw materials': ['conocimiento', 'Knowledge base', 'search_documents'],
    'General': ['conocimiento', 'Knowledge base', 'search_knowledge']
  };

  /** One extra question or task on demand (buttons «Simulate …»), marked as simulation. */
  function simularPregunta(onEvento, agente) {
    if (agente) {
      var h = HERR[agente] || HERR.General;
      return reproducir(pregunta('Demo', 'Synthetic test question for ' + agente, agente, [h.concat([900])], 'Synthetic answer.'), onEvento, { simulacion: true });
    }
    return reproducir(GUION[Math.floor(Math.random() * 4)], onEvento, { simulacion: true });
  }
  function simularTarea(onEvento) { return reproducir(GUION[5], onEvento, { simulacion: true }); }

  window.IbiaMock = {
    areas: AREAS.slice(),
    agentes: function () { return AGENTES.map(function (a) { var x = {}; for (var k in a) x[k] = a[k]; return x; }); },
    iniciar: iniciar,
    simularPregunta: simularPregunta,
    simularTarea: simularTarea
  };
})();
