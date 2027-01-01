/* IBIA animated scene (public static demo, synthetic data): a person asks, IBIA calls the agent, the agent goes to
   the data source (Power BI, IT tickets…), comes back with the data and IBIA delivers it. Scheduled tasks enter on the
   left (clock, e-mail, event) and go DIRECTLY to the agent, without passing through IBIA. Modes: «uno» (one
   conversation) and «vivo» (Live: all conversations and all agents; non-active agents in grey).
   Trace events: inicio, agente, piensa, memoria, herramienta, dato, fin.
   «inicio» may carry origen ('persona' by default | 'tarea'), tarea (name) and disparador ('reloj'|'correo'|'evento').
   Demo-only optional fields: pregunta (synthetic question text) and bloqueado (blocked by permissions before the model).
   Self-contained (no dependencies); everything uses the «ibia-e-» prefix. */
(function () {
  'use strict';
  if (window.IbiaEscena) return;

  var NS = 'http://www.w3.org/2000/svg';
  var QUIETO = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SUAVE = 'cubic-bezier(.65,0,.35,1)';
  // Kit de marca (los mismos valores que ibia.css)
  var C = {
    azul: '#0057B8', azulOsc: '#00458f', lav: '#E8F0FA', naranja: '#FF7900', tinta: '#1f2a37', tinta2: '#6b7785',
    linea: '#e3e7ec', carta: '#ffffff', ok: '#1d7a3e', rojo: '#b42318', prog: '#6D5BD0', progLav: '#EFEDFB'
  };
  // Iconos de trazo en una rejilla de 24×24
  var ICONOS = {
    libro: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 7h6',
    barras: 'M5 20v-8M12 20V5M19 20v-5',
    ticket: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14.5 7v10',
    caja: 'M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4zM3.5 7.5 12 11.5l8.5-4M12 11.5v9',
    casa: 'M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5',
    globo: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM3 12h18M12 3c3.2 3.4 3.2 14.6 0 18M12 3c-3.2 3.4-3.2 14.6 0 18',
    doc: 'M6.5 3H14l4 4v14H6.5zM14 3v4h4M9.5 12h5M9.5 16h5',
    enchufe: 'M9 3v5M15 3v5M6.5 8h11v3a5.5 5.5 0 0 1-11 0zM12 16.5V21',
    reloj: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7.5V12l3 2',
    correo: 'M3.5 6h17v12h-17zM3.5 7l8.5 6 8.5-6',
    rayo: 'M13 2.5 4.5 14H11l-1 7.5L18.5 10H12z',
    persona: 'M12 4a3.8 3.8 0 1 0 0 7.6a3.8 3.8 0 1 0 0-7.6zM4.5 20.5c.9-3.7 3.8-5.6 7.5-5.6s6.6 1.9 7.5 5.6',
    bandeja: 'M3.5 13.5 6 5h12l2.5 8.5V19h-17zM3.5 13.5h5l1 2.5h5l1-2.5h5',
    sitio: 'M9 3.5a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM16.5 9a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7zM10 14.5a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 1 0 0-6.4z',
    nube: 'M7 18.5h10.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.6 9.2A4.7 4.7 0 0 0 7 18.5z',
    ok: 'M5 12.5l4.5 4.5L19 7.5',
    ko: 'M7 7l10 10M17 7 7 17'
  };
  var FUENTES = {
    conocimiento: { nombre: 'Knowledge', color: '#5B687D', icono: 'libro' },
    powerbi: { nombre: 'Power BI', color: '#D9A400', icono: 'barras' },
    invgate: { nombre: 'IT tickets', color: '#0A9BD7', icono: 'ticket' },
    ax: { nombre: 'AX', color: '#0063B1', icono: 'caja' },
    intranet: { nombre: 'Intranet', color: '#0057B8', icono: 'casa' },
    dgx: { nombre: 'IBIA (files)', color: '#5E9E00', icono: 'doc' },
    internet: { nombre: 'Internet', color: '#2E86DE', icono: 'globo' },
    // The person's Microsoft 365: tools report source 'outlook' | 'sharepoint' | 'onedrive'
    outlook: { nombre: 'Outlook', color: '#0F6CBD', icono: 'bandeja' },
    sharepoint: { nombre: 'SharePoint', color: '#038387', icono: 'sitio' },
    onedrive: { nombre: 'OneDrive', color: '#0364B8', icono: 'nube' },
    otro: { nombre: 'Data', color: '#5B687D', icono: 'enchufe' }
  };
  var ORDEN = ['conocimiento', 'powerbi', 'invgate', 'ax', 'intranet', 'outlook', 'sharepoint', 'onedrive', 'internet', 'dgx'];
  var PASO_AGENTE = 56;   // separación vertical entre tarjetas de agente (y mínima entre fuentes)
  var DISPARADORES = {
    reloj: { nombre: 'By time', icono: 'reloj' },
    correo: { nombre: 'By e-mail', icono: 'correo' },
    evento: { nombre: 'By event', icono: 'rayo' }
  };
  // Agent status is stored in Spanish ('Activo' / 'Borrador'); only the English label is ever displayed
  function estadoTexto(estado) { return estado === 'Activo' ? 'Active' : estado === 'Borrador' ? 'Draft' : 'Inactive'; }
  var COLORES = ['#FF7900', '#00A3A3', '#8E44AD', '#E74C3C', '#2E86DE', '#27AE60', '#D35400', '#C2185B'];
  var nEscenas = 0;   // ids únicos de degradados (puede haber widget y SMA en la misma página)
  // Three.js (r149 classic build exposing window.THREE) in ../lib/ relative to this file; loaded only when a scene exists
  var YO = document.currentScript && document.currentScript.src;
  var RUTA_TRES = (YO ? YO.replace(/[^\/]*$/, '') : '../js/') + '../lib/three.min.js';

  var CSS = [
    '.ibia-e{position:relative;font-family:inherit;color:' + C.tinta + '}',
    '.ibia-e svg{display:block;width:100%;height:auto;overflow:visible}',
    '.ibia-e text{font-family:Aeonik,Verdana,Geneva,sans-serif}',
    '.ibia-e-sombra{filter:drop-shadow(0 1px 1.5px rgba(31,42,55,.08)) drop-shadow(0 6px 14px rgba(31,42,55,.07))}',
    '.ibia-e-nodo .ibia-e-borde{transition:stroke .35s ease,stroke-width .35s ease}',
    '.ibia-e-activo .ibia-e-borde{stroke:' + C.azul + ';stroke-width:2}',
    '.ibia-e-prog.ibia-e-activo .ibia-e-borde{stroke:' + C.prog + '}',
    '.ibia-e-pulso{opacity:0;transform-box:fill-box;transform-origin:center}',
    '.ibia-e-activo .ibia-e-pulso{animation:ibia-e-pulso 1.6s ease-out infinite}',
    '@keyframes ibia-e-pulso{0%{opacity:.45;transform:scale(1)}100%{opacity:0;transform:scale(1.18)}}',
    '.ibia-e-apagado{filter:grayscale(1);opacity:.42;transition:opacity .4s ease,filter .4s ease}',
    '.ibia-e-apagado.ibia-e-activo{opacity:.8}',
    '.ibia-e-viaja{animation:ibia-e-bote .5s ease-in-out infinite alternate}',
    '@keyframes ibia-e-bote{from{transform:translateY(0)}to{transform:translateY(-2.5px)}}',
    '.ibia-e-puntos{transition:opacity .25s ease}',
    '.ibia-e-puntos circle{animation:ibia-e-punto 1s ease-in-out infinite}',
    '.ibia-e-puntos circle:nth-child(4){animation-delay:.15s}.ibia-e-puntos circle:nth-child(5){animation-delay:.3s}',
    '@keyframes ibia-e-punto{0%,100%{opacity:.25}50%{opacity:1}}',
    '.ibia-e-rastro{stroke-dasharray:5 6;animation:ibia-e-rastro 1s linear infinite;transition:opacity .6s ease}',
    '@keyframes ibia-e-rastro{to{stroke-dashoffset:-22}}',
    '.ibia-e-texto{font-size:12.5px;color:' + C.tinta2 + ';text-align:center;min-height:18px;margin-top:4px}',
    '.ibia-e-texto b{color:' + C.tinta + ';font-weight:600}',
    '.ibia-e-texto .ibia-e-prog-t{color:' + C.prog + ';font-weight:600}',
    // Muñecos 3D: un lienzo WebGL encima del SVG; las figuras planas se esconden cuando está listo
    '.ibia-e-lienzo{position:absolute;left:0;top:0;pointer-events:none}',
    '.ibia-e-3d .ibia-e-plano{display:none}',
    '@media (prefers-reduced-motion: reduce){.ibia-e *{animation:none!important;transition:none!important}}'
  ].join('\n');

  function css() {
    if (document.getElementById('ibia-e-estilos')) return;
    var s = document.createElement('style');
    s.id = 'ibia-e-estilos';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function s(tag, attrs, padre, texto) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] !== null && attrs[k] !== undefined) e.setAttribute(k, attrs[k]);
    if (texto !== undefined) e.textContent = texto;
    if (padre) padre.appendChild(e);
    return e;
  }

  function icono(padre, nombre, x, y, tam, color, grosor) {
    var g = s('g', { transform: 'translate(' + (x - tam / 2) + ',' + (y - tam / 2) + ') scale(' + (tam / 24) + ')' }, padre);
    s('path', { d: ICONOS[nombre] || ICONOS.enchufe, fill: 'none', stroke: color, 'stroke-width': grosor || 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    return g;
  }

  function esperar(ms) { return new Promise(function (r) { setTimeout(r, QUIETO ? 0 : ms); }); }

  function tr(p) { return 'translate(' + p[0] + 'px,' + p[1] + 'px)'; }

  /** Mueve un grupo por una lista de puntos (dos = recta; más = curva muestreada). */
  function mover(g, puntos, ms) {
    var fin = puntos[puntos.length - 1];
    g.style.transform = tr(fin);
    if (QUIETO || !g.animate) return Promise.resolve();
    var a = g.animate(puntos.map(function (p) { return { transform: tr(p) }; }), { duration: ms, easing: SUAVE });
    // Con la pestaña en segundo plano el navegador pausa las animaciones: nunca se espera más de lo previsto
    return a.finished ? Promise.race([a.finished.catch(function () {}), esperar(ms + 150)]) : esperar(ms);
  }

  /** Curva cuadrática de p0 a p1 con punto de control c, muestreada. */
  function curva(p0, c, p1, n) {
    var out = [];
    n = n || 16;
    for (var i = 0; i <= n; i++) {
      var t = i / n, u = 1 - t;
      out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]);
    }
    return out;
  }

  function corto(t, n) { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; }

  /* ---------- Figuras ---------- */
  function robot(padre, idGrad) {
    var g = s('g', { class: 'ibia-e-nodo' }, padre);
    s('circle', { r: 34, fill: 'none', stroke: C.azul, 'stroke-width': 2, class: 'ibia-e-pulso' }, g);
    var plano = s('g', { class: 'ibia-e-plano' }, g);
    s('line', { x1: 0, y1: -30, x2: 0, y2: -38, stroke: C.azulOsc, 'stroke-width': 2, 'stroke-linecap': 'round' }, plano);
    s('circle', { cx: 0, cy: -40, r: 3.5, fill: C.naranja }, plano);
    s('circle', { r: 30, fill: 'url(#' + idGrad + ')', class: 'ibia-e-sombra ibia-e-borde', stroke: 'transparent' }, plano);
    s('rect', { x: -19, y: -13, width: 38, height: 22, rx: 11, fill: 'rgba(255,255,255,.16)' }, plano);
    s('rect', { x: -11, y: -8, width: 6, height: 11, rx: 3, fill: '#fff' }, plano);
    s('rect', { x: 5, y: -8, width: 6, height: 11, rx: 3, fill: '#fff' }, plano);
    s('path', { d: 'M-7 14q7 5 14 0', stroke: '#fff', 'stroke-width': 2.2, fill: 'none', 'stroke-linecap': 'round' }, plano);
    s('text', { x: 0, y: 50, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: C.tinta, 'letter-spacing': '.04em' }, g, 'IBIA');
    return g;
  }

  /** Burbuja de «pensando» (tres puntos). */
  function puntos(padre, x, y) {
    var g = s('g', { class: 'ibia-e-puntos', opacity: 0, transform: 'translate(' + x + ',' + y + ')' }, padre);
    s('rect', { x: -17, y: -9, width: 34, height: 18, rx: 9, fill: C.carta, stroke: C.linea, class: 'ibia-e-sombra' }, g);
    s('path', { d: 'M-6 8l-3 6 8-5z', fill: C.carta }, g);
    [-8, 0, 8].forEach(function (cx) { s('circle', { cx: cx, cy: 0, r: 2.4, fill: C.tinta2 }, g); });
    return g;
  }

  /** Nodo de entrada: una persona (azul) o un disparador de tarea programada (violeta). */
  function entrada(padre, clave, x, y, etiqueta) {
    var prog = clave !== 'persona';
    var g = s('g', { class: 'ibia-e-nodo' + (prog ? ' ibia-e-prog' : ''), transform: 'translate(' + x + ',' + y + ')' }, padre);
    if (prog) {
      s('rect', { x: -24, y: -24, width: 48, height: 48, rx: 15, fill: 'none', stroke: C.prog, 'stroke-width': 2, class: 'ibia-e-pulso' }, g);
      s('rect', { x: -21, y: -21, width: 42, height: 42, rx: 13, fill: C.progLav, stroke: '#DCD6F7', class: 'ibia-e-borde' }, g);
      icono(g, DISPARADORES[clave].icono, 0, 0, 22, C.prog, 2);
    } else {
      s('circle', { r: 26, fill: 'none', stroke: C.azul, 'stroke-width': 2, class: 'ibia-e-pulso' }, g);
      s('circle', { r: 22, fill: C.lav, stroke: '#CFE0F5', class: 'ibia-e-borde' }, g);
      icono(g, 'persona', 0, 0, 24, C.azul, 2).setAttribute('class', 'ibia-e-plano');
    }
    s('text', { x: 0, y: 40, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 600, fill: C.tinta2 }, g, etiqueta);
    return { g: g, x: x, y: y };
  }

  /** Ficha del agente: un círculo con cara que viaja a las fuentes; lleva el dato en una insignia. */
  function ficha(padre, color) {
    var g = s('g', {}, padre);
    var cuerpo = s('g', { class: 'ibia-e-plano' }, g);
    s('circle', { r: 15, fill: color, class: 'ibia-e-sombra' }, cuerpo);
    s('circle', { r: 15, fill: 'none', stroke: 'rgba(255,255,255,.35)', 'stroke-width': 1.5 }, cuerpo);
    s('rect', { x: -6.5, y: -5, width: 4, height: 7, rx: 2, fill: '#fff' }, cuerpo);
    s('rect', { x: 2.5, y: -5, width: 4, height: 7, rx: 2, fill: '#fff' }, cuerpo);
    s('path', { d: 'M-4 5.5q4 3 8 0', stroke: '#fff', 'stroke-width': 1.6, fill: 'none', 'stroke-linecap': 'round' }, cuerpo);
    var carga = s('g', { opacity: 0, transform: 'translate(12,-12)' }, g);
    var fondo = s('circle', { r: 9, fill: C.carta, stroke: C.linea, class: 'ibia-e-sombra' }, carga);
    var marca = s('g', {}, carga);
    return { g: g, cuerpo: cuerpo, carga: carga, fondo: fondo, marca: marca, color: color };
  }

  function fuenteNodo(padre, clave, x, y, ancho) {
    var f = FUENTES[clave] || FUENTES.otro;
    var g = s('g', { class: 'ibia-e-nodo', transform: 'translate(' + x + ',' + y + ')' }, padre);
    s('rect', { x: -ancho / 2 - 3, y: -24, width: ancho + 6, height: 48, rx: 15, fill: 'none', stroke: f.color, 'stroke-width': 2, class: 'ibia-e-pulso' }, g);
    s('rect', { x: -ancho / 2, y: -21, width: ancho, height: 42, rx: 13, fill: C.carta, stroke: C.linea, class: 'ibia-e-sombra ibia-e-borde' }, g);
    s('rect', { x: -ancho / 2 + 7, y: -14, width: 28, height: 28, rx: 9, fill: f.color, opacity: .13 }, g);
    icono(g, f.icono, -ancho / 2 + 21, 0, 17, f.color, 2.1);
    s('text', { x: -ancho / 2 + 42, y: 4, 'font-size': 11.5, 'font-weight': 600, fill: C.tinta }, g, corto(f.nombre, 13));
    return { g: g, x: x, y: y, ancho: ancho };
  }

  /** Sobre que vuela (pregunta, encargo o respuesta) por una lista de puntos. */
  function sobre(capa, puntosRuta, color, simbolo, ms) {
    var g = s('g', {}, capa);
    s('rect', { x: -14, y: -10, width: 28, height: 20, rx: 10, fill: C.carta, stroke: color, 'stroke-width': 1.8, class: 'ibia-e-sombra' }, g);
    if (simbolo === 'ok' || simbolo === 'ko') icono(g, simbolo, 0, 0, 13, color, 2.6);
    else s('text', { x: 0, y: 4.3, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: color }, g, simbolo || '?');
    return mover(g, puntosRuta, ms || 750).then(function () { g.remove(); });
  }

  /* ---------- Muñecos 3D (Three.js) ----------
     Un lienzo WebGL transparente encima del SVG, con cámara ortográfica en las mismas coordenadas que el viewBox.
     Los muñecos no llevan su propia lógica de movimiento: cada fotograma leen dónde está la ficha SVG (que sigue
     animándose con mover()) y de ahí sacan si andan, hacia dónde miran, si piensan, trabajan o traen el dato.
     Si Three.js o WebGL no están disponibles, la escena se queda en 2D como antes. */
  var promesaTres = null;
  function cargarTres() {
    if (window.THREE) return Promise.resolve(window.THREE);
    if (!promesaTres) promesaTres = new Promise(function (ok) {
      var sc = document.createElement('script');
      sc.src = RUTA_TRES;
      sc.async = true;
      sc.onload = function () { ok(window.THREE || null); };
      sc.onerror = function () { ok(null); };
      document.head.appendChild(sc);
    });
    return promesaTres;
  }

  // Geometrías compartidas entre muñecos y escenas (son pocas y pequeñas: no se liberan)
  var GEO = {};
  function geo(clave, crear) { return GEO[clave] || (GEO[clave] = crear()); }
  function esfera(T) { return geo('esf', function () { return new T.SphereGeometry(1, 24, 16); }); }
  function capsula(T, r, l) { return geo('cap' + r + '_' + l, function () { return new T.CapsuleGeometry(r, l, 6, 14); }); }
  function cilindro(T) { return geo('cil', function () { return new T.CylinderGeometry(1, 1, 1, 14); }); }
  function disco(T) { return geo('dis', function () { return new T.CircleGeometry(1, 28); }); }
  function sonrisa(T) { return geo('son', function () { return new T.TorusGeometry(1, .22, 6, 18, Math.PI); }); }
  function casco(T) { return geo('cas', function () { return new T.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * .5); }); }

  function malla(T, g, m, padre, x, y, z) {
    var o = new T.Mesh(g, m);
    o.position.set(x || 0, y || 0, z || 0);
    padre.add(o);
    return o;
  }

  /** Esqueleto común: raíz (posición, escala, inclinación de cámara) › cuerpo (giro, bote) + sombra en el suelo. */
  function nuevoMuneco(T, S, pie) {
    var d = { root: new T.Group(), cuerpo: new T.Group(), mats: [], brazos: [], piernas: [], ojos: [], S: S, pie: pie,
      amp: 0, fase: 0, px: null, py: null, parpadeo: 1 + Math.random() * 3, semilla: Math.random() * 6, tinte: '' };
    d.mat = function (color, extra) {
      var m = new T.MeshStandardMaterial({ color: color, roughness: .55, metalness: 0 });
      for (var k in extra || {}) m[k] = k === 'emissive' ? new T.Color(extra[k]) : extra[k];
      m.userData.base = m.color.clone();
      d.mats.push(m);
      return m;
    };
    d.cuerpo.rotation.order = 'YXZ';   // inclinarse hacia delante en su propio eje, luego girar
    d.root.add(d.cuerpo);
    d.root.rotation.x = .28;           // vista un poco desde arriba
    var ms = new T.MeshBasicMaterial({ color: 0x1f2a37, transparent: true, opacity: .16, depthWrite: false });
    ms.userData.op = .16;
    d.mats.push(ms);
    var so = malla(T, disco(T), ms, d.root, 0, .003, 0);
    so.rotation.x = -Math.PI / 2;
    so.scale.set(.27, .2, 1);
    return d;
  }

  /** Persona o agente: piernas, torso, brazos articulados en hombro y cadera, cabeza con ojos que parpadean. */
  function humano(T, op) {
    var d = nuevoMuneco(T, op.S, op.pie);
    var mTraje = d.mat(op.traje), mPierna = d.mat(op.pierna), mPiel = d.mat(op.piel), mPelo = d.mat(op.pelo);
    var mOjo = d.mat('#1f2a37', { roughness: .3 });
    [-1, 1].forEach(function (lado) {
      var p = new T.Group();
      p.position.set(lado * .075, .44, 0);
      d.cuerpo.add(p);
      malla(T, capsula(T, .055, .24), mPierna, p, 0, -.2, 0);
      malla(T, esfera(T), mPierna, p, 0, -.39, .03).scale.set(.065, .045, .09);
      d.piernas.push(p);
    });
    malla(T, capsula(T, .12, .14), mTraje, d.cuerpo, 0, .59, 0);
    if (op.emblema) malla(T, disco(T), d.mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: .25 }), d.cuerpo, 0, .63, .121).scale.setScalar(.042);
    [-1, 1].forEach(function (lado) {
      var p = new T.Group();
      p.position.set(lado * .165, .72, 0);
      p.userData.lado = lado;
      d.cuerpo.add(p);
      malla(T, capsula(T, .045, .17), mTraje, p, 0, -.13, 0);
      malla(T, esfera(T), mPiel, p, 0, -.29, 0).scale.setScalar(.055);
      d.brazos.push(p);
    });
    var cab = new T.Group();
    cab.position.y = .78;
    d.cuerpo.add(cab);
    malla(T, esfera(T), mPiel, cab, 0, .17, 0).scale.setScalar(.17);
    [-1, 1].forEach(function (lado) { d.ojos.push(malla(T, capsula(T, .022, .03), mOjo, cab, lado * .06, .19, .15)); });
    var boca = malla(T, sonrisa(T), mOjo, cab, 0, .115, .152);
    boca.scale.setScalar(.05);
    boca.rotation.z = Math.PI;
    var pelo = malla(T, casco(T), mPelo, cab, 0, .17, 0);
    pelo.scale.setScalar(.178);
    pelo.rotation.x = op.antena ? -.2 : -.35;
    if (op.antena) {
      malla(T, cilindro(T), mPelo, cab, 0, .375, 0).scale.set(.01, .08, .01);
      d.antena = malla(T, esfera(T), d.mat(op.antena, { emissive: op.antena, emissiveIntensity: .35 }), cab, 0, .43, 0);
      d.antena.scale.setScalar(.03);
    }
    d.cabeza = cab;
    return d;
  }

  /** IBIA: robot redondo que flota, con visera, antena naranja y bracitos. */
  function robot3d(T) {
    var d = nuevoMuneco(T, 58, 29);
    var azul = d.mat('#2D7DD2', { roughness: .35 }), osc = d.mat(C.azulOsc, { roughness: .4 });
    var luz = d.mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: .6 });
    malla(T, esfera(T), azul, d.cuerpo, 0, .5, 0).scale.set(.5, .46, .45);
    var visera = malla(T, capsula(T, .15, .34), d.mat('#0b2545', { roughness: .15, metalness: .2 }), d.cuerpo, 0, .54, .4);
    visera.rotation.z = Math.PI / 2;
    visera.scale.set(1, 1, .5);
    [-1, 1].forEach(function (lado) {
      d.ojos.push(malla(T, capsula(T, .035, .05), luz, d.cuerpo, lado * .12, .55, .47));
      var oreja = malla(T, cilindro(T), osc, d.cuerpo, lado * .49, .55, 0);
      oreja.rotation.z = Math.PI / 2;
      oreja.scale.set(.085, .07, .085);
      var p = new T.Group();
      p.position.set(lado * .46, .42, 0);
      p.userData.lado = lado;
      d.cuerpo.add(p);
      malla(T, capsula(T, .06, .12), osc, p, 0, -.12, 0);
      malla(T, esfera(T), d.mat('#eef3fa'), p, 0, -.26, 0).scale.setScalar(.07);
      d.brazos.push(p);
    });
    var boca = malla(T, sonrisa(T), luz, d.cuerpo, 0, .37, .425);
    boca.scale.setScalar(.07);
    boca.rotation.z = Math.PI;
    malla(T, cilindro(T), osc, d.cuerpo, 0, 1.02, 0).scale.set(.015, .16, .015);
    d.antena = malla(T, esfera(T), d.mat(C.naranja, { emissive: C.naranja, emissiveIntensity: .35 }), d.cuerpo, 0, 1.12, 0);
    d.antena.scale.setScalar(.055);
    d.robot = true;
    return d;
  }

  /** Coloca el muñeco donde está su ancla SVG y calcula su velocidad (de ahí sale si anda y hacia dónde). */
  function colocar(d, x, y, dt) {
    d.root.position.set(x, -(y + d.pie), y * .5);   // más abajo en pantalla = más cerca
    d.root.scale.setScalar(d.S);
    var vx = 0, vy = 0;
    if (d.px !== null && dt > 0) { vx = (x - d.px) / dt; vy = (y - d.py) / dt; }
    d.px = x; d.py = y;
    return { vx: vx, andando: Math.sqrt(vx * vx + vy * vy) > 12 };
  }

  function acercar(actual, objetivo, k) { return actual + (objetivo - actual) * k; }

  /** Gris (agente no activo) y transparencia: solo se recalcula cuando cambia. */
  function tenir(d, gris, opacidad) {
    var clave = gris + '|' + opacidad;
    if (d.tinte === clave) return;
    d.tinte = clave;
    d.mats.forEach(function (m) {
      if (m.userData.base) {
        m.color.copy(m.userData.base);
        if (gris) { var l = m.color.r * .3 + m.color.g * .59 + m.color.b * .11; m.color.setRGB(l, l, l); }
      }
      m.transparent = opacidad < 1 || m.userData.op !== undefined;
      m.opacity = (m.userData.op !== undefined ? m.userData.op : 1) * opacidad;
      m.needsUpdate = true;
    });
  }

  function parpadear(d, dt, anim) {
    d.parpadeo -= dt;
    if (d.parpadeo < 0) d.parpadeo = 2.5 + Math.random() * 3.5;
    var y = anim && d.parpadeo < .12 ? .15 : 1;
    d.ojos.forEach(function (o) { o.scale.y = y; });
  }

  /** Pose de persona o agente. est: {piensa, trabaja, carga, saluda, yaw}. */
  function animarHumano(d, mov, est, t, dt, anim) {
    var k = anim ? 1 - Math.exp(-dt * 16) : 1;
    var kGiro = anim ? 1 - Math.exp(-dt * 7) : 1;
    d.amp = acercar(d.amp, mov.andando && anim ? 1 : 0, anim ? 1 - Math.exp(-dt * 10) : 1);
    if (mov.andando && anim) d.fase += dt * 11;
    var paso = Math.sin(d.fase) * d.amp;
    d.piernas[0].rotation.x = acercar(d.piernas[0].rotation.x, paso * .7, k);
    d.piernas[1].rotation.x = acercar(d.piernas[1].rotation.x, -paso * .7, k);
    d.brazos.forEach(function (b, i) {
      var lado = b.userData.lado, rx = (i ? 1 : -1) * paso * .6, rz = lado * .12;
      if (est.trabaja) { rx = -1.15 + (anim ? Math.sin(t * 16 + i * Math.PI) * .15 : 0); rz = lado * .05; }
      if (lado > 0 && est.piensa) { rx = -2.1; rz = -.5; }
      if (lado > 0 && est.carga) { rx = 0; rz = 2.5; }
      if (lado > 0 && est.saluda) { rx = 0; rz = 2.6 + (anim ? Math.sin(t * 9) * .4 : 0); }
      b.rotation.x = acercar(b.rotation.x, rx, k);
      b.rotation.z = acercar(b.rotation.z, rz, k);
    });
    d.cuerpo.position.y = Math.abs(Math.sin(d.fase)) * .035 * d.amp + (anim ? Math.sin(t * 2.2 + d.semilla) * .006 : 0);
    d.cuerpo.rotation.x = .1 * d.amp;
    var yaw = mov.andando ? (mov.vx > 4 ? 1.15 : mov.vx < -4 ? -1.15 : 0) : (est.yaw || 0);
    d.cuerpo.rotation.y = acercar(d.cuerpo.rotation.y, yaw, kGiro);
    d.cabeza.rotation.z = acercar(d.cabeza.rotation.z, est.piensa ? .18 : (anim ? Math.sin(t * .9 + d.semilla) * .04 : 0), k);
    d.cabeza.rotation.x = acercar(d.cabeza.rotation.x, est.piensa ? -.15 : 0, k);
    if (d.antena) d.antena.material.emissiveIntensity = est.trabaja && anim ? .5 + Math.sin(t * 10) * .3 : .35;
    parpadear(d, dt, anim);
  }

  /** IBIA flota, se balancea, agita los bracitos y enciende la antena cuando está activo. */
  function animarRobot(d, activo, piensa, t, dt, anim) {
    var k = anim ? 1 - Math.exp(-dt * 8) : 1;
    d.cuerpo.position.y = anim ? Math.sin(t * 2.2) * .035 : 0;
    d.cuerpo.rotation.y = anim ? Math.sin(t * .6) * .22 : 0;
    d.cuerpo.rotation.z = acercar(d.cuerpo.rotation.z, piensa ? .12 : 0, k);
    d.cuerpo.rotation.x = acercar(d.cuerpo.rotation.x, piensa ? -.08 : 0, k);
    d.brazos.forEach(function (b) {
      var lado = b.userData.lado;
      b.rotation.z = acercar(b.rotation.z, lado * (.5 + (activo && anim ? .35 + Math.sin(t * 7 + lado) * .3 : 0)), k);
    });
    d.antena.material.emissiveIntensity = activo && anim ? .6 + Math.sin(t * 8) * .4 : .35;
    parpadear(d, dt, anim);
  }

  /** Dónde está ahora una ficha SVG (también a mitad de una animación de mover()). */
  function posicion(g) {
    var m = /matrix\(([^)]+)\)/.exec(getComputedStyle(g).transform || '');
    if (!m) return null;
    var v = m[1].split(',');
    return [parseFloat(v[4]), parseFloat(v[5])];
  }

  /* ---------- Escena ---------- */
  function Escena(contenedor, opciones) {
    css();
    this.op = opciones || {};
    this.vivo = this.op.modo === 'vivo';
    this.n = ++nEscenas;
    // Agentes: nombres (como antes) u objetos {Nombre, Estado, Area}
    this.lista = (this.op.agentes || []).map(function (a) { return typeof a === 'string' ? { Nombre: a, Estado: 'Activo' } : a; });

    // En «vivo», agentes agrupados por área (en el orden de op.areas, el del SMA); cada área es un panel
    this.yDe = {};       // nombre de agente → y de su tarjeta
    this.grupos = [];    // {area, y0, y1, n, activos}
    var y = 40;
    if (this.vivo) {
      var orden = (this.op.areas || []).slice();
      this.lista.forEach(function (a) { if (orden.indexOf(a.Area || 'Other') < 0) orden.push(a.Area || 'Other'); });
      orden.forEach(function (area) {
        var suyos = this.lista.filter(function (a) { return (a.Area || 'Other') === area; });
        if (!suyos.length) return;
        var g = { area: area, y0: y, n: suyos.length, activos: suyos.filter(function (a) { return (a.Estado || 'Activo') === 'Activo'; }).length };
        y += 30;   // cabecera del panel
        suyos.forEach(function (a) { this.yDe[a.Nombre] = y + 22; y += PASO_AGENTE; }, this);
        g.y1 = y - 2;
        this.grupos.push(g);
        y += 14;   // aire entre paneles
      }, this);
    }
    this.yLibre = y + 22;   // agentes que no estaban en la lista (p. ej. IBIA cuando va a por datos)

    this.raiz = document.createElement('div');
    this.raiz.className = 'ibia-e';
    this.ancho = this.vivo ? 960 : 520;
    this.alto = this.vivo ? Math.max(520, y + 10, 62 + ORDEN.length * PASO_AGENTE) : 150;
    this.svg = s('svg', { viewBox: '0 0 ' + this.ancho + ' ' + this.alto, role: 'img', 'aria-label': 'Animation of how IBIA gets the answer' });
    this.raiz.appendChild(this.svg);
    this.texto = document.createElement('div');
    this.texto.className = 'ibia-e-texto';
    this.texto.setAttribute('aria-live', 'polite');
    this.raiz.appendChild(this.texto);
    contenedor.appendChild(this.raiz);

    var defs = s('defs', {}, this.svg);
    var grad = s('linearGradient', { id: 'ibia-e-g' + this.n, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    s('stop', { offset: '0', 'stop-color': '#2D7DD2' }, grad);
    s('stop', { offset: '1', 'stop-color': C.azulOsc }, grad);

    this.capaGrupos = s('g', {}, this.svg);
    this.capaVias = s('g', {}, this.svg);
    this.capaFondo = s('g', {}, this.svg);
    this.capaFiguras = s('g', {}, this.svg);
    this.capaVuelo = s('g', {}, this.svg);

    // Columnas: entrada (personas y tareas) · IBIA · agentes · fuentes
    this.xEntrada = this.vivo ? 64 : 30;
    this.xIbia = this.vivo ? 230 : 118;
    this.yIbia = this.vivo ? 150 : 72;
    this.xAgente = this.vivo ? 540 : 300;
    this.xFuente = this.vivo ? 870 : 455;
    this.anchoFuente = this.vivo ? 130 : 108;

    if (this.vivo) {
      [['Input', this.xEntrada], ['Agents', this.xAgente], ['Data sources', this.xFuente]].forEach(function (c) {
        s('text', { x: c[1], y: 22, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: C.tinta2, 'letter-spacing': '.08em' }, this.capaFondo, c[0].toUpperCase());
      }, this);
      s('text', { x: this.xEntrada, y: this.yIbia + 108, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: C.prog, 'letter-spacing': '.08em' }, this.capaFondo, 'SCHEDULED');
      // Area panels (IT, R&D…) behind their agents' cards
      this.grupos.forEach(function (g) {
        s('rect', { x: this.xAgente - 106, y: g.y0, width: 212, height: g.y1 - g.y0, rx: 18, fill: '#F7F9FC', stroke: C.linea }, this.capaGrupos);
        s('text', { x: this.xAgente - 90, y: g.y0 + 20, 'font-size': 10.5, 'font-weight': 700, fill: C.tinta, 'letter-spacing': '.08em' }, this.capaGrupos, g.area.toUpperCase());
        s('text', { x: this.xAgente + 90, y: g.y0 + 20, 'text-anchor': 'end', 'font-size': 10, fill: C.tinta2 }, this.capaGrupos,
          g.activos + '/' + g.n + ' active');   // short: long English area names (ADMINISTRATION) must not overlap it
      }, this);
    }
    this.persona = entrada(this.capaFiguras, 'persona', this.xEntrada, this.yIbia, this.vivo ? 'People' : 'You');
    s('path', { d: 'M' + (this.xEntrada + 26) + ' ' + this.yIbia + 'H' + (this.xIbia - 36), stroke: C.linea, 'stroke-width': 2, 'stroke-linecap': 'round' }, this.capaVias);
    this.ibia = robot(this.capaFiguras, 'ibia-e-g' + this.n);
    this.ibia.setAttribute('transform', 'translate(' + this.xIbia + ',' + this.yIbia + ')');
    this.ibiaPuntos = puntos(this.capaFiguras, this.xIbia + 32, this.yIbia - 40);

    this.disparadores = {};  // clave → nodo de entrada
    this.actores = {};       // nombre de agente → {ficha, tarjeta, casa, pos, cola…}
    this.fuentes = {};       // clave → nodo
    this.ids = {};           // id de ejecución → {origen, disparador, tarea, listo}
    this.colorDe = {};       // id de ejecución → color
    this.nColor = 0;
    if (this.vivo) {
      var self = this;
      Object.keys(DISPARADORES).forEach(function (k) { self.disparador(k); });
      this.lista.forEach(function (a) { self.actor(a.Nombre, a); });
      ORDEN.forEach(function (k) { self.fuente(k); });
    }
    // Mientras llega Three.js se ve la versión plana; luego los muñecos 3D ocupan su sitio
    var esta = this;
    cargarTres().then(function (T) { if (T && !esta.quitada) esta.activar3d(T); });
  }

  Escena.prototype.activar3d = function (T) {
    var r;
    try { r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); } catch (e) { return; }
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.setClearColor(0x000000, 0);
    r.domElement.className = 'ibia-e-lienzo';
    r.domElement.setAttribute('aria-hidden', 'true');
    this.raiz.insertBefore(r.domElement, this.texto);
    var escena = new T.Scene();
    escena.add(new T.HemisphereLight(0xffffff, 0xaab6c8, .95));
    var sol = new T.DirectionalLight(0xffffff, .75);
    sol.position.set(-.5, 1, 1.2);
    escena.add(sol);
    var t3 = this.tres = { T: T, r: r, escena: escena, camara: new T.OrthographicCamera(0, this.ancho, 0, -this.alto, -3000, 3000), munecos: [], w: 0, h: 0, alto: 0, ultimo: 0, fuera: 0 };
    var poner = function (d) { escena.add(d.root); t3.munecos.push(d); return d; };
    t3.robot = poner(robot3d(T));
    t3.persona = poner(humano(T, { S: 42, pie: 18, traje: C.azul, pierna: C.tinta, piel: '#f1c7a1', pelo: '#3b2a20' }));
    t3.poner = poner;
    this.raiz.classList.add('ibia-e-3d');
    var self = this;
    var bucle = function (ms) {
      if (self.tres !== t3) return;
      // Fuera de la página (el widget quita la escena, el SMA cambia de vista): se libera el contexto WebGL
      if (!self.raiz.isConnected && ++t3.fuera > 30) { self.apagar3d(); return; }
      try { self.cuadro(ms); } catch (e) { self.apagar3d(); return; }
      requestAnimationFrame(bucle);
    };
    requestAnimationFrame(bucle);
  };

  Escena.prototype.cuadro = function (ms) {
    var t3 = this.tres, T = t3.T;
    var t = ms / 1000, dt = t3.ultimo ? Math.min(.05, t - t3.ultimo) : 0, anim = !QUIETO;
    t3.ultimo = t;
    var w = this.svg.clientWidth, h = this.svg.clientHeight;
    if (!w || !h) return;
    if (w !== t3.w || h !== t3.h || this.alto !== t3.alto) {
      t3.w = w; t3.h = h; t3.alto = this.alto;
      t3.r.setSize(w, h);
      t3.camara.right = this.ancho;
      t3.camara.bottom = -this.alto;
      t3.camara.updateProjectionMatrix();
    }
    // IBIA
    colocar(t3.robot, this.xIbia, this.yIbia, dt);
    animarRobot(t3.robot, this.ibia.classList.contains('ibia-e-activo'), this.ibiaPuntos.getAttribute('opacity') === '1', t, dt, anim);
    // La persona (en el widget se esconde cuando quien pregunta es una tarea programada)
    var p = t3.persona;
    p.root.visible = this.persona.g.style.display !== 'none';
    animarHumano(p, colocar(p, this.persona.x, this.persona.y, dt), { saluda: this.persona.g.classList.contains('ibia-e-activo'), yaw: .45 }, t, dt, anim);
    // Agentes: cada uno sigue a su ficha SVG
    for (var nombre in this.actores) {
      var a = this.actores[nombre], g = a.ficha.g;
      if (!a.muneco) {
        var color = new T.Color(a.ficha.color);
        a.muneco = t3.poner(humano(T, { S: 38, pie: 16, traje: color, pierna: color.clone().multiplyScalar(.55), piel: '#f4f1ec', pelo: color, antena: C.naranja, emblema: true }));
      }
      var d = a.muneco, pos = posicion(g) || a.casa;
      d.root.visible = g.style.opacity !== '0';
      var mov = colocar(d, pos[0], pos[1], dt);
      var lejos = Math.abs(pos[0] - a.casa[0]) + Math.abs(pos[1] - a.casa[1]) > 20;
      var carga = a.ficha.carga.getAttribute('opacity') === '1';
      var trabaja = !mov.andando && lejos && !carga;
      animarHumano(d, mov, { piensa: a.puntos.getAttribute('opacity') === '1', trabaja: trabaja, carga: carga, yaw: trabaja ? 1.2 : 0 }, t, dt, anim);
      var apagado = g.classList.contains('ibia-e-apagado');
      tenir(d, apagado, apagado ? (a.tarjeta && a.tarjeta.classList.contains('ibia-e-activo') ? .8 : .45) : 1);
    }
    t3.r.render(t3.escena, t3.camara);
  };

  Escena.prototype.apagar3d = function () {
    var t3 = this.tres;
    if (!t3) return;
    this.tres = null;
    t3.munecos.forEach(function (d) { d.mats.forEach(function (m) { m.dispose(); }); });
    for (var nombre in this.actores) delete this.actores[nombre].muneco;
    t3.r.dispose();
    if (t3.r.forceContextLoss) t3.r.forceContextLoss();
    t3.r.domElement.remove();
    this.raiz.classList.remove('ibia-e-3d');
  };

  Escena.prototype.decir = function (html) { this.texto.innerHTML = html; };

  Escena.prototype.disparador = function (clave) {
    if (!DISPARADORES[clave]) clave = 'evento';
    if (this.disparadores[clave]) return this.disparadores[clave];
    var x = this.xEntrada, y;
    if (this.vivo) {
      y = this.yIbia + 156 + Object.keys(DISPARADORES).indexOf(clave) * 86;
    } else {
      // En el widget, la tarea ocupa el sitio de la persona
      this.persona.g.style.display = 'none';
      for (var k in this.disparadores) { this.disparadores[k].g.remove(); delete this.disparadores[k]; }
      y = this.yIbia;
    }
    return (this.disparadores[clave] = entrada(this.capaFiguras, clave, x, y, DISPARADORES[clave].nombre));
  };

  Escena.prototype.fuente = function (clave) {
    if (!FUENTES[clave]) clave = 'otro';
    if (this.fuentes[clave]) return this.fuentes[clave];
    var y;
    if (this.vivo) {
      var i = ORDEN.indexOf(clave);
      y = 62 + (i < 0 ? ORDEN.length : i) * Math.max(PASO_AGENTE, (this.alto - 110) / (ORDEN.length - 1));
    } else {
      // En el widget, una fuente a la vez (la última que se usa)
      for (var k in this.fuentes) { this.fuentes[k].g.remove(); delete this.fuentes[k]; }
      y = this.yIbia;
    }
    return (this.fuentes[clave] = fuenteNodo(this.capaFondo, clave, this.xFuente, y, this.anchoFuente));
  };

  /** Agente: en «vivo», tarjeta fija con su ficha (gris si no está activo); en «uno», solo la ficha. */
  Escena.prototype.actor = function (nombre, datos) {
    nombre = nombre || 'IBIA';
    if (this.actores[nombre]) return this.actores[nombre];
    var n = Object.keys(this.actores).length;
    var estado = (datos && datos.Estado) || 'Activo';
    var color = nombre === 'IBIA' ? C.azul : COLORES[n % COLORES.length];
    var y = this.yIbia;
    if (this.vivo) {
      y = this.yDe[nombre];
      if (y === undefined) { y = this.yLibre; this.yLibre += PASO_AGENTE; }
    }
    var a = { nombre: nombre, estado: estado, cola: Promise.resolve(), tarjeta: null };
    if (this.vivo) {
      if (this.alto < y + 50) { this.alto = y + 50; this.svg.setAttribute('viewBox', '0 0 ' + this.ancho + ' ' + this.alto); }
      var x = this.xAgente;
      var t = s('g', { class: 'ibia-e-nodo' + (estado !== 'Activo' ? ' ibia-e-apagado' : ''), transform: 'translate(' + x + ',' + y + ')' }, this.capaFondo);
      s('rect', { x: -91, y: -25, width: 182, height: 50, rx: 25, fill: 'none', stroke: color, 'stroke-width': 2, class: 'ibia-e-pulso' }, t);
      s('rect', { x: -88, y: -22, width: 176, height: 44, rx: 22, fill: C.carta, stroke: C.linea, class: 'ibia-e-sombra ibia-e-borde' }, t);
      s('circle', { cx: -66, cy: 0, r: 15, fill: 'none', stroke: C.linea, 'stroke-width': 1.5, 'stroke-dasharray': '3 3' }, t);   // su sitio
      s('text', { x: -44, y: -2, 'font-size': 12, 'font-weight': 600, fill: C.tinta }, t, corto(nombre, 19));
      s('text', { x: -44, y: 12, 'font-size': 10, fill: C.tinta2 }, t,
        estado !== 'Activo' ? estadoTexto(estado) + ' · not in use' : 'Active');   // the area is shown by its panel
      a.tarjeta = t;
      a.casa = [x - 66, y];
      a.puerta = [x - 88 - 16, y];   // donde llegan y salen los sobres
      a.puntos = puntos(this.capaFiguras, x + 70, y - 26);
      // Vía desde IBIA (personas); las tareas dibujan su rastro solo cuando entran
      s('path', { d: 'M' + (this.xIbia + 32) + ' ' + this.yIbia + 'C' + (this.xIbia + 150) + ' ' + this.yIbia + ' ' + (x - 230) + ' ' + y + ' ' + a.puerta[0] + ' ' + y,
        fill: 'none', stroke: C.linea, 'stroke-width': 1.5 }, this.capaVias);
    } else {
      a.casa = [this.xAgente, this.yIbia];
      a.puerta = [this.xAgente - 22, this.yIbia];
      a.puntos = puntos(this.capaFiguras, this.xAgente + 22, this.yIbia - 30);
    }
    a.ficha = ficha(this.capaFiguras, color);
    a.ficha.g.style.transform = tr(a.casa);
    a.pos = a.casa.slice();
    if (this.vivo && estado !== 'Activo') a.ficha.g.classList.add('ibia-e-apagado');
    if (!this.vivo) {
      a.ficha.g.style.opacity = '0';
      a.etiqueta = s('text', { x: this.xAgente, y: this.yIbia + 32, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 600, fill: C.tinta, opacity: 0 }, this.capaFiguras, corto(nombre, 26));
    }
    return (this.actores[nombre] = a);
  };

  Escena.prototype.color = function (id) {
    if (!id) return C.naranja;
    if (!this.colorDe[id]) this.colorDe[id] = COLORES[this.nColor++ % COLORES.length];
    return this.colorDe[id];
  };

  /** Rastro discontinuo violeta mientras una tarea programada entra o sale (no pasa por IBIA). */
  Escena.prototype.rastro = function (ruta) {
    var d = 'M' + ruta.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L');
    var p = s('path', { d: d, fill: 'none', stroke: C.prog, 'stroke-width': 1.8, 'stroke-linecap': 'round', class: 'ibia-e-rastro', opacity: .7 }, this.capaVias);
    return function () { p.style.opacity = '0'; setTimeout(function () { p.remove(); }, 700); };
  };

  /** Ruta de una tarea: del disparador al agente por debajo de IBIA (o al revés). */
  Escena.prototype.rutaTarea = function (d, destino) {
    var p0 = [d.x + 26, d.y];
    var c = this.vivo ? [this.xIbia + 60, Math.max(d.y, destino[1]) + 30] : [(p0[0] + destino[0]) / 2, this.yIbia + 70];
    return curva(p0, c, destino, 20);
  };

  Escena.prototype.rutaIbia = function (destino) {
    var p0 = [this.xIbia + 34, this.yIbia];
    return curva(p0, [(p0[0] + destino[0]) / 2, this.yIbia], destino, 16);
  };

  /** Un evento de traza. En «uno» se encadenan todos; en «vivo», por agente o por entrada (cada uno a su ritmo). */
  Escena.prototype.evento = function (e) {
    var self = this;
    var nombre = e.agente || 'IBIA';
    var info = this.ids[e.id] || (this.ids[e.id] = { origen: 'persona', listo: Promise.resolve() });
    if (e.fase === 'inicio' && e.origen === 'tarea') { info.origen = 'tarea'; info.disparador = DISPARADORES[e.disparador] ? e.disparador : 'evento'; info.tarea = e.tarea || ''; }
    // Lo que hace IBIA sin moverse (recibir, repasar, pensar) va con el robot; la ficha «IBIA» solo aparece si va a por datos
    var robotSolo = e.fase === 'inicio' || e.fase === 'memoria'
      || (nombre === 'IBIA' && (e.fase === 'piensa' || e.fase === 'agente' || (e.fase === 'fin' && !this.actores.IBIA)));
    var a = robotSolo ? null : this.actor(nombre);
    var cola;
    if (!this.vivo) cola = this.cola = this.cola || { cola: Promise.resolve() };
    else if (e.fase === 'inicio' && info.origen === 'tarea') cola = this.disparador(info.disparador);
    else cola = robotSolo ? (this.colaIbia = this.colaIbia || { cola: Promise.resolve() }) : a;
    if (!cola.cola) cola.cola = Promise.resolve();
    // El agente no arranca hasta que la petición ha llegado (a IBIA o desde el disparador)
    var antes = e.fase === 'agente' ? info.listo : Promise.resolve();
    var hecho = cola.cola.then(function () { return antes; }).then(function () { return self.paso(e, a, info); }).catch(function () {});
    cola.cola = hecho;
    if (e.fase === 'inicio') info.listo = hecho;
    return hecho;
  };

  Escena.prototype.paso = function (e, a, info) {
    var self = this;
    var nombre = e.agente || 'IBIA';
    var esIbia = nombre === 'IBIA';
    var tarea = info.origen === 'tarea';
    var disp = tarea ? this.disparador(info.disparador) : null;
    var color = tarea ? C.prog : this.color(e.id);
    var quien = this.vivo && e.dep ? ' (' + this.esc(e.dep) + ')' : '';
    var nTarea = info.tarea ? ' “' + this.esc(info.tarea) + '”' : '';
    var ibiaPuerta = [this.xIbia - 34, this.yIbia];
    switch (e.fase) {
      case 'inicio':
        if (tarea) {
          this.decir('<span class="ibia-e-prog-t">Scheduled task' + nTarea + '</span> · ' + DISPARADORES[info.disparador].nombre.toLowerCase());
          disp.g.classList.add('ibia-e-activo');
          return esperar(700);
        }
        this.decir('IBIA receives the question' + quien + (e.pregunta ? ': <b>“' + this.esc(corto(e.pregunta, 90)) + '”</b>' : '…'));
        this.persona.g.classList.add('ibia-e-activo');
        this.ibia.classList.add('ibia-e-activo');
        return sobre(this.capaVuelo, [[this.xEntrada + 26, this.yIbia], ibiaPuerta], color, '?', 650)
          .then(function () { self.persona.g.classList.remove('ibia-e-activo'); });
      case 'memoria':
        this.decir('IBIA reviews what you talked about last time…');
        this.ibiaPuntos.setAttribute('opacity', 1);
        return esperar(700).then(function () { self.ibiaPuntos.setAttribute('opacity', 0); });
      case 'agente':
        if (esIbia && !tarea) { this.ibia.classList.remove('ibia-e-activo'); this.decir('IBIA answers personally'); return esperar(300); }
        var destino = esIbia ? ibiaPuerta : a.puerta;
        if (a) this.mostrar(a, true);
        if (tarea) {
          this.decir('<span class="ibia-e-prog-t">The task' + nTarea + '</span> goes straight to <b>' + this.esc(nombre) + '</b>, without passing through IBIA');
          var ruta = this.rutaTarea(disp, destino);
          var borrar = this.rastro(ruta);
          return sobre(this.capaVuelo, ruta, C.prog, '?', 1100).then(borrar);
        }
        this.decir('IBIA calls <b>' + this.esc(nombre) + '</b>');
        this.ibia.classList.remove('ibia-e-activo');
        return sobre(this.capaVuelo, this.rutaIbia(destino), color, '?', 800);
      case 'piensa':
        var bur = a ? a.puntos : this.ibiaPuntos;
        this.decir(a ? '<b>' + this.esc(nombre) + '</b> is thinking…' : 'IBIA is working out who can help you…');
        if (a) this.mostrar(a, true);
        bur.setAttribute('opacity', 1);
        return esperar(650).then(function () { bur.setAttribute('opacity', 0); });
      case 'herramienta':
        var ed = this.fuente(e.fuente);
        var fu = FUENTES[e.fuente] || FUENTES.otro;
        this.decir('<b>' + this.esc(nombre) + '</b> goes to <b>' + this.esc(fu.nombre) + '</b>' + (e.herramienta ? ' · ' + this.esc(e.herramienta) : ''));
        this.mostrar(a, true);
        ed.g.classList.add('ibia-e-activo');
        a.ficha.g.classList.remove('ibia-e-apagado');
        a.ficha.cuerpo.classList.add('ibia-e-viaja');
        var hasta = [ed.x - ed.ancho / 2 - 20, ed.y];
        var desde = a.pos;
        a.pos = hasta;
        return mover(a.ficha.g, curva(desde, [(desde[0] + hasta[0]) / 2, Math.min(desde[1], hasta[1]) - 18], hasta, 14), 950)
          .then(function () { a.ficha.cuerpo.classList.remove('ibia-e-viaja'); });
      case 'dato':
        var ed2 = this.fuente(e.fuente);
        var fu2 = FUENTES[e.fuente] || FUENTES.otro;
        var mal = e.ok === false;
        a.ficha.marca.innerHTML = '';
        icono(a.ficha.marca, mal ? 'ko' : fu2.icono, 0, 0, 11, mal ? C.rojo : fu2.color, 2.6);
        a.ficha.fondo.setAttribute('fill', mal ? '#FDECEA' : C.carta);
        a.ficha.carga.setAttribute('opacity', 1);
        this.decir(mal
          ? '<b>' + this.esc(fu2.nombre) + '</b> could not provide the data'
          : '<b>' + this.esc(nombre) + '</b> takes the data' + (e.ms ? ' (' + (e.ms / 1000).toFixed(1) + ' s)' : '') + ' and comes back');
        return esperar(350).then(function () {
          ed2.g.classList.remove('ibia-e-activo');
          a.ficha.cuerpo.classList.add('ibia-e-viaja');
          var desde2 = a.pos;
          a.pos = a.casa.slice();
          return mover(a.ficha.g, curva(desde2, [(desde2[0] + a.casa[0]) / 2, Math.max(desde2[1], a.casa[1]) + 18], a.casa, 14), 950);
        }).then(function () {
          a.ficha.cuerpo.classList.remove('ibia-e-viaja');
          if (self.vivo && a.estado !== 'Activo') a.ficha.g.classList.add('ibia-e-apagado');
        });
      case 'fin':
        var colorFin = e.ok === false ? C.rojo : C.ok;
        var simbolo = e.ok === false ? 'ko' : 'ok';
        if (a) a.ficha.carga.setAttribute('opacity', 0);
        var origenFin = a ? a.puerta : ibiaPuerta;
        var vuelta;
        if (tarea) {
          this.decir('<span class="ibia-e-prog-t">Task' + nTarea + ' finished</span>' + (e.ok === false ? ' unresolved' : '') + (e.ms ? ' · ' + (e.ms / 1000).toFixed(1) + ' s' : ''));
          var ruta2 = this.rutaTarea(disp, origenFin).reverse();
          var borrar2 = this.rastro(ruta2);
          vuelta = sobre(this.capaVuelo, ruta2, colorFin, simbolo, 1000).then(function () { borrar2(); disp.g.classList.remove('ibia-e-activo'); });
        } else {
          if (e.bloqueado) this.decir('<b>Blocked by permissions</b> — never reached the model');
          else this.decir(e.reserva ? 'IBIA answers from the knowledge base' : (esIbia ? 'IBIA' : '<b>' + this.esc(nombre) + '</b> hands it to IBIA') + ' and shows it to you');
          vuelta = (esIbia ? Promise.resolve() : sobre(this.capaVuelo, this.rutaIbia(origenFin).reverse(), colorFin, simbolo, 800))
            .then(function () {
              self.ibia.classList.remove('ibia-e-activo');
              return sobre(self.capaVuelo, [ibiaPuerta, [self.xEntrada + 26, self.yIbia]], colorFin, simbolo, 600);
            });
        }
        return vuelta.then(function () {
          if (a) self.mostrar(a, false);
          delete self.ids[e.id];
          if (!self.vivo) self.decir('Done');
          if (self.op.alTerminar) self.op.alTerminar();
        });
    }
    return Promise.resolve();
  };

  /** Resalta al agente mientras trabaja (en el widget, además, lo hace visible). */
  Escena.prototype.mostrar = function (a, si) {
    if (!a) return;
    if (a.tarjeta) a.tarjeta.classList.toggle('ibia-e-activo', si);
    if (!this.vivo && si) { a.ficha.g.style.opacity = '1'; a.etiqueta.setAttribute('opacity', 1); }
  };

  Escena.prototype.esc = function (t) {
    return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  };

  Escena.prototype.quitar = function () { this.quitada = true; this.apagar3d(); this.raiz.remove(); };

  Escena.FUENTES = FUENTES;
  Escena.DISPARADORES = DISPARADORES;
  window.IbiaEscena = Escena;
})();
