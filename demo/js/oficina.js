/* Vista «Oficina» de IBIA: una planta de oficinas en 3D donde cada agente es un muñeco tipo Lego.
   Cada área tiene su oficina con una mesa por agente; en el centro hay cafetería, mesas y sofás; a la izquierda la
   recepción con IBIA y a la derecha la sala de servidores con un rack por fuente de datos (Power BI, tickets de IT, AX…).
   Sin trabajo, los agentes van solos a por café, se sientan, descansan o pasean; cuando IBIA les pasa una consulta
   corren a su mesa y teclean, la pantalla muestra la fuente que consultan y los datos viajan entre el rack y la mesa.
   Interactiva: arrastrar gira, botón derecho (o Mayús) desplaza, rueda acerca; pulsar un agente abre su ficha y la
   cámara puede seguirle; pulsar el suelo de una oficina vuela hasta ella; doble clic vuelve a la vista general.
   «Visita guiada»: IBIA presenta la oficina, a Soporte IT y a Pedidos y las fuentes de datos, con subtítulos y la voz del
   navegador (voz.js, opcional). Solo mueve la cámara y los muñecos y enciende LEDs: sin mallas, luces ni shaders nuevos.
   Misma interfaz que IbiaEscena: new IbiaOficina(contenedor, {areas, agentes, simular}), .evento(e), .color(id), .quitar().
   Necesita Three.js (r149, lib/three.min.js); todo con el prefijo «ibia-o-». */
(function () {
  'use strict';
  if (window.IbiaOficina) return;

  var QUIETO = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var YO = document.currentScript && document.currentScript.src;
  var RUTA_TRES = (YO ? YO.replace(/[^\/]*$/, '') : '../js/') + '../lib/three.min.js';
  // Logo de la marca (PNG con fondo transparente), relativo a este script
  var RUTA_LOGO = (YO ? YO.replace(/[^\/]*$/, '') : '../js/') + '../assets/logo.png';
  var MARCA = { azul: '#1E5BB8', naranja: '#F39200' };
  var COLORES = ['#FF7900', '#00A3A3', '#8E44AD', '#E74C3C', '#2E86DE', '#27AE60', '#D35400', '#C2185B'];
  var C = { azul: '#0057B8', ibia: '#2D7DD2', naranja: '#FF7900', ok: '#1d9e4b', rojo: '#d63a2f', prog: '#6D5BD0', gris: '#9aa1ad', piel: '#f5cd30' };
  var FUENTES = (window.IbiaEscena && window.IbiaEscena.FUENTES) || {
    conocimiento: { nombre: 'Knowledge', color: '#5B687D' }, powerbi: { nombre: 'Power BI', color: '#D9A400' },
    invgate: { nombre: 'IT tickets', color: '#0A9BD7' }, ax: { nombre: 'AX', color: '#0063B1' }, intranet: { nombre: 'Intranet', color: '#0057B8' },
    dgx: { nombre: 'IBIA (files)', color: '#5E9E00' }, internet: { nombre: 'Internet', color: '#2E86DE' },
    outlook: { nombre: 'Outlook', color: '#0F6CBD' }, sharepoint: { nombre: 'SharePoint', color: '#038387' },
    onedrive: { nombre: 'OneDrive', color: '#0364B8' }, otro: { nombre: 'Data', color: '#5B687D' }
  };
  // En la Oficina la fuente de tickets se rotula por lo que es, no por el producto (rack, monitor, pantallas y ficha); copia
  // propia: IbiaEscena.FUENTES no se toca. Nombres en inglés siempre (demo pública)
  FUENTES = Object.keys(FUENTES).reduce(function (o, k) { o[k] = FUENTES[k]; return o; }, {});
  FUENTES.invgate = { nombre: 'IT tickets', color: (FUENTES.invgate || {}).color || '#0A9BD7' };
  FUENTES.intranet = { nombre: 'Intranet', color: (FUENTES.intranet || {}).color || '#0057B8' };
  FUENTES.conocimiento = { nombre: 'Knowledge', color: (FUENTES.conocimiento || {}).color || '#5B687D' };
  FUENTES.dgx = { nombre: 'IBIA (files)', color: (FUENTES.dgx || {}).color || '#5E9E00' };
  FUENTES.otro = { nombre: 'Data', color: (FUENTES.otro || {}).color || '#5B687D' };
  var ORDEN = ['conocimiento', 'powerbi', 'invgate', 'ax', 'intranet', 'outlook', 'sharepoint', 'onedrive', 'internet', 'dgx'];
  var TINTES = ['#dbe8f7', '#f7e6d6', '#dcefe2', '#ece3f5', '#f6e0e4', '#e0f0f2', '#f3efd6', '#e4e6ea'];
  // Identidad de cada área: color (moqueta, rótulo y pantalla) y atrezo temático (ver decorar)
  var AREAS = {
    'it': ['#2E6FD8', 'it'], 'r&d': ['#7B4FC9', 'id'], 'operations': ['#E07B22', 'op'], 'administration': ['#2E9D8F', 'adm'],
    'quality': ['#3E9B4F', 'cal'], 'controlling': ['#C2453A', 'ctl'], 'hr': ['#D4A017', 'rrhh'],
    'sales': ['#D6336C', 'com'], 'general': ['#6B7785', '']
  };
  function areaDe(nombre) {
    var a = AREAS[String(nombre || '').toLowerCase()];
    return { color: a ? a[0] : '#6B7785', tema: a ? a[1] : '' };
  }
  function redondo(c, x, y, w, h, r) {
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
  }
  var DISPARO = { reloj: 'scheduled', correo: 'by e-mail', evento: 'by event' };
  // Pintura de las paredes del fondo de cada oficina (cálidas, alternas)
  var PAREDES = ['#d8a47f', '#c9b27c', '#a9bf9f', '#d39b8a', '#b9a6c9', '#9fbcc7', '#d6b98c', '#c2a389'];
  // Luces del entorno: hemisférica (cielo/suelo), sol y lámparas de pie (los valores de cada hora están en HORAS)
  var LUZ = { cielo: '#fff0dc', suelo: '#8a7a66', hemi: .55, sol: '#fff1dc', solI: 2.2, lampara: .9, techo: .8, rayo: .22 };
  // Luz según la hora real (0–24), interpolada entre filas: hora, cielo arriba, horizonte (y niebla), sol (color, intensidad,
  // elevación en grados), hemisférica (cielo, suelo, intensidad), noche (0–1: lámparas, ventanas y farolas), exposición
  var HORAS = [
    [0, '#081128', '#1e2c4f', '#9db4ff', .35, 38, '#33456f', '#1b1712', .32, 1, 1.25],
    [6.3, '#1d2a52', '#d99a76', '#ffb07a', .5, 4, '#7c86a8', '#5c4a3a', .35, .85, 1.1],
    [8.5, '#6aa0da', '#f0dcc0', '#ffe2bd', 2.1, 24, '#fff0dc', '#7a6a58', .32, .1, .92],
    [13, '#5b98da', '#dce6ee', '#fff6ea', 2.5, 58, '#fff6ea', '#7a6a58', .36, 0, .9],
    [17.6, '#6a9ed6', '#f1d6b2', '#ffdaa8', 2.1, 22, '#fff0dc', '#7a6a58', .32, .15, .92],
    [19.8, '#34457a', '#ee9c6c', '#ff965a', .8, 4, '#9e8aa0', '#5c4a3a', .38, .85, 1.1],
    [21.4, '#0a1431', '#22325a', '#9db4ff', .35, 38, '#33456f', '#1b1712', .32, 1, 1.25],
    [24, '#081128', '#1e2c4f', '#9db4ff', .35, 38, '#33456f', '#1b1712', .32, 1, 1.25]
  ];
  var ENCIENDE = .2;      // con más «noche» que esto se encienden las lámparas
  var ROTULO_LUZ = { '': '🕒 Real time', dia: '☀️ Day', noche: '🌙 Night' };
  /** Filas de HORAS entre las que cae la hora h (0–24) y lo avanzado entre ellas, suavizado: [antes, después, 0–1]. */
  function tramo(h) {
    var i = 0;
    while (i < HORAS.length - 2 && HORAS[i + 1][0] <= h) i++;
    var a = HORAS[i], b = HORAS[i + 1], k = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0])));
    return [a, b, k * k * (3 - 2 * k)];
  }
  /** «Noche» (0–1) a la hora h. */
  function nocheA(h) { var t = tramo(h); return t[0][9] + (t[1][9] - t[0][9]) * t[2]; }
  var FONDO = 7;          // profundidad de una oficina
  var PASILLO = 5;        // medio ancho de la zona común (z entre -5 y 5)
  var CARRIL = 4;         // por donde se cruza la zona común sin chocar con los muebles
  var ANDA = 1.5, CORRE = 5;

  var CSS = [
    '.ibia-o{position:relative;width:100%;aspect-ratio:16/10;min-height:440px;max-height:80vh;border-radius:14px;overflow:hidden;background:var(--ibia-o-cielo,linear-gradient(#5b98da,#dce6ee 75%));user-select:none;touch-action:none;cursor:grab}',
    // Efecto maqueta: desenfoque suave arriba y abajo y viñeta. El desenfoque va en dos franjas (lo que se ve de él; el centro no
    // se desenfoca en balde) y solo con la calidad máxima: se rehace en cada fotograma y en un equipo justo cuesta (ver aplicarCalidad)
    '.ibia-o-tilt{position:absolute;left:0;right:0;height:24%;pointer-events:none;-webkit-backdrop-filter:blur(1.4px);backdrop-filter:blur(1.4px)}',
    '.ibia-o-tilt-arr{top:0;-webkit-mask-image:linear-gradient(#000,rgba(0,0,0,0));mask-image:linear-gradient(#000,rgba(0,0,0,0))}',
    '.ibia-o-tilt-ab{bottom:0;-webkit-mask-image:linear-gradient(rgba(0,0,0,0),#000);mask-image:linear-gradient(rgba(0,0,0,0),#000)}',
    '.ibia-o-ligera .ibia-o-tilt{display:none}',
    '.ibia-o-velo{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse 75% 70% at 50% 48%,rgba(0,0,0,0) 60%,rgba(8,16,30,.32))}',
    '.ibia-o.ibia-o-arrastra{cursor:grabbing}.ibia-o.ibia-o-mano{cursor:pointer}',
    '.ibia-o canvas{position:absolute;inset:0;display:block;width:100%;height:100%}',
    '.ibia-o-etqs{position:absolute;inset:0;pointer-events:none;overflow:hidden}',
    '.ibia-o-etq{position:absolute;left:0;top:0;font:600 11px/1.2 Aeonik,Verdana,Geneva,sans-serif;color:#1f2a37;background:rgba(255,255,255,.88);border-radius:999px;padding:2px 8px 2px 6px;white-space:nowrap;box-shadow:0 1px 4px rgba(31,42,55,.15);display:flex;align-items:center;gap:4px;transition:opacity .25s ease}',
    '.ibia-o-etq.ibia-o-gris{opacity:.55}',
    '.ibia-o-etq.ibia-o-oculta{opacity:0}',
    '.ibia-o-etq.ibia-o-sel{background:#0057B8;color:#fff}',
    '.ibia-o-etq .ibia-o-burbuja{display:inline-flex;gap:2px}',
    '.ibia-o-etq .ibia-o-burbuja i{width:4px;height:4px;border-radius:50%;background:currentColor;animation:ibia-o-p 1s infinite}',
    '.ibia-o-etq .ibia-o-burbuja i:nth-child(2){animation-delay:.15s}.ibia-o-etq .ibia-o-burbuja i:nth-child(3){animation-delay:.3s}',
    '@keyframes ibia-o-p{0%,100%{opacity:.2}50%{opacity:1}}',
    '.ibia-o-zzz{display:inline-block;font-weight:700;color:#6b7785;animation:ibia-o-z 2s ease-in-out infinite}',
    '@keyframes ibia-o-z{0%,100%{transform:translateY(0);opacity:.5}50%{transform:translateY(-3px);opacity:1}}',
    '.ibia-o-oculta .ibia-o-zzz,.ibia-o-oculta .ibia-o-burbuja i{animation:none}',   // etiqueta oculta: sin animar en balde
    '.ibia-o-hud{position:absolute;left:0;right:0;bottom:12px;text-align:center;pointer-events:none;padding:0 16px}',
    '.ibia-o-hud span{display:inline-block;font:13px/1.4 Aeonik,Verdana,Geneva,sans-serif;color:#1f2a37;background:rgba(255,255,255,.9);padding:6px 14px;border-radius:999px;box-shadow:0 2px 10px rgba(31,42,55,.12)}',
    '.ibia-o-hud b{color:#0057B8}',
    '.ibia-o-barra{position:absolute;right:12px;top:10px;display:flex;gap:6px}',
    '.ibia-o-btn{font:12px Aeonik,Verdana,Geneva,sans-serif;color:#1f2a37;background:rgba(255,255,255,.92);border:1px solid #d5dbe3;border-radius:8px;padding:5px 10px;cursor:pointer}',
    '.ibia-o-btn:hover{background:#fff;border-color:#0057B8;color:#0057B8}',
    '.ibia-o-btn.ibia-o-pri{background:#0057B8;border-color:#0057B8;color:#fff}',
    '.ibia-o-pista{position:absolute;left:12px;top:12px;font:11px Aeonik,Verdana,Geneva,sans-serif;color:#5b6676;background:rgba(255,255,255,.75);padding:4px 9px;border-radius:8px;pointer-events:none}',
    '.ibia-o-ficha{position:absolute;right:12px;top:48px;width:250px;background:#fff;border-radius:14px;box-shadow:0 10px 30px rgba(31,42,55,.18);padding:14px 16px;font:13px/1.45 Aeonik,Verdana,Geneva,sans-serif;color:#1f2a37}',
    '.ibia-o-ficha[hidden]{display:none}',
    '.ibia-o-ficha h4{margin:0;font-size:15px;display:flex;align-items:center;gap:8px}',
    '.ibia-o-ficha h4 i{width:12px;height:12px;border-radius:4px;flex:none}',
    '.ibia-o-ficha p{margin:6px 0 0;color:#6b7785}',
    '.ibia-o-ficha .ibia-o-act{margin-top:10px;padding:8px 10px;background:#f4f6f9;border-radius:10px;color:#1f2a37}',
    '.ibia-o-ficha .ibia-o-acc{display:flex;gap:6px;margin-top:12px;flex-wrap:wrap}',
    '.ibia-o-ficha .ibia-o-x{position:absolute;right:10px;top:8px;border:0;background:none;font-size:16px;color:#6b7785;cursor:pointer}',
    '.ibia-o-mudo{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#5b6676;font-size:13px}',
    '.ibia-o:fullscreen{max-height:none;aspect-ratio:auto;border-radius:0}',
    // Visita guiada: panel oscuro propio abajo (legible de día y de noche), subtítulo grande y botones que bajan de fila en un móvil
    '.ibia-o-barra{max-width:calc(100% - 24px);flex-wrap:wrap;justify-content:flex-end}',
    '.ibia-o-btn:focus-visible{outline:2px solid #FF7900;outline-offset:2px}',
    '.ibia-o-btn[hidden]{display:none}',
    '.ibia-o-btn:disabled{opacity:.5;cursor:default}',
    '.ibia-o-visita{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);width:min(720px,calc(100% - 24px));box-sizing:border-box;background:rgba(13,22,38,.92);color:#fff;border-radius:14px;box-shadow:0 12px 36px rgba(0,0,0,.35);padding:12px 16px 12px;font:13px/1.4 Aeonik,Verdana,Geneva,sans-serif;cursor:auto;user-select:text}',
    '.ibia-o-visita[hidden]{display:none}',
    '.ibia-o-vcab{display:flex;align-items:center;gap:10px;padding-right:30px}',
    '.ibia-o-quien{display:inline-flex;align-items:center;gap:6px;font-weight:700;background:rgba(255,255,255,.1);border-radius:999px;padding:2px 10px 2px 8px;white-space:nowrap}',
    '.ibia-o-quien i{width:9px;height:9px;border-radius:50%;flex:none}',
    '.ibia-o-vpaso{color:#c3cede;white-space:nowrap;font-size:12px}',
    '.ibia-o-vbar{flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,.16);overflow:hidden;min-width:30px}',
    '.ibia-o-vbar i{display:block;height:100%;width:0;background:#FF7900;transition:width .4s ease}',
    '.ibia-o-sub{margin:9px 0 10px;font:16.5px/1.45 Aeonik,Verdana,Geneva,sans-serif;color:#fff;min-height:1.45em}',
    '.ibia-o-vacc{display:flex;gap:6px;flex-wrap:wrap}',
    '.ibia-o-vx{position:absolute;right:8px;top:6px;border:0;background:none;color:#c3cede;font-size:17px;line-height:1;padding:4px 6px;cursor:pointer;border-radius:6px}',
    '.ibia-o-vx:hover{color:#fff}.ibia-o-vx:focus-visible{outline:2px solid #FF7900;outline-offset:1px}',
    '.ibia-o-etq.ibia-o-habla{box-shadow:0 0 0 2px #FF7900,0 1px 4px rgba(31,42,55,.15);animation:ibia-o-h 1.1s ease-in-out infinite}',
    '@keyframes ibia-o-h{0%,100%{box-shadow:0 0 0 2px #FF7900,0 1px 4px rgba(31,42,55,.15)}50%{box-shadow:0 0 0 5px rgba(255,121,0,.35),0 1px 4px rgba(31,42,55,.15)}}',
    '@media (prefers-reduced-motion:reduce){.ibia-o-etq.ibia-o-habla{animation:none}.ibia-o-vbar i{transition:none}}',
    '@media (forced-colors:active){.ibia-o-visita{background:Canvas;color:CanvasText;border:1px solid CanvasText}.ibia-o-sub,.ibia-o-vpaso,.ibia-o-vx{color:CanvasText}}'
  ].join('\n');

  function css() {
    if (document.getElementById('ibia-o-estilos')) return;
    var s = document.createElement('style');
    s.id = 'ibia-o-estilos';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function cargarTres() {
    if (window.THREE) return Promise.resolve(window.THREE);
    return new Promise(function (ok) {
      var sc = [].slice.call(document.scripts).filter(function (x) { return /lib\/three\.min\.js/.test(x.src); })[0];
      if (!sc) {
        sc = document.createElement('script');
        sc.src = RUTA_TRES;
        sc.async = true;
        document.head.appendChild(sc);
      }
      sc.addEventListener('load', function () { ok(window.THREE || null); });
      sc.addEventListener('error', function () { ok(null); });
    });
  }

  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function corto(t, n) { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
  function suave(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function acercar(a, b, k) { return a + (b - a) * k; }
  function acercarAng(a, b, k) {
    var d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    return a + d * k;
  }
  function azar(lista) { return lista[Math.floor(Math.random() * lista.length)]; }
  function esperar(s) { return new Promise(function (r) { setTimeout(r, QUIETO ? 0 : s * 1000); }); }
  /** Marca un objeto vivo (se anima o se pulsa): la fusión estática (fundir) no lo toca a él ni a sus hijos. */
  function vivo(o) { o.userData.vivo = 1; return o; }

  /* Aspecto de los muñecos: el diseño de cada agente sale de avatar.js (IbiaAvatar.normalizar, el mismo que el editor del SMA). */
  function hexLum(h) { var n = parseInt(String(h).slice(1), 16); return (.299 * ((n >> 16) & 255) + .587 * ((n >> 8) & 255) + .114 * (n & 255)) / 255; }
  function hexMezcla(a, b, f) {
    var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
    return '#' + [16, 8, 0].map(function (s) {
      var p = (x >> s) & 255, q = (y >> s) & 255;
      return ('0' + Math.round(p + (q - p) * f).toString(16)).slice(-2);
    }).join('');
  }
  /** Gris de un color para los agentes apagados: conserva lo claro u oscuro, sin color. */
  function apagado(h) { return hexMezcla('#5f6672', '#a3a9b3', Math.max(0, Math.min(1, hexLum(h)))); }   // gris medio, como el de siempre
  /** El muñeco de siempre (si no está avatar.js): traje y gorra del color del agente. */
  function avatarDeSiempre(color) {
    return { piel: '#f5cd30', ojos: 'puntos', cejas: 'normales', boca: 'sonrisa', gafas: 'ninguna', pelo: 'calvo', pelo_color: '#3b2a1c', barba: 'ninguna',
      barba_color: '#3b2a1c', ropa: 'traje', ropa_color: color, corbata: true, corbata_color: '#1f2a37', pantalon_color: '#2b3442', calzado: 'zapatos',
      calzado_color: '#2b3442', accesorio: 'gorra', accesorio_color: color };
  }

  /** Textura con texto (carteles del suelo, racks…). */
  function textura(T, ancho, alto, pintar) {
    var c = document.createElement('canvas');
    c.width = ancho; c.height = alto;
    pintar(c.getContext('2d'), ancho, alto);
    var t = new T.CanvasTexture(c);
    t.anisotropy = 4;
    if (T.sRGBEncoding) t.encoding = T.sRGBEncoding;   // dibujos en color: el renderer trabaja en lineal y sale en sRGB
    return t;
  }

  /* ---------- Oficina ---------- */
  function Oficina(contenedor, opciones) {
    css();
    this.op = opciones || {};
    this.lista = (this.op.agentes || []).map(function (a) { return typeof a === 'string' ? { Nombre: a, Estado: 'Activo' } : a; });
    this.ids = {};
    this.colorDe = {};
    this.nColor = 0;
    this.raiz = document.createElement('div');
    this.raiz.className = 'ibia-o';
    // Región (no «img»: dentro hay botones, la ficha y la visita); la descripción de la imagen va en el lienzo (ver iniciar)
    this.raiz.setAttribute('role', 'region');
    this.raiz.setAttribute('aria-label', 'IBIA office in 3D');
    contenedor.appendChild(this.raiz);
    this.etqs = document.createElement('div');
    this.etqs.className = 'ibia-o-etqs';
    this.hud = document.createElement('div');
    this.hud.className = 'ibia-o-hud';
    this.hud.setAttribute('aria-live', 'polite');
    var pista = this.pista = document.createElement('div');
    pista.className = 'ibia-o-pista';
    pista.textContent = 'Drag to rotate · right button to pan · wheel to zoom · click an agent or an office';
    var barra = document.createElement('div');
    barra.className = 'ibia-o-barra';
    barra.innerHTML = '<button type="button" class="ibia-o-btn ibia-o-pri" data-o="visita">▶ Guided tour</button>'
      + '<button type="button" class="ibia-o-btn" data-o="luz" title="The light follows the real time of day; click to see it by day or by night">🕒 Real time</button>'
      + '<button type="button" class="ibia-o-btn" data-o="general">Overview</button><button type="button" class="ibia-o-btn" data-o="completa">Full screen</button>';
    this.ficha = document.createElement('div');
    this.ficha.className = 'ibia-o-ficha';
    this.ficha.hidden = true;
    // Panel de la visita guiada: quién habla, parada, progreso, subtítulo (siempre visible, con voz o sin ella) y controles.
    // Se monta una vez y luego solo se cambian textos (el foco no se pierde al pasar de frase)
    this.panelVisita = document.createElement('div');
    this.panelVisita.className = 'ibia-o-visita';
    this.panelVisita.setAttribute('role', 'region');
    this.panelVisita.setAttribute('aria-label', 'Guided tour');
    this.panelVisita.hidden = true;
    this.panelVisita.innerHTML = '<div class="ibia-o-vcab"><span class="ibia-o-quien"><i></i><b></b></span><span class="ibia-o-vpaso"></span><div class="ibia-o-vbar" aria-hidden="true"><i></i></div></div>'
      + '<p class="ibia-o-sub" aria-live="polite" aria-atomic="true"></p>'
      + '<div class="ibia-o-vacc"><button type="button" class="ibia-o-btn" data-v="ant">◀ Previous</button><button type="button" class="ibia-o-btn" data-v="pausa">❚❚ Pause</button>'
      + '<button type="button" class="ibia-o-btn ibia-o-pri" data-v="sig">Next ▶</button><button type="button" class="ibia-o-btn" data-v="voz" aria-pressed="true">🔊 Voice: on</button>'
      + '<button type="button" class="ibia-o-btn" data-v="encuadrar" hidden title="Puts the camera back where the tour wants it">⌖ Reframe</button>'
      + '<button type="button" class="ibia-o-btn" data-v="repetir" hidden>↺ Replay</button><button type="button" class="ibia-o-btn ibia-o-pri" data-v="cerrar" hidden>Close</button></div>'
      + '<button type="button" class="ibia-o-vx" data-v="salir" aria-label="Exit the tour" title="Exit (Esc)">✕</button>';
    var raiz = this.raiz, self = this;
    [this.etqs, pista, barra, this.ficha, this.hud, this.panelVisita].forEach(function (e) { raiz.appendChild(e); });
    this.btnVisita = barra.querySelector('[data-o="visita"]');
    this.panelVisita.addEventListener('click', function (e) {
      var b = e.target.closest('[data-v]');
      if (b && self.visita) self.botonVisita(b.dataset.v);
    });
    barra.addEventListener('click', function (e) {
      var b = e.target.closest('[data-o]');
      if (!b) return;
      if (b.dataset.o === 'visita') {
        if (self.visita) self.pararVisita(); else self.empezarVisita();
      } else if (b.dataset.o === 'completa') {
        if (document.fullscreenElement) document.exitFullscreen();
        else if (raiz.requestFullscreen) raiz.requestFullscreen();
      } else if (b.dataset.o === 'luz') {
        // Hora real → día → noche → hora real
        self.modoLuz = { '': 'dia', dia: 'noche', noche: '' }[self.modoLuz || ''];
        b.textContent = ROTULO_LUZ[self.modoLuz];
        if (self.r) self.luzDelDia(true);   // si esa luz aún no está compilada, el botón dice «Preparando la luz…» (ver prepararLuz)
      } else self.vistaGeneral();
    });
    // Quien va a pulsar Día/Noche suele pasar antes por el botón: se van compilando los shaders de la otra luz (ver prepararLuz)
    var antesDeLuz = function () { if (self.r && self.lucesListas && !self.software) self.prepararLuz(!(self.luces[0] && self.luces[0].visible)); };
    this.btnLuz = barra.querySelector('[data-o="luz"]');
    this.btnLuz.addEventListener('pointerenter', antesDeLuz);
    this.btnLuz.addEventListener('focus', antesDeLuz);
    this.ficha.addEventListener('click', function (e) {
      var b = e.target.closest('[data-o]');
      if (!b || !self.sel) return;
      if (b.dataset.o === 'cerrar') self.seleccionar(null);
      else if (b.dataset.o === 'seguir') { self.seguir = !self.seguir; self.pintarFicha(); }
      else if (b.dataset.o === 'simular' && self.op.simular) self.op.simular(self.sel.nombre);
    });
    this.decir('Waiting for questions…');

    cargarTres().then(function (T) {
      if (self.quitada) return;
      if (!T || !self.iniciar(T)) {
        self.btnVisita.hidden = true;   // sin 3D no hay visita
        self.visitaPendiente = false;
        var m = document.createElement('div');
        m.className = 'ibia-o-mudo';
        m.textContent = 'This browser cannot show the 3D view.';
        raiz.appendChild(m);
      }
    });
  }

  Oficina.prototype.decir = function (html) { this.hud.innerHTML = html ? '<span>' + html + '</span>' : ''; };

  Oficina.prototype.color = function (id) {
    if (!id) return C.naranja;
    if (!this.colorDe[id]) this.colorDe[id] = COLORES[this.nColor++ % COLORES.length];
    return this.colorDe[id];
  };

  Oficina.prototype.iniciar = function (T) {
    var r;
    try { r = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return false; }
    this.T = T;
    this.r = r;
    r.setClearColor(0x000000, 0);
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false;   // el mapa de sombras se repinta cuando toca (ver cuadro)
    this.nSombra = 0;
    this.sombraCada = 1;
    // Color de verdad: cálculo en lineal, salida sRGB y tonemapping de cine (los colores hex se pasan a lineal en linealizar)
    r.outputEncoding = T.sRGBEncoding;
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 1;
    this.raiz.insertBefore(r.domElement, this.raiz.firstChild);
    r.domElement.setAttribute('role', 'img');
    r.domElement.setAttribute('aria-label', '3D office: each IBIA agent is a figure that works at its desk or rests in the common area');
    // Desenfoque arriba y abajo y viñeta (efecto maqueta fotografiada), entre el lienzo y las etiquetas
    var capa = r.domElement;
    ['arr', 'ab', ''].forEach(function (k) {
      var d = document.createElement('div');
      d.className = k ? 'ibia-o-tilt ibia-o-tilt-' + k : 'ibia-o-velo';
      capa.after(d);
      capa = d;
    });
    this.escena = new T.Scene();
    // La escena no se mueve: cada fotograma se recalculan solo las matrices de lo que se anima (ver cuadro)
    this.escena.matrixAutoUpdate = false;
    this.escena.matrixWorldAutoUpdate = false;
    this.camara = new T.PerspectiveCamera(30, 16 / 10, .5, 400);
    this.mats = {};
    this.texs = {};
    this.geos = {};
    this.vuelos = [];
    this.etiquetas = [];
    this.pulsables = [];
    this.reloj = 0;
    this.gen = 0;   // generación del estado (sube con ponerAlDia)
    this.v = new T.Vector3();

    // Luz: hemisférica (cielo y rebote del suelo), sol con sombras y el entorno de la sala para la luz rebotada y los reflejos.
    // Colores e intensidades los pone luzDelDia según la hora real.
    this.hemi = new T.HemisphereLight(LUZ.cielo, LUZ.suelo, LUZ.hemi);
    this.escena.add(this.hemi);
    this.plano();
    var sol = this.sol = new T.DirectionalLight(LUZ.sol, LUZ.solI);
    sol.position.set(-12, 30, 18);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    var lado = this.anchoTotal / 2 + 14;
    sol.shadow.camera.left = -lado; sol.shadow.camera.right = lado;
    sol.shadow.camera.top = lado; sol.shadow.camera.bottom = -lado;
    sol.shadow.camera.near = 1;
    sol.shadow.camera.far = 120;
    sol.shadow.bias = -.0006;
    sol.shadow.normalBias = .02;
    this.escena.add(sol);
    this.escena.add(sol.target);
    this.iniciarCalidad();   // empieza en la máxima (pixelRatio hasta 2) y baja sola si el equipo no llega (ver regular)
    this.escena.fog = new T.Fog(0xdce6ee, 75, 210);
    this.escena.environment = this.entornoSala(false);

    this.lotes = {};
    this.esperas = [];
    this.luces = [];      // lámparas (PointLight) que se encienden más de noche
    this.nocturnos = [];  // materiales que brillan de noche (farolas, ventanas encendidas…)
    this.construir();
    this.cerrarLotes();
    this.agentes = {};
    this.lista.forEach(function (a) { this.crearAgente(a); }, this);
    this.linealizar(this.escena);
    // Rendimiento: LEDs y muñecos instanciados, suelos por capas y todo lo fijo fundido por material (ver cada función). Si algo
    // fallara, se sigue con la escena tal cual: más lenta, pero entera
    ['instanciarLeds', 'capasSuelo', 'fundir', 'instanciarAgentes'].forEach(function (f) {
      try { this[f](); } catch (e) { if (window.console) console.error('IbiaOficina.' + f, e); }
    }, this);
    this.luzDelDia(true);
    this.precompilar();   // shaders de lo que se ve (y de la otra luz, si va a cambiar pronto)
    this.sucio = true;    // pantallas de área con sus agentes ya creados
    this.controles();
    this.vistaGeneral(true);

    var self = this, visto = false, fuera = 0, ultimo = 0, tr = 0;
    // Con la vista fuera de la pantalla (scroll del SMA) no se pinta: solo sigue la lógica (ver cuadro)
    this.enVista = true;
    if (window.IntersectionObserver) {
      this.obs = new IntersectionObserver(function (es) { self.enVista = es[es.length - 1].isIntersecting; });
      this.obs.observe(this.raiz);
    }
    var bucle = function (ms) {
      if (!self.r) return;
      // Fuera de la página (el SMA cambia de vista): se libera el contexto WebGL
      if (self.raiz.isConnected) { visto = true; fuera = 0; }
      else {
        if (self.visita) self.pararVisita(true);   // la visita no sigue hablando con la vista fuera de la página
        if (++fuera > (visto ? 30 : 600)) { self.liberar(); return; }
      }
      // Fotogramas por segundo como mucho: 60 (en pantallas de 120/144 Hz no se pinta el doble en balde), 30 sin foco (la ventana
      // está de fondo) o con la calidad mínima, y 4 fuera de la vista (solo lógica). Se saltan los que sobran (ver saltar).
      var foco = !document.hasFocus || document.hasFocus(), tope = !self.enVista ? 4 : self.topeFps || (foco ? 60 : 30);
      if (self.saltar(ms, ultimo, tope)) { requestAnimationFrame(bucle); return; }
      var dt = ultimo ? Math.min(self.enVista ? .1 : .25, (ms - ultimo) / 1000) : 0, iv = ultimo ? ms - ultimo : 0;
      ultimo = ms;
      // El regulador juzga cada fotograma frente al tope que tenía (sin foco, 30: también baja en un equipo que no llega ni a eso,
      // p. ej. con la vista en un segundo monitor); fuera de la vista no juzga, que solo hay lógica. Va ANTES de pintar: cambiar
      // el pixelRatio vacía el lienzo, y si fuera después se vería un fotograma en blanco. tr: JavaScript del fotograma anterior.
      if (iv) self.regular(iv, tr, self.enVista ? (foco ? 60 : 30) : 0);
      var t0 = performance.now();
      try { self.cuadro(dt); } catch (e) { if (window.console) console.error(e); self.liberar(); return; }
      tr = performance.now() - t0;
      requestAnimationFrame(bucle);
    };
    requestAnimationFrame(bucle);
    // Visita pedida antes de que hubiera 3D: empieza ahora
    if (this.visitaPendiente) { this.visitaPendiente = false; this.empezarVisita(); }
    return true;
  };

  /** Material compartido por color (y tipo). */
  Oficina.prototype.mat = function (color, extra) {
    var clave = color + JSON.stringify(extra || {});
    if (this.mats[clave]) return this.mats[clave];
    var p = { color: color, roughness: .6, metalness: 0 };
    for (var k in extra || {}) p[k] = extra[k];
    if (p.plastico) return (this.mats[clave] = this.plastico(color, p.plastico, p.tex));   // tex: la cara o la ropa impresas
    if (p.tex) { p.map = this.texAmb(p.tex); delete p.tex; }   // textura del entorno (madera, tela…) teñida por el color
    return (this.mats[clave] = new this.T.MeshStandardMaterial(p));
  };

  /** Los colores se escriben en hex (sRGB); el renderer calcula en lineal: se convierten una sola vez por material, luz e instancia. */
  Oficina.prototype.linealizar = function (raiz) {
    var T = this.T, c = new T.Color();
    raiz.traverse(function (o) {
      if (o.isLight && !o.userData.lin) {
        o.userData.lin = 1;
        o.color.convertSRGBToLinear();
        if (o.groundColor) o.groundColor.convertSRGBToLinear();
      }
      if (o.isInstancedMesh && o.instanceColor && !o.userData.lin) {
        o.userData.lin = 1;
        for (var i = 0; i < o.count; i++) { o.getColorAt(i, c); o.setColorAt(i, c.convertSRGBToLinear()); }
        o.instanceColor.needsUpdate = true;
      }
      if (!o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) {
        if (m.userData.lin) return;
        m.userData.lin = 1;
        if (m.color) m.color.convertSRGBToLinear();
        if (m.emissive) m.emissive.convertSRGBToLinear();
      });
    });
  };

  /** Luz rebotada y reflejos de toda la escena: una sala cálida (de día con techo y ventanales luminosos; de noche, oscura con
     lámparas), pasada por PMREM. Se calcula una vez cada una y luzDelDia elige. */
  Oficina.prototype.entornoSala = function (noche) {
    var T = this.T, clave = noche ? 'envNoche' : 'envDia';
    if (this[clave] !== undefined) return this[clave];
    this[clave] = null;
    if (!T.PMREMGenerator) return null;
    var s = new T.Scene(), cubo = new T.BoxGeometry(1, 1, 1), mats = [];
    var pieza = function (color, k, sx, sy, sz, x, y, z, lado) {
      var m = new T.MeshBasicMaterial({ color: color, side: lado || T.FrontSide });
      m.color.convertSRGBToLinear();
      if (k) m.color.multiplyScalar(k);
      mats.push(m);
      var b = new T.Mesh(cubo, m);
      b.scale.set(sx, sy, sz);
      b.position.set(x, y, z);
      s.add(b);
    };
    if (!noche) {
      pieza('#857869', 0, 40, 16, 40, 0, 6, 0, T.BackSide);      // paredes cálidas
      pieza('#5a4636', 0, 40, .1, 40, 0, -1.5, 0);               // suelo de madera
      pieza('#ffffff', .9, 34, .1, 34, 0, 13.5, 0);              // cielo luminoso
      pieza('#d8e8ff', 1.6, .1, 9, 28, -19.5, 5, 0);             // ventanal frío
      pieza('#ffe7c4', 1.4, 26, 8, .1, 0, 5, 19.5);              // ventanal cálido (sol)
    } else {
      pieza('#141a2a', 0, 40, 16, 40, 0, 6, 0, T.BackSide);      // noche
      pieza('#2a2018', 0, 40, .1, 40, 0, -1.5, 0);
      pieza('#ffd49a', 2.5, 4, .1, 4, -6, 10, -4);               // lámparas cálidas
      pieza('#ffd49a', 2.5, 4, .1, 4, 7, 10, 5);
      pieza('#2a3a66', .8, .1, 9, 28, -19.5, 5, 0);              // ventanal de noche
    }
    try {
      var pm = new T.PMREMGenerator(this.r);
      this[clave] = pm.fromScene(s, .04).texture;
      pm.dispose();
    } catch (e) { this[clave] = null; }
    cubo.dispose();
    mats.forEach(function (m) { m.dispose(); });
    return this[clave];
  };

  /** Luz según la hora real (o día/noche si se elige en el botón): cielo, niebla, sol, hemisférica, exposición, entorno,
     lámparas, ventanas y farolas. Se recalcula cada minuto (o al momento con forzar). */
  Oficina.prototype.luzDelDia = function (forzar) {
    var ahora = Date.now();
    if (!forzar && ahora - (this.tLuz || 0) < 60000) return;
    this.tLuz = ahora;
    var T = this.T, d = new Date();
    var h = this.modoLuz === 'dia' ? 12.5 : this.modoLuz === 'noche' ? 23 : d.getHours() + d.getMinutes() / 60;
    var tr = tramo(h), a = tr[0], b = tr[1], k = tr[2];
    var ca = new T.Color(), cb = new T.Color();
    var hex = function (j) { return '#' + ca.set(a[j]).lerp(cb.set(b[j]), k).getHexString(); };   // mezcla en sRGB
    var num = function (j) { return a[j] + (b[j] - a[j]) * k; };
    var lin = function (c, j) { c.set(hex(j)).convertSRGBToLinear(); };
    var noche = num(9);
    // Lámparas: solo de noche (de día apenas se notan y cada luz encarece todos los materiales). Encender o apagar cambia el
    // número de luces y recompila los shaders: solo pasa al cruzar el umbral, nunca por fotograma. Si esa variante aún no está
    // compilada (ver precompilar), se prepara por partes en segundo plano y entretanto todo sigue como estaba (el botón dice
    // «Preparando la luz…»): sin parón. Al acabar, prepararLuz vuelve a llamar aquí y cambia todo a la vez. Con la hora real
    // (el cambio es gradual) el cielo, la niebla, el sol y lo demás siguen su curso mientras tanto; solo esperan las lámparas
    // y el entorno. Con el botón no se toca nada hasta que esté lista (si no, se vería la noche sin lámparas un rato).
    // Con WebGL por software, cambio directo (un parón y listo): medido a 1600×900, prepararla por partes alargaba el cambio
    // (17,6 s frente a 11,5 s) y sumaba más tiempo de tirones (23 s frente a 14 s), aunque el parón más largo fuera menor
    var enc = Math.max(0, Math.min(1, (noche - ENCIENDE) / .25)), enciende = enc > 0, listas = this.lucesListas;
    if (listas && this.software && this.luces.length && !listas[enciende]) listas[enciende] = true;
    var pendiente = !!(listas && this.luces.length && !listas[enciende]);
    if (pendiente) {
      this.prepararLuz(enciende);
      if (this.modoLuz) {
        if (this.btnLuz) this.btnLuz.textContent = '⏳ Preparing the light…';
        return;
      }
    } else if (listas && !this.software && !this.modoLuz && this.luces.length) {
      // Con la hora real, la otra variante se prepara ya si el umbral (anochecer o amanecer) llega en la próxima hora
      var otra = nocheA((h + 1) % 24) > ENCIENDE;
      if (otra !== enciende && !listas[otra]) this.prepararLuz(otra);
    }
    if (this.btnLuz) this.btnLuz.textContent = ROTULO_LUZ[this.modoLuz || ''];
    this.noche = noche;
    this.raiz.style.setProperty('--ibia-o-cielo', 'linear-gradient(' + hex(1) + ',' + hex(2) + ' 75%)');
    lin(this.escena.fog.color, 2);
    lin(this.sol.color, 3);
    this.sol.intensity = num(4);
    // El sol sale por la derecha (este) y se pone por la izquierda; a mediodía viene del lado de la cámara. De noche, luna fija.
    var el = num(5) * Math.PI / 180, az = noche > .5 ? .7 : Math.max(-1.45, Math.min(1.45, (h - 13) / 6 * Math.PI / 2)), R = 45;
    this.sol.position.set(-Math.sin(az) * Math.cos(el) * R, Math.sin(el) * R, Math.cos(az) * Math.cos(el) * R);
    lin(this.hemi.color, 6);
    lin(this.hemi.groundColor, 7);
    this.hemi.intensity = num(8);
    this.r.toneMappingExposure = num(10);
    if (!pendiente) {   // entorno y lámparas: solo con la variante ya compilada
      var env = this.entornoSala(noche > .55);
      if (env) this.escena.environment = env;
      this.luces.forEach(function (l) { l.visible = enciende; l.intensity = l.userData.base * (.25 + noche * 1.1) * enc; });
    }
    this.sombraYa = true;   // el sol ha cambiado: se repinta el mapa de sombras
    this.nocturnos.forEach(function (n) { n.mat.emissiveIntensity = n.base * (.35 + noche * 1.6); });
    // Charcos de luz (de noche) y rayos de las ventanas (de día): sin aportar nada (opacidad 0) ni se pintan
    if (this.mats.charco) { this.mats.charco.opacity = noche * .55; this.mats.charco.visible = noche > .01; }
    if (this.mats.rayo) { this.mats.rayo.opacity = LUZ.rayo * (1 - noche); this.mats.rayo.visible = noche < .99; }
    var vista = this.mats['plano:cielo'];
    if (vista) {
      var t = this.texAmb(noche > .5 ? 'cieloNoche' : 'cielo');
      if (vista.map !== t) { vista.map = t; vista.needsUpdate = true; }
    }
  };

  /** Plástico ABS de los muñecos: barniz brillante, granulado leve y reflejos de un entorno propio.
     tipo: 1 (liso), 'cara' (cara impresa: cejas, boca y ojos impresos según tex) o 'torso' (ropa, corbata y juntas impresas según
     tex: una textura por diseño). */
  var BRILLO = { roughness: .18, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1 };   // si queda exagerado, bajar aquí
  Oficina.prototype.plastico = function (color, tipo, tex) {
    var T = this.T;
    var p = { color: color, roughness: BRILLO.roughness, metalness: 0, roughnessMap: this.texLego('grano'), envMap: this.entorno(), envMapIntensity: BRILLO.envMapIntensity };
    if (tipo === 'cara') p.map = this.texLego('cara', tex || '');
    if (tipo === 'torso') { p.map = this.texLego('torso', tex || color); p.color = '#ffffff'; }   // el color va en la textura
    var m;
    if (!T.MeshPhysicalMaterial) m = new T.MeshStandardMaterial(p);
    else {
      p.clearcoat = BRILLO.clearcoat;
      p.clearcoatRoughness = BRILLO.clearcoatRoughness;
      m = new T.MeshPhysicalMaterial(p);
    }
    m.userData.tipo = tipo;   // los lisos y las caras se instancian con un material común y color por pieza (instanciarAgentes)
    m.userData.tex = tipo === 'cara' ? tex || '' : '';   // caras: un material común por dibujo (la piel va por instancia)
    return m;
  };

  /** Texturas compartidas de los muñecos (una sola vez para todos; el torso, una por color). */
  Oficina.prototype.texLego = function (nombre, color) {
    var T = this.T, clave = nombre + (color || '');
    if (this.texs[clave]) return this.texs[clave];
    var t;
    if (nombre === 'grano') {
      // Micro-ruido para el roughnessMap: casi blanco, solo matiza el brillo
      t = textura(T, 256, 256, function (c, w, h) {
        var img = c.createImageData(w, h), d = img.data;
        for (var i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = 205 + Math.random() * 50; d[i + 3] = 255; }
        c.putImageData(img, 0, 0);
      });
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.encoding = T.LinearEncoding;   // es un dato (rugosidad), no un color
    } else if (nombre === 'cara') {
      // Cabeza: torno con u=.5 delante (radio .12, alto .26 desde y=.02); se pinta en negro sobre blanco y el color lo pone el material
      // (la piel va por instancia). color = «cejas|boca|ojos impresos»; vacío = la cara de siempre.
      t = textura(T, 512, 256, function (c, w, h) { pintarCara(c, w, h, color || ''); });
    } else {
      // Torso (cilindro de 4 caras girado): la cara delantera es u .75–1 (x 384–512). color = «ropa|color|corbata|color corbata»
      // (o solo un color: el traje de siempre)
      t = textura(T, 512, 128, function (c, w, h) { pintarTorso(c, w, h, color); });
    }
    return (this.texs[clave] = t);
  };

  /** Cara impresa: mejillas, cejas, boca y, si van impresos (alegres, guiño) o llevan pestañas, los ojos. */
  function pintarCara(c, w, h, clave) {
    var k = String(clave).split('|'), cejas = k[0] || 'normales', boca = k[1] || 'sonrisa', ojos = k[2] || '';
    var sx = w / (2 * Math.PI * .12), sy = h / .26;
    var X = function (x) { return w / 2 + x * sx; }, Y = function (y) { return h - (y - .02) * sy; };
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(235,90,40,.35)';                                        // mejillas
    [-1, 1].forEach(function (l) { c.beginPath(); c.ellipse(X(l * .078), Y(.125), .018 * sx, .012 * sy, 0, 0, Math.PI * 2); c.fill(); });
    c.strokeStyle = '#000000';
    c.fillStyle = '#000000';
    c.lineCap = 'round';
    if (cejas !== 'ninguna') {
      c.lineWidth = (cejas === 'gruesas' ? .021 : .011) * sy;
      [-1, 1].forEach(function (l) {
        c.beginPath();
        c.moveTo(X(l * .026), Y(cejas === 'arqueadas' ? .2 : .198));
        c.quadraticCurveTo(X(l * .048), Y(cejas === 'arqueadas' ? .228 : .212), X(l * .07), Y(cejas === 'arqueadas' ? .196 : .198));
        c.stroke();
      });
    }
    // Ojos impresos (los de puntos son piezas que parpadean): alegres (∩ ∩), guiño (el derecho) y pestañas
    c.lineWidth = .012 * sy;
    [-1, 1].forEach(function (l) {
      if (ojos === 'alegres' || (ojos === 'guino' && l > 0)) {
        c.beginPath();
        c.moveTo(X(l * .048 - .02), Y(.156));
        c.quadraticCurveTo(X(l * .048), Y(.186), X(l * .048 + .02), Y(.156));
        c.stroke();
      }
      if (ojos === 'pestanas') {
        c.lineWidth = .007 * sy;
        c.beginPath(); c.moveTo(X(l * .064), Y(.178)); c.lineTo(X(l * .078), Y(.19)); c.stroke();
        c.beginPath(); c.moveTo(X(l * .054), Y(.184)); c.lineTo(X(l * .06), Y(.198)); c.stroke();
      }
    });
    if (boca === 'grande') {                                                     // risa: boca abierta con lengua
      c.beginPath(); c.ellipse(X(0), Y(.138), .058 * sx, .044 * sy, 0, 0, Math.PI); c.closePath(); c.fill();
      c.fillStyle = '#c45a50';
      c.beginPath(); c.ellipse(X(0), Y(.106), .024 * sx, .01 * sy, 0, Math.PI, 0); c.closePath(); c.fill();
    } else if (boca === 'seria') {
      c.lineWidth = .014 * sy;
      c.beginPath(); c.moveTo(X(-.034), Y(.122)); c.lineTo(X(.034), Y(.122)); c.stroke();
    } else if (boca === 'abierta') {                                             // hablando
      c.beginPath(); c.ellipse(X(0), Y(.12), .022 * sx, .019 * sy, 0, 0, Math.PI * 2); c.fill();
    } else if (boca === 'labios') {                                              // labios pintados
      c.fillStyle = '#b3202b';
      c.beginPath();
      c.moveTo(X(-.042), Y(.126));
      c.quadraticCurveTo(X(-.02), Y(.142), X(0), Y(.133));
      c.quadraticCurveTo(X(.02), Y(.142), X(.042), Y(.126));
      c.quadraticCurveTo(X(0), Y(.098), X(-.042), Y(.126));
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = .005 * sy;
      c.beginPath(); c.moveTo(X(-.036), Y(.126)); c.quadraticCurveTo(X(0), Y(.12), X(.036), Y(.126)); c.stroke();
    } else {                                                                      // sonrisa
      c.lineWidth = .016 * sy;
      c.beginPath();
      c.ellipse(X(0), Y(.14), .056 * sx, .036 * sy, 0, .12 * Math.PI, .88 * Math.PI);
      c.stroke();
    }
  }

  /** Torso con la ropa impresa. La cara delantera es x 384–512 (centro 448); arriba, el cuello. */
  function pintarTorso(c, w, h, clave) {
    var k = String(clave).split('|');
    if (k.length < 2) k = ['traje', k[0], '1', '#1f2a37'];   // el traje de siempre
    var ropa = k[0], rc = k[1], corbata = k[2] === '1', cc = k[3] || '#1f2a37';
    var osc = function (f) { return hexMezcla(rc, '#000000', f); }, cla = function (f) { return hexMezcla(rc, '#ffffff', f); };
    var poli = function (color, pts) {
      c.fillStyle = color;
      c.beginPath();
      pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); });
      c.closePath();
      c.fill();
    };
    var linea = function (color, ancho, pts) {
      c.strokeStyle = color; c.lineWidth = ancho;
      c.beginPath();
      pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); });
      c.stroke();
    };
    var BATA = '#f4f6f8', FLUOR = '#d4f100', PLATA = '#c3c9d1';
    c.fillStyle = ropa === 'bata' ? BATA : ropa === 'chaleco' ? FLUOR : rc;
    c.fillRect(0, 0, w, h);
    if (ropa === 'camiseta') {
      c.strokeStyle = osc(.3); c.lineWidth = 6;
      c.beginPath(); c.ellipse(448, 0, 24, 15, 0, 0, Math.PI); c.stroke();
    } else if (ropa === 'polo') {
      poli(osc(.22), [[444, 0], [452, 0], [452, 42], [444, 42]]);
      poli(cla(.3), [[416, 0], [446, 0], [436, 20]]);
      poli(cla(.3), [[480, 0], [450, 0], [460, 20]]);
      c.fillStyle = '#ffffff';
      [16, 32].forEach(function (y) { c.beginPath(); c.arc(448, y, 3.2, 0, Math.PI * 2); c.fill(); });
    } else if (ropa === 'camisa') {
      linea(osc(.25), 2.5, [[448, 14], [448, h - 7]]);
      c.fillStyle = cla(.55);
      [36, 62, 88].forEach(function (y) { c.beginPath(); c.arc(448, y, 3, 0, Math.PI * 2); c.fill(); });
      poli(cla(.45), [[412, 0], [446, 0], [432, 22]]);
      poli(cla(.45), [[484, 0], [450, 0], [464, 22]]);
      c.strokeStyle = osc(.25); c.lineWidth = 3;
      c.strokeRect(464, 42, 22, 18);
    } else if (ropa === 'traje') {
      poli('#ffffff', [[402, 0], [494, 0], [448, 50]]);
      poli(osc(.28), [[396, 6], [402, 0], [448, 50], [440, 60]]);
      poli(osc(.28), [[500, 6], [494, 0], [448, 50], [456, 60]]);
      c.fillStyle = osc(.45);
      [72, 94].forEach(function (y) { c.beginPath(); c.arc(448, y, 3.6, 0, Math.PI * 2); c.fill(); });
    } else if (ropa === 'bata') {
      poli(rc, [[408, 0], [488, 0], [448, 46]]);
      poli('#d5dae1', [[400, 4], [408, 0], [448, 46], [441, 56]]);
      poli('#d5dae1', [[496, 4], [488, 0], [448, 46], [455, 56]]);
      linea('#c4cad4', 2, [[448, 56], [448, h - 7]]);
      c.strokeStyle = '#c4cad4'; c.lineWidth = 3;
      c.strokeRect(396, 80, 28, 22); c.strokeRect(472, 80, 28, 22);
    } else if (ropa === 'sudadera') {
      c.strokeStyle = osc(.25); c.lineWidth = 9;
      c.beginPath(); c.ellipse(448, 0, 34, 17, 0, 0, Math.PI); c.stroke();
      poli(osc(.14), [[414, 76], [482, 76], [490, 118], [406, 118]]);
      linea('#f4f6f8', 3, [[438, 10], [436, 46]]);
      linea('#f4f6f8', 3, [[458, 10], [460, 46]]);
      c.fillStyle = osc(.25);                                                     // capucha, en la espalda
      c.beginPath(); c.ellipse(192, 0, 46, 32, 0, 0, Math.PI); c.fill();
    } else if (ropa === 'chaleco') {
      poli(rc, [[434, 0], [462, 0], [462, h - 7], [434, h - 7]]);                 // camisa por la abertura
      poli(cla(.35), [[426, 0], [470, 0], [448, 22]]);
      c.fillStyle = PLATA;                                                         // bandas reflectantes
      [58, 90].forEach(function (y) { c.fillRect(0, y, 432, 10); c.fillRect(464, y, w - 464, 10); });
    }
    if (corbata && (ropa === 'traje' || ropa === 'camisa' || ropa === 'bata' || ropa === 'chaleco')) {
      poli(cc, [[440, 3], [456, 3], [453, 15], [443, 15]]);                       // nudo
      poli(cc, [[443, 15], [453, 15], [461, 92], [448, 108], [435, 92]]);         // pala
      poli(hexMezcla(cc, '#000000', .25), [[443, 15], [453, 15], [451, 19], [445, 19]]);
    }
    c.strokeStyle = 'rgba(0,0,0,.3)';                                            // líneas de molde en las aristas
    c.lineWidth = 4;
    [0, 128, 256, 384, 512].forEach(function (x) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); });
    c.fillStyle = 'rgba(0,0,0,.5)';                                              // junta con la cadera
    c.fillRect(0, h - 7, w, 7);
  }

  /** Entorno para los reflejos del plástico: una sala oscura con paneles de luz, pasada por PMREM (solo lo usan los muñecos). */
  Oficina.prototype.entorno = function () {
    var T = this.T;
    if (this.envLego !== undefined) return this.envLego;
    this.envLego = null;
    if (!T.PMREMGenerator) return null;
    var s = new T.Scene(), cubo = new T.BoxGeometry(1, 1, 1), mats = [];
    var pieza = function (color, k, sx, sy, sz, x, y, z, lado) {
      var m = new T.MeshBasicMaterial({ color: color, side: lado || T.FrontSide });
      if (k) m.color.multiplyScalar(k);
      mats.push(m);
      var b = new T.Mesh(cubo, m);
      b.scale.set(sx, sy, sz);
      b.position.set(x, y, z);
      s.add(b);
    };
    // Fondo oscuro y paneles muy brillantes: da el reflejo nítido típico del ABS sin aclarar mucho el color
    s.background = new T.Color('#15181d');
    pieza('#15181d', 0, 24, 12, 24, 0, 5, 0, T.BackSide);                        // paredes
    pieza('#2a2723', 0, 24, .1, 24, 0, -1, 0);                                  // suelo
    pieza('#ffffff', 10, 7, .1, 2.5, -2, 9, 4);                                 // plafones (encima y hacia la cámara)
    pieza('#ffffff', 6, 2.5, .1, 7, 5, 9, -3);
    pieza('#eaf2ff', 6, .1, 5, 8, -11.5, 4, 3);                                 // ventanal lateral
    pieza('#fff4e0', 4, 8, 4, .1, 0, 4, 11.5);                                  // panel frontal (lado de la cámara)
    try {
      var pm = new T.PMREMGenerator(this.r);
      this.envLego = pm.fromScene(s, .02).texture;
      pm.dispose();
    } catch (e) { this.envLego = null; }
    cubo.dispose();
    mats.forEach(function (m) { m.dispose(); });
    return this.envLego;
  };

  /** Caja con aristas redondeadas y normales suaves (piernas, cadera…), con la geometría compartida por medidas.
     Parte de una caja de 5×5×5 segmentos: el del centro es la cara plana y los dos de cada borde forman el redondeo; se
     proyectan sobre la caja interior (la cara plana no necesita más vértices: misma forma con menos de la mitad de triángulos). */
  var BISEL = .22;   // radio del redondeo respecto a la medida menor
  Oficina.prototype.cajaLego = function (padre, w, h, d, mat, x, y, z) {
    var T = this.T, clave = 'caja' + w + 'x' + h + 'x' + d, g = this.geos[clave];
    if (!g) {
      var r = Math.min(w, h, d) * BISEL, med = [w / 2, h / 2, d / 2], ini = med.map(function (m) { return m - r; });
      g = new T.BoxGeometry(1, 1, 1, 5, 5, 5);
      var pos = g.attributes.position, nor = g.attributes.normal, p = [0, 0, 0], q = [0, 0, 0], i, k, a, dl;
      for (i = 0; i < pos.count; i++) {
        p[0] = pos.getX(i); p[1] = pos.getY(i); p[2] = pos.getZ(i);
        for (k = 0; k < 3; k++) {
          a = Math.abs(p[k]) * 2;   // ,2 en el borde de la cara plana, ,6 a mitad del redondeo y 1 en el canto
          a = a <= .2 ? a / .2 * ini[k] : ini[k] + (a - .2) / .8 * r;
          p[k] = p[k] < 0 ? -a : a;
          q[k] = Math.max(-ini[k], Math.min(ini[k], p[k]));
        }
        dl = Math.sqrt((p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]) + (p[2] - q[2]) * (p[2] - q[2]));
        if (dl > 1e-9) {
          for (k = 0; k < 3; k++) p[k] = (p[k] - q[k]) / dl;
          nor.setXYZ(i, p[0], p[1], p[2]);
          pos.setXYZ(i, q[0] + p[0] * r, q[1] + p[1] * r, q[2] + p[2] * r);
        } else pos.setXYZ(i, p[0], p[1], p[2]);
      }
      this.geos[clave] = g;
    }
    var m = new T.Mesh(g, mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    padre.add(m);
    return m;
  };

  /** Cabeza de muñeco: cilindro con bordes redondeados (torno) y v proporcional a la altura para la cara impresa. */
  Oficina.prototype.geoCabeza = function () {
    var T = this.T;
    if (this.geos.cabeza) return this.geos.cabeza;
    var R = .12, H = .26, b = .03, pts = [new T.Vector2(0, 0)], i, ang;
    for (i = 0; i <= 3; i++) { ang = -Math.PI / 2 + i * Math.PI / 6; pts.push(new T.Vector2(R - b + Math.cos(ang) * b, b + Math.sin(ang) * b)); }
    for (i = 0; i <= 3; i++) { ang = i * Math.PI / 6; pts.push(new T.Vector2(R - b + Math.cos(ang) * b, H - b + Math.sin(ang) * b)); }
    pts.push(new T.Vector2(0, H));
    var g = new T.LatheGeometry(pts, 28, Math.PI);   // empieza detrás: u=.5 queda en +z (la cara)
    var pos = g.attributes.position, uv = g.attributes.uv;
    for (i = 0; i < uv.count; i++) uv.setY(i, pos.getY(i) / H);
    return (this.geos.cabeza = g);
  };

  Oficina.prototype.caja = function (padre, w, h, d, color, x, y, z, extra) {
    var m = new this.T.Mesh(new this.T.BoxGeometry(w, h, d), typeof color === 'string' ? this.mat(color, extra) : color);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    padre.add(m);
    return m;
  };

  Oficina.prototype.cilindro = function (padre, rt, rb, h, color, x, y, z, seg) {
    var m = new this.T.Mesh(new this.T.CylinderGeometry(rt, rb, h, seg || 16), typeof color === 'string' ? this.mat(color) : color);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    padre.add(m);
    return m;
  };

  Oficina.prototype.cartelSuelo = function (texto, color, x, z, ancho, rotY) {
    var T = this.T;
    var tex = textura(T, 512, 96, function (c, w, h) {
      c.fillStyle = color;
      c.globalAlpha = .9;
      c.beginPath();
      if (c.roundRect) c.roundRect(4, 4, w - 8, h - 8, 26); else c.rect(4, 4, w - 8, h - 8);
      c.fill();
      c.globalAlpha = 1;
      c.fillStyle = '#fff';
      c.font = '700 44px Verdana, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(corto(texto, 22).toUpperCase(), w / 2, h / 2 + 2);
    });
    var m = new T.Mesh(new T.PlaneGeometry(ancho, ancho * 96 / 512), new T.MeshBasicMaterial({ map: tex, transparent: true }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rotY || 0;
    m.position.set(x, .012, z);
    this.escena.add(m);
    return m;
  };

  /* ---------- Texturas del entorno (canvas, compartidas y cacheadas) ---------- */
  /** Granulado: multiplica cada píxel por un valor al azar entre a y b (0–255). */
  function ruido(c, w, h, a, b) {
    var img = c.getImageData(0, 0, w, h), d = img.data;
    for (var i = 0; i < d.length; i += 4) { var k = (a + Math.random() * (b - a)) / 255; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }
    c.putImageData(img, 0, 0);
  }
  /** Vetas de madera horizontales en un rectángulo. */
  function vetas(c, x, y, w, h, n, alfa) {
    var o = function () { return (Math.random() - .5) * h * .15; };
    for (var v = 0; v < n; v++) {
      var yy = y + Math.random() * h;
      c.strokeStyle = 'rgba(70,38,16,' + (alfa * (.5 + Math.random())) + ')';
      c.lineWidth = .8 + Math.random() * 1.6;
      c.beginPath();
      c.moveTo(x, yy);
      c.bezierCurveTo(x + w * .3, yy + o(), x + w * .7, yy + o(), x + w, yy + o() * .5);
      c.stroke();
    }
  }
  /** Manchas suaves (desgaste, suciedad) que se repiten sin costura: cada una se pinta también desplazada un ancho/alto. */
  function manchas(c, w, h, n, color, r0, r1) {
    c.fillStyle = color;
    for (var k = 0; k < n; k++) {
      var x = Math.random() * w, y = Math.random() * h, r = r0 + Math.random() * (r1 - r0);
      for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) { c.beginPath(); c.arc(x + i * w, y + j * h, r, 0, Math.PI * 2); c.fill(); }
    }
  }
  var PINTA = {
    // Parquet sin costuras: en cada fila las tablas reparten el ancho exacto y la que sobra por la derecha sigue por la izquierda
    parquet: [1024, 1024, function (c, w, h) {
      var tonos = ['#b07c4f', '#a06b40', '#c08a5a', '#9a6438', '#b8834f', '#a87447', '#c4935f', '#956236'];
      var alto = 64;
      for (var y = 0; y < h; y += alto) {
        var n = 3 + Math.floor(Math.random() * 2), partes = [], suma = 0, i;
        for (i = 0; i < n; i++) { partes.push(.6 + Math.random()); suma += partes[i]; }
        var x = Math.random() * w;
        for (i = 0; i < n; i++) {
          var l = partes[i] / suma * w, tono = azar(tonos), vs = [];
          for (var v = 0; v < 9; v++) vs.push([Math.random() * (alto - 6), (Math.random() - .5) * 9, (Math.random() - .5) * 9, (Math.random() - .5) * 5, .06 + Math.random() * .14, .8 + Math.random() * 1.6]);
          [0, -w].forEach(function (d) {
            var px = x + d;
            if (px + l < 0 || px > w) return;
            c.save();
            c.beginPath(); c.rect(px, y, l, alto); c.clip();
            c.fillStyle = tono;
            c.fillRect(px, y, l, alto);
            vs.forEach(function (p) {
              c.strokeStyle = 'rgba(70,38,16,' + p[4] + ')';
              c.lineWidth = p[5];
              c.beginPath();
              c.moveTo(px, y + 3 + p[0]);
              c.bezierCurveTo(px + l * .3, y + 3 + p[0] + p[1], px + l * .7, y + 3 + p[0] + p[2], px + l, y + 3 + p[0] + p[3]);
              c.stroke();
            });
            c.fillStyle = 'rgba(40,22,10,.6)';
            c.fillRect(px, y, 2, alto);
            c.restore();
          });
          x += l;
          if (x > w) x -= w;
        }
        c.fillStyle = 'rgba(40,22,10,.6)';
        c.fillRect(0, y, w, 2);
      }
      manchas(c, w, h, 40, 'rgba(60,35,15,.035)', 20, 90);       // desgaste y pisadas
      manchas(c, w, h, 25, 'rgba(255,240,215,.03)', 15, 60);
      ruido(c, w, h, 222, 255);
    }],
    // Moqueta: trama de tejido en gris claro; el tinte del área lo pone el material
    moqueta: [256, 256, function (c, w, h) {
      c.fillStyle = '#d2d2d2';
      c.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 4) for (var x = 0; x < w; x += 4) {
        var par = ((x + y) / 4) % 2;
        c.fillStyle = par ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.09)';
        c.fillRect(x, y, 4, 2);
        c.fillStyle = par ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.16)';
        c.fillRect(x, y + 2, 4, 2);
      }
      manchas(c, w, h, 14, 'rgba(0,0,0,.035)', 12, 50);           // zonas más pisadas
      ruido(c, w, h, 190, 255);
    }],
    // Baldosa de piedra grande (2×2) con llagas
    baldosa: [512, 512, function (c, w, h) {
      var tonos = ['#cfc8bd', '#c7c0b4', '#d6cfc4', '#cbc3b6'];
      for (var i = 0; i < 4; i++) {
        var x = (i % 2) * 256, y = Math.floor(i / 2) * 256;
        c.fillStyle = tonos[i];
        c.fillRect(x, y, 256, 256);
        for (var k = 0; k < 18; k++) {
          c.fillStyle = 'rgba(' + (Math.random() < .5 ? '255,255,255' : '90,80,70') + ',.05)';
          c.beginPath(); c.arc(x + Math.random() * 256, y + Math.random() * 256, 10 + Math.random() * 40, 0, Math.PI * 2); c.fill();
        }
      }
      c.fillStyle = '#8e877c';
      c.fillRect(0, 0, w, 3); c.fillRect(0, 254, w, 4); c.fillRect(0, 0, 3, h); c.fillRect(254, 0, 4, h);
      manchas(c, w, h, 22, 'rgba(70,60,50,.04)', 6, 34);         // suciedad leve
      ruido(c, w, h, 215, 255);
    }],
    // Damero suave de terrazo para la cafetería
    damero: [512, 512, function (c, w, h) {
      for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) {
        c.fillStyle = (x + y) % 2 ? '#cfa98d' : '#eee4d3';
        c.fillRect(x * 128, y * 128, 128, 128);
      }
      var chips = ['#8f8170', '#ffffff', '#a87b5f', '#6f6a64', '#d9c7aa'];
      c.globalAlpha = .55;
      for (var i = 0; i < 2600; i++) { c.fillStyle = azar(chips); c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
      c.globalAlpha = 1;
      c.fillStyle = 'rgba(80,60,40,.35)';
      for (var g = 0; g < w; g += 128) { c.fillRect(g, 0, 2, h); c.fillRect(0, g, w, 2); }
      ruido(c, w, h, 225, 255);
    }],
    // Terrazo claro (recepción y encimeras)
    terrazo: [512, 512, function (c, w, h) {
      c.fillStyle = '#e8dfd2';
      c.fillRect(0, 0, w, h);
      var chips = ['#b9a48a', '#8f8170', '#d1c3ad', '#a87b5f', '#6f6a64', '#ffffff'];
      c.globalAlpha = .7;
      for (var i = 0; i < 4500; i++) { c.fillStyle = azar(chips); c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3.5, 1 + Math.random() * 3.5); }
      c.globalAlpha = 1;
      c.fillStyle = 'rgba(0,0,0,.12)';
      c.fillRect(0, 0, w, 2); c.fillRect(0, 0, 2, h);
      ruido(c, w, h, 228, 255);
    }],
    // Alfombra con cenefa y rombos (una sola pieza, sin repetir)
    alfombra: [512, 512, function (c, w, h) {
      c.fillStyle = '#9c4a36';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#e9d6b4'; c.lineWidth = 10; c.strokeRect(22, 22, w - 44, h - 44);
      c.strokeStyle = '#2f4f63'; c.lineWidth = 6; c.strokeRect(42, 42, w - 84, h - 84);
      c.strokeStyle = 'rgba(233,214,180,.55)'; c.lineWidth = 3;
      for (var y = 80; y < h - 60; y += 64) for (var x = 80; x < w - 60; x += 64) {
        c.beginPath(); c.moveTo(x, y - 22); c.lineTo(x + 22, y); c.lineTo(x, y + 22); c.lineTo(x - 22, y); c.closePath(); c.stroke();
      }
      ruido(c, w, h, 200, 255);
    }],
    // Madera de muebles: vetas sobre casi blanco; el tono lo pone el material
    madera: [256, 256, function (c, w, h) {
      c.fillStyle = '#f4f0ea';
      c.fillRect(0, 0, w, h);
      vetas(c, 0, 0, w, h, 40, .14);
      ruido(c, w, h, 228, 255);
    }],
    // Tela de tapicería: trama cruzada fina
    tela: [128, 128, function (c, w, h) {
      c.fillStyle = '#e4e4e4';
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,.1)';
      for (var i = 0; i < w; i += 2) { c.fillRect(i, 0, 1, h); c.fillRect(0, i + (i % 4 ? 1 : 0), w, 1); }
      ruido(c, w, h, 200, 255);
    }],
    // Pintura de pared: gotelé muy leve
    pared: [256, 256, function (c, w, h) {
      c.fillStyle = '#f4f4f4';
      c.fillRect(0, 0, w, h);
      manchas(c, w, h, 60, 'rgba(0,0,0,.025)', 4, 24);
      ruido(c, w, h, 226, 255);
    }],
    // Vista por la ventana: cielo de atardecer y edificios lejanos
    cielo: [256, 160, function (c, w, h) {
      var g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#6fa6dc'); g.addColorStop(.6, '#cfe0ee'); g.addColorStop(1, '#f6d5aa');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      var sol = c.createRadialGradient(w * .7, h * .75, 2, w * .7, h * .75, 60);
      sol.addColorStop(0, 'rgba(255,236,190,.9)'); sol.addColorStop(1, 'rgba(255,236,190,0)');
      c.fillStyle = sol;
      c.fillRect(0, 0, w, h);
      for (var x = 0; x < w; x += 18 + Math.random() * 14) {
        var alto = 25 + Math.random() * 55, ancho = 14 + Math.random() * 18;
        c.fillStyle = 'rgba(120,138,160,.85)';
        c.fillRect(x, h - alto, ancho, alto);
        c.fillStyle = 'rgba(255,240,200,.6)';
        for (var v = h - alto + 5; v < h - 4; v += 7) for (var u = x + 3; u < x + ancho - 3; u += 5) if (Math.random() < .3) c.fillRect(u, v, 2, 3);
      }
    }],
    // Pizarra blanca con apuntes y un gráfico de barras
    pizarra: [256, 160, function (c, w, h) {
      c.fillStyle = '#f7f8fa';
      c.fillRect(0, 0, w, h);
      c.lineCap = 'round';
      ['#2E86DE', '#d63a2f', '#1f2a37'].forEach(function (col, i) {
        c.strokeStyle = col;
        c.lineWidth = 3;
        for (var k = 0; k < 2; k++) {
          var y = 26 + (i * 2 + k) * 18;
          c.beginPath();
          c.moveTo(16, y);
          for (var x = 16; x < 130; x += 8) c.lineTo(x, y + Math.sin(x * .3 + i) * 2.5);
          c.stroke();
        }
      });
      [40, 70, 55, 95].forEach(function (a, i) { c.fillStyle = ['#2E86DE', '#FF7900', '#27AE60', '#8E44AD'][i]; c.fillRect(150 + i * 22, 130 - a, 14, a); });
      c.strokeStyle = '#1f2a37';
      c.lineWidth = 2;
      c.beginPath(); c.moveTo(144, 20); c.lineTo(144, 131); c.lineTo(244, 131); c.stroke();
    }],
    // Cuadro abstracto
    cuadro: [256, 192, function (c, w, h) {
      c.fillStyle = '#efe6d6';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#d96c3f'; c.beginPath(); c.arc(90, 90, 52, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2f5d7c'; c.fillRect(130, 40, 90, 110);
      c.fillStyle = '#e8b33a'; c.fillRect(40, 140, 150, 22);
      c.strokeStyle = '#1f2a37'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(20, 30); c.bezierCurveTo(100, 10, 160, 180, 240, 160); c.stroke();
      ruido(c, w, h, 225, 255);
    }],
    // Corcho con notas adhesivas de colores y chinchetas
    corcho: [256, 192, function (c, w, h) {
      c.fillStyle = '#b98a57';
      c.fillRect(0, 0, w, h);
      for (var i = 0; i < 1800; i++) { c.fillStyle = Math.random() < .5 ? 'rgba(90,55,25,.35)' : 'rgba(235,200,150,.35)'; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      [['#ffe066', 20, 18, -.08], ['#ff9fb2', 92, 26, .06], ['#9be3a3', 170, 16, -.04], ['#8fd3ff', 36, 104, .07], ['#ffe066', 120, 110, -.05], [MARCA.naranja, 190, 100, .05]].forEach(function (n) {
        c.save();
        c.translate(n[1] + 28, n[2] + 28);
        c.rotate(n[3]);
        c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(-26, -24, 56, 56);
        c.fillStyle = n[0]; c.fillRect(-28, -28, 56, 56);
        c.fillStyle = 'rgba(30,40,60,.55)';
        for (var l = 0; l < 3; l++) c.fillRect(-20, -14 + l * 11, 26 + Math.random() * 12, 3);
        c.fillStyle = '#d63a2f'; c.beginPath(); c.arc(0, -22, 4, 0, Math.PI * 2); c.fill();
        c.restore();
      });
    }],
    // Esfera de reloj de pared
    reloj: [128, 128, function (c, w, h) {
      c.fillStyle = '#fbf8f2';
      c.beginPath(); c.arc(64, 64, 62, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#1f2a37';
      for (var i = 0; i < 12; i++) { var a = i * Math.PI / 6; c.fillRect(64 + Math.sin(a) * 50 - 2, 64 - Math.cos(a) * 50 - 2, 4, i % 3 ? 4 : 9); }
      c.strokeStyle = '#1f2a37'; c.lineCap = 'round';
      c.lineWidth = 5; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + 26, 64 - 14); c.stroke();
      c.lineWidth = 3; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 - 8, 64 - 42); c.stroke();
      c.fillStyle = MARCA.naranja; c.beginPath(); c.arc(64, 64, 5, 0, Math.PI * 2); c.fill();
    }],
    // Rayo de luz de ventana: cálido arriba, se desvanece hacia abajo y por los lados
    rayo: [64, 128, function (c, w, h) {
      var g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,226,170,1)'); g.addColorStop(1, 'rgba(255,226,170,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      var s = c.createLinearGradient(0, 0, w, 0);
      s.addColorStop(0, 'rgba(0,0,0,1)'); s.addColorStop(.2, 'rgba(0,0,0,0)'); s.addColorStop(.8, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,1)');
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = s;
      c.fillRect(0, 0, w, h);
    }],
    // Halo blanco del rótulo retroiluminado
    halo: [256, 128, function (c, w, h) {
      var g = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,250,235,1)'); g.addColorStop(.6, 'rgba(255,244,220,.75)'); g.addColorStop(1, 'rgba(255,240,210,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }],
    // Lomo de libro: casi blanco con bandas oscuras arriba y abajo (el color lo pone cada instancia)
    lomo: [64, 128, function (c, w, h) {
      c.fillStyle = '#f2f2f2';
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,.35)';
      c.fillRect(0, 14, w, 6); c.fillRect(0, h - 22, w, 6);
      c.fillStyle = 'rgba(255,255,255,.5)';
      c.fillRect(w * .25, 40, w * .5, 30);
      ruido(c, w, h, 215, 255);
    }],
    // Felpudo de fibra de coco
    felpudo: [256, 256, function (c, w, h) {
      c.fillStyle = '#5a4a3a';
      c.fillRect(0, 0, w, h);
      for (var i = 0; i < 5000; i++) { c.fillStyle = Math.random() < .5 ? 'rgba(30,22,15,.4)' : 'rgba(140,115,85,.4)'; c.fillRect(Math.random() * w, Math.random() * h, 1, 3); }
      c.strokeStyle = 'rgba(20,15,10,.6)'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8);
    }],
    // Césped: briznas de varios verdes y calvas suaves
    cesped: [512, 512, function (c, w, h) {
      c.fillStyle = '#6a9a46';
      c.fillRect(0, 0, w, h);
      manchas(c, w, h, 30, 'rgba(40,80,20,.10)', 30, 110);
      manchas(c, w, h, 24, 'rgba(175,205,95,.09)', 30, 90);
      c.lineWidth = 1;
      for (var i = 0; i < 9000; i++) {
        var x = Math.random() * w, y = Math.random() * h;
        c.strokeStyle = Math.random() < .5 ? 'rgba(45,95,30,.5)' : 'rgba(150,190,85,.45)';
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - .5) * 3, y - 3 - Math.random() * 4); c.stroke();
      }
      ruido(c, w, h, 215, 255);
    }],
    // Losas de hormigón de la acera (2×2 por dibujo)
    hormigon: [512, 512, function (c, w, h) {
      c.fillStyle = '#c9c6bf';
      c.fillRect(0, 0, w, h);
      manchas(c, w, h, 40, 'rgba(90,85,75,.05)', 10, 60);
      manchas(c, w, h, 20, 'rgba(255,255,255,.05)', 10, 50);
      for (var i = 0; i < 6000; i++) { c.fillStyle = Math.random() < .5 ? 'rgba(80,75,70,.18)' : 'rgba(255,255,255,.2)'; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
      c.fillStyle = 'rgba(70,65,60,.45)';
      [0, 256].forEach(function (g) { c.fillRect(g, 0, 2, h); c.fillRect(0, g, w, 2); });
      ruido(c, w, h, 222, 255);
    }],
    // Asfalto con árido claro y manchas
    asfalto: [512, 512, function (c, w, h) {
      c.fillStyle = '#4b4e53';
      c.fillRect(0, 0, w, h);
      for (var i = 0; i < 14000; i++) { c.fillStyle = Math.random() < .5 ? 'rgba(20,20,22,.35)' : 'rgba(170,170,170,.25)'; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
      manchas(c, w, h, 18, 'rgba(0,0,0,.06)', 20, 90);
      ruido(c, w, h, 225, 255);
    }],
    // Calzada: asfalto con línea discontinua central y líneas de borde (el dibujo son 6,5 × 6,5 m)
    carretera: [512, 512, function (c, w, h) {
      PINTA.asfalto[2](c, w, h);
      c.fillStyle = 'rgba(240,240,235,.85)';
      c.fillRect(0, 26, w, 8);
      c.fillRect(0, h - 34, w, 8);
      c.fillRect(0, h / 2 - 5, w * .5, 10);
    }],
    // Seto: hojas pequeñas de varios verdes
    seto: [256, 256, function (c, w, h) {
      c.fillStyle = '#3f6e30';
      c.fillRect(0, 0, w, h);
      for (var i = 0; i < 2500; i++) {
        c.fillStyle = azar(['rgba(30,70,25,.7)', 'rgba(95,145,62,.6)', 'rgba(60,110,45,.7)']);
        c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 3 + Math.random() * 3, 2 + Math.random() * 2, Math.random() * 3, 0, Math.PI * 2); c.fill();
      }
      ruido(c, w, h, 200, 255);
    }],
    // Chapa grecada de la nave (nervios verticales)
    chapa: [256, 256, function (c, w, h) {
      c.fillStyle = '#f2f3f5';
      c.fillRect(0, 0, w, h);
      for (var x = 0; x < w; x += 32) {
        var g = c.createLinearGradient(x, 0, x + 32, 0);
        g.addColorStop(0, 'rgba(0,0,0,.14)'); g.addColorStop(.3, 'rgba(255,255,255,.12)'); g.addColorStop(.6, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.08)');
        c.fillStyle = g;
        c.fillRect(x, 0, 32, h);
      }
      manchas(c, w, h, 10, 'rgba(90,90,90,.04)', 20, 80);
      ruido(c, w, h, 232, 255);
    }],
    // Oclusión junto a los muros: oscuro arriba (pegado al muro) y transparente abajo
    aoBorde: [16, 64, function (c, w, h) {
      var g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(.35, 'rgba(0,0,0,.33)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }],
    // Charco de luz cálida en el suelo (farolas y lámparas de noche)
    luzSuelo: [128, 128, function (c, w, h) {
      var g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,214,150,1)'); g.addColorStop(.45, 'rgba(255,200,130,.45)'); g.addColorStop(1, 'rgba(255,190,120,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }],
    // Vista por la ventana de noche: cielo oscuro, estrellas y ventanas encendidas
    cieloNoche: [256, 160, function (c, w, h) {
      var g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b1433'); g.addColorStop(.7, '#1d2c55'); g.addColorStop(1, '#3a3f66');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.8)';
      for (var i = 0; i < 40; i++) c.fillRect(Math.random() * w, Math.random() * h * .55, 1, 1);
      for (var x = 0; x < w; x += 18 + Math.random() * 14) {
        var alto = 25 + Math.random() * 55, ancho = 14 + Math.random() * 18;
        c.fillStyle = 'rgba(20,26,44,.95)';
        c.fillRect(x, h - alto, ancho, alto);
        c.fillStyle = 'rgba(255,214,140,.85)';
        for (var v = h - alto + 5; v < h - 4; v += 7) for (var u = x + 3; u < x + ancho - 3; u += 5) if (Math.random() < .35) c.fillRect(u, v, 2, 3);
      }
    }],
    // Frente de rack: servidores de 1U y 2U con bahías y luces
    rackFrente: [128, 256, function (c, w, h) {
      c.fillStyle = '#16191e';
      c.fillRect(0, 0, w, h);
      for (var y = 8; y < h - 8; y += 0) {
        var u = Math.random() < .3 ? 16 : 8;
        c.fillStyle = Math.random() < .5 ? '#2a2e36' : '#323742';
        c.fillRect(6, y, w - 12, u - 1);
        c.fillStyle = 'rgba(255,255,255,.08)';
        for (var b = 12; b < w - 30; b += 9) c.fillRect(b, y + 2, 6, u - 5);
        c.fillStyle = Math.random() < .7 ? '#3ddc84' : '#4cc9f0';
        c.fillRect(w - 20, y + 2, 3, 3);
        if (Math.random() < .5) { c.fillStyle = '#ffb703'; c.fillRect(w - 14, y + 2, 3, 3); }
        y += u;
      }
    }],
    // Caja de cartón con cinta, flechas de «este lado arriba» (el logo se imprime al cargar)
    carton: [256, 192, function (c, w, h) {
      c.fillStyle = '#c49a6c';
      c.fillRect(0, 0, w, h);
      for (var i = 0; i < 1600; i++) { c.fillStyle = Math.random() < .5 ? 'rgba(120,85,50,.25)' : 'rgba(230,200,160,.25)'; c.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
      c.fillStyle = 'rgba(205,170,120,.9)';
      c.fillRect(w / 2 - 14, 0, 28, h);
      c.strokeStyle = 'rgba(60,40,25,.7)';
      c.lineWidth = 3;
      [24, 44].forEach(function (x) { c.beginPath(); c.moveTo(x, 40); c.lineTo(x, 20); c.lineTo(x - 7, 28); c.moveTo(x, 20); c.lineTo(x + 7, 28); c.stroke(); });
      ruido(c, w, h, 215, 255);
    }],
    // Sombra de contacto (oclusión falsa): mancha radial
    sombra: [128, 128, function (c, w, h) {
      var g = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(.55, 'rgba(0,0,0,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }]
  };

  var DEGRADADOS = { aoBorde: 1, luzSuelo: 1, sombra: 1, rayo: 1, halo: 1 };
  Oficina.prototype.texAmb = function (nombre) {
    var T = this.T, clave = 'amb:' + nombre;
    if (this.texs[clave]) return this.texs[clave];
    var d = PINTA[nombre], t = textura(T, d[0], d[1], d[2]);
    t.wrapS = t.wrapT = nombre === 'aoBorde' || nombre === 'luzSuelo' ? T.ClampToEdgeWrapping : T.RepeatWrapping;
    // Filtro anisótropo para lo que se ve en ángulo (suelos, paredes); los degradados suaves (sombras, charcos…) no lo necesitan
    t.anisotropy = DEGRADADOS[nombre] ? 1 : Math.min(8, this.r.capabilities.getMaxAnisotropy ? this.r.capabilities.getMaxAnisotropy() : 4);
    return (this.texs[clave] = t);
  };

  /** Material sin luz con una textura del entorno (ventanas, pizarras, sombras). */
  Oficina.prototype.matPlano = function (nombre, extra) {
    var clave = 'plano:' + nombre;
    if (this.mats[clave]) return this.mats[clave];
    var p = { map: this.texAmb(nombre) };
    for (var k in extra || {}) p[k] = extra[k];
    return (this.mats[clave] = new this.T.MeshBasicMaterial(p));
  };

  /** Escala las UV de una geometría para que la textura se repita (tamaño de la pieza / tamaño del dibujo). */
  function repetir(geo, su, sv) {
    var uv = geo.attributes.uv;
    for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    return geo;
  }

  /** Suelo plano con textura repetida cada «paso» metros. */
  Oficina.prototype.pavimento = function (w, d, mat, paso) {
    var m = new this.T.Mesh(repetir(new this.T.PlaneGeometry(w, d), w / paso, d / paso), mat);
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    return m;
  };

  /** Plano vertical (ventana, pizarra, cuadro) con la geometría compartida. */
  Oficina.prototype.lamina = function (padre, nombre, w, h, x, y, z, rotY) {
    var T = this.T, m = new T.Mesh(this.geos.plano || (this.geos.plano = new T.PlaneGeometry(1, 1)), this.matPlano(nombre));
    m.scale.set(w, h, 1);
    m.position.set(x, y, z);
    m.rotation.y = rotY || 0;
    padre.add(m);
    return m;
  };

  /** Sombra de contacto bajo un mueble (mancha oscura difusa en el suelo). Las calcomanías del suelo se pintan antes que cualquier
     otra transparencia (todo lo demás transparente está por encima del suelo) y en un orden fijo: primero las que oscurecen
     (sombras y oclusión, renderOrder -2) y después los charcos de luz (-1), vea desde donde vea la cámara. */
  Oficina.prototype.sombra = function (padre, w, d, x, z) {
    var T = this.T, m = new T.Mesh(this.geos.plano || (this.geos.plano = new T.PlaneGeometry(1, 1)),
      this.matPlano('sombra', { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.scale.set(w, d, 1);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x || 0, .016, z || 0);
    m.renderOrder = -2;
    padre.add(m);
    return m;
  };

  /** Ventana con marco de madera, travesaños y vierteaguas; mira hacia rotY (0 = +z). */
  Oficina.prototype.ventana = function (x, y, z, w, h, rotY) {
    var T = this.T, g = new T.Group(), marco = this.mat('#7a5232', { tex: 'madera', roughness: .6 });
    g.position.set(x, y, z);
    g.rotation.y = rotY || 0;
    this.escena.add(g);
    this.caja(g, w + .12, h + .12, .05, marco, 0, 0, 0);
    this.lamina(g, 'cielo', w, h, 0, 0, .03);
    this.caja(g, .04, h, .03, marco, 0, 0, .045);
    this.caja(g, w, .04, .03, marco, 0, h * .15, .045);
    this.caja(g, w + .24, .05, .14, marco, 0, -h / 2 - .08, .06);
    // Cortinas recogidas a los lados y barra
    var tela = this.mat('#efe2c8', { tex: 'tela', roughness: .95 });
    [-1, 1].forEach(function (l) { this.caja(g, .26, h + .45, .04, tela, l * (w / 2 + .2), -.1, .09); }, this);
    this.cilindro(g, .015, .015, w + .8, '#3a2a1e', 0, h / 2 + .16, .1, 8).rotation.z = Math.PI / 2;
    return g;
  };

  /** Cuadro o pizarra colgado: marco y lámina. */
  Oficina.prototype.colgar = function (nombre, color, x, y, z, w, h, rotY) {
    var g = new this.T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY || 0;
    this.escena.add(g);
    this.caja(g, w + .08, h + .08, .04, color, 0, 0, 0);
    this.lamina(g, nombre, w, h, 0, 0, .025);
    return g;
  };

  /** Lámpara de pie con pantalla cálida y una luz puntual suave. */
  Oficina.prototype.lampara = function (x, z) {
    var T = this.T;
    this.cilindro(this.escena, .16, .18, .04, '#2b303b', x, .02, z, 16);
    this.cilindro(this.escena, .018, .018, 1.5, '#3a3f47', x, .78, z, 8);
    var pantalla = new T.Mesh(this.geos.pantalla || (this.geos.pantalla = new T.CylinderGeometry(.17, .25, .3, 20, 1, true)),
      this.mat('#fff1d6', { emissive: '#ffcf8a', emissiveIntensity: .55, side: T.DoubleSide }));
    pantalla.position.set(x, 1.6, z);
    this.escena.add(pantalla);
    this.nocturno(pantalla.material, .55);
    var luz = new T.PointLight('#ffc98a', LUZ.lampara, 5, 2);
    luz.position.set(x, 1.55, z);
    luz.userData.base = LUZ.lampara;
    this.luces.push(luz);
    this.escena.add(luz);
    this.charco(x, z, 2.6);
    this.sombra(this.escena, .6, .6, x, z);
  };

  /** Material que brilla más de noche (luzDelDia ajusta su emissiveIntensity a partir de la base). */
  Oficina.prototype.nocturno = function (mat, base) {
    if (this.nocturnos.some(function (n) { return n.mat === mat; })) return;
    this.nocturnos.push({ mat: mat, base: base });
  };

  /** Charco de luz cálida en el suelo bajo una lámpara o farola: solo se ve de noche. */
  Oficina.prototype.charco = function (x, z, d, y) {
    var T = this.T;
    var mat = this.mats.charco || (this.mats.charco = new T.MeshBasicMaterial({ map: this.texAmb('luzSuelo'), transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    var m = new T.Mesh(this.geos.plano || (this.geos.plano = new T.PlaneGeometry(1, 1)), mat);
    m.scale.set(d, d, 1);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y || .02, z);
    m.renderOrder = -1;   // encima de las sombras de contacto (ver sombra)
    this.escena.add(m);
  };

  Oficina.prototype.papelera = function (padre, x, z) {
    this.cilindro(padre, .1, .08, .28, this.mat('#5b636d', { roughness: .4 }), x, .14, z, 14);
    this.cilindro(padre, .085, .085, .005, '#2b303b', x, .275, z, 14);
  };

  /* ---------- Marca: logo cargado una vez (PNG transparente) ---------- */
  /** Material del logo; empieza invisible y aparece al cargar. brillo: rótulo retroiluminado; si no, vinilo. */
  Oficina.prototype.matLogo = function (brillo) {
    var T = this.T, self = this, clave = 'logo' + (brillo ? 'luz' : '');
    if (this.mats[clave] !== undefined) return this.mats[clave];
    if (!this.logo) {
      this.logo = { tex: null, img: null, cola: [] };
      try {
        this.logo.tex = new T.TextureLoader().load(RUTA_LOGO, function (t) {
          self.logo.img = t.image;
          self.logo.cola.forEach(function (f) { f(t.image); });
          self.logo.cola = [];
        });
        this.logo.tex.anisotropy = 8;
        if (T.sRGBEncoding) this.logo.tex.encoding = T.sRGBEncoding;
      } catch (e) { this.logo.tex = null; }
    }
    if (!this.logo.tex) return (this.mats[clave] = null);
    // Plano: una sola pasada (r149 pinta dos veces cada transparencia de doble cara, primero la de atrás y luego la de delante)
    var m = new T.MeshBasicMaterial({ map: this.logo.tex, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    if (!brillo) m.color.setScalar(.9);   // el vinilo, algo menos luminoso que el rótulo
    this.conLogo(function () { m.opacity = 1; });
    return (this.mats[clave] = m);
  };
  /** Ejecuta f(imagen) cuando el logo esté cargado (o ya, si lo está). */
  Oficina.prototype.conLogo = function (f) {
    if (!this.logo) this.matLogo();
    if (this.logo.img) f(this.logo.img);
    else if (this.logo.tex) this.logo.cola.push(f);
  };
  /** Plano con el logo (proporción 575×181). */
  Oficina.prototype.ponerLogo = function (padre, ancho, x, y, z, rotY, rotX, brillo) {
    var mat = this.matLogo(brillo);
    if (!mat) return null;
    var T = this.T, m = new T.Mesh(this.geos.plano || (this.geos.plano = new T.PlaneGeometry(1, 1)), mat);
    m.scale.set(ancho, ancho * 181 / 575, 1);
    m.position.set(x, y, z);
    m.rotation.set(rotX || 0, rotY || 0, 0);
    m.renderOrder = 2;
    padre.add(m);
    return m;
  };
  /** Taza blanca con el logo delante (textura compartida; el logo se pinta al cargar). */
  Oficina.prototype.matTaza = function () {
    if (this.mats.tazaLogo) return this.mats.tazaLogo;
    var T = this.T, tex = textura(T, 256, 96, function (c, w, h) { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); });
    this.conLogo(function (img) {
      var c = tex.image.getContext('2d'), lw = 74, lh = lw * 181 / 575;
      // u=0 es la cara +z del cilindro: se pinta partido en los dos bordes para que quede centrado
      [0, 256].forEach(function (x) { c.drawImage(img, x - lw / 2, 48 - lh / 2, lw, lh); });
      tex.needsUpdate = true;
    });
    return (this.mats.tazaLogo = new T.MeshStandardMaterial({ color: '#ffffff', map: tex, roughness: .3 }));
  };

  /* ---------- Lotes: piezas pequeñas repetidas (libros, papeles, enchufes…) en InstancedMesh ---------- */
  var LOTES = {
    blanco: function (s) { return s.mat('#f4f1ea', { roughness: .5 }); },
    oscuro: function (s) { return s.mat('#2b303b', { roughness: .5 }); },
    papel: function (s) { return s.mat('#fbfaf6', { roughness: .9 }); },
    libro: function (s) { return s.mat('#ffffff', { tex: 'lomo', roughness: .7 }); },     // color por instancia
    lapiz: function (s) { return s.mat('#ffffff', { roughness: .5 }); }                   // color por instancia
  };
  /** Apunta una caja unidad escalada (sx, sy, sz) en (x, y, z) del padre, girada ry; color solo en lotes con color. */
  Oficina.prototype.lote = function (nombre, padre, x, y, z, sx, sy, sz, ry, color) {
    var T = this.T, l = this.lotes[nombre] || (this.lotes[nombre] = { mats: [], colores: [] });
    var t = this.tmp || (this.tmp = { q: new T.Quaternion(), e: new T.Euler(), p: new T.Vector3(), s: new T.Vector3() });
    var m = new T.Matrix4().compose(t.p.set(x, y, z), t.q.setFromEuler(t.e.set(0, ry || 0, 0)), t.s.set(sx, sy, sz));
    if (padre && padre !== this.escena) { padre.updateMatrixWorld(true); m.premultiply(padre.matrixWorld); }
    l.mats.push(m);
    l.colores.push(color || null);
  };
  /** Crea un InstancedMesh por lote (una llamada de dibujo para cada tipo). */
  Oficina.prototype.cerrarLotes = function () {
    var T = this.T, geo = this.geos.cubo || (this.geos.cubo = new T.BoxGeometry(1, 1, 1));
    for (var n in this.lotes) {
      var l = this.lotes[n];
      if (!l.mats.length) continue;
      var im = new T.InstancedMesh(geo, LOTES[n](this), l.mats.length);
      l.mats.forEach(function (m, i) { im.setMatrixAt(i, m); if (l.colores[i]) im.setColorAt(i, new T.Color(l.colores[i]).convertSRGBToLinear()); });
      im.userData.lin = 1;   // colores por instancia ya en lineal
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.frustumCulled = false;   // las instancias están repartidas por toda la planta
      im.castShadow = n === 'libro';
      im.receiveShadow = true;
      this.escena.add(im);
    }
    this.lotes = {};
  };

  /* ---------- Muebles y detalles ---------- */
  /** Estantería de madera con libros de colores (los libros van al lote instanciado). Abre hacia +z local. */
  Oficina.prototype.estanteria = function (x, z, ancho, alto, rotY, baldas) {
    var T = this.T, g = new T.Group(), madera = this.mat('#8a5a3c', { tex: 'madera', roughness: .55 }), fondo = .32;
    var colores = ['#c0392b', '#2E86DE', '#27AE60', MARCA.naranja, '#8E44AD', MARCA.azul, '#d9a400', '#5B687D', '#e8e2d4', '#16a085', '#7a2e2e'];
    g.position.set(x, 0, z);
    g.rotation.y = rotY || 0;
    this.escena.add(g);
    this.caja(g, ancho, alto, .02, madera, 0, alto / 2, -fondo / 2 + .01);
    [-1, 1].forEach(function (l) { this.caja(g, .03, alto, fondo, madera, l * (ancho / 2 - .015), alto / 2, 0); }, this);
    for (var b = 0; b <= baldas; b++) {
      var y = .03 + b * (alto - .05) / baldas;
      this.caja(g, ancho - .06, .025, fondo, madera, 0, y, 0);
      if (b === baldas) break;
      var xl = -ancho / 2 + .05, tope = ancho / 2 - .05;
      while (xl < tope - .03) {
        var gw = .025 + Math.random() * .03, gh = .15 + Math.random() * .1;
        if (Math.random() < .1) { xl += .06; continue; }   // hueco en la balda
        if (xl + gw > tope) break;
        this.lote('libro', g, xl + gw / 2, y + .0125 + gh / 2, .02, gw, gh, fondo * .75, 0, azar(colores));
        xl += gw + .004;
      }
    }
    this.sombra(g, ancho + .3, fondo + .4, 0, 0);
    return g;
  };

  /** Reloj de pared (aro y esfera). */
  Oficina.prototype.relojPared = function (x, y, z, rotY) {
    var g = new this.T.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY || 0;
    this.escena.add(g);
    var aro = this.cilindro(g, .19, .19, .04, '#2b303b', 0, 0, 0, 24);
    aro.rotation.x = Math.PI / 2;
    this.matPlano('reloj', { transparent: true });
    this.lamina(g, 'reloj', .34, .34, 0, 0, .022);
  };

  /** Hoja de puerta de madera abierta hacia dentro (perpendicular a la fachada), con manilla. */
  Oficina.prototype.puerta = function (xBisagra, zPuerta, lado, f) {
    var madera = this.mat('#9c6b43', { tex: 'madera', roughness: .5 }), metal = this.mat('#d9dde3', { roughness: .25 });
    var x = xBisagra - lado * .03;
    this.caja(this.escena, .04, 1.45, .76, madera, x, .73, zPuerta + f * .43);
    [-1, 1].forEach(function (s) {
      this.caja(this.escena, .07, .02, .02, metal, x + s * .045, .95, zPuerta + f * .72);
      this.caja(this.escena, .012, .1, .03, metal, x + s * .027, .95, zPuerta + f * .74);
    }, this);
  };

  /** Haz de luz que entra por una ventana: plano aditivo inclinado de la ventana (y) al suelo, avanzando «largo» hacia dir. */
  Oficina.prototype.rayo = function (x, y, z, w, largo, dir) {
    var T = this.T;
    var mat = this.mats.rayo || (this.mats.rayo = new T.MeshBasicMaterial({ map: this.texAmb('rayo'), transparent: true, opacity: LUZ.rayo,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, forceSinglePass: true }));   // plano: una sola pasada (ver matLogo)
    var m = new T.Mesh(this.geos.plano || (this.geos.plano = new T.PlaneGeometry(1, 1)), mat);
    m.scale.set(w, Math.sqrt(y * y + largo * largo), 1);
    m.rotation.x = Math.atan2(-dir * largo, y);
    m.position.set(x, y / 2, z + dir * largo / 2);
    this.escena.add(m);
  };

  /** Planta colgante sobre un mueble: maceta y hojas que caen por delante (dir = hacia dónde cae). */
  Oficina.prototype.plantaColgante = function (x, y, z, dir) {
    var T = this.T, geo = this.geos.hoja || (this.geos.hoja = new T.IcosahedronGeometry(1, 1));
    var verdes = [this.mat('#4c9a5b', { flatShading: true, roughness: .7 }), this.mat('#5fae68', { flatShading: true, roughness: .7 })];
    this.cilindro(this.escena, .1, .08, .14, this.mat('#efe6d6', { roughness: .6 }), x, y + .07, z, 12);
    for (var i = 0; i < 10; i++) {
      var k = i / 9, b = new T.Mesh(geo, verdes[i % 2]);
      b.position.set(x + Math.sin(i * 2.1) * .09, y + .17 - k * .6, z + dir * (k < .2 ? .05 : .31));
      b.scale.setScalar(.075 - k * .03);
      b.castShadow = true;
      this.escena.add(b);
    }
  };

  /** Lámpara colgante (cable hasta el «techo», campana de la marca, bombilla y luz cálida). */
  Oficina.prototype.colgante = function (x, z, alto) {
    var T = this.T;
    this.cilindro(this.escena, .006, .006, 3.4 - alto, '#2b303b', x, (3.4 + alto) / 2, z, 4);
    var campana = new T.Mesh(this.geos.campana || (this.geos.campana = new T.CylinderGeometry(.06, .24, .2, 20, 1, true)), this.mat(MARCA.naranja, { roughness: .4, side: T.DoubleSide }));
    campana.position.set(x, alto, z);
    this.escena.add(campana);
    var bombilla = new T.Mesh(this.geos.bombilla || (this.geos.bombilla = new T.SphereGeometry(.06, 12, 8)), this.mat('#fff4d6', { emissive: '#ffd89a', emissiveIntensity: 1 }));
    bombilla.position.set(x, alto - .08, z);
    this.escena.add(bombilla);
    this.nocturno(bombilla.material, 1);
    var luz = new T.PointLight('#ffd29a', LUZ.techo, 4.5, 2);
    luz.position.set(x, alto - .15, z);
    luz.userData.base = LUZ.techo;
    this.luces.push(luz);
    this.escena.add(luz);
    this.charco(x, z, 3.4);
  };

  /** Tótem enrollable con la marca (lona con franjas y el logo arriba). Mira a +z. */
  Oficina.prototype.totem = function (x, z) {
    var T = this.T;
    var tex = textura(T, 256, 640, function (c, w, h) {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, w, h);
      c.fillStyle = MARCA.azul;
      c.beginPath(); c.moveTo(0, h * .62); c.quadraticCurveTo(w * .5, h * .55, w, h * .66); c.lineTo(w, h); c.lineTo(0, h); c.fill();
      c.fillStyle = MARCA.naranja;
      c.beginPath(); c.moveTo(0, h * .7); c.quadraticCurveTo(w * .6, h * .62, w, h * .74); c.lineTo(w, h * .8); c.quadraticCurveTo(w * .5, h * .7, 0, h * .78); c.fill();
      c.fillStyle = '#1f2a37';
      c.font = '700 26px Verdana, sans-serif';
      c.textAlign = 'center';
      c.fillText('Welcome', w / 2, h * .42);
      c.font = '16px Verdana, sans-serif';
      c.fillText('IBIA office', w / 2, h * .42 + 26);
    });
    this.conLogo(function (img) { tex.image.getContext('2d').drawImage(img, 18, 90, 220, 220 * 181 / 575); tex.needsUpdate = true; });
    this.cilindro(this.escena, .05, .05, .9, '#c9ced6', x, .03, z, 8).rotation.z = Math.PI / 2;
    this.caja(this.escena, .7, .02, .02, '#9aa1ad', x, 1.95, z);
    var lona = new T.Mesh(this.geos.plano || (this.geos.plano = new T.PlaneGeometry(1, 1)), new T.MeshStandardMaterial({ map: tex, roughness: .7, side: T.DoubleSide }));
    lona.scale.set(.66, 1.65, 1);
    lona.position.set(x, 1.12, z);
    lona.castShadow = true;
    this.escena.add(lona);
    this.sombra(this.escena, 1.1, .5, x, z);
  };

  /* ---------- Planta: oficinas arriba y abajo de la zona común ---------- */
  Oficina.prototype.plano = function () {
    var orden = (this.op.areas || []).slice();
    this.lista.forEach(function (a) { if (orden.indexOf(a.Area || 'Other') < 0) orden.push(a.Area || 'Other'); });
    var filas = { '-1': [], '1': [] }, anchoFila = { '-1': 0, '1': 0 };
    var oficinas = [];
    orden.forEach(function (area) {
      var n = this.lista.filter(function (a) { return (a.Area || 'Other') === area; }).length;
      if (!n) return;
      var w = Math.max(7, n * 2.3 + 1.6);
      var f = anchoFila['-1'] <= anchoFila['1'] ? -1 : 1;
      var o = { area: area, n: n, ancho: w, fila: f, tinte: TINTES[oficinas.length % TINTES.length], mesas: [] };
      filas[f].push(o);
      anchoFila[f] += w + .6;
      oficinas.push(o);
    }, this);
    this.anchoTotal = Math.max(22, anchoFila['-1'], anchoFila['1']);
    // Extensión de cada franja de oficinas (con .3 de margen a los lados); null si la fila está vacía
    this.filaX = {};
    [-1, 1].forEach(function (f) { this.filaX[f] = filas[f].length ? [-anchoFila[f] / 2, anchoFila[f] / 2] : null; }, this);
    [-1, 1].forEach(function (f) {
      var x = -anchoFila[f] / 2 + .3;
      filas[f].forEach(function (o) {
        o.x0 = x; o.x1 = x + o.ancho; o.cx = x + o.ancho / 2;
        o.zPuerta = f * PASILLO;
        o.zFondo = f * (PASILLO + FONDO);
        o.cz = f * (PASILLO + FONDO / 2);
        o.dentro = [o.cx, f * (PASILLO + .9)];
        o.fuera = [o.cx, f * CARRIL];
        x += o.ancho + .6;
      });
    });
    this.oficinas = oficinas;
    this.xRecepcion = -this.anchoTotal / 2 - 5;
    this.xServidores = this.anchoTotal / 2 + 4.5;
  };

  Oficina.prototype.construir = function () {
    var self = this;
    // Límites del edificio: fachada de recepción (izquierda) y muro de la sala de servidores (derecha)
    var xIzq = this.xRecepcion - 4.37, xDer = this.xServidores + 4.62;
    this.exterior(xIzq, xDer);
    // Zona común (parquet) de fachada a fachada
    var comun = this.pavimento(xDer - xIzq, 2 * PASILLO, this.mat('#ffffff', { tex: 'parquet', roughness: .42 }), 4.8);
    comun.position.set((xIzq + xDer) / 2, .004, 0);
    comun.userData.suelo = true;
    this.escena.add(comun);
    this.pulsables.push(comun);
    // Franjas de oficinas: baldosa de piedra entre una oficina y otra
    [-1, 1].forEach(function (f) {
      var fx = self.filaX[f];
      if (!fx) return;
      var s = self.pavimento(fx[1] - fx[0], FONDO + .14, self.mat('#ffffff', { tex: 'baldosa', roughness: .5 }), 2.4);
      s.position.set((fx[0] + fx[1]) / 2, .002, f * (PASILLO + FONDO / 2 + .07));
      s.userData.suelo = true;
      self.escena.add(s);
      self.pulsables.push(s);
    });

    this.oficinas.forEach(function (o) { self.oficina(o); });
    this.cafeteria();
    this.recepcion();
    this.servidores();
    this.cerramiento(xIzq, xDer);
  };

  /* ---------- Edificio y exterior ---------- */
  /** Oclusión ambiental falsa: franja oscura en el suelo pegada a un muro (segmento a→b) que se desvanece hacia «lado»
     (+1: a la izquierda del sentido a→b; -1: a la derecha). */
  Oficina.prototype.ao = function (xa, za, xb, zb, ancho, lado, opacidad) {
    var T = this.T, dx = xb - xa, dz = zb - za, L = Math.sqrt(dx * dx + dz * dz);
    if (L < .05) return;
    var clave = 'ao' + opacidad;
    var mat = this.mats[clave] || (this.mats[clave] = new T.MeshBasicMaterial({ map: this.texAmb('aoBorde'), transparent: true, opacity: opacidad,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    var g = new T.Group();
    g.position.set((xa + xb) / 2, .015, (za + zb) / 2);
    g.rotation.y = Math.atan2(-dz, dx);
    var m = new T.Mesh(this.geos.plano || (this.geos.plano = new T.PlaneGeometry(1, 1)), mat);
    m.scale.set(L, ancho, 1);
    m.rotation.x = -Math.PI / 2;
    if (lado < 0) m.rotation.z = Math.PI;   // el borde oscuro siempre contra el muro
    m.position.z = lado * ancho / 2;
    m.renderOrder = -2;   // como las sombras de contacto (ver sombra)
    g.add(m);
    this.escena.add(g);
  };

  /** Cerramiento: los muros que faltan entre oficinas, en los extremos de cada franja y a los lados de recepción y servidores.
     Altos al fondo y bajos del lado de la cámara (muros recortados, como en una maqueta), con zócalo de piedra y canto oscuro. */
  Oficina.prototype.cerramiento = function (xIzq, xDer) {
    var self = this;
    var pintura = this.mat('#ece5d8', { tex: 'pared', roughness: .9 }), tapa = this.mat('#3b4048', { roughness: .7 });
    var piedra = this.mat('#8d877d', { tex: 'hormigon', roughness: .95 });
    var muro = function (xa, za, xb, zb, alto) {
      var enX = Math.abs(zb - za) < 1e-6;
      if (enX && xa > xb) { var t = xa; xa = xb; xb = t; }
      if (!enX && za > zb) { var u = za; za = zb; zb = u; }
      var L = enX ? xb - xa : zb - za, cx = (xa + xb) / 2, cz = (za + zb) / 2, g = .14;
      if (L < .05) return;
      self.caja(self.escena, enX ? L : g, alto, enX ? g : L, pintura, cx, alto / 2, cz);
      self.caja(self.escena, enX ? L + .02 : g + .04, .16, enX ? g + .04 : L + .02, piedra, cx, .08, cz);
      if (alto > 1) self.caja(self.escena, enX ? L + .02 : g + .02, .03, enX ? g + .02 : L + .02, tapa, cx, alto + .015, cz);
      [-1, 1].forEach(function (l) { self.ao(xa, za, xb, zb, .55, l, alto > 1 ? .55 : .35); });
    };
    [-1, 1].forEach(function (f) {
      var fx = self.filaX[f], alto = f < 0 ? 2.2 : .5, zF = f * (PASILLO + FONDO), zc = f * PASILLO;
      if (fx) {
        // Fachada del fondo entre oficinas y en los extremos de la fila
        var x = fx[0];
        self.oficinas.filter(function (o) { return o.fila === f; }).sort(function (a, b) { return a.x0 - b.x0; })
          .forEach(function (o) { muro(x, zF, o.x0, zF, alto); x = o.x1; });
        muro(x, zF, fx[1], zF, alto);
        // Laterales de la franja
        muro(fx[0], zc, fx[0], zF, alto);
        muro(fx[1], zc, fx[1], zF, alto);
      }
      // Zona común: muro a cada lado de la franja (recepción y servidores)
      muro(xIzq, zc, fx ? fx[0] : xDer, zc, f < 0 ? 2.4 : .5);
      if (fx) muro(fx[1], zc, xDer, zc, f < 0 ? 2.4 : .5);
    });
  };

  /** Exterior: césped, acera, calle con seto, aparcamiento con coches, banderas en la entrada, árboles y la nave de la fábrica. */
  Oficina.prototype.exterior = function (xIzq, xDer) {
    var self = this, zF = PASILLO + FONDO + .07, cx = (xIzq + xDer) / 2, ancho = xDer - xIzq;
    // Césped hasta el horizonte (la niebla lo funde con el cielo) y acera de hormigón alrededor del edificio
    var cesped = this.pavimento(ancho + 220, 240, this.mat('#ffffff', { tex: 'cesped', roughness: .95 }), 3.2);
    cesped.position.set(cx, -.03, -30);
    this.escena.add(cesped);
    var acera = this.pavimento(ancho + 5, 2 * zF + 5, this.mat('#cfc8bc', { tex: 'hormigon', roughness: .9 }), 2);
    acera.position.set(cx, -.015, 0);
    this.escena.add(acera);
    // Calle por delante, con bordillos, y seto bajo entre la acera y la calle
    var zC = zF + 7;
    var calle = this.pavimento(ancho + 220, 6.5, this.mat('#ffffff', { tex: 'carretera', roughness: .85 }), 6.5);
    calle.position.set(cx, -.02, zC);
    this.escena.add(calle);
    [-1, 1].forEach(function (l) { self.caja(self.escena, ancho + 220, .14, .22, '#c9c4ba', cx, 0, zC + l * 3.36).castShadow = false; });
    var seto = this.mat('#ffffff', { tex: 'seto', roughness: 1 });
    for (var xs = xIzq - 1; xs < xDer; xs += 4.2) {
      if (Math.abs(xs - this.xRecepcion) < 3) continue;
      this.caja(this.escena, 3.4, .7, .7, seto, xs + 1.7, .35, zF + 3.3);
    }
    // Farolas en el bordillo, con la luminaria sobre la calzada
    for (var xf = xIzq - 12; xf < xDer + 14; xf += 10) this.farola(xf, zC - 3.15);
    // Aparcamiento junto a la entrada, con plazas pintadas y unos coches de la marca
    var xa1 = xIzq - 3.2, xa0 = xIzq - 17;
    var parking = this.pavimento(xa1 - xa0, 19, this.mat('#ffffff', { tex: 'asfalto', roughness: .85 }), 4);
    parking.position.set((xa0 + xa1) / 2, -.018, 0);
    this.escena.add(parking);
    for (var z = -8.1; z <= 8.2; z += 2.7) {
      this.lote('blanco', null, xa0 + 3, -.008, z, 5, .01, .1);
      this.lote('blanco', null, xa1 - 3, -.008, z, 5, .01, .1);
    }
    [[xa0 + 2.9, -6.75, 0, MARCA.azul], [xa0 + 2.9, -1.35, 0, '#e9ebee'], [xa0 + 2.9, 4.05, 0, '#c0392b'],
      [xa1 - 2.9, -4.05, Math.PI, '#2b303b'], [xa1 - 2.9, 1.35, Math.PI, MARCA.naranja], [xa1 - 2.9, 6.75, Math.PI, '#9aa1ad']].forEach(function (c) {
      self.coche(c[0], c[1], c[2], c[3]);
    });
    // Banderas con la marca junto a la entrada
    this.banderas(this.xRecepcion - 4.3 - 2.4, -3.4);
    // Nave de la fábrica al fondo
    this.nave(xIzq - 8, xDer + 18, -zF - 15);
    // Árboles detrás del edificio y a los lados (nunca entre la cámara y las oficinas)
    var pts = [], x, zz;
    for (x = xIzq - 3; x < xDer + 10; x += 3.6 + Math.random() * 2.4) pts.push([x, -zF - 3.5 - Math.random() * 4, .85 + Math.random() * .55]);
    for (zz = -zF - 1; zz < zF + 2; zz += 3.6 + Math.random() * 2) pts.push([xDer + 4 + Math.random() * 4, zz, .85 + Math.random() * .5]);
    for (zz = -zF - 1; zz < -10.5; zz += 3.4) pts.push([xa0 + Math.random() * 12, zz, .8 + Math.random() * .5]);
    for (x = xa0 - 6; x < xa0; x += 3) pts.push([x, -10 + Math.random() * 20, .9 + Math.random() * .5]);
    this.arboles(pts);
  };

  /** Árboles instanciados (tronco y dos copas facetadas) en los puntos [x, z, escala]. */
  Oficina.prototype.arboles = function (puntos) {
    var T = this.T, n = puntos.length;
    if (!n) return;
    var tronco = new T.InstancedMesh(new T.CylinderGeometry(.09, .14, 1, 7), this.mat('#6b4a2b', { roughness: .9 }), n);
    var copa = new T.InstancedMesh(this.geos.hoja || (this.geos.hoja = new T.IcosahedronGeometry(1, 1)), this.mat('#ffffff', { flatShading: true, roughness: .85 }), n * 2);
    var verdes = ['#4f8a3c', '#3f7a35', '#5f9a45', '#6a8f3a', '#477f45'];
    var m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), s = new T.Vector3(), c = new T.Color();
    puntos.forEach(function (pt, i) {
      var k = pt[2] || 1, alto = 1.7 * k;
      tronco.setMatrixAt(i, m.compose(p.set(pt[0], alto / 2, pt[1]), q.identity(), s.set(k, alto, k)));
      [[0, alto + .6 * k, 0, 1], [.28, alto + 1.25 * k, -.12, .72]].forEach(function (b, j) {
        q.setFromEuler(e.set(Math.random(), Math.random() * 6, 0));
        copa.setMatrixAt(i * 2 + j, m.compose(p.set(pt[0] + b[0] * k, b[1], pt[1] + b[2] * k), q, s.set(b[3] * k * 1.15, b[3] * k, b[3] * k * 1.15)));
        copa.setColorAt(i * 2 + j, c.set(verdes[(i + j) % verdes.length]).convertSRGBToLinear());
      });
    });
    copa.instanceColor.needsUpdate = true;
    [tronco, copa].forEach(function (im) { im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.userData.lin = 1; this.escena.add(im); }, this);
    puntos.forEach(function (pt) { this.sombra(this.escena, 2.6 * (pt[2] || 1), 2.6 * (pt[2] || 1), pt[0], pt[1]); }, this);
  };

  /** Coche de juguete (carrocería redondeada, cabina acristalada, ruedas y faros). Mira a +x local. */
  Oficina.prototype.coche = function (x, z, rotY, color) {
    var T = this.T, g = new T.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY || 0;
    this.escena.add(g);
    var pintura = this.mat(color, { roughness: .22, metalness: .3 });
    var cristal = this.mat('#1e2a38', { roughness: .06, metalness: .4 });
    this.cajaLego(g, 2.1, .5, 1, pintura, 0, .5, 0);
    this.cajaLego(g, 1.15, .42, .9, cristal, -.1, .93, 0);
    this.cajaLego(g, 1, .06, .86, pintura, -.1, 1.16, 0);
    var rueda = this.geos.rueda || (this.geos.rueda = new T.CylinderGeometry(.24, .24, .2, 16)), goma = this.mat('#1b1d21', { roughness: .8 });
    [[-.68, -.48], [.68, -.48], [-.68, .48], [.68, .48]].forEach(function (p) {
      var r = new T.Mesh(rueda, goma);
      r.rotation.x = Math.PI / 2;
      r.position.set(p[0], .24, p[1]);
      r.castShadow = true;
      g.add(r);
    });
    var faro = this.mat('#fff6d8', { emissive: '#fff1c4', emissiveIntensity: .3 }), piloto = this.mat('#c0392b', { emissive: '#c0392b', emissiveIntensity: .2 });
    [-.32, .32].forEach(function (zz) { this.caja(g, .03, .1, .2, faro, 1.06, .58, zz); this.caja(g, .03, .1, .2, piloto, -1.06, .58, zz); }, this);
    this.sombra(g, 2.7, 1.6, 0, 0);
  };

  /** Tres mástiles con banderas de la marca que ondean (ver cuadro). */
  Oficina.prototype.banderas = function (x, z) {
    var T = this.T, self = this;
    var tex = textura(T, 256, 160, function (c, w, h) {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
      c.fillStyle = MARCA.naranja; c.fillRect(0, h - 20, w, 20);
    });
    this.conLogo(function (img) { var lw = 210, lh = lw * 181 / 575; tex.image.getContext('2d').drawImage(img, (256 - lw) / 2, 48, lw, lh); tex.needsUpdate = true; });
    var conLogo = new T.MeshStandardMaterial({ map: tex, side: T.DoubleSide, roughness: .85 });
    this.banderasMov = [];
    [-1.2, 0, 1.2].forEach(function (dz, i) {
      self.cilindro(self.escena, .035, .05, 5.6, '#d9dde3', x, 2.8, z + dz, 8);
      var geo = new T.PlaneGeometry(1.6, 1, 12, 2);
      geo.translate(.8, 0, 0);
      var b = vivo(new T.Mesh(geo, i === 1 ? conLogo : self.mat(i ? MARCA.azul : MARCA.naranja, { side: T.DoubleSide, roughness: .85 })));
      b.position.set(x, 5, z + dz);
      b.castShadow = true;
      self.escena.add(b);
      self.banderasMov.push({ m: b, base: geo.attributes.position.array.slice(), fase: i * 1.7 });
    });
    this.sombra(this.escena, 1.2, 3.6, x, z);
  };

  /** Nave de la fábrica al fondo: chapa grecada, franjas de la marca, logo grande y muelles de carga con remolques. */
  Oficina.prototype.nave = function (x0, x1, zFachada) {
    var T = this.T, w = x1 - x0, cx = (x0 + x1) / 2, fondo = 16, alto = 8.5, zc = zFachada - fondo / 2;
    var cuerpo = new T.Mesh(repetir(new T.BoxGeometry(w, alto, fondo), w / 3, alto / 3), this.mat('#e3e6ea', { tex: 'chapa', roughness: .6 }));
    cuerpo.position.set(cx, alto / 2, zc);
    cuerpo.castShadow = cuerpo.receiveShadow = true;
    this.escena.add(cuerpo);
    this.caja(this.escena, w + .2, .45, fondo + .2, '#c9ced6', cx, alto + .22, zc);
    this.caja(this.escena, w + .02, 1.1, .06, MARCA.azul, cx, alto - .9, zFachada + .03);
    this.caja(this.escena, w + .02, .22, .06, MARCA.naranja, cx, alto - 1.6, zFachada + .03);
    this.ponerLogo(this.escena, 10, x0 + 9, 4.4, zFachada + .07, 0);
    for (var i = 0; i < 7; i++) {
      var xm = x0 + 22 + i * 4.4;
      if (xm > x1 - 3) break;
      this.caja(this.escena, 3, 3.3, .08, '#6b737e', xm, 1.85, zFachada + .05);
      this.caja(this.escena, 3.6, .12, 1.4, '#9aa1ad', xm, 3.75, zFachada + .7);
      this.caja(this.escena, 3.2, 1.1, .5, '#3a3f47', xm, .55, zFachada + .25);
      if (i === 1 || i === 4) {
        this.caja(this.escena, 2.6, 2.9, 9, '#f4f5f7', xm, 2.35, zFachada + 5.3);
        this.caja(this.escena, 2.62, .35, 9.02, MARCA.azul, xm, 1.5, zFachada + 5.3);
        this.sombra(this.escena, 3.4, 10, xm, zFachada + 5.3);
      }
    }
    this.ao(x0, zFachada, x1, zFachada, 1.2, 1, .45);
  };

  /** Una oficina: moqueta de su color, paredes de cristal con puerta, una mesa por agente y un cartel en el suelo. */
  Oficina.prototype.oficina = function (o) {
    var T = this.T, f = o.fila, est = areaDe(o.area);
    o.color = est.color;
    // Moqueta con trama, teñida con el color de identidad del área (suavizado)
    var tinte = '#' + new T.Color(est.color).lerp(new T.Color('#d6d1c6'), .55).getHexString();
    var moqueta = this.pavimento(o.ancho, FONDO, this.mat(tinte, { tex: 'moqueta', roughness: .95 }), 1.2);
    moqueta.position.set(o.cx, .008, o.cz);
    moqueta.userData.oficina = o;
    this.escena.add(moqueta);
    this.pulsables.push(moqueta);
    var cristal = new T.MeshStandardMaterial({ color: '#bcd6ee', transparent: true, opacity: .28, roughness: .1, depthWrite: false });
    var marco = this.mat('#5b636d', { roughness: .4 }), alto = 1.5;   // perfilería de aluminio oscuro
    var madera = this.mat('#7a5232', { tex: 'madera', roughness: .6 });
    var pared = this.mat(PAREDES[this.oficinas.indexOf(o) % PAREDES.length], { tex: 'pared', roughness: .9 });
    // Pared del fondo pintada: opaca y alta arriba; baja abajo (para que no tape la vista), con zócalo de madera
    var zIn = o.zFondo - f * .075;   // cara interior de la pared
    if (f < 0) {
      this.caja(this.escena, o.ancho, 2.2, .14, pared, o.cx, 1.1, o.zFondo);
      // Ventana al centro, pizarra a un lado y cuadro al otro, por encima de los monitores
      this.ventana(o.cx, 1.62, zIn, 1.6, .8, 0);
      this.colgar('pizarra', '#c3cad4', o.x0 + 1.15, 1.58, zIn + .02, 1.04, .64, 0);
      this.panelArea(o, o.x1 - 1.2, zIn + .03, false);                                        // pantalla del área
      this.caja(this.escena, o.ancho, .08, .2, '#f1ebe0', o.cx, 2.18, o.zFondo);              // moldura
      // Corcho y reloj en los huecos libres de la pared, si caben
      var g1 = (o.cx - .9) - (o.x0 + 1.72), g2 = (o.x1 - 1.58) - (o.cx + .9);
      if (g1 > .85) this.colgar('corcho', '#8a5a3c', o.x0 + 1.72 + g1 / 2, 1.6, zIn + .02, Math.min(.7, g1 - .2), .5, 0);
      if (g2 > .5) this.relojPared(o.cx + .9 + g2 / 2, 1.85, zIn + .02, 0);
      this.rayo(o.cx, 1.5, zIn, 1.5, 3.2, -f);                                                // luz de la ventana
      this.lote('blanco', null, o.x0 + .95, 1.05, zIn, .08, .12, .015);                       // interruptor
    } else {
      this.caja(this.escena, o.ancho, .5, .14, pared, o.cx, .25, o.zFondo);
      this.caja(this.escena, o.ancho, .04, .2, madera, o.cx, .52, o.zFondo);           // remate de madera
    }
    this.caja(this.escena, o.ancho, .14, .18, madera, o.cx, .07, o.zFondo);            // zócalo
    // Oclusión en el rincón de la pared del fondo y, más suave, al pie de las mamparas
    this.ao(o.x0, zIn - f * .02, o.x1, zIn - f * .02, .7, -f, .55);
    [o.x0, o.x1].forEach(function (x) { [-1, 1].forEach(function (l) { this.ao(x, o.zPuerta, x, o.zFondo, .35, l, .2); }, this); }, this);
    [o.x0, o.x1].forEach(function (x) {
      var p = new T.Mesh(new T.BoxGeometry(.08, alto, FONDO), cristal);
      p.position.set(x, alto / 2, o.cz);
      this.escena.add(p);
      this.caja(this.escena, .1, .08, FONDO, marco, x, alto, o.cz);
      this.caja(this.escena, .1, .06, FONDO, marco, x, .03, o.cz);
      [o.zPuerta, o.cz].forEach(function (z) { this.caja(this.escena, .09, alto, .09, marco, x, alto / 2, z); }, this);
    }, this);
    // Fachada de cristal con hueco de puerta
    var hueco = 1.6, izq = (o.cx - hueco / 2) - o.x0, der = o.x1 - (o.cx + hueco / 2);
    [[o.x0 + izq / 2, izq], [o.x1 - der / 2, der]].forEach(function (t) {
      var p = new T.Mesh(new T.BoxGeometry(t[1], alto, .08), cristal);
      p.position.set(t[0], alto / 2, o.zPuerta);
      this.escena.add(p);
      this.caja(this.escena, t[1], .08, .1, marco, t[0], alto, o.zPuerta);
      this.caja(this.escena, t[1], .06, .1, marco, t[0], .03, o.zPuerta);
    }, this);
    [o.cx - hueco / 2, o.cx + hueco / 2].forEach(function (x) { this.caja(this.escena, .09, alto, .09, marco, x, alto / 2, o.zPuerta); }, this);
    // Puerta abierta hacia dentro y vinilo con el logo en el cristal (se ve desde el pasillo y desde dentro)
    this.puerta(o.cx - hueco / 2, o.zPuerta, -1, f);
    this.ponerLogo(this.escena, .9, o.cx + hueco / 2 + .75, 1.05, o.zPuerta - f * .046, 0);
    // Archivador en la esquina del fondo, con una planta colgante encima
    var xa = o.x0 + .42, za = o.zFondo - f * .4;
    this.caja(this.escena, .5, .95, .55, this.mat('#8e969f', { roughness: .45 }), xa, .475, za);
    [.2, .5, .8].forEach(function (y) { this.caja(this.escena, .18, .025, .03, '#2b303b', xa, y, za - f * .29); }, this);
    this.sombra(this.escena, .9, .9, xa, za);
    this.plantaColgante(xa, .95, za, -f);
    // Estantería con libros en la otra esquina (baja en la fila de delante para no tapar)
    this.estanteria(o.x1 - .35, o.zFondo - f * .24, .5, f < 0 ? 1.6 : .9, f < 0 ? 0 : Math.PI, f < 0 ? 4 : 2);
    this.cartelSuelo(o.area, est.color, o.cx, f * (PASILLO + 2.3), Math.min(o.ancho - 2, 3.4));
    // Fila de delante: la pantalla del área va sobre un pie, mirando a la cámara
    if (f > 0) this.panelArea(o, o.x1 - 1.1, f * (PASILLO + 3.6), true);
    this.decorar(o);
    // Mesas contra la pared del fondo
    var paso = 2.3, x0 = o.cx - ((o.n - 1) * paso) / 2;
    for (var i = 0; i < o.n; i++) o.mesas.push(this.mesa(x0 + i * paso, o));
    // Una planta en la esquina
    this.planta(o.x1 - .5, f * (PASILLO + .6));
  };

  /** Mesa con ordenador (pantalla con textura viva) y silla. */
  Oficina.prototype.mesa = function (x, o) {
    var T = this.T, f = o.fila, g = new T.Group();
    var zMesa = o.zFondo - f * 1.0;
    g.position.set(x, 0, zMesa);
    g.rotation.y = f < 0 ? Math.PI : 0;   // local +z hacia la pared del fondo
    this.escena.add(g);
    this.sombra(g, 2.1, 1.2, 0, 0);
    this.caja(g, 1.7, .06, .8, this.mat('#c89462', { tex: 'madera', roughness: .5 }), 0, .48, 0);   // tablero con veta
    this.papelera(g, .55, .2);
    [[-.78, -.33], [.78, -.33], [-.78, .33], [.78, .33]].forEach(function (p) { this.caja(g, .05, .48, .05, '#9aa1ad', p[0], .24, p[1]); }, this);
    this.caja(g, .5, .02, .16, '#2b303b', 0, .52, -.12);                    // teclado
    this.caja(g, .06, .22, .06, '#2b303b', 0, .62, .24);                      // pie
    this.caja(g, .26, .02, .18, '#2b303b', 0, .52, .24);                      // peana
    this.caja(g, .78, .48, .05, '#22262f', 0, .84, .25);                      // monitor
    // Ratón, papeles, portalápices, enchufe en la pared, regleta y cables (piezas instanciadas)
    this.lote('oscuro', g, .38, .52, -.12, .05, .022, .08);
    var giro = Math.random() * .5 - .25;
    this.lote('papel', g, -.56, .513, -.02, .21, .004, .3, giro);
    this.lote('papel', g, -.54, .517, -.05, .21, .004, .3, giro + .15);
    this.cilindro(g, .035, .035, .09, this.mat('#3a3f47', { roughness: .5 }), -.66, .555, .24, 10);
    ['#d63a2f', MARCA.azul, '#f5cd30'].forEach(function (c, i) { this.lote('lapiz', g, -.67 + i * .015, .62, .24 + (i - 1) * .012, .008, .13, .008, 0, c); }, this);
    this.lote('blanco', g, .3, .3, .925, .08, .12, .015);
    this.lote('blanco', g, .2, .025, .55, .3, .04, .06);
    this.lote('oscuro', g, .3, .17, .9, .012, .3, .012);
    this.lote('oscuro', g, .05, .012, .55, .25, .012, .012);
    var tex = textura(T, 256, 160, function () {});
    var pantalla = new T.Mesh(new T.PlaneGeometry(.72, .42), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
    pantalla.position.set(0, .84, .222);
    pantalla.rotation.y = Math.PI;                                              // mira a la silla
    g.add(pantalla);
    this.cilindro(g, .05, .045, .12, this.matTaza(), .62, .57, .1, 14).rotation.y = Math.PI;   // taza con el logo, hacia la silla
    // Silla
    var silla = new T.Group();
    silla.position.set(0, 0, -.85);
    g.add(silla);
    var tapiz = this.mat('#2f5c9e', { tex: 'tela', roughness: .95 });   // silla tapizada en azul de la marca
    this.caja(silla, .5, .07, .5, tapiz, 0, .3, 0);
    this.caja(silla, .5, .5, .07, tapiz, 0, .58, -.26);
    this.sombra(silla, .7, .7, 0, 0);
    this.cilindro(silla, .03, .03, .27, '#9aa1ad', 0, .14, 0, 8);
    this.cilindro(silla, .25, .25, .03, '#2b303b', 0, .02, 0, 10);
    var m = { grupo: g, tex: tex, pantalla: pantalla, oficina: o,
      asiento: [x, zMesa - f * .85], yaw: f < 0 ? Math.PI : 0, alturaAsiento: .34, modo: '' };
    this.pintarPantalla(m, 'reposo');
    return m;
  };

  /** Pantalla del ordenador: reposo, trabajando, consultando una fuente, dato recibido… */
  Oficina.prototype.pintarPantalla = function (m, modo, color, texto) {
    var clave = modo + (color || '') + (texto || '');
    if (m.modo === clave) return;
    m.modo = clave;
    var c = m.tex.image.getContext('2d'), w = 256, h = 160;
    if (modo === 'reposo' || modo === 'apagado') {
      c.fillStyle = modo === 'apagado' ? '#101318' : '#16233a';
      c.fillRect(0, 0, w, h);
      if (modo === 'reposo') {
        c.fillStyle = 'rgba(255,255,255,.35)';
        c.font = '700 26px Verdana, sans-serif';
        c.textAlign = 'center';
        c.fillText('IBIA', w / 2, h / 2 + 9);
      }
    } else if (modo === 'trabaja') {
      c.fillStyle = '#0f172a';
      c.fillRect(0, 0, w, h);
      for (var i = 0; i < 9; i++) {
        c.fillStyle = i % 3 === 0 ? color : 'rgba(255,255,255,.55)';
        c.fillRect(14 + (i % 4) * 12, 14 + i * 15, 40 + Math.random() * 150, 6);
      }
    } else {
      var g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, color);
      g.addColorStop(1, '#0f172a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.font = '700 28px Verdana, sans-serif';
      c.fillText(corto(texto, 14), w / 2, h / 2);
      c.font = '16px Verdana, sans-serif';
      c.fillText(modo === 'fuente' ? 'querying…' : modo === 'ok' ? '✓ data received' : '✕ no data', w / 2, h / 2 + 30);
    }
    m.tex.needsUpdate = true;
  };

  /** Planta en maceta de barro: tallo y copa de varias masas de hojas (alta = tipo ficus). */
  Oficina.prototype.planta = function (x, z, alta, padre) {
    var T = this.T, k = alta ? 1.6 : 1, P = padre || this.escena;
    var barro = this.mat('#b8643f', { tex: 'pared', roughness: .85 });
    this.cilindro(P, .22, .16, .4, barro, x, .2, z, 16);
    this.cilindro(P, .245, .245, .06, barro, x, .41, z, 16);
    this.cilindro(P, .2, .2, .02, '#4a3426', x, .43, z, 12);
    this.cilindro(P, .02, .03, .45 * k, '#6b4a2b', x, .43 + .22 * k, z, 6);
    var geo = this.geos.hoja || (this.geos.hoja = new T.IcosahedronGeometry(1, 1));
    var verdes = ['#4c9a5b', '#3d8a4c', '#5fae68'];
    [[0, .78, 0, .3], [.17, .62, .1, .2], [-.15, .66, -.09, .21], [.05, .95, -.1, .2], [-.08, .55, .14, .17], [.12, .86, .12, .17]].forEach(function (p, i) {
      var b = new T.Mesh(geo, this.mat(verdes[i % 3], { flatShading: true, roughness: .7 }));
      b.position.set(x + p[0], .1 + (p[1] - .1) * k, z + p[2]);
      b.scale.set(p[3], p[3] * .85, p[3]);
      b.rotation.set(i, i * 2, 0);
      b.castShadow = true;
      P.add(b);
    }, this);
    this.sombra(P, .8, .8, x, z);
  };

  /** Zona común: barra de café, mesas altas con taburetes y sofás. Cada sitio es un «hueco» que ocupa un agente. */
  Oficina.prototype.cafeteria = function () {
    var T = this.T, W = this.anchoTotal, self = this;
    this.huecos = [];
    // Barra de café
    var xb = -W / 2 + 2.6;
    // Suelo de damero de terrazo bajo la cafetería (decorativo; no es pulsable)
    var baldosas = this.pavimento(12, 2 * PASILLO - 1.4, this.mat('#ffffff', { tex: 'damero', roughness: .35 }), 1.6);
    baldosas.position.set(xb + 4.8, .006, 0);
    this.escena.add(baldosas);
    this.sombra(this.escena, 1.6, 4.4, xb, 0);
    this.caja(this.escena, .8, .9, 3.4, this.mat('#8a5a3c', { tex: 'madera', roughness: .5 }), xb, .45, 0);
    this.caja(this.escena, 1, .06, 3.6, this.mat('#ffffff', { tex: 'terrazo', roughness: .25 }), xb, .92, 0);
    this.caja(this.escena, .5, .55, .45, '#2b303b', xb, 1.22, -1);           // cafetera
    this.caja(this.escena, .3, .08, .3, '#d63a2f', xb - .1, 1.3, -.78);
    // Detalles de la cafetera (mira a +x, hacia la barra): bandeja, caños, pantalla, botones, vaporizador y tazas encima
    var metal = this.mat('#c9ced6', { roughness: .25 });
    this.caja(this.escena, .06, .02, .3, metal, xb + .27, .97, -1);
    [-.05, .05].forEach(function (d) { this.cilindro(this.escena, .012, .012, .07, metal, xb + .24, 1.12, -1 + d, 6); }, this);
    this.caja(this.escena, .01, .07, .16, this.mat('#3ddc84', { emissive: '#3ddc84', emissiveIntensity: .6 }), xb + .255, 1.38, -1.05);
    [-.13, -.08].forEach(function (d) { this.caja(this.escena, .012, .025, .025, MARCA.naranja, xb + .255, 1.3, -1 + d); }, this);
    this.cilindro(this.escena, .008, .008, .16, metal, xb + .27, 1.2, -.82, 6).rotation.z = .3;
    [-.12, .12].forEach(function (d) { this.cilindro(this.escena, .04, .035, .07, this.matTaza(), xb, 1.53, -1 + d, 12); }, this);
    [-.2, .6, 1.3].forEach(function (z) { this.cilindro(this.escena, .05, .045, .12, this.matTaza(), xb - .2, 1.01, z, 12).rotation.y = Math.PI / 2; }, this);
    // Dispensador de agua junto a la barra (garrafa azul translúcida, grifos y vasos)
    var xd = xb - .1, zd = -2.7;
    this.caja(this.escena, .34, .95, .34, this.mat('#eef0f2', { roughness: .4 }), xd, .475, zd);
    var garrafa = new T.Mesh(new T.CylinderGeometry(.13, .14, .42, 16), new T.MeshStandardMaterial({ color: '#8fc7ef', transparent: true, opacity: .6, roughness: .1 }));
    garrafa.position.set(xd, 1.16, zd);
    this.escena.add(garrafa);
    this.caja(this.escena, .03, .03, .03, '#2E86DE', xd - .06, .78, zd + .18);
    this.caja(this.escena, .03, .03, .03, '#d63a2f', xd + .06, .78, zd + .18);
    this.caja(this.escena, .2, .02, .08, '#9aa1ad', xd, .62, zd + .17);
    this.cilindro(this.escena, .035, .03, .14, '#ffffff', xd + .25, .07, zd, 10);
    this.sombra(this.escena, .7, .7, xd, zd);
    [-1, 0, 1].forEach(function (z) { self.huecos.push({ tipo: 'cafe', pos: [xb + 1, z * 1.1], yaw: -Math.PI / 2, sentado: false }); });
    this.cartelSuelo('Cafeteria', '#8a5a3c', xb + 2.6, -2.6, 3.2);
    // Mesas altas con taburetes
    [[-W / 2 + 7.5, 0], [-W / 2 + 11.5, .6]].forEach(function (p) {
      self.sombra(self.escena, 2.8, 2.8, p[0], p[1]);
      self.cilindro(self.escena, .65, .65, .06, self.mat('#c89462', { tex: 'madera', roughness: .45 }), p[0], .62, p[1], 24);
      self.cilindro(self.escena, .06, .06, .62, '#9aa1ad', p[0], .31, p[1], 8);
      [0, 2.1, 4.2].forEach(function (a) {
        var x = p[0] + Math.sin(a) * 1.05, z = p[1] + Math.cos(a) * 1.05;
        self.cilindro(self.escena, .2, .2, .05, self.mat(MARCA.naranja, { tex: 'tela', roughness: .9 }), x, .4, z, 14);
        self.cilindro(self.escena, .03, .03, .4, '#9aa1ad', x, .2, z, 6);
        self.huecos.push({ tipo: 'mesa', pos: [x, z], yaw: Math.atan2(p[0] - x, p[1] - z), sentado: true, altura: .43 });
      });
      self.colgante(p[0], p[1], 2.1);
    });
    // Sofás enfrentados con mesita y alfombra
    var xs = W / 2 - 4.5;
    var alfombra = this.pavimento(4.6, 4.2, this.mat('#ffffff', { tex: 'alfombra', roughness: .95 }), 4.6);
    alfombra.geometry = repetir(alfombra.geometry, 1, 4.6 / 4.2);   // una sola pieza, sin repetir
    alfombra.position.set(xs, .01, 0);
    this.escena.add(alfombra);
    // Sofás en azul de la marca con cojines naranjas
    var tela = this.mat(MARCA.azul, { tex: 'tela', roughness: .95 }), tela2 = this.mat('#18499a', { tex: 'tela', roughness: .95 });
    var cojin = this.mat(MARCA.naranja, { tex: 'tela', roughness: .95 });
    [-1, 1].forEach(function (lado) {
      var z = lado * 1.55, g = new T.Group();
      g.position.set(xs, 0, z);
      g.rotation.y = lado < 0 ? 0 : Math.PI;
      self.escena.add(g);
      self.sombra(g, 3.1, 1.2, 0, 0);
      self.caja(g, 2.6, .3, .8, tela, 0, .2, 0);
      self.caja(g, 2.6, .55, .22, tela2, 0, .48, -.38);
      self.caja(g, .22, .45, .8, tela2, -1.3, .35, 0);
      self.caja(g, .22, .45, .8, tela2, 1.3, .35, 0);
      // Cojines en los extremos (no estorban a los sitios de ±.6)
      [-1, 1].forEach(function (s) { var c = self.caja(g, .26, .26, .09, cojin, s * 1.03, .48, -.2); c.rotation.set(-.25, 0, s * .2); });
      [-.6, .6].forEach(function (dx) { self.huecos.push({ tipo: 'sofa', pos: [xs + dx, z - lado * .05], yaw: lado < 0 ? 0 : Math.PI, sentado: true, altura: .38, recostado: true }); });
    });
    this.caja(this.escena, 1.2, .3, .7, this.mat('#a8774c', { tex: 'madera', roughness: .45 }), xs, .15, 0);
    this.sombra(this.escena, 1.6, 1.1, xs, 0);
    this.cartelSuelo('Lounge', '#2E86DE', xs, 3.3, 2.8);
    // Lámparas de pie junto a los sofás y papeleras en la zona común
    this.lampara(xs + 1.95, -2.15);
    this.lampara(xs - 1.95, 2.15);
    this.papelera(this.escena, xb + .2, 2.2);
    this.papelera(this.escena, .45, -PASILLO + .5);
    // Rincones para pasear o charlar
    [[-1.5, -2.8], [1.5, 2.9], [3.5, -2.6], [-4, 2.8], [0, 0]].forEach(function (p) {
      self.huecos.push({ tipo: 'paseo', pos: [p[0], p[1]], yaw: Math.random() * 6, sentado: false });
    });
    this.planta(-W / 2 + .6, -PASILLO + .6, true);
    this.planta(W / 2 - .6, PASILLO - .6, true);
    this.planta(1, -PASILLO + .6);
    this.futbolin(6, 0);
  };

  /** Futbolín con los colores de la marca; sus dos lados son sitios donde los agentes se paran a jugar. */
  Oficina.prototype.futbolin = function (x, z) {
    var T = this.T, self = this, g = new T.Group();
    g.position.set(x, 0, z);
    this.escena.add(g);
    var madera = this.mat('#5a3d28', { tex: 'madera', roughness: .5 }), metal = this.mat('#c9ced6', { roughness: .25, metalness: .6 });
    this.caja(g, 1.3, .26, .78, madera, 0, .74, 0);
    var campo = textura(T, 256, 160, function (c, w, h) {
      c.fillStyle = '#2f8a3a'; c.fillRect(0, 0, w, h);
      for (var i = 0; i < 8; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.04)'; c.fillRect(i * 32, 0, 32, h); }
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3;
      c.strokeRect(6, 6, w - 12, h - 12);
      c.beginPath(); c.moveTo(w / 2, 6); c.lineTo(w / 2, h - 6); c.stroke();
      c.beginPath(); c.arc(w / 2, h / 2, 22, 0, Math.PI * 2); c.stroke();
    });
    var p = new T.Mesh(this.geos.plano || (this.geos.plano = new T.PlaneGeometry(1, 1)), new T.MeshStandardMaterial({ map: campo, roughness: .8 }));
    p.scale.set(1.18, .66, 1);
    p.rotation.x = -Math.PI / 2;
    p.position.set(0, .875, 0);
    g.add(p);
    [[-.55, -.3], [.55, -.3], [-.55, .3], [.55, .3]].forEach(function (q) { self.caja(g, .08, .62, .08, madera, q[0], .31, q[1]); });
    // Barras con sus jugadores (azules y naranjas, alternos)
    [-.48, -.34, -.14, .06, .2, .4].forEach(function (bx, i) {
      var barra = self.cilindro(g, .012, .012, 1.15, metal, bx, .92, 0, 6);
      barra.rotation.x = Math.PI / 2;
      var n = [1, 2, 3, 3, 2, 1][i];
      for (var k = 0; k < n; k++) self.caja(g, .035, .1, .05, i % 2 ? MARCA.naranja : MARCA.azul, bx, .89, (k - (n - 1) / 2) * .2);
      self.cilindro(g, .025, .025, .08, '#2b303b', bx, .92, (i % 2 ? 1 : -1) * .6, 8).rotation.x = Math.PI / 2;
    });
    this.sombra(g, 1.8, 1.3, 0, 0);
    [-1, 1].forEach(function (l) { self.huecos.push({ tipo: 'paseo', pos: [x, z + l * .78], yaw: l < 0 ? 0 : Math.PI, sentado: false }); });
  };

  /** Farola de calle: báculo, luminaria que brilla de noche y su charco de luz en la calzada. Brazo hacia +z. */
  Oficina.prototype.farola = function (x, z) {
    var gris = this.mat('#5b636d', { roughness: .4, metalness: .5 });
    this.cilindro(this.escena, .06, .09, 4.4, gris, x, 2.2, z, 10);
    this.caja(this.escena, .06, .06, 1.1, gris, x, 4.35, z + .5);
    var luz = this.mat('#fff4d6', { emissive: '#ffd89a', emissiveIntensity: .4 });
    this.caja(this.escena, .26, .1, .44, '#3a3f47', x, 4.3, z + 1);
    this.caja(this.escena, .22, .02, .38, luz, x, 4.24, z + 1);
    this.nocturno(luz, 1.4);
    this.charco(x, z + 1.4, 5, -.012);
  };

  /** Recepción: mostrador con IBIA, puerta de entrada y el reloj de las tareas programadas. */
  Oficina.prototype.recepcion = function () {
    var T = this.T, x = this.xRecepcion;
    var suelo = this.pavimento(9, 2 * PASILLO, this.mat('#d2c6b4', { tex: 'terrazo', roughness: .3 }), 1.6);
    suelo.position.set(x, .006, 0);
    this.escena.add(suelo);
    this.sombra(this.escena, 1.3, 4, x + 1.2, 0);
    this.caja(this.escena, .7, .85, 3.2, this.mat('#9c6b43', { tex: 'madera', roughness: .45 }), x + 1.2, .43, 0);
    this.caja(this.escena, .74, .06, 3.3, '#0057B8', x + 1.2, .88, 0);
    this.cartelSuelo('Reception · IBIA', '#0057B8', x + 1, 3.4, 4);
    // IBIA: robot redondo detrás del mostrador
    var g = this.ibiaG = vivo(new T.Group());
    g.position.set(x - .2, 0, 0);
    this.escena.add(g);
    var cuerpo = this.ibiaCuerpo = new T.Group();
    g.add(cuerpo);
    var b = new T.Mesh(new T.SphereGeometry(.62, 32, 24), this.mat(C.ibia, { roughness: .3 }));
    b.position.y = 1.2;
    b.scale.set(1, .92, .9);
    b.castShadow = true;
    cuerpo.add(b);
    var visor = new T.Mesh(new T.CapsuleGeometry(.18, .44, 6, 16), this.mat('#0b2545', { roughness: .15 }));
    visor.rotation.z = Math.PI / 2;
    visor.scale.set(1, 1, .5);
    visor.position.set(.47, 1.24, 0);
    visor.rotation.y = Math.PI / 2;
    cuerpo.add(visor);
    var ojo = this.mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: .7 });
    this.ibiaOjos = [-1, 1].map(function (l) {
      var o = new T.Mesh(new T.CapsuleGeometry(.04, .06, 4, 8), ojo);
      o.position.set(.57, 1.26, l * .13);
      cuerpo.add(o);
      return o;
    });
    this.cilindro(cuerpo, .02, .02, .22, C.azul, 0, 1.86, 0, 6);
    this.ibiaAntena = new T.Mesh(new T.SphereGeometry(.07, 12, 8), new T.MeshStandardMaterial({ color: C.naranja, emissive: C.naranja, emissiveIntensity: .4 }));
    this.ibiaAntena.position.y = 2;
    cuerpo.add(this.ibiaAntena);
    this.ibia = { nombre: 'IBIA', pos: [x - .2, 0], cabeza: 2.2, ocupado: 0, esIbia: true };
    this.ibia.etq = this.etiqueta('IBIA', '#0057B8');
    // Ordenador de IBIA
    this.mesaIbia = this.mesaSuelta(x + 1.2, 0);
    // Puerta de entrada
    var xp = x - 4.3;
    this.caja(this.escena, .25, 2.4, .25, '#9aa1ad', xp, 1.2, -1.1);
    this.caja(this.escena, .25, 2.4, .25, '#9aa1ad', xp, 1.2, 1.1);
    this.caja(this.escena, .25, .3, 2.45, '#0057B8', xp, 2.4, 0);
    this.entrada = { pos: [xp - 3, 0], altura: 1.6 };
    // Fachada de la recepción a ambos lados de la puerta: pared pintada, zócalo y ventanas a la calle
    var fachada = this.mat('#c98f6b', { tex: 'pared', roughness: .9 }), zocalo = this.mat('#7a5232', { tex: 'madera', roughness: .6 });
    [-1, 1].forEach(function (l) {
      var zc = l * (1.225 + PASILLO) / 2, largo = PASILLO - 1.225;
      this.caja(this.escena, .14, 2.4, largo, fachada, xp, 1.2, zc);
      this.caja(this.escena, .18, .14, largo, zocalo, xp, .07, zc);
      this.ventana(xp + .075, 1.45, zc, 1.6, .9, Math.PI / 2);
    }, this);
    this.planta(x + 3.6, -PASILLO + .7, true);
    this.planta(x + 3.6, PASILLO - .6, true);
    this.lampara(x - 2.4, 2.6);
    // Rótulo retroiluminado con el logo en un panel de madera al fondo de la recepción (mira a la cámara)
    var zr = -PASILLO + .15;
    this.caja(this.escena, 3.4, 2.6, .1, this.mat('#5a3d28', { tex: 'madera', roughness: .5 }), x + 1.2, 1.3, zr);
    this.caja(this.escena, 3.5, .06, .16, '#2b303b', x + 1.2, 2.63, zr);
    this.lamina(this.escena, 'halo', 3.1, 1.25, x + 1.2, 1.75, zr + .055).material.transparent = true;
    this.ponerLogo(this.escena, 2.6, x + 1.2, 1.75, zr + .065, 0, 0, true);
    this.lote('blanco', null, x + 2.6, .3, zr + .05, .08, .12, .015);
    this.sombra(this.escena, 3.8, .8, x + 1.2, zr + .2);
    // Felpudo con el logo junto a la puerta
    var felpudo = this.pavimento(1.5, .9, this.mat('#ffffff', { tex: 'felpudo', roughness: 1 }), 1.5);
    felpudo.position.set(xp + .9, .02, 0);
    this.escena.add(felpudo);
    this.ponerLogo(this.escena, 1.15, xp + .9, .026, 0, 0, -Math.PI / 2);
    // Tótem de bienvenida e impresora sobre su mueble
    this.totem(x + 3.5, 2.1);
    var xi = x + 2.9, zi = -2.2;
    this.caja(this.escena, .7, .65, .5, this.mat('#8a5a3c', { tex: 'madera', roughness: .55 }), xi, .325, zi);
    this.caja(this.escena, .6, .28, .45, this.mat('#e9ebee', { roughness: .4 }), xi, .79, zi);
    this.caja(this.escena, .44, .03, .16, '#cfd3d9', xi, .72, zi + .28);
    this.lote('papel', null, xi, .742, zi + .27, .21, .006, .3);
    this.caja(this.escena, .12, .05, .01, this.mat('#7fd1ff', { emissive: '#7fd1ff', emissiveIntensity: .5 }), xi + .18, .88, zi + .226);
    this.sombra(this.escena, 1, .8, xi, zi);
    // Tablón de actividad en la pared del fondo y, a su izquierda, el reloj de las tareas programadas
    this.tablonActividad(x - 1.85, -PASILLO + .1);
    var zReloj = -PASILLO + .12, xReloj = x - 3.75;
    var esfera = vivo(new T.Mesh(new T.CylinderGeometry(.4, .4, .06, 32), new T.MeshStandardMaterial({ color: '#ffffff', emissive: C.prog, emissiveIntensity: 0 })));
    esfera.rotation.x = Math.PI / 2;
    esfera.position.set(xReloj, 1.75, zReloj);
    this.escena.add(esfera);
    var aro = new T.Mesh(new T.TorusGeometry(.42, .045, 8, 32), this.mat(C.prog));
    aro.position.copy(esfera.position);
    this.escena.add(aro);
    var aguja = vivo(new T.Group());   // gira sobre el centro de la esfera
    aguja.position.set(xReloj, 1.75, zReloj + .04);
    this.escena.add(aguja);
    this.caja(aguja, .04, .3, .02, '#1f2a37', 0, .12, 0);
    this.relojTareas = { esfera: esfera, aguja: aguja, pos: [xReloj, zReloj + .3], altura: 1.75, ocupado: 0 };
    this.etiquetaFija('Scheduled tasks',this.relojTareas, 2.4);
  };

  /** Ordenador sobre el mostrador de recepción (el de IBIA). */
  Oficina.prototype.mesaSuelta = function (x, z) {
    var T = this.T, g = new T.Group();
    g.position.set(x, .91, z);
    g.rotation.y = -Math.PI / 2;
    this.escena.add(g);
    this.caja(g, .6, .38, .04, '#22262f', 0, .26, 0);
    this.caja(g, .05, .14, .05, '#22262f', 0, .07, .05);
    var tex = textura(T, 256, 160, function () {});
    var p = new T.Mesh(new T.PlaneGeometry(.56, .33), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
    p.position.set(0, .26, -.025);
    p.rotation.y = Math.PI;
    g.add(p);
    var m = { tex: tex, modo: '' };
    this.pintarPantalla(m, 'reposo');
    return m;
  };

  /** Sala de servidores: un rack por fuente de datos, con su nombre y luces que parpadean cuando se consulta. */
  Oficina.prototype.servidores = function () {
    var T = this.T, x = this.xServidores, self = this;
    // Suelo técnico de baldosa gris y pared del fondo en gris azulado
    var suelo = this.pavimento(7, 2 * PASILLO, this.mat('#b7bec8', { tex: 'baldosa', roughness: .45 }), 1.2);
    suelo.position.set(x + 1, .006, 0);
    this.escena.add(suelo);
    this.caja(this.escena, .14, 2.4, 2 * PASILLO, this.mat('#7f8fa3', { tex: 'pared', roughness: .9 }), x + 4.55, 1.2, 0);
    this.caja(this.escena, .18, .14, 2 * PASILLO, this.mat('#3a3f47', { roughness: .5 }), x + 4.55, .07, 0);
    this.ao(x + 4.48, -PASILLO, x + 4.48, PASILLO, .7, -1, .5);
    this.cartelSuelo('Data sources', '#1f2a37', x + .2, -4.2, 3.6);
    // Bandejas de cable amarillas sobre cada fila de racks, colgadas con varillas
    var bandeja = this.mat('#f2b705', { roughness: .5 });
    [0, 2.6].forEach(function (dx) {
      self.caja(self.escena, .32, .06, 7.4, bandeja, x + dx, 2.25, 0);
      [-3.4, 0, 3.4].forEach(function (z) { self.cilindro(self.escena, .008, .008, .4, '#9aa1ad', x + dx, 2.47, z, 4); });
    });
    // Monitor con el estado de cada fuente, en el muro del fondo (mira a la sala)
    this.monitorFuentes(x + 4.45, 3.85, -Math.PI / 2);
    this.racks = {};
    ORDEN.forEach(function (k, i) {
      var f = FUENTES[k], col = i < 5 ? 0 : 1, fila = i % 5;
      var rx = x + col * 2.6, rz = -3 + fila * 1.5;
      var g = new T.Group();
      g.position.set(rx, 0, rz);
      self.escena.add(g);
      self.sombra(g, 1.1, 1.3, 0, 0);
      self.caja(g, .7, 1.9, .9, '#2b303b', 0, .95, 0);
      self.caja(g, .02, .25, .8, f.color, -.36, 1.75, 0);
      // Frente con los servidores (mira a la sala, -x)
      var frente = new T.Mesh(self.geos.plano || (self.geos.plano = new T.PlaneGeometry(1, 1)), self.mat('#ffffff', { tex: 'rackFrente', roughness: .45 }));
      frente.scale.set(.78, 1.5, 1);
      frente.position.set(-.356, .86, 0);
      frente.rotation.y = -Math.PI / 2;
      g.add(frente);
      var leds = [0, 1, 2, 3].map(function (n) {
        var l = new T.Mesh(new T.BoxGeometry(.02, .05, .12), new T.MeshStandardMaterial({ color: f.color, emissive: f.color, emissiveIntensity: .2 }));
        l.position.set(-.36, .5 + n * .28, -.25 + (n % 2) * .3);
        g.add(l);
        return l;
      });
      var tex = textura(T, 256, 64, function (c, w, h) {
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, w, h);
        c.fillStyle = f.color;
        c.fillRect(0, 0, 12, h);
        c.fillStyle = '#1f2a37';
        c.textBaseline = 'middle';
        // Nombres largos («Tickets de IT»): letra algo menor para que quepan en la placa
        var txt = corto(f.nombre, 13), fs = 30;
        do { c.font = '700 ' + fs + 'px Verdana, sans-serif'; fs -= 2; } while (fs > 18 && c.measureText(txt).width > w - 32);
        c.fillText(txt, 24, h / 2 + 2);
      });
      var placa = new T.Mesh(new T.PlaneGeometry(.9, .225), new T.MeshBasicMaterial({ map: tex }));
      placa.position.set(-.37, 2.08, 0);
      placa.rotation.y = -Math.PI / 2;
      g.add(placa);
      // ola: desfase del parpadeo de la visita guiada (los racks se encienden en ola, de uno en uno)
      self.racks[k] = { clave: k, nombre: f.nombre, color: f.color, leds: leds, pos: [rx - .4, rz], altura: 1.2, ocupado: 0, ola: i * .7 };
    });
  };

  /* ---------- Pantallas con datos en vivo (sin texto de preguntas ni personas) ---------- */
  /** Pantalla plana con marco; devuelve la textura (canvas) para pintarla. Sin tonemapping: es luz emitida. */
  Oficina.prototype.pantallaViva = function (padre, ancho, alto, y, px, py) {
    var T = this.T, tex = textura(T, px, py, function () {});
    this.caja(padre, ancho + .08, alto + .08, .05, '#15181d', 0, y, 0);
    var p = new T.Mesh(this.geos.plano || (this.geos.plano = new T.PlaneGeometry(1, 1)), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
    p.scale.set(ancho, alto, 1);
    p.position.set(0, y, .028);
    padre.add(p);
    return tex;
  };

  /** Pantalla del área (colgada en la pared del fondo o sobre un pie): estado de cada agente y consultas atendidas. */
  Oficina.prototype.panelArea = function (o, x, z, alPie) {
    var T = this.T, g = new T.Group(), y = alPie ? 1.3 : 1.6;
    g.position.set(x, 0, z);
    this.escena.add(g);
    if (alPie) {
      this.caja(g, .56, .03, .34, '#2b303b', 0, .015, 0);
      this.cilindro(g, .03, .03, y - .3, '#9aa1ad', 0, (y - .3) / 2, -.04, 8);
      this.sombra(g, .9, .7, 0, 0);
    }
    o.panel = { tex: this.pantallaViva(g, 1.18, .664, y, 512, 288) };
    this.pintarPanel(o);
  };

  Oficina.prototype.estadoAgente = function (a) {
    if (!a.activo) return [a.estado === 'Borrador' ? 'In preparation' : 'Inactive', '#94a3b8'];
    if (a.ocupado && a.piensa > 0) return ['Thinking…', '#c4b5fd'];
    if (a.ocupado && a.fuente) return ['Querying ' + corto(a.fuente, 12), '#7dd3fc'];
    if (a.ocupado) return ['Working', '#3ddc84'];
    if (a.visita && a.visita.ahora) return ['Introducing itself', a.color];   // visita guiada
    return ['Available', '#cbd5e1'];
  };

  /** Devuelve true si ha repintado (las pintar* solo repintan, y suben la textura, si cambia lo que muestran). */
  Oficina.prototype.pintarPanel = function (o) {
    if (!o.panel) return false;
    var self = this, c = o.panel.tex.image.getContext('2d'), w = 512, h = 288;
    var ags = o.mesas.map(function (m) { return m.agente; }).filter(Boolean);
    var ocupados = ags.filter(function (a) { return a.ocupado; }).length, total = 0;
    ags.forEach(function (a) { total += a.consultas; });
    // Solo se repinta (y se sube la textura) si cambia lo que muestra
    var firma = ocupados + '|' + total + '|' + ags.slice(0, 4).map(function (a) { return [a.nombre, a.activo, !!a.ocupado, self.estadoAgente(a)[0]].join('~'); }).join('|');
    if (o.panel.firma === firma) return false;
    o.panel.firma = firma;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = '#0d1626';
    c.fillRect(0, 0, w, h);
    c.fillStyle = o.color;
    c.fillRect(0, 0, w, 56);
    c.fillStyle = '#ffffff';
    c.font = '700 26px Verdana, sans-serif';
    c.fillText(corto(String(o.area).toUpperCase(), 15), 18, 29);
    var txt = ocupados ? ocupados + ' working' : 'No queries';
    c.font = '700 15px Verdana, sans-serif';
    var tw = c.measureText(txt).width + 36;
    c.fillStyle = 'rgba(0,0,0,.28)';
    redondo(c, w - tw - 14, 14, tw, 28, 14);
    c.fill();
    c.fillStyle = ocupados ? '#3ddc84' : '#cbd5e1';
    c.beginPath(); c.arc(w - tw + 3, 28, 6, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff';
    c.fillText(txt, w - tw + 15, 29);
    ags.slice(0, 4).forEach(function (a, i) {
      var y = 84 + i * 44, e = self.estadoAgente(a);
      c.fillStyle = a.ocupado ? 'rgba(61,220,132,.10)' : 'rgba(255,255,255,.05)';
      c.fillRect(12, y - 19, w - 24, 38);
      c.fillStyle = a.activo ? a.color : '#6b7280';
      c.beginPath(); c.arc(32, y, 8, 0, Math.PI * 2); c.fill();
      c.fillStyle = a.activo ? '#f1f5f9' : '#94a3b8';
      c.font = '600 17px Verdana, sans-serif';
      c.fillText(corto(a.nombre, 23), 50, y + 1);
      c.textAlign = 'right';
      c.font = '15px Verdana, sans-serif';
      c.fillStyle = e[1];
      c.fillText(e[0], w - 22, y + 1);
      c.textAlign = 'left';
    });
    if (!ags.length) { c.fillStyle = '#94a3b8'; c.font = '16px Verdana, sans-serif'; c.fillText('No agents in this area', 18, 110); }
    c.fillStyle = '#94a3b8';
    c.font = '13px Verdana, sans-serif';
    c.fillText('Queries handled since you opened the view: ' + total, 16, h - 16);
    o.panel.tex.needsUpdate = true;
    return true;
  };

  /** Tablón de recepción: las últimas trazas (hora, origen, agente y estado), como un panel de salidas de aeropuerto. */
  Oficina.prototype.tablonActividad = function (x, z) {
    var g = new this.T.Group();
    g.position.set(x, 0, z);
    this.escena.add(g);
    this.tablon = { tex: this.pantallaViva(g, 2.5, 1.406, 1.55, 1024, 576) };
    this.registro = this.registro || [];
    this.pintarTablon();
  };

  Oficina.prototype.pintarTablon = function () {
    if (!this.tablon) return false;
    var c = this.tablon.tex.image.getContext('2d'), w = 1024, h = 576, d = new Date();
    var dos = function (n) { return (n < 10 ? '0' : '') + n; };
    var firma = dos(d.getHours()) + dos(d.getMinutes()) + (this.registro || []).slice(0, 7).map(function (r) { return [+r.hora, r.origen, r.agente, r.estado, r.tono, r.tarea].join('~'); }).join('|');
    if (this.tablon.firma === firma) return false;   // nada nuevo que pintar
    this.tablon.firma = firma;
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = '#0b1220';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#132447';
    c.fillRect(0, 0, w, 74);
    c.fillStyle = '#ffffff';
    c.font = '700 34px Verdana, sans-serif';
    c.fillText('IBIA activity', 26, 38);
    var xDir = 26 + c.measureText('IBIA activity').width + 24;
    c.fillStyle = '#3ddc84';
    c.beginPath(); c.arc(xDir, 38, 7, 0, Math.PI * 2); c.fill();
    c.font = '700 18px Verdana, sans-serif';
    c.fillText('LIVE', xDir + 16, 39);
    c.textAlign = 'right';
    c.fillStyle = '#ffd166';
    c.font = '700 34px Consolas, monospace';
    c.fillText(dos(d.getHours()) + ':' + dos(d.getMinutes()), w - 24, 39);
    c.textAlign = 'left';
    var col = [24, 132, 470, 760];
    c.fillStyle = '#7f8ea8';
    c.font = '700 17px Verdana, sans-serif';
    ['TIME', 'ORIGIN', 'AGENT', 'STATUS'].forEach(function (t, i) { c.fillText(t, col[i], 100); });
    var filas = this.registro || [];
    if (!filas.length) { c.fillStyle = '#94a3b8'; c.font = '24px Verdana, sans-serif'; c.fillText('Waiting for questions…', 24, 170); }
    filas.slice(0, 7).forEach(function (r, i) {
      var y = 140 + i * 56;
      c.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(255,255,255,.07)';
      c.fillRect(12, y - 25, w - 24, 50);
      c.fillStyle = '#ffd166';
      c.font = '24px Consolas, monospace';
      c.fillText(dos(r.hora.getHours()) + ':' + dos(r.hora.getMinutes()), col[0], y);
      c.fillStyle = r.tarea ? '#c4b5fd' : '#e2e8f0';
      c.font = '21px Verdana, sans-serif';
      c.fillText(corto(r.origen, 26), col[1], y);
      c.fillStyle = '#e2e8f0';
      c.fillText(corto(r.agente, 22), col[2], y);
      c.fillStyle = r.tono === 'ok' ? '#3ddc84' : r.tono === 'mal' ? '#ff6b6b' : '#ffd166';
      c.fillText(corto(r.estado, 22), col[3], y);
    });
    c.fillStyle = '#5b6b85';
    c.font = '15px Verdana, sans-serif';
    c.fillText('For privacy, the board never shows question texts or who asks them. Synthetic demo data.', 24, h - 20);
    this.tablon.tex.needsUpdate = true;
    return true;
  };

  /** Monitor de la sala de servidores: consultas, en curso y errores por fuente desde que se abrió la vista. */
  Oficina.prototype.monitorFuentes = function (x, z, rotY) {
    var g = new this.T.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.escena.add(g);
    this.monitor = { tex: this.pantallaViva(g, 2.3, 1.294, 1.65, 1024, 576) };
    this.stats = this.stats || {};
    this.pintarMonitor();
  };

  Oficina.prototype.pintarMonitor = function () {
    if (!this.monitor) return false;
    var c = this.monitor.tex.image.getContext('2d'), w = 1024, h = 576, st = this.stats, max = 1, self = this;
    var firma = ORDEN.map(function (k) { var s = st[k] || {}, rk = self.racks && self.racks[k]; return [s.n, s.err, rk && rk.ocupado ? 1 : 0].join('~'); }).join('|');
    if (this.monitor.firma === firma) return false;   // nada nuevo que pintar
    this.monitor.firma = firma;
    ORDEN.forEach(function (k) { if (st[k]) max = Math.max(max, st[k].n); });
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = '#0b1220';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff';
    c.font = '700 32px Verdana, sans-serif';
    c.fillText('Data sources', 24, 40);
    c.fillStyle = '#7f8ea8';
    c.font = '17px Verdana, sans-serif';
    c.fillText('Queries since you opened the view', 330, 42);
    ORDEN.forEach(function (k, i) {
      var f = FUENTES[k], s = st[k] || { n: 0, curso: 0, err: 0 }, y = 96 + i * 47, rk = self.racks && self.racks[k];
      c.fillStyle = f.color;
      c.fillRect(24, y - 15, 10, 30);
      c.fillStyle = '#e2e8f0';
      c.font = '600 21px Verdana, sans-serif';
      c.fillText(corto(f.nombre, 14), 48, y);
      c.fillStyle = 'rgba(255,255,255,.08)';
      c.fillRect(300, y - 11, 470, 22);
      c.fillStyle = f.color;
      c.fillRect(300, y - 11, 470 * s.n / max, 22);
      c.textAlign = 'right';
      c.fillStyle = '#e2e8f0';
      c.font = '700 22px Consolas, monospace';
      c.fillText(String(s.n), 840, y);
      c.textAlign = 'left';
      c.font = '17px Verdana, sans-serif';
      if (rk && rk.ocupado) { c.fillStyle = '#ffd166'; c.fillText('● querying', 860, y); }
      else if (s.err) { c.fillStyle = '#ff6b6b'; c.fillText(s.err + ' no data', 860, y); }
      else { c.fillStyle = '#3ddc84'; c.fillText('● online', 860, y); }
    });
    this.monitor.tex.needsUpdate = true;
    return true;
  };

  /** Apunta cada evento en el tablón y en las estadísticas de fuentes (al llegar, sin esperar a la animación). */
  Oficina.prototype.anotar = function (e) {
    var r = this.registro || (this.registro = []), x = null, i;
    for (i = 0; i < r.length; i++) if (r[i].id === e.id) { x = r[i]; break; }
    if (!x) {
      x = { id: e.id, hora: new Date((e.t || Date.now() / 1000) * 1000), origen: 'Question', agente: 'IBIA', estado: 'In progress', tono: '' };
      r.unshift(x);
      if (r.length > 12) r.pop();
    }
    var fu = FUENTES[e.fuente] ? FUENTES[e.fuente].nombre : (e.conector || e.fuente || 'data');
    var st = this.stats || (this.stats = {}), s = e.fuente ? (st[e.fuente] || (st[e.fuente] = { n: 0, curso: 0, err: 0 })) : null;
    switch (e.fase) {
      case 'inicio':
        x.tarea = e.origen === 'tarea';
        x.origen = x.tarea ? 'Task «' + (e.tarea || '') + '»' : 'Question' + (e.dep ? ' · ' + e.dep : '');
        x.estado = x.tarea ? 'Triggered' : 'Received';
        break;
      case 'memoria': x.estado = 'Checking memory'; break;
      case 'piensa': x.estado = 'Thinking…'; break;
      case 'agente': x.agente = e.agente || 'IBIA'; x.estado = 'Assigned'; break;
      case 'herramienta': x.estado = 'Querying ' + fu; if (s) { s.n++; s.curso++; } break;
      case 'dato':
        x.estado = (e.ok === false ? 'No data from ' : 'Data from ') + fu;
        if (s) { s.curso = Math.max(0, s.curso - 1); if (e.ok === false) s.err++; }
        break;
      case 'fin':
        x.estado = e.bloqueado ? 'Blocked (permissions)' : (e.ok === false ? 'Unresolved' : 'Answered') + (e.ms ? ' · ' + (e.ms / 1000).toFixed(1) + ' s' : '');
        x.tono = e.ok === false ? 'mal' : 'ok';
        break;
    }
    this.sucio = true;
  };

  /** Repinta las pantallas vivas: una pasada como mucho dos veces por segundo (y cada 20 s por la hora). En cada fotograma se
     repinta como mucho una (subir varias texturas grandes a la vez da un tirón); las que no han cambiado no cuentan. */
  Oficina.prototype.repintar = function (t) {
    if (t - (this.tHora || 0) > 20) { this.tHora = t; this.sucio = true; }
    if (this.sucio && t - (this.tPinta || 0) >= .5) {
      this.sucio = false;
      this.tPinta = t;
      this.colaPinta = this.oficinas.concat(['tablon', 'monitor']);
    }
    var cola = this.colaPinta, x;
    while (cola && cola.length) {
      x = cola.shift();
      if (x === 'tablon' ? this.pintarTablon() : x === 'monitor' ? this.pintarMonitor() : this.pintarPanel(x)) break;
    }
  };

  /* ---------- Atrezo temático de cada área (franja libre junto a la mampara izquierda, bajo para no tapar las mesas) ---------- */
  Oficina.prototype.decorar = function (o) {
    var T = this.T, g = new T.Group();
    // Marco local: x a lo largo de la mampara (±1,8 m), z hacia el centro de la oficina (de -,6 a ,7)
    g.position.set(o.x0 + .75, 0, o.fila * (PASILLO + 2.35));
    g.rotation.y = Math.PI / 2;
    this.escena.add(g);
    var fn = { it: this.decoIT, id: this.decoID, op: this.decoOP, adm: this.decoADM, cal: this.decoCAL, ctl: this.decoCTL, rrhh: this.decoRRHH, com: this.decoCOM }[areaDe(o.area).tema] || this.decoOtros;
    fn.call(this, g, o);
  };

  /** Matraz Erlenmeyer de vidrio con líquido de color (geometrías compartidas). */
  Oficina.prototype.matraz = function (g, x, z, color, k) {
    var T = this.T;
    if (!this.geos.matraz) {
      var v = function (a, b) { return new T.Vector2(a, b); };
      this.geos.matraz = new T.LatheGeometry([v(0, 0), v(.075, 0), v(.08, .012), v(.035, .13), v(.02, .16), v(.02, .21), v(.026, .215)], 18);
      this.geos.liquido = new T.LatheGeometry([v(0, .002), v(.072, .002), v(.075, .012), v(.052, .07), v(0, .07)], 18);
    }
    var vidrio = this.mats.vidrio || (this.mats.vidrio = new T.MeshStandardMaterial({ color: '#eaf6ff', transparent: true, opacity: .32, roughness: .04, depthWrite: false }));
    var m = new T.Mesh(this.geos.matraz, vidrio), l = new T.Mesh(this.geos.liquido, this.mat(color, { emissive: color, emissiveIntensity: .35, roughness: .2 }));
    [m, l].forEach(function (p) { p.position.set(x, .91, z); p.scale.setScalar(k || 1); g.add(p); });
    l.renderOrder = -1;
  };

  /** Botella de producto (detergente) con tapón: cuerpo de color, etiqueta blanca. */
  Oficina.prototype.botella = function (g, x, y, z, color) {
    this.cilindro(g, .045, .05, .2, this.mat(color, { roughness: .35 }), x, y + .1, z, 12);
    this.cilindro(g, .051, .051, .08, '#f4f4f0', x, y + .09, z, 12);
    this.cilindro(g, .02, .03, .04, '#ffffff', x, y + .22, z, 10);
  };

  /** Caja de cartón con el logo impreso (textura compartida que se completa al cargar el logo). */
  Oficina.prototype.cajaCarton = function (g, w, h, d, x, y, z, ry) {
    var T = this.T;
    if (!this.mats.carton) {
      var tex = this.texAmb('carton');
      this.mats.carton = new T.MeshStandardMaterial({ map: tex, roughness: .9 });
      this.conLogo(function (img) {
        var c = tex.image.getContext('2d'), lw = 130, lh = lw * 181 / 575;
        c.globalAlpha = .85;
        c.drawImage(img, 256 - lw - 14, 192 - lh - 18, lw, lh);
        c.globalAlpha = 1;
        tex.needsUpdate = true;
      });
    }
    var m = this.caja(g, w, h, d, this.mats.carton, x, y + h / 2, z);
    m.rotation.y = ry || 0;
    return m;
  };

  /** Palé de madera (tablas y tacos). */
  Oficina.prototype.pale = function (g, x, z) {
    var madera = this.mat('#c8a06a', { tex: 'madera', roughness: .8 });
    [-.45, 0, .45].forEach(function (dx) { this.caja(g, .1, .1, .8, madera, x + dx, .05, z); }, this);
    [-.33, -.11, .11, .33].forEach(function (dz) { this.caja(g, 1.2, .03, .14, madera, x, .115, z + dz); }, this);
  };

  // I+D: laboratorio (bancada con matraces de colores, microscopio y balanza)
  Oficina.prototype.decoID = function (g) {
    var blanco = this.mat('#eef0f2', { roughness: .5 }), resina = this.mat('#2b2f36', { roughness: .25 });
    this.caja(g, 3.2, .86, .6, blanco, 0, .43, -.25);
    this.caja(g, 3.3, .05, .7, resina, 0, .885, -.25);
    [-1.2, -.4, .4, 1.2].forEach(function (x) { this.lote('oscuro', g, x, .62, .06, .2, .02, .02); }, this);
    [[-1.4, '#4cc9f0'], [-1.18, '#f72585', .8], [-.95, '#80ed99', 1.1], [.95, '#ffd166', .9], [1.2, '#4cc9f0', .75], [1.42, '#c77dff']].forEach(function (p) {
      this.matraz(g, p[0], -.3 + (p[2] ? .08 : 0), p[1], p[2] || 1);
    }, this);
    // Microscopio
    var gris = this.mat('#d9dde3', { roughness: .3 }), negro = this.mat('#22262f', { roughness: .4 });
    this.caja(g, .2, .03, .26, gris, .2, .925, -.3);
    this.caja(g, .05, .26, .05, gris, .2, 1.04, -.4);
    this.caja(g, .14, .02, .14, negro, .2, 1.0, -.27);
    var tubo = this.cilindro(g, .025, .03, .2, negro, .2, 1.18, -.33, 10);
    tubo.rotation.x = .5;
    // Balanza de precisión con su vitrina
    this.caja(g, .26, .08, .28, gris, -.35, .95, -.28);
    var vitrina = new this.T.Mesh(new this.T.BoxGeometry(.22, .2, .22), this.mats.vidrio);
    vitrina.position.set(-.35, 1.09, -.28);
    g.add(vitrina);
    this.lote('papel', g, .65, .912, -.15, .21, .004, .3, .2);
    this.sombra(g, 3.7, 1.2, 0, -.25);
  };

  // Operaciones: palés con cajas de producto, transpaleta naranja y cono de seguridad
  Oficina.prototype.decoOP = function (g) {
    this.pale(g, -.9, -.1);
    var y = .13;
    for (var n = 0; n < 2; n++) {
      [-.3, .3].forEach(function (dx) { [-.2, .2].forEach(function (dz) { this.cajaCarton(g, .56, .38, .38, -.9 + dx, y, -.1 + dz, (Math.random() - .5) * .06); }, this); }, this);
      y += .38;
    }
    this.pale(g, .65, -.1);
    var colores = [MARCA.azul, MARCA.naranja, '#27AE60'];
    for (var i = 0; i < 12; i++) this.botella(g, .3 + (i % 4) * .22, .13, -.35 + Math.floor(i / 4) * .25, colores[i % 3]);
    // Transpaleta
    var naranja = this.mat('#e8740c', { roughness: .4 });
    [-.13, .13].forEach(function (dz) { this.caja(g, 1.1, .05, .16, naranja, 1.05, .06, .55 + dz); }, this);
    this.caja(g, .3, .3, .5, naranja, 1.72, .2, .55);
    var mango = this.cilindro(g, .02, .02, .9, '#2b303b', 1.9, .7, .55, 6);
    mango.rotation.z = -.35;
    // Cono
    var cono = new this.T.Mesh(new this.T.ConeGeometry(.12, .4, 14), this.mat('#ff6b1a', { roughness: .5 }));
    cono.position.set(-1.65, .2, .45);
    cono.castShadow = true;
    g.add(cono);
    this.cilindro(g, .09, .095, .05, '#f4f4f0', -1.65, .2, .45, 14);
    this.sombra(g, 3.8, 1.4, 0, 0);
  };

  // IT: armario de red con luces, cajas de material y una bobina de cable
  Oficina.prototype.decoIT = function (g) {
    var T = this.T;
    this.caja(g, .62, 1.2, .62, '#23262c', -1.1, .6, -.2);
    var frente = new T.Mesh(this.geos.plano || (this.geos.plano = new T.PlaneGeometry(1, 1)), this.mat('#ffffff', { tex: 'rackFrente', roughness: .45 }));
    frente.scale.set(.52, 1.08, 1);
    frente.position.set(-1.1, .62, .115);
    g.add(frente);
    this.ledsDeco = this.ledsDeco || [];
    for (var i = 0; i < 6; i++) {
      var l = new T.Mesh(new T.BoxGeometry(.025, .025, .01), new T.MeshStandardMaterial({ color: '#3ddc84', emissive: '#3ddc84', emissiveIntensity: .8 }));
      l.position.set(-.86, .2 + i * .16, .12);
      g.add(l);
      this.ledsDeco.push({ m: l, f: Math.random() * 6, v: 3 + Math.random() * 9 });
    }
    this.cajaCarton(g, .5, .35, .4, -.25, 0, -.25, .1);
    this.cajaCarton(g, .45, .3, .36, -.22, .35, -.25, -.15);
    this.cajaCarton(g, .6, .4, .1, .45, 0, -.45, 0);                         // caja de un monitor, de pie
    var bobina = new T.Mesh(new T.TorusGeometry(.17, .07, 10, 20), this.mat('#2E86DE', { roughness: .5 }));
    bobina.position.set(.6, .1, .1);
    bobina.rotation.x = Math.PI / 2;
    bobina.castShadow = true;
    g.add(bobina);
    this.sombra(g, 3, 1.3, -.3, -.2);
  };

  // Administración: fotocopiadora multifunción, archivadores y torres de carpetas
  Oficina.prototype.decoADM = function (g) {
    var claro = this.mat('#e6e8eb', { roughness: .45 }), oscuro = this.mat('#4a515c', { roughness: .4 });
    this.caja(g, .7, .82, .62, claro, -1, .41, -.2);
    this.caja(g, .7, .12, .55, oscuro, -1, .88, -.22);
    this.caja(g, .2, .02, .12, this.mat('#7fd1ff', { emissive: '#7fd1ff', emissiveIntensity: .5 }), -.82, .95, .02);
    [.25, .42, .6].forEach(function (y) { this.caja(g, .62, .02, .02, '#9aa1ad', -1, y, .115); }, this);
    this.caja(g, .5, .72, .55, this.mat('#8e969f', { roughness: .45 }), .1, .36, -.25);
    [.22, .5].forEach(function (y) { this.caja(g, .18, .025, .03, '#2b303b', .1, y, .04); }, this);
    var colores = ['#2E86DE', '#c0392b', '#27AE60', MARCA.naranja, '#8E44AD'];
    for (var i = 0; i < 8; i++) this.lote('libro', g, -.07 + i * .05, .86, -.25, .045, .26, .3, 0, colores[i % 5]);
    this.caja(g, .45, .55, .45, this.mat('#3a3f47', { roughness: .35, metalness: .4 }), .95, .275, -.25);   // caja fuerte
    this.cilindro(g, .05, .05, .02, '#c9ced6', .95, .32, -.02, 12).rotation.x = Math.PI / 2;
    this.sombra(g, 3, 1.2, 0, -.2);
  };

  // Calidad: mesa de inspección con lupa de aro, botellas de muestra, portapapeles y cajas OK / No OK
  Oficina.prototype.decoCAL = function (g) {
    var blanco = this.mat('#f2f3f5', { roughness: .4 }), acero = this.mat('#c9ced6', { roughness: .3, metalness: .5 });
    this.caja(g, 1.8, .04, .7, blanco, -.4, .78, -.2);
    [[-1.25, -.5], [.45, -.5], [-1.25, .1], [.45, .1]].forEach(function (p) { this.caja(g, .04, .76, .04, acero, p[0], .38, p[1]); }, this);
    var colores = [MARCA.azul, MARCA.naranja, '#27AE60', '#8E44AD', MARCA.azul];
    colores.forEach(function (c, i) { this.botella(g, -1.1 + i * .2, .8, -.35, c); }, this);
    // Lupa con aro iluminado
    this.cilindro(g, .015, .015, .5, acero, .25, 1.05, -.45, 6).rotation.z = .5;
    var aro = new this.T.Mesh(new this.T.TorusGeometry(.09, .018, 8, 20), this.mat('#ffffff', { emissive: '#e8f4ff', emissiveIntensity: .9 }));
    aro.position.set(.1, 1.26, -.32);
    aro.rotation.x = -Math.PI / 2 + .3;
    g.add(aro);
    this.caja(g, .24, .01, .32, '#8a5a3c', -.15, .805, -.05);              // portapapeles
    this.lote('papel', g, -.15, .812, -.05, .2, .004, .28);
    // Cajas OK (verde) y No OK (roja)
    [['#27AE60', .9], ['#d63a2f', 1.45]].forEach(function (p) {
      this.caja(g, .45, .3, .35, this.mat(p[0], { roughness: .6 }), p[1], .15, -.2);
      this.caja(g, .4, .02, .3, '#ffffff', p[1], .31, -.2);
    }, this);
    this.sombra(g, 3.5, 1.2, 0, -.2);
  };

  // Controlling: mesa redonda de reunión con portátil y dos sillas
  Oficina.prototype.decoCTL = function (g) {
    var madera = this.mat('#c89462', { tex: 'madera', roughness: .5 });
    this.cilindro(g, .5, .5, .04, madera, -.4, .74, 0, 24);
    this.cilindro(g, .05, .05, .72, '#9aa1ad', -.4, .37, 0, 8);
    this.cilindro(g, .25, .25, .03, '#2b303b', -.4, .015, 0, 16);
    this.caja(g, .34, .02, .24, '#2b303b', -.45, .77, .05);
    var tapa = this.caja(g, .34, .22, .015, '#2b303b', -.45, .88, -.07);
    tapa.rotation.x = -.25;
    var tapiz = this.mat(MARCA.azul, { tex: 'tela', roughness: .95 });
    [[.45, 0, -Math.PI / 2], [-.4, .85, Math.PI]].forEach(function (s) {
      var sg = new this.T.Group();
      sg.position.set(s[0], 0, s[1]);
      sg.rotation.y = s[2];
      g.add(sg);
      this.caja(sg, .45, .06, .45, tapiz, 0, .45, 0);
      this.caja(sg, .45, .45, .06, tapiz, 0, .7, -.22);
      this.cilindro(sg, .025, .025, .42, '#9aa1ad', 0, .22, 0, 6);
    }, this);
    this.planta(1.2, 0, false, g);
    this.sombra(g, 2.2, 2.2, -.4, .2);
  };

  // RRHH: rincón de acogida con dos butacas, mesita, alfombra y kits de bienvenida
  Oficina.prototype.decoRRHH = function (g) {
    var alfombra = this.mat('#ffffff', { tex: 'alfombra', roughness: .95 });
    var a = new this.T.Mesh(this.geos.plano || (this.geos.plano = new this.T.PlaneGeometry(1, 1)), alfombra);
    a.scale.set(2.2, 1.3, 1);
    a.rotation.x = -Math.PI / 2;
    a.position.set(-.3, .012, .05);
    a.receiveShadow = true;
    g.add(a);
    [[-1, MARCA.naranja], [.4, '#2a9d8f']].forEach(function (p) {
      var tela = this.mat(p[1], { tex: 'tela', roughness: .95 });
      this.caja(g, .62, .3, .6, tela, p[0], .22, -.15);
      this.caja(g, .62, .45, .14, tela, p[0], .5, -.4);
      [-1, 1].forEach(function (l) { this.caja(g, .12, .38, .6, tela, p[0] + l * .31, .3, -.15); }, this);
      this.sombra(g, .9, .9, p[0], -.15);
    }, this);
    this.cilindro(g, .26, .26, .04, this.mat('#c89462', { tex: 'madera', roughness: .5 }), -.3, .42, .2, 20);
    this.cilindro(g, .04, .04, .4, '#2b303b', -.3, .2, .2, 8);
    this.cilindro(g, .05, .045, .1, this.matTaza(), -.25, .49, .2, 12);
    [0, 1, 2].forEach(function (i) {
      this.caja(g, .32, .2, .26, '#ffffff', 1.25, .1 + i * .2, -.25 + (i % 2) * .04);
      this.caja(g, .33, .03, .27, MARCA.naranja, 1.25, .1 + i * .2, -.25 + (i % 2) * .04);
    }, this);
  };

  // Comercial: expositor de producto (lineal de supermercado con botellas de colores) y un atril con un gráfico de ventas que sube
  Oficina.prototype.decoCOM = function (g) {
    var blanco = this.mat('#f4f5f7', { roughness: .45 }), gris = this.mat('#9aa1ad', { roughness: .4, metalness: .3 });
    // Lineal: tres baldas con botellas
    this.caja(g, 1.6, 1.25, .08, blanco, -.7, .625, -.5);
    var colores = [MARCA.azul, MARCA.naranja, '#27AE60', '#8E44AD', '#E74C3C'];
    [.12, .5, .88].forEach(function (y, fila) {
      this.caja(g, 1.6, .03, .38, gris, -.7, y, -.32);
      for (var i = 0; i < 7; i++) this.botella(g, -1.38 + i * .22, y + .015, -.3, colores[(i + fila) % colores.length]);
    }, this);
    // Atril con gráfico de barras que sube (y su flecha)
    this.cilindro(g, .03, .03, 1.1, '#2b303b', .75, .55, -.1, 8);
    this.caja(g, .7, .5, .04, blanco, .75, 1.25, -.1);
    [.12, .2, .3, .42].forEach(function (h, i) {
      this.caja(g, .09, h, .02, this.mat(i === 3 ? MARCA.naranja : MARCA.azul, { roughness: .5 }), .52 + i * .15, 1.04 + h / 2, -.075);
    }, this);
    this.sombra(g, 3.2, 1.2, 0, -.2);
  };

  Oficina.prototype.decoOtros = function (g) {
    this.planta(0, 0, false, g);
  };

  /* ---------- Agentes ---------- */
  /** Muñeco tipo Lego con el diseño del agente (av, de IbiaAvatar.normalizar): piel, cara impresa, ojos, gafas, pelo, barba, ropa
     impresa en el torso, corbata, mangas, pantalón, calzado y accesorio. Sin av, el de siempre (traje y gorra del color del agente).
     Apagado (no activo): las mismas formas, en gris. Todo es plástico liso (color por instancia) salvo el torso (una textura por
     diseño) y la cara (una por dibujo: la piel va por instancia), así que se instancia igual que antes (instanciarAgentes). */
  Oficina.prototype.minifig = function (color, activo, av) {
    var T = this.T, self = this;
    var gris = !activo;
    av = av || avatarDeSiempre(color);
    var col = function (h) { return gris ? apagado(h) : h; };
    var cPiel = gris ? '#d8d2b8' : av.piel;   // apagado: la piel beis de siempre (la ropa y el pelo, en gris)
    var cBrazo = col(av.ropa === 'bata' ? '#f4f6f8' : av.ropa_color);
    var cPierna = col(av.pantalon_color);
    var cZapato = col(av.calzado_color);
    var lego = { plastico: 1 };
    var liso = function (h) { return self.mat(h, lego); };
    var m = { root: vivo(new T.Group()), cuerpo: new T.Group(), piernas: [], brazos: [], ojos: [] };
    var marcar = function (o) { o.traverse(function (x) { if (x.isMesh) { x.castShadow = true; x.userData.muneco = m; } }); return o; };
    m.root.add(m.cuerpo);
    this.escena.add(m.root);
    this.cajaLego(m.cuerpo, .34, .08, .2, liso(cPierna), 0, .41, 0);
    // Juntas oscuras entre piezas: torso/cadera y cadera/piernas
    var junta = this.mat('#12151a');
    this.caja(m.cuerpo, .345, .014, .205, junta, 0, .452, 0);
    this.caja(m.cuerpo, .33, .012, .19, junta, 0, .372, 0);
    [-1, 1].forEach(function (l) {
      var p = new T.Group();
      p.position.set(l * .087, .38, 0);
      m.cuerpo.add(p);
      self.cajaLego(p, .145, .32, .2, liso(cPierna), 0, -.17, 0);       // .145 de ancho: queda una raja entre piernas
      // Calzado: la pieza del pie (zapatos); zapatillas con suela clara; botas con caña y suela de goma
      self.cajaLego(p, .145, .06, .25, liso(cZapato), 0, -.35, .025);
      // (la suela y la caña no arrojan sombra: ya la dan la pierna y el pie)
      if (av.calzado === 'zapatillas') self.cajaLego(p, .15, .022, .256, liso(col(hexLum(av.calzado_color) > .7 ? '#c9ced6' : '#f4f6f8')), 0, -.372, .026).geometry.userData.sinSombra = true;
      if (av.calzado === 'botas') {
        self.cajaLego(p, .152, .11, .21, liso(cZapato), 0, -.29, 0).geometry.userData.sinSombra = true;
        self.cajaLego(p, .15, .022, .256, liso(col('#1c1b1a')), 0, -.372, .026).geometry.userData.sinSombra = true;
      }
      m.piernas.push(p);
    });
    // Torso con la ropa impresa (camiseta, polo, camisa, traje, sudadera, bata o chaleco) y la corbata si la lleva
    var corbata = !!av.corbata && /^(traje|camisa|bata|chaleco)$/.test(av.ropa);
    var texTorso = [av.ropa, col(av.ropa_color), corbata ? 1 : 0, col(av.corbata_color)].join('|');
    var torso = new T.Mesh(new T.CylinderGeometry(.17, .23, .36, 4), this.mat('#ffffff', { plastico: 'torso', tex: texTorso }));
    torso.rotation.y = Math.PI / 4;
    torso.scale.set(1, 1, .58);
    torso.position.y = .63;
    m.cuerpo.add(torso);
    // Logo de IBIA en el pecho, como chapa pegada al torso (a un lado de la corbata); azul sobre la bata blanca; el chaleco no lleva
    if (av.ropa !== 'chaleco') {
      var chapa = !gris && hexLum(av.ropa === 'bata' ? '#f4f6f8' : av.ropa_color) > .8 ? '#0057B8' : '#ffffff';
      var logo = new T.Mesh(new T.CircleGeometry(.032, 16), this.mat(chapa, { emissive: chapa, emissiveIntensity: .2 }));
      logo.position.set(-.065, .71, .081);
      logo.rotation.x = -.07;
      m.cuerpo.add(logo);
    }
    var mangaCorta = /^(camiseta|polo)$/.test(av.ropa);
    [-1, 1].forEach(function (l) {
      var b = new T.Group();
      b.position.set(l * .2, .76, 0);
      b.rotation.z = l * .1;
      b.userData.lado = l;
      m.cuerpo.add(b);
      if (mangaCorta) {
        // Manga corta: la manga del color de la ropa y el antebrazo con la piel (las dos sobre el mismo eje del brazo)
        var manga = self.cilindro(b, .057, .06, .11, liso(cBrazo), 0, -.046, .01, 10);
        manga.rotation.x = .12;
        var antebrazo = self.cilindro(b, .049, .054, .175, liso(cPiel), 0, -.185, -.007, 10);
        antebrazo.rotation.x = .12;
      } else {
        var brazo = self.cilindro(b, .055, .06, .28, liso(cBrazo), 0, -.13, 0, 10);
        brazo.rotation.x = .12;
      }
      // Mano en «C» con la abertura hacia delante
      var mano = new T.Mesh(self.geos.mano || (self.geos.mano = new T.TorusGeometry(.05, .026, 8, 14, Math.PI * 1.45)), liso(cPiel));
      mano.position.set(0, -.3, .03);
      mano.rotation.set(0, -Math.PI / 2, Math.PI * .275);
      b.add(mano);
      m.brazos.push(b);
    });
    // Taza (en la mano derecha, solo en la cafetería)
    m.taza = new T.Group();
    this.cilindro(m.taza, .05, .045, .1, this.matTaza(), 0, 0, 0, 12);
    this.cilindro(m.taza, .042, .042, .005, '#6b3e22', 0, .05, 0, 10);
    m.taza.position.set(0, -.32, .08);
    m.taza.visible = false;
    m.brazos[1].add(m.taza);
    var cab = m.cabeza = new T.Group();
    cab.position.y = .82;
    cab.scale.setScalar(1.12);                       // cabeza algo mayor para que la cara se lea de lejos
    m.cuerpo.add(cab);
    this.cilindro(cab, .06, .06, .04, liso(cPiel), 0, .01, 0, 10);
    // Cabeza con cejas, boca y mejillas impresas (y los ojos alegres o el guiño); los ojos de puntos son piezas aparte (parpadean)
    var impresos = /^(alegres|guino|pestanas)$/.test(av.ojos) ? av.ojos : '';
    var texCara = av.cejas === 'normales' && av.boca === 'sonrisa' && !impresos ? '' : [av.cejas, av.boca, impresos].join('|');
    var cara = new T.Mesh(this.geoCabeza(), this.mat(cPiel, { plastico: 'cara', tex: texCara }));
    cara.position.y = .02;
    cab.add(cara);
    var negro = this.mat('#000000', { roughness: .2 });
    var brillo = this.mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: .6 });
    var grandes = av.ojos === 'grandes';
    var geoOjo = grandes ? this.geos.ojoGrande || (this.geos.ojoGrande = new T.SphereGeometry(.021, 12, 8)) : this.geos.ojo || (this.geos.ojo = new T.SphereGeometry(.024, 12, 8));
    var geoBrillo = this.geos.brillo || (this.geos.brillo = new T.SphereGeometry(.007, 6, 4));
    [-1, 1].forEach(function (l) {
      if (av.ojos === 'alegres' || (av.ojos === 'guino' && l > 0)) return;   // impresos en la cara
      var o = new T.Mesh(geoOjo, negro);
      o.position.set(l * .048, .163, .108);
      o.scale.z = .45;                               // casi plano, como tinta sobre la cabeza
      var b = new T.Mesh(geoBrillo, brillo);         // reflejo del ojo (parpadea con él)
      b.position.set(.008, .009, .02);
      o.add(b);
      if (grandes) {
        // Ojos grandes: el blanco alrededor va pegado al ojo (parpadea con él)
        var blanco = new T.Mesh(self.geos.ojoBlanco || (self.geos.ojoBlanco = new T.CircleGeometry(.038, 20)), liso(col('#ffffff')));
        blanco.position.set(0, 0, .012);
        blanco.rotation.y = l * .4;
        o.add(blanco);
      }
      cab.add(o);
      m.ojos.push(o);
    });
    // Pelo, barba, gafas y accesorio: cada variante es UNA geometría fundida (fundida): una malla por agente y una llamada de
    // dibujo por variante, sin sombra (en la sombra no se notan)
    var g = this.geosPelo(), cubre = av.accesorio === 'gorra' || av.accesorio === 'casco';
    var poner = function (geo, mat) { var o = new T.Mesh(geo, mat); o.position.copy(geo.userData.centro); cab.add(o); return o; };
    // Gafas: dos aros (redondos o cuadrados), puente y patillas; las de sol, con cristales oscuros
    if (av.gafas && av.gafas !== 'ninguna') {
      var aros = av.gafas === 'cuadradas' ? 'cuadradas' : 'redondas';
      poner(this.fundida('gafas:' + aros, function (add) {
        [-1, 1].forEach(function (l) {
          if (aros === 'cuadradas') add(g.aroCuadrado, l * .05, .165, .121, 0, l * .38, Math.PI / 4);
          else add(g.aro, l * .05, .165, .121, 0, l * .38, 0);
          add(g.patilla, l * .094, .168, .07, 0, -l * .3, 0);
        });
        add(g.puente, 0, .168, .125);
      }), liso(col('#1c1b1a')));
      if (av.gafas === 'sol') {
        poner(this.fundida('gafas:cristales', function (add) {
          [-1, 1].forEach(function (l) { add(g.cristal, l * .05, .165, .1195, 0, l * .38, 0); });
        }), liso(col('#15181d')));
      }
    }
    // Barba (debajo de la boca, que sigue a la vista): casquete redondeado de la boca a la barbilla, con bigote; la larga acaba en
    // punta sobre el pecho. O solo bigote, o solo perilla
    if (av.barba && av.barba !== 'ninguna') {
      poner(this.fundida('barba:' + av.barba, function (add) {
        if (av.barba === 'corta' || av.barba === 'larga') add(g.barba, 0, .105, 0, 0, 0, 0, 1, .95, 1);
        if (av.barba === 'larga') add(g.barbaLarga, 0, -.04, .082, 0, 0, 0, 1, 1, .6);
        if (av.barba === 'perilla') add(g.perilla, 0, .078, .117);
        else add(g.bigote, 0, .131, .119);
      }), liso(col(av.barba_color)));
    }
    // Pelo (bajo la gorra o el casco solo asoma lo de atrás); la espiga solo se ve sin pelo ni gorro, como en Lego
    if (av.pelo !== 'calvo' && !(av.pelo === 'rapado' && cubre)) {
      poner(this.fundida('pelo:' + av.pelo + (cubre ? ':gorro' : ''), function (add) {
        if (av.pelo === 'rapado') { add(g.rapado, 0, .222, 0, 0, 0, 0, 1, .5, 1); return; }
        if (!cubre) add(g.cupula, 0, .222, 0, 0, 0, 0, 1, .58, 1);
        if (av.pelo === 'largo') add(g.melena, 0, .087, 0);
        else add(g.nuca, 0, .147, 0);
        if (av.pelo === 'coleta') add(g.coleta, 0, .11, -.165, .35, 0, 0);
        if (av.pelo === 'mono' && !cubre) add(g.mono, 0, .305, -.035);
        if (av.pelo === 'rizado') g.rizos.forEach(function (p) { if (!cubre || p[1] < .19) add(g.rizo, p[0], p[1], p[2]); });
      }), liso(col(av.pelo === 'rapado' ? hexMezcla(av.pelo_color, av.piel, .3) : av.pelo_color)));
    }
    if (av.pelo === 'calvo' && !cubre) this.cilindro(cab, .048, .048, .05, liso(cPiel), 0, .315, 0, 16);
    // Accesorio: gorra con visera, casco de obra (casquete, ala y cresta) o auriculares con micro
    if (av.accesorio === 'gorra' || av.accesorio === 'casco' || av.accesorio === 'auriculares') {
      poner(this.fundida('accesorio:' + av.accesorio, function (add) {
        if (av.accesorio === 'gorra') {
          add(g.gorra, 0, .21, 0, 0, 0, 0, 1, .75, 1);
          add(g.visera, 0, .22, .15, -.15, 0, 0);
        } else if (av.accesorio === 'casco') {
          add(g.casco, 0, .205, 0, 0, 0, 0, 1, .8, 1);
          add(g.ala, 0, .205, 0);
          add(g.cresta, 0, .205, 0, 0, Math.PI / 2, 0, 1, .8, 1);
        } else {
          add(g.diadema, 0, .155, 0);
          [-1, 1].forEach(function (l) { add(g.auricular, l * .138, .155, 0, 0, 0, Math.PI / 2); });
          var dir = new T.Vector3(.07, -.055, .115), desde = new T.Vector3(-.135, .14, .02);
          var micro = add(g.micro, desde.x + dir.x / 2, desde.y + dir.y / 2, desde.z + dir.z / 2);
          micro.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
          add(g.puntaMicro, desde.x + dir.x, desde.y + dir.y, desde.z + dir.z);
        }
      }), liso(col(av.accesorio_color)));
    }
    marcar(m.root);
    m.amp = 0; m.fase = Math.random() * 6; m.parpadeo = 1 + Math.random() * 3; m.semilla = Math.random() * 10; m.sorbo = Math.random() * 4;
    return m;
  };

  /** Geometría fundida de varias piezas (una variante de pelo, barba, gafas o accesorio), creada una sola vez por clave: el muñeco
     la lleva como una sola malla, así que se instancia con una llamada de dibujo por variante. construir(add) añade las piezas con
     add(geo, x, y, z, rx, ry, rz, sx, sy, sz) (devuelve la malla, por si hay que girarla de otra forma). Va centrada en su caja:
     la malla se coloca en geo.userData.centro. Sin sombra (son detalles de la cabeza: no se notan y cada una costaría una llamada). */
  Oficina.prototype.fundida = function (clave, construir) {
    var T = this.T, k = 'fund:' + clave;
    if (this.geos[k]) return this.geos[k];
    var grupo = new T.Group(), mallas = [], mat = this.mat('#ffffff');
    construir(function (geo, x, y, z, rx, ry, rz, sx, sy, sz) {
      var o = new T.Mesh(geo, mat);
      o.position.set(x || 0, y || 0, z || 0);
      o.rotation.set(rx || 0, ry || 0, rz || 0);
      o.scale.set(sx || 1, sy || 1, sz || 1);
      grupo.add(o);
      mallas.push(o);
      return o;
    });
    grupo.updateMatrixWorld(true);
    var f = fundirGeos(T, mallas, false);
    f.geo.userData.centro = f.centro.clone();
    f.geo.userData.sinSombra = true;
    return (this.geos[k] = f.geo);
  };

  /** Geometrías compartidas del pelo, la barba, las gafas y los accesorios (una sola vez; se funden por variante en fundida). */
  Oficina.prototype.geosPelo = function () {
    if (this.geosP) return this.geosP;
    var T = this.T, G = this.geos, PI = Math.PI, self = this;
    var redondeada = function (w, h, d) { return self.cajaLego(new T.Group(), w, h, d, undefined, 0, 0, 0).geometry; };
    var p = {
      aro: new T.TorusGeometry(.031, .0055, 6, 22),
      aroCuadrado: new T.TorusGeometry(.037, .0055, 4, 4),
      patilla: new T.BoxGeometry(.006, .006, .09),
      puente: new T.BoxGeometry(.04, .006, .006),
      cristal: new T.CircleGeometry(.03, 20),
      barba: new T.SphereGeometry(.13, 22, 8, PI / 2 - 1.15, 2.3, PI / 2, PI * .34),
      barbaLarga: new T.CylinderGeometry(.08, .022, .14, 14),
      perilla: redondeada(.046, .042, .03),
      bigote: redondeada(.07, .018, .022),
      visera: new T.BoxGeometry(.2, .02, .12),
      cupula: G.peloCupula = new T.SphereGeometry(.131, 22, 10, 0, PI * 2, 0, PI / 2),          // la parte de arriba
      rapado: G.peloRapado = new T.SphereGeometry(.1235, 22, 10, 0, PI * 2, 0, PI / 2),
      nuca: G.peloNuca = new T.CylinderGeometry(.128, .128, .15, 22, 1, false, PI / 2 - .35, PI + .7),   // detrás y a los lados, sin tapar la cara
      melena: G.peloMelena = new T.CylinderGeometry(.133, .142, .27, 22, 1, false, PI / 2 - .55, PI + 1.1),
      coleta: G.peloColeta = new T.CylinderGeometry(.036, .026, .17, 10),
      mono: G.peloMono = new T.SphereGeometry(.062, 16, 12),
      rizo: G.peloRizo = new T.SphereGeometry(.043, 10, 8),
      gorra: G.gorra = new T.SphereGeometry(.135, 20, 10, 0, PI * 2, 0, PI / 2),
      casco: G.casco = new T.SphereGeometry(.15, 22, 10, 0, PI * 2, 0, PI / 2),
      ala: G.cascoAla = new T.CylinderGeometry(.19, .19, .016, 28),
      cresta: G.cascoCresta = new T.TorusGeometry(.152, .013, 6, 24, PI),
      diadema: G.diadema = new T.TorusGeometry(.148, .011, 6, 24, PI),
      auricular: G.auricular = new T.CylinderGeometry(.046, .046, .034, 16),
      micro: G.micro = new T.CylinderGeometry(.006, .006, .145, 6),
      puntaMicro: G.puntaMicro = new T.SphereGeometry(.013, 8, 6),
      rizos: []
    };
    // Rizos: anillos de bolitas alrededor de la cabeza; en los de abajo, sin tapar la cara
    [[.3, 0, 1], [.27, .085, 6], [.225, .122, 10], [.17, .134, 9], [.115, .134, 7]].forEach(function (a) {
      for (var i = 0; i < a[2]; i++) {
        var ang = a[2] === 1 ? 0 : (i / a[2]) * PI * 2 + a[0] * 7;
        if (a[0] < .24 && Math.cos(ang) > .3) continue;
        p.rizos.push([Math.sin(ang) * a[1], a[0], Math.cos(ang) * a[1]]);
      }
    });
    return (this.geosP = p);
  };

  Oficina.prototype.crearAgente = function (datos) {
    var nombre = datos.Nombre;
    var o = this.oficinas.filter(function (x) { return x.area === (datos.Area || 'Other'); })[0];
    var activo = (datos.Estado || 'Activo') === 'Activo';
    var mesa = o.mesas.filter(function (m) { return !m.agente; })[0];
    // Aspecto: el diseño del agente (avatar.js, el mismo que el editor del SMA: semilla = su Id). Su color en la Oficina (etiqueta,
    // pantalla, LEDs) es el de su ropa si se lee bien; si es blanco, amarillo claro o casi negro, uno de la paleta
    var av = null;
    if (window.IbiaAvatar) {
      try { av = window.IbiaAvatar.normalizar(datos.Avatar, datos.Id != null ? datos.Id : nombre, null, datos.Area); } catch (e) { av = null; }
    }
    var color = COLORES[Object.keys(this.agentes).length % COLORES.length];
    if (av && hexLum(av.ropa_color) > .12 && hexLum(av.ropa_color) < .72) color = av.ropa_color;
    var a = { nombre: nombre, area: o.area, oficina: o, mesa: mesa, activo: activo, color: color, estado: datos.Estado || 'Activo',
      m: this.minifig(color, activo, av), pos: [0, 0], yaw: 0, ruta: [], vel: ANDA, actividad: '', hueco: null, espera: 0,
      ocupado: 0, consultas: 0, piensa: 0, cabeza: 1.25 };
    mesa.agente = a;
    a.etq = this.etiqueta(corto(nombre, 22), activo ? color : C.gris, !activo);
    this.agentes[nombre] = a;
    if (!activo) { this.sentarEnMesa(a, true); this.pintarPantalla(mesa, 'apagado'); }
    else this.descansar(a, true);
    return a;
  };

  Oficina.prototype.etiqueta = function (texto, color, gris) {
    var el = document.createElement('div');
    el.className = 'ibia-o-etq ibia-o-oculta' + (gris ? ' ibia-o-gris' : '');   // oculta hasta que tenga trabajo
    el.innerHTML = '<i style="width:8px;height:8px;border-radius:50%;background:' + color + '"></i><span class="ibia-o-n">' + esc(texto) + '</span><span class="ibia-o-ico"></span>';
    this.etqs.appendChild(el);
    return { el: el, ico: el.querySelector('.ibia-o-ico'), icoTxt: '', ver: false, hasta: 0 };
  };

  Oficina.prototype.etiquetaFija = function (texto, nodo, altura) {
    var e = this.etiqueta(texto, C.prog);
    this.etiquetas.push({ etq: e, nodo: nodo, altura: altura });
  };

  /* ---------- Movimiento ---------- */
  function zonaDe(self, p) {
    return self.oficinas.filter(function (o) { return p[0] >= o.x0 && p[0] <= o.x1 && Math.abs(p[1]) > PASILLO && Math.sign(p[1]) === o.fila; })[0] || null;
  }

  /** Camino por puertas y carriles de la zona común, para no atravesar paredes. */
  Oficina.prototype.camino = function (desde, hasta) {
    var zd = zonaDe(this, desde), zh = zonaDe(this, hasta), pts = [];
    if (zd && zd === zh) return [hasta];
    if (zd) { pts.push(zd.dentro, zd.fuera); }
    if (zh) {
      var ultimo = pts.length ? pts[pts.length - 1] : desde;
      if (Math.sign(ultimo[1]) !== zh.fila && Math.abs(ultimo[1]) > .5) pts.push([ultimo[0], zh.fila * CARRIL]);
      pts.push(zh.fuera, zh.dentro, hasta);
    } else {
      var desdeZ = (pts.length ? pts[pts.length - 1] : desde)[1];
      var carril = Math.abs(desdeZ) >= CARRIL - .2 ? Math.sign(desdeZ) * CARRIL : (hasta[1] >= 0 ? CARRIL : -CARRIL);
      pts.push([hasta[0], carril], hasta);
    }
    return pts;
  };

  /** Echa a andar (o correr) hacia un punto; devuelve una promesa que se cumple al llegar. */
  Oficina.prototype.ir = function (a, destino, vel, alLlegar) {
    a.ruta = this.camino(a.pos, destino);
    a.vel = vel;
    a.sentado = false;
    a.alLlegar = alLlegar || null;
    a.m.taza.visible = false;
    if (QUIETO) { a.pos = destino.slice(); a.ruta = []; var f = a.alLlegar; a.alLlegar = null; if (f) f(); }
  };

  Oficina.prototype.soltarHueco = function (a) { if (a.hueco) { a.hueco.ocupado = null; a.hueco = null; } };

  /** Sin trabajo: café, mesa, sofá o un paseo (a un hueco libre). */
  Oficina.prototype.descansar = function (a, ya, prefer) {
    if (!a.activo || a.ocupado) return;
    if (a.visita) { this.irAPresentarse(a, ya); return; }   // la visita guiada lo espera junto al cristal de su oficina
    this.soltarHueco(a);
    var libres = this.huecos.filter(function (h) { return !h.ocupado; });
    var tipo = prefer || azar(['cafe', 'cafe', 'mesa', 'mesa', 'sofa', 'paseo']);
    var h = azar(libres.filter(function (x) { return x.tipo === tipo; })) || azar(libres);
    var self = this;
    if (!h) { this.irAMesa(a, ya, 'mesa'); return; }
    h.ocupado = a;
    a.hueco = h;
    a.actividad = 'yendo';
    var llegar = function () {
      a.actividad = h.tipo;
      a.sentado = h.sentado;
      a.altura = h.altura || 0;
      a.yawObjetivo = h.yaw;
      a.pos = h.pos.slice();
      a.dormido = h.tipo === 'sofa' && Math.random() < .4;
      a.m.taza.visible = h.tipo === 'cafe' || h.tipo === 'mesa';
      a.espera = 8 + Math.random() * 14;
    };
    if (ya) { a.pos = h.pos.slice(); a.yaw = h.yaw; llegar(); a.espera = 2 + Math.random() * 12; }
    else this.ir(a, h.pos, ANDA, llegar);
  };

  Oficina.prototype.sentarEnMesa = function (a, dormido) {
    a.pos = a.mesa.asiento.slice();
    a.yaw = a.yawObjetivo = a.mesa.yaw;
    a.sentado = true;
    a.altura = a.mesa.alturaAsiento;
    a.actividad = dormido ? 'duerme' : 'mesa';
    a.dormido = !!dormido;
  };

  /** Ir a su mesa: corriendo si le llaman a trabajar. */
  Oficina.prototype.irAMesa = function (a, ya, motivo) {
    var self = this;
    this.soltarHueco(a);
    a.dormido = false;
    return new Promise(function (listo) {
      var llegar = function () { self.sentarEnMesa(a); a.actividad = motivo === 'trabajo' ? 'trabaja' : 'mesa'; listo(); };
      if (ya || (a.sentado && a.actividad !== 'yendo' && a.pos[0] === a.mesa.asiento[0] && a.pos[1] === a.mesa.asiento[1])) { llegar(); return; }
      a.actividad = 'corre';
      self.ir(a, a.mesa.asiento, motivo === 'trabajo' ? CORRE : ANDA, llegar);
    });
  };

  /* ---------- Rendimiento: fusión de lo fijo, instancias y calidad adaptativa ---------- */
  /** Suelos por capas. Lo opaco se pinta por renderOrder y después por material, así que los suelos, que se solapan (césped bajo
     la acera, acera bajo el parquet, parquet bajo moquetas y alfombras…), salían de abajo arriba y cada capa se sombreaba entera
     para quedar tapada por la siguiente. Ahora van detrás del resto de lo opaco (lo que tapa un mueble ya no se sombrea) y de
     arriba abajo, y las capas de debajo con prueba de profundidad estricta: un empate lo sigue ganando la de encima, como antes.
     Misma imagen, muchos menos píxeles sombreados. Va antes de fundir (la capa entra en la clave de cada grupo). */
  Oficina.prototype.capasSuelo = function () {
    var T = this.T, p = new T.Vector3(), n = new T.Vector3(), copias = {};
    this.escena.updateMatrixWorld(true);
    this.escena.traverse(function (o) {
      var m = o.material;
      if (!o.isMesh || o.isInstancedMesh || o.geometry.type !== 'PlaneGeometry' || !m || !m.isMeshStandardMaterial || m.transparent) return;
      o.getWorldPosition(p);
      if (Math.abs(p.y) > .05 || n.set(0, 0, 1).transformDirection(o.matrixWorld).y < .99) return;
      // 1: moquetas, alfombras, damero, terrazo, felpudo y baldosa técnica · 2: parquet y franjas · 3: acera, calle y aparcamiento · 4: césped
      o.renderOrder = p.y >= .005 ? 1 : p.y > 0 ? 2 : p.y > -.025 ? 3 : 4;
      if (o.renderOrder > 1) {
        o.material = copias[m.uuid] || (copias[m.uuid] = m.clone());   // copia: la prueba estricta no toca a nada más
        o.material.depthFunc = T.LessDepth;
      }
    });
  };

  /** Junta las geometrías de varias mallas, con su transformación ya aplicada, en una sola geometría indexada y centrada en
     la caja del conjunto (devuelve también ese centro y la caja). conColor: el color de cada material va a los vértices. */
  function fundirGeos(T, mallas, conColor) {
    var nv = 0, ni = 0, caja = new T.Box3(), b = new T.Box3(), centro = new T.Vector3();
    mallas.forEach(function (m) {
      var g = m.geometry;
      nv += g.attributes.position.count;
      ni += g.index ? g.index.count : g.attributes.position.count;
      if (!g.boundingBox) g.computeBoundingBox();
      caja.union(b.copy(g.boundingBox).applyMatrix4(m.matrixWorld));
    });
    caja.getCenter(centro);
    var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = conColor ? new Float32Array(nv * 3) : null;
    var idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    var v = new T.Vector3(), nm = new T.Matrix3(), base = 0, k = 0;
    mallas.forEach(function (m) {
      var g = m.geometry, p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, ix = g.index, mw = m.matrixWorld;
      var espejo = mw.determinant() < 0, c = m.material.color, i, j;
      nm.getNormalMatrix(mw);
      for (i = 0; i < p.count; i++) {
        j = (base + i) * 3;
        v.fromBufferAttribute(p, i).applyMatrix4(mw).sub(centro);
        pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z;
        v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
        nor[j] = v.x; nor[j + 1] = v.y; nor[j + 2] = v.z;
        if (col) { col[j] = c.r; col[j + 1] = c.g; col[j + 2] = c.b; }
        uv[(base + i) * 2] = t.getX(i);
        uv[(base + i) * 2 + 1] = t.getY(i);
      }
      // Triángulos (las geometrías sin índice se numeran seguidas); con escala negativa se invierte el sentido
      var cuenta = ix ? ix.count : p.count;
      for (i = 0; i < cuenta; i += 3) {
        var a = ix ? ix.getX(i) : i, b1 = ix ? ix.getX(i + 1) : i + 1, c1 = ix ? ix.getX(i + 2) : i + 2;
        idx[k++] = base + a; idx[k++] = base + (espejo ? c1 : b1); idx[k++] = base + (espejo ? b1 : c1);
      }
      base += p.count;
    });
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    if (col) geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.setIndex(new T.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    return { geo: geo, centro: centro, caja: caja };
  }

  /** Fusión estática: las mallas fijas que comparten material se juntan en una sola (y las de material estándar liso que solo
     se distinguen por el color, en una con color por vértice), con su transformación ya aplicada: la planta pasa de casi dos
     mil llamadas de dibujo a unas pocas decenas. Solo proyecta sombra lo mediano y grande. Lo vivo queda aparte. Cada grupo
     conserva su renderOrder (calcomanías del suelo, capas de suelo, vinilos…), que va en la clave. */
  Oficina.prototype.fundir = function () {
    var T = this.T, esc = this.escena, self = this;
    esc.updateMatrixWorld(true);
    // Suelos que se pulsan: se funden como los demás, pero el original se queda (invisible) para que el ratón lo encuentre
    var pulsable = {};
    this.pulsables.forEach(function (p) { pulsable[p.uuid] = 1; });
    // Materiales que cambian después (noche, logo cargado…): se funden solo consigo mismos y sin clonar
    var propios = {};
    this.nocturnos.forEach(function (n) { propios[n.mat.uuid] = 1; });
    ['charco', 'rayo', 'plano:cielo', 'logo', 'logoluz'].forEach(function (k) { if (self.mats[k]) propios[self.mats[k].uuid] = 1; });
    var grupos = {}, caja = new T.Box3(), med = new T.Vector3();
    var recoger = function (o) {
      if (o.userData.vivo) return;
      var m = o.material, g = o.geometry;
      if (o.isMesh && !o.isInstancedMesh && o.visible && m && !Array.isArray(m) && g.attributes.normal && g.attributes.uv) {
        // Sombra solo de lo mediano y grande, y de lo largo (mástiles, pies, perfiles: su sombra cruza el suelo); nunca de
        // calcomanías, láminas, transparencias ni piezas pequeñas. Las piezas finas (palos de las pantallas de pie, microscopio,
        // patas, papeleras…) también si caben en un grupo que ya arroja sombra con su mismo material (ver más abajo)
        var arroja = false, fina = false;
        if (o.castShadow && !m.transparent && !m.isMeshBasicMaterial) {
          if (!g.boundingBox) g.computeBoundingBox();
          caja.copy(g.boundingBox).applyMatrix4(o.matrixWorld).getSize(med);
          var d = [med.x, med.y, med.z].sort(function (x, y) { return x - y; });
          arroja = (d[2] >= .4 && d[1] >= .1) || (d[2] >= 1.2 && d[1] >= .03);
          fina = !arroja && ((d[2] >= .25 && d[1] >= .1) || (d[2] >= .45 && d[1] >= .03));
        }
        // Estándar opaco sin brillo propio: se agrupa por todo menos el color (que pasa a los vértices)
        var firma = propios[m.uuid] || m.type !== 'MeshStandardMaterial' || m.transparent || m.vertexColors || m.emissive.getHex() ? ''
          : [m.map ? m.map.uuid : '', m.envMap ? m.envMap.uuid : '', m.roughness, m.metalness, m.flatShading, m.side, m.envMapIntensity, m.polygonOffset, m.depthWrite, m.depthFunc, m.fog].join('|');
        var base = (firma ? 'f' + firma : m.uuid), resto = '|' + o.receiveShadow + '|' + o.renderOrder, clave = base + '|' + arroja + resto;
        var gr = grupos[clave] || (grupos[clave] = { firma: firma, mat: m, arroja: arroja, recibe: o.receiveShadow, orden: o.renderOrder, mallas: [], finas: [], conSombra: base + '|true' + resto });
        gr.mallas.push(o);
        if (fina) gr.finas.push(o);
      }
      for (var i = 0; i < o.children.length; i++) recoger(o.children[i]);
    };
    recoger(esc);
    // Las piezas finas pasan al grupo del mismo material que arroja sombra: si ya existe, misma llamada de dibujo y solo más
    // triángulos en la pasada de sombras; si no, se crea (una llamada más en esa pasada, unas pocas en total: microscopio,
    // patas de mesa, farolas, papeleras). Si al grupo de origen le quedaría una sola pieza (que ya no se fundiría y costaría
    // una llamada más en la vista), esa pieza se va con ellas y también da sombra. Si ni así se juntan dos piezas, se quedan
    // sin sombra. this.finas: cuántas pasan y cuántas no (para medir).
    this.finas = { pasan: 0, quedan: 0 };
    var claves0 = Object.keys(grupos);
    for (var i0 = 0; i0 < claves0.length; i0++) {
      var g0 = grupos[claves0[i0]], dest = grupos[g0.conSombra];
      if (!g0.finas.length) continue;
      var van = g0.mallas.length - g0.finas.length === 1 ? g0.mallas : g0.finas;
      if ((dest ? dest.mallas.length : 0) + van.length < 2) { this.finas.quedan += g0.finas.length; continue; }
      if (!dest) dest = grupos[g0.conSombra] = { firma: g0.firma, mat: g0.mat, arroja: true, recibe: g0.recibe, orden: g0.orden, mallas: [], finas: [], conSombra: g0.conSombra };
      g0.mallas = g0.mallas.filter(function (o) { return van.indexOf(o) < 0; });
      dest.mallas = dest.mallas.concat(van);
      this.finas.pasan += g0.finas.length;
    }
    // Primero se construye todo y luego se cambia la escena: si algo fallara a medias, la escena se queda como estaba
    var nuevas = [], viejas = [];
    for (var k in grupos) {
      var gr = grupos[k];
      if (gr.mallas.length < 2) continue;
      var f = fundirGeos(T, gr.mallas, !!gr.firma), mat = gr.mat;
      if (gr.firma) {
        // Un solo material sin color propio: el color de cada pieza va en sus vértices
        mat = gr.mat.clone();
        mat.color.setRGB(1, 1, 1);
        mat.vertexColors = true;
      }
      var malla = new T.Mesh(f.geo, mat);
      malla.position.copy(f.centro);   // el centro ordena bien las transparencias
      malla.castShadow = gr.arroja;
      malla.receiveShadow = gr.recibe;
      malla.renderOrder = gr.orden;
      malla.matrixAutoUpdate = false;
      malla.updateMatrix();
      nuevas.push({ malla: malla, mallas: gr.mallas });
    }
    nuevas.forEach(function (n) {
      esc.add(n.malla);
      n.mallas.forEach(function (o) {
        if (pulsable[o.uuid]) o.visible = false;   // el raycast no mira la visibilidad
        else { o.parent.remove(o); viejas.push(o.geometry); }
      });
    });
    // Se liberan las geometrías que ya no usa nadie y se podan los grupos vacíos
    var usadas = {};
    esc.traverse(function (o) { if (o.geometry) usadas[o.geometry.uuid] = 1; });
    viejas.forEach(function (g) { if (!usadas[g.uuid]) { usadas[g.uuid] = 1; g.dispose(); } });
    var podar = function (o) {
      if (o.userData.vivo) return;
      for (var i = o.children.length - 1; i >= 0; i--) podar(o.children[i]);
      if (o.isGroup && !o.children.length && o.parent) o.parent.remove(o);
    };
    podar(esc);
  };

  /** LEDs de los racks y del armario de red: una sola InstancedMesh con el mismo material de antes (estándar, color y emisivo
     del color del LED); el color va por instancia y la intensidad del emisivo, en el atributo «brillo» de cada una
     (rk.leds y ledsDeco guardan el número de instancia). */
  Oficina.prototype.instanciarLeds = function () {
    var T = this.T, lista = [], k;
    var apuntar = function (l) { return lista.push(l) - 1; };
    for (k in this.racks) this.racks[k].leds = this.racks[k].leds.map(apuntar);
    (this.ledsDeco || []).forEach(function (d) { d.i = apuntar(d.m); delete d.m; });
    if (!lista.length) return;
    this.escena.updateMatrixWorld(true);
    var geo = new T.BoxGeometry(1, 1, 1), brillo = new T.InstancedBufferAttribute(new Float32Array(lista.length), 1);
    geo.setAttribute('brillo', brillo);
    var mat = new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff' });
    mat.onBeforeCompile = function (s) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float brillo;\nvarying float vBrillo;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBrillo = brillo;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBrillo;')
        .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor * vBrillo;');
    };
    var im = new T.InstancedMesh(geo, mat, lista.length), s = new T.Matrix4(), mm = new T.Matrix4();
    lista.forEach(function (l, i) {
      var p = l.geometry.parameters;
      im.setMatrixAt(i, mm.multiplyMatrices(l.matrixWorld, s.makeScale(p.width, p.height, p.depth)));
      im.setColorAt(i, l.material.color);
      brillo.setX(i, l.material.emissiveIntensity);
      l.parent.remove(l);
      l.geometry.dispose();
      l.material.dispose();
    });
    im.userData.lin = 1;
    im.frustumCulled = false;
    this.escena.add(im);
    this.leds = brillo;
  };

  /** Muñecos en InstancedMesh: cada tipo de pieza (pierna, brazo, cara, gorra…) de todos los agentes es una sola llamada de
     dibujo. La jerarquía de cada muñeco sigue igual (se anima como siempre y sirve para el ratón), pero sus mallas no se
     dibujan: cada fotograma su matriz pasa a la instancia (colocarPiezas). El plástico liso lleva el color por instancia. */
  Oficina.prototype.instanciarAgentes = function () {
    var T = this.T, self = this, tipos = {}, comun = {}, k;
    var nombreGeo = function (g) {
      for (var n in self.geos) if (self.geos[n] === g) return 'geo:' + n;
      return g.type + JSON.stringify(g.parameters || {});
    };
    for (var n in this.agentes) this.agentes[n].m.root.traverse(function (o) {
      if (!o.isMesh) return;
      // Las caras: un material común por dibujo (cejas, boca…), con la piel de cada uno por instancia
      var m = o.material, tipo = m.userData.tipo, liso = tipo === 1 || tipo === 'cara', ck = tipo + '|' + (m.userData.tex || '');
      var clave = nombreGeo(o.geometry) + '|' + (liso ? 'plastico' + ck : m.uuid);
      if (!tipos[clave]) {
        if (liso && !comun[ck]) { comun[ck] = self.plastico('#ffffff', tipo, m.userData.tex || ''); comun[ck].userData.lin = 1; }
        tipos[clave] = { geo: o.geometry, geoClave: nombreGeo(o.geometry), mat: liso ? comun[ck] : m, liso: liso, mallas: [] };
      }
      tipos[clave].mallas.push(o);
    });
    var piezas = [];
    for (k in tipos) {
      var t = tipos[k], im = new T.InstancedMesh(t.geo, t.mat, t.mallas.length);
      if (!t.geo.boundingSphere) t.geo.computeBoundingSphere();
      if (t.liso) t.mallas.forEach(function (o, i) { im.setColorAt(i, o.material.color); });
      im.castShadow = t.geo.boundingSphere.radius > .05 && !t.geo.userData.sinSombra;   // ojos, brillos, chapas y detalles de la cabeza, no
      im.receiveShadow = t.mallas[0].receiveShadow;
      im.frustumCulled = false;
      im.userData.lin = 1;
      piezas.push({ im: im, mallas: t.mallas, geoClave: t.geoClave });
    }
    // Sombras: las piezas de una misma geometría con materiales distintos (el torso y la cara de cada diseño) arrojan su sombra con
    // UNA sola malla instanciada que solo ve la cámara del sol (capa 1): en la pasada de sombras, una llamada en vez de una por diseño
    var porGeo = {};
    piezas.forEach(function (p) { if (p.im.castShadow) (porGeo[p.geoClave] || (porGeo[p.geoClave] = [])).push(p); });
    for (k in porGeo) {
      var lista = porGeo[k];
      if (lista.length < 2) continue;
      var todas = [];
      lista.forEach(function (p) { todas = todas.concat(p.mallas); p.im.castShadow = false; });
      var sombra = new T.InstancedMesh(lista[0].im.geometry, lista[0].im.material, todas.length);
      sombra.castShadow = true;
      sombra.receiveShadow = false;
      sombra.frustumCulled = false;
      sombra.userData.lin = 1;
      sombra.layers.set(1);
      piezas.push({ im: sombra, mallas: todas });
    }
    if (this.sol) this.sol.shadow.camera.layers.enable(1);
    // Todo creado: ahora se cambia la escena (si algo fallara antes, los muñecos seguirían como mallas normales)
    this.cero = new T.Matrix4().makeScale(0, 0, 0);
    piezas.forEach(function (p) {
      this.escena.add(p.im);
      p.mallas.forEach(function (o) { o.visible = false; o.userData.pieza = 1; });
    }, this);
    this.piezas = piezas;
    this.escena.updateMatrixWorld(true);
    this.colocarPiezas();
  };

  /** Copia la matriz de cada pieza de los muñecos (jerarquía animada e invisible) a su instancia; las de un grupo oculto
     (la taza) se encogen a cero. */
  Oficina.prototype.colocarPiezas = function () {
    var cero = this.cero;
    (this.piezas || []).forEach(function (p) {
      for (var i = 0; i < p.mallas.length; i++) {
        var o = p.mallas[i], ve = true;
        for (var x = o.parent; x; x = x.parent) if (!x.visible && !x.userData.pieza) { ve = false; break; }
        p.im.setMatrixAt(i, ve ? o.matrixWorld : cero);
      }
      p.im.instanceMatrix.needsUpdate = true;
    });
  };

  /** Compila los shaders antes del primer fotograma (los mismos que compilaría él) y deja montado el estado de las luces para el
     primer mapa de sombras: si no, three r149 lo pinta antes de montarlo y compila sus materiales de profundidad para cero luces
     y luego otra vez para las de verdad (seis programas en balde). Las mallas ocultas (piezas originales de los muñecos, que van
     instanciadas, y suelos que solo sirven al ratón) no cuentan: serían programas que no se usan.
     Encender o apagar las lámparas cambia el número de luces y obliga a compilar una veintena de shaders más (un parón de uno o
     dos segundos la primera vez; luego el navegador los guarda). Si con la hora real eso va a pasar en la próxima hora (anochecer
     o amanecer), también esos, ya al arrancar: al cruzar el umbral solo se cambia de programa. Si no, no: cada arranque
     compilaría casi el doble para un cambio que casi nunca llega (el botón Día/Noche los compila al pulsarlo). compile() no
     llega a los materiales de profundidad: para ellos, un fotograma de un solo píxel (tijera) por variante. Con WebGL por
     software, la otra variante nunca: allí compilar es lentísimo. otra: compilarla siempre (pruebas). */
  Oficina.prototype.precompilar = function (otra) {
    var r = this.r, esc = this.escena, cam = this.camara, luces = this.luces, ocultas = [];
    if (!r.compile) return;
    var d = new Date(), h = d.getHours() + d.getMinutes() / 60, ahora = !!(luces.length && luces[0].visible);
    otra = !!luces.length && (otra || (!this.software && (nocheA(h) > ENCIENDE) !== (nocheA((h + 1) % 24) > ENCIENDE)));
    if (otra) this.entornoSala(true);   // y el entorno de la noche, ya calculado
    esc.traverse(function (o) { if (o.isMesh && !o.visible && o.material) { ocultas.push([o, o.material]); o.material = null; } });
    try {
      // Primero la variante que no toca y al final la de ahora (la que queda puesta en cada material y en el estado de luces)
      (otra ? [!ahora, ahora] : [ahora]).forEach(function (v) {
        luces.forEach(function (l) { l.visible = v; });
        r.compile(esc, cam);
        if (!otra) return;
        r.shadowMap.needsUpdate = true;
        r.setScissorTest(true);
        r.setScissor(0, 0, 1, 1);
        r.render(esc, cam);
      });
    } catch (e) { if (window.console) console.error('IbiaOficina.precompilar', e); }
    r.setScissorTest(false);
    luces.forEach(function (l) { l.visible = ahora; });
    ocultas.forEach(function (x) { x[0].material = x[1]; });
    this.sombraYa = true;
    // Variantes de luz ya compiladas (true: lámparas encendidas); la que falte la prepara prepararLuz cuando haga falta
    this.lucesListas = {};
    this.lucesListas[ahora] = true;
    if (otra) this.lucesListas[!ahora] = true;
  };

  /** Compila la variante de luz v (true: lámparas encendidas) sin congelar la vista: el entorno de la noche y luego los
     materiales de uno en uno en ratos libres (requestIdleCallback), en una escena de paso con copias de las mismas luces, la
     misma niebla y el mismo entorno (la clave del programa sale de ahí), hasta que uno cuesta un programa nuevo o se acaba el
     rato. Lo último, pintar cada programa una vez (y los materiales de profundidad de las sombras, a los que compile() no
     llega), por tandas en los fotogramas siguientes (ver prepararTanda). Luego luzDelDia ya puede cambiar. Con WebGL por
     software no se usa: allí luzDelDia cambia directamente (ver luzDelDia). */
  Oficina.prototype.prepararLuz = function (v) {
    if (this.software || this.prep ||!this.r || !this.r.compile || (this.lucesListas || {})[v]) return;
    var self = this, T = this.T, esc = this.escena, paso = new T.Scene(), vistos = {}, cola = [];
    var prep = this.prep = { v: v, entorno: false };
    paso.fog = esc.fog;
    esc.traverse(function (o) {
      if (o.isLight) {
        var c = o.clone(false);
        c.castShadow = o.castShadow;
        c.visible = o.isPointLight && self.luces.indexOf(o) >= 0 ? v : o.visible;
        paso.add(c);
        return;
      }
      var m = o.material;
      if (!m || (o.isMesh && !o.visible)) return;   // mallas ocultas: como en precompilar
      var k = (Array.isArray(m) ? m.map(function (x) { return x.id; }).join(',') : m.id) + (o.isInstancedMesh ? (o.instanceColor ? 'ic' : 'i') : '');
      if (!vistos[k]) { vistos[k] = 1; cola.push(o); }
    });
    var una = null;
    paso.traverse = function (f) { f(una); };   // compile() recorre la escena para los materiales: solo el de este turno
    var luego = window.requestIdleCallback ? function (f) { requestIdleCallback(f, { timeout: 300 }); }
      : function (f) { setTimeout(function () { f({ timeRemaining: function () { return 0; } }); }, 50); };
    var turno = function (plazo) {
      if (!self.r || self.prep !== prep) return;
      var r = self.r, t0 = performance.now(), progs = r.info.programs.length;
      try {
        if (!prep.entorno) {
          prep.entorno = true;
          self.entornoSala(true);   // PMREM de la noche (unos cientos de ms por software)
          return luego(turno);
        }
        paso.environment = esc.environment;
        // Uno por lo menos; más mientras no salga un programa nuevo (los demás comparten programa) y quede rato. Se apuntan
        // en tandas: cada una empieza con la pieza que estrenó programa y sigue con las que lo comparten (ver prepararTanda)
        while (cola.length) {
          una = cola.shift();
          var n0 = r.info.programs.length;
          r.compile(paso, self.camara);
          var nuevo = r.info.programs.length > n0;
          if (nuevo || !prep.tandas.length) prep.tandas.push([una]); else prep.tandas[prep.tandas.length - 1].push(una);
          if (r.info.programs.length > progs || performance.now() - t0 > Math.max(4, plazo.timeRemaining() - 2)) break;
        }
      } catch (e) { if (window.console) console.error('IbiaOficina.prepararLuz', e); cola = []; }
      una = null;
      if (cola.length) return luego(turno);
      prep.i = 0;
      self.prepTandas = prep;   // faltan los primeros dibujos: en los próximos fotogramas pintados (ver prepararTanda)
    };
    prep.tandas = [];
    luego(turno);
  };

  /** Último paso de prepararLuz, dentro de cuadro y antes de pintar, unas pocas tandas por fotograma (tres por software, cuatro con tarjeta gráfica):
     compile() solo deja el programa enlazado, y muchos controladores (ANGLE, y sobre todo WebGL por software, donde un
     programa son unos 300 ms del proceso de la GPU) lo acaban de preparar la primera vez que pinta algo. Todo de golpe era un
     parón de varios segundos sin ningún fotograma; así se reparte. Se pinta la escena solo con las piezas de la tanda
     (aunque estén fuera de cámara), con las lámparas de la variante preparada y su pasada de sombras (así también los
     materiales de profundidad), en un cuarto del lienzo que el fotograma de verdad borra justo después (fuera de cuadro
     dejaría el lienzo en blanco). Luego, en otro fotograma, una pasada con la escena entera. Al acabar, se marca lista y
     luzDelDia cambia si hacía falta. */
  Oficina.prototype.prepararPiezas = function () {
    var prep = this.prepTandas, r = this.r, luces = this.luces, antes = luces.map(function (l) { return l.visible; });
    var vp = r.getViewport(new this.T.Vector4()), n = this.software ? 3 : 4, tanda = [], ocultos = [], culls = [];
    while (n-- > 0 && prep.i < prep.tandas.length) tanda = tanda.concat(prep.tandas[prep.i++]);
    try {
      this.escena.traverse(function (o) {
        if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.visible && tanda.indexOf(o) < 0) { o.visible = false; ocultos.push(o); }
      });
      tanda.forEach(function (o) { culls.push(o.frustumCulled); o.frustumCulled = false; });
      luces.forEach(function (l) { l.visible = prep.v; });
      r.shadowMap.needsUpdate = true;
      r.setViewport(0, 0, Math.ceil(vp.z / 4), Math.ceil(vp.w / 4));
      r.render(this.escena, this.camara);
    } catch (e) { if (window.console) console.error('IbiaOficina.prepararTanda', e); prep.i = prep.tandas.length; }
    r.setViewport(vp);
    ocultos.forEach(function (o) { o.visible = true; });
    tanda.forEach(function (o, i) { o.frustumCulled = culls[i]; });
    luces.forEach(function (l, i) { l.visible = antes[i]; });
    this.sombraYa = true;   // el mapa de sombras solo tiene la tanda: el fotograma de verdad lo repinta entero
    // El regulador no juzga estos fotogramas ni los primeros tras el cambio (no son el ritmo normal de la escena)
    var c = this.cal;
    if (c) { c.espera = performance.now() / 1000 + 3; c.ivs = []; c.trs = []; c.suma = 0; }
  };
  Oficina.prototype.prepararTanda = function () {
    var prep = this.prepTandas, r = this.r, luces = this.luces, antes = luces.map(function (l) { return l.visible; });
    if (prep.i < prep.tandas.length) return this.prepararPiezas();
    if (!prep.completa) {
      // Última pasada en un fotograma aparte: la escena entera, a tamaño real, con las lámparas, el entorno, los charcos y
      // los rayos de esa variante. Las tandas solo pintan sus piezas en un cuarto del lienzo, y el primer fotograma completo
      // con la otra luz seguía dando tirones después del cambio aunque no hubiera programas nuevos
      prep.completa = true;
      var esc = this.escena, envA = esc.environment, m = this.mats, ch = m.charco && m.charco.visible, ra = m.rayo && m.rayo.visible;
      try {
        var env = this.entornoSala(prep.v);
        if (env) esc.environment = env;
        if (m.charco) m.charco.visible = true;
        if (m.rayo) m.rayo.visible = true;
        luces.forEach(function (l) { l.visible = prep.v; });
        r.shadowMap.needsUpdate = true;
        r.render(esc, this.camara);
      } catch (e) { if (window.console) console.error('IbiaOficina.prepararTanda', e); }
      esc.environment = envA;
      if (m.charco) m.charco.visible = ch;
      if (m.rayo) m.rayo.visible = ra;
      luces.forEach(function (l, i) { l.visible = antes[i]; });
      this.sombraYa = true;
      var c = this.cal;
      if (c) { c.espera = performance.now() / 1000 + 3; c.ivs = []; c.trs = []; c.suma = 0; }
      return;
    }
    this.prepTandas = null;
    this.lucesListas[prep.v] = true;
    this.prep = null;
    this.luzDelDia(true);
  };

  // Calidad adaptativa con dos palancas: la resolución (tope de pixelRatio) y la carga (cada cuántos fotogramas se repinta el
  // mapa de sombras, su tamaño y tope de fps). Por defecto, lo máximo; ver regular.
  var RESOLUCION = [2, 1.5, 1.25, 1, .85, .75];   // en pantallas 2× empieza nítida; prDe nunca pasa del devicePixelRatio
  var CARGA = [{ sombra: 1, fps: 0 }, { sombra: 2, fps: 0 }, { sombra: 3, fps: 0 }, { sombra: 3, fps: 30 }, { sombra: 3, fps: 30, mapa: 1024 }];
  function prDe(i) { return Math.min(window.devicePixelRatio || 1, RESOLUCION[i]); }
  function mediana(l) { l.sort(function (a, b) { return a - b; }); return l[l.length >> 1]; }
  /** ¿WebGL por software? (SwiftShader, Microsoft Basic Render Driver, llvmpipe…: equipo sin tarjeta gráfica o escritorio remoto) */
  function porSoftware(r) {
    try {
      var gl = r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
      return /swiftshader|basic render|llvmpipe|softpipe|software/i.test(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    } catch (e) { return false; }
  }

  /** Bucle: ¿se salta este requestAnimationFrame? De paso mide el periodo de la pantalla (vsync): el décimo percentil de los
     últimos 60 huecos entre llamadas (los fotogramas que se saltan llegan justo a un periodo; los pesados, a varios), solo si
     cae entre 4 y 25 ms (40–250 Hz; si todos son lentos, no se sabe y se supone 60 Hz). Se salta solo si en el tope caben
     claramente dos periodos o más (ver intervalo): a 100 o 110 Hz se pinta en cada uno, no a la mitad. */
  Oficina.prototype.saltar = function (ms, ultimo, tope) {
    var p = this.pant || (this.pant = { ant: 0, ds: [], vs: 1000 / 60 });
    if (p.ant && ms - p.ant < 200) {
      p.ds.push(ms - p.ant);
      if (p.ds.length >= 60) {
        var x = p.ds.sort(function (a, b) { return a - b; })[6];
        if (x >= 4 && x <= 25 && Math.abs(x - p.vs) > p.vs * .05) p.vs = x;
        p.ds = [];
      }
    }
    p.ant = ms;
    return !!ultimo && ms - ultimo < this.intervalo(tope) - p.vs / 2;
  };

  /** Intervalo de verdad (ms) con un tope de fps: un número entero de periodos de la pantalla, uno si no caben claramente dos. */
  Oficina.prototype.intervalo = function (fps) {
    var vs = this.pant ? this.pant.vs : 1000 / 60, k = 1000 / fps / vs;
    return (k >= 1.9 ? Math.floor(k + .15) : 1) * vs;
  };

  /** Estado del regulador: calidad máxima, sin historia. Con WebGL por software se empieza ya abajo (a la calidad máxima iría a
     pocos fotogramas por segundo hasta que el regulador bajara escalón a escalón); los escalones quedan en la pila por si sobrara. */
  Oficina.prototype.iniciarCalidad = function () {
    var c = this.cal = { res: 0, carga: 0, pila: [], ivs: [], trs: [], suma: 0, lento: 0, sobra: 0, paciencia: 4, prueba: null, espera: 0,
      bloqueo: { res: 0, carga: 0 }, castigo: { res: 30, carga: 30 }, fallos: {}, mem: {} };
    if ((this.software = porSoftware(this.r))) {
      [['res', 0], ['res', 1], ['res', 2], ['carga', 0], ['res', 3], ['carga', 1], ['res', 4]].forEach(function (p) {   // pixelRatio ,75 y sombras cada 3
        c.pila.push({ palanca: p[0], de: p[1] });
        c[p[0]] = p[1] + 1;
      });
    }
    this.aplicarCalidad();
  };

  /** Aplica el escalón de calidad actual (el máximo si calidadFija, para medir). */
  Oficina.prototype.aplicarCalidad = function () {
    var c = this.cal, fija = !!this.calidadFija, pr = prDe(fija ? 0 : c.res), carga = CARGA[fija ? 0 : c.carga];
    if (Math.abs(this.r.getPixelRatio() - pr) > .001) { this.r.setPixelRatio(pr); this.w = 0; }
    this.dpr = window.devicePixelRatio || 1;
    this.sombraCada = carga.sombra;
    this.topeFps = carga.fps;
    // Mapa de sombras más pequeño en los últimos escalones (sin recompilar: su tamaño va en un uniform); se rehace al momento
    var s = this.sol && this.sol.shadow, lado = carga.mapa || 2048;
    if (s && s.mapSize.x !== lado) {
      s.mapSize.set(lado, lado);
      if (s.map) { s.map.dispose(); s.map = null; }
      this.sombraYa = true;
    }
    // Desenfoque de maqueta solo con la calidad máxima: en cuanto el regulador baja un escalón se quita para toda la sesión
    // (si volviera a salir al subir, parpadearía)
    if (!fija && (c.res || c.carga)) this.sinTilt = true;
    if (this.raiz) this.raiz.classList.toggle('ibia-o-ligera', !fija && !!this.sinTilt);
  };

  /** Regulador, con el tiempo real entre fotogramas (iv) y el de JavaScript de cada uno (tr), por ventanas de ~1,5 s y con
     medianas (un tirón suelto, como compilar shaders, no cuenta). Lento de forma sostenida (dos ventanas por debajo de
     ~45 fps): baja un escalón de la palanca que parezca el cuello de botella (si el JavaScript se come el fotograma, la carga;
     si no, la resolución). Con vsync el intervalo va a saltos (16,7 / 33,3 / 50 ms): si el escalón no cruza al siguiente y el
     JavaScript es poco, se prueba otro más de la misma palanca antes de juzgar. Si no mejora nada (p. ej. el navegador limita
     a 30 fps por ahorro de energía) se deshace y esa palanca descansa un rato, cada vez más largo; un escalón que ha fallado
     dos veces no se vuelve a probar salvo que vaya bastante peor que entonces. Todo esto se recuerda por tope (con y sin
     foco, por separado) y solo un escalón útil lo borra. Con margen de sobra durante un tiempo se deshace el último escalón (sin foco, a 30 fps, tras ~1 min
     y con muy poco JavaScript); si al subir vuelve a ir lento, la próxima vez espera el doble (hasta ~10 min). Muy lento
     (menos de 20 fps) no espera a la segunda ventana. Lento y sobrado se miden contra el intervalo de verdad de la pantalla
     (ver intervalo): a 50 Hz, 20 ms es ir sobrado.
     tope: fps como mucho que pone el bucle (60; 30 sin foco); 0 fuera de la vista (solo lógica: no se juzga). */
  Oficina.prototype.regular = function (iv, tr, tope) {
    var c = this.cal;
    if (this.calidadFija) { if (c.res || c.carga) { c.res = c.carga = 0; c.pila = []; this.aplicarCalidad(); } return; }
    // Una ventana no mezcla ritmos distintos: se empieza otra si cambia el tope (foco); fuera de la vista, con la pestaña oculta
    // o tras una pausa no cuenta. Lo aprendido (castigos, bloqueos, fallos) se guarda por tope: con foco y sin foco se aprende
    // por separado y al volver se recupera (si se borrara, cada vuelta del foco volvería a probar los escalones que ya fallaron).
    // Fuera de la vista (tope 0) no se juzga ni se toca nada
    if (tope && tope !== c.tope) {
      var mem = c.mem[tope] || (c.mem[tope] = { castigo: { res: 30, carga: 30 }, bloqueo: { res: 0, carga: 0 }, fallos: {} });
      c.castigo = mem.castigo; c.bloqueo = mem.bloqueo; c.fallos = mem.fallos;
    }
    if (tope !== c.tope || iv > 1000) { c.ivs = []; c.trs = []; c.suma = 0; c.tope = tope; }
    if (!tope || iv > 1000) return;
    var ahora = performance.now() / 1000;
    if (!c.espera) c.espera = ahora + 5;                   // los primeros segundos (shaders, texturas) no cuentan
    c.ivs.push(iv); c.trs.push(tr); c.suma += iv;
    if (c.suma < 1500 || c.ivs.length < 6) return;
    var med = mediana(c.ivs), js = mediana(c.trs);
    c.ivs = []; c.trs = []; c.suma = 0;
    if (ahora < c.espera) return;                          // arranque o recién cambiada: no se juzga
    // Ritmo esperado: sin tope (60) o el de 30 fps (calidad mínima o sin foco), en periodos enteros de la pantalla (ef)
    var fps = Math.min(CARGA[c.carga].fps || 60, tope), ef = this.intervalo(fps), ms = fps < 60 ? Math.max(1000 / fps, ef) : 0;
    var lento = med > Math.max(22, ms * 1.25, ef * 1.25);
    // Sin foco (tope 30) también se puede subir, con muy poco JavaScript y más paciencia (abajo): a 30 fps no se sabe si
    // llegaría a 60, pero una pantalla de pared sin foco no debe quedarse para siempre en lo bajo tras un bajón pasajero
    var sobra = ms ? js < (tope >= 60 ? 8 : 4) && med < ms * 1.1 : med < Math.max(17.5, ef * 1.05);
    // Lo que cambia de verdad un escalón de carga (el tope de 30 fps no cambia nada si ya lo pone la falta de foco)
    var efecto = function (i) { var x = CARGA[i]; return x.sombra + '|' + (x.mapa || 2048) + '|' + Math.min(x.fps || 60, tope); };
    // Siguiente escalón de la palanca q desde de que cambie algo (el tope de 30 fps solo por debajo de ~37); -1 si no hay
    var siguiente = function (q, de) {
      var a = -1, j;
      if (q === 'carga') for (j = de + 1; j < CARGA.length && a < 0; j++) { if (CARGA[j].fps && med <= 27) break; if (efecto(j) !== efecto(de)) a = j; }
      else for (j = de + 1; j < RESOLUCION.length && a < 0; j++) if (prDe(j) < prDe(de) - .01) a = j;
      return a;
    };
    var p = c.prueba;
    c.prueba = null;
    // Bajar sirvió si mejora un 5 %, si ya no va lento o si sostiene el tope de fps
    if (p && p.baja && med > p.antes * .95 && med > 22 && !(ms && med <= ms * 1.1)) {
      // ¿A saltos de vsync (la mediana es un múltiplo del periodo) y con poco JavaScript? Un escalón más de la misma palanca
      // (la pila guarda el de partida: si tampoco sirve, se deshacen los dos)
      var k = med / (this.pant ? this.pant.vs : 1000 / 60), aSaltos = k >= 1.8 && Math.abs(k - Math.round(k)) < .12 && js < med * .5;
      var a2 = aSaltos && !p.doble ? siguiente(p.palanca, c[p.palanca]) : -1;
      if (a2 >= 0) {
        this.cambiar(p.palanca, a2);
        c.prueba = { baja: true, palanca: p.palanca, de: p.de, antes: p.antes, doble: true };
        return;
      }
      // No sirvió: se deshace, esa palanca descansa y se apunta el fallo de ese escalón (y lo lento que iba)
      c.pila.pop();
      this.cambiar(p.palanca, p.de);
      c.bloqueo[p.palanca] = ahora + c.castigo[p.palanca];
      c.castigo[p.palanca] = Math.min(600, c.castigo[p.palanca] * 2);
      var f = c.fallos[p.palanca + p.de] || (c.fallos[p.palanca + p.de] = { n: 0, med: 0 });
      f.n++;
      f.med = Math.max(f.med, p.antes);
      return;
    }
    if (p && p.baja) {   // sirvió: se olvidan los castigos y fallos de este tope (en su sitio: son los de c.mem[tope])
      c.castigo.res = c.castigo.carga = 30; c.bloqueo.res = c.bloqueo.carga = 0;
      for (var kf in c.fallos) delete c.fallos[kf];
    }
    if (p && !p.baja && lento) c.paciencia = Math.min(400, c.paciencia * 2);
    c.lento = lento ? c.lento + 1 : 0;
    c.sobra = sobra ? c.sobra + 1 : 0;
    if (c.lento >= (med > 50 ? 1 : 2)) {
      c.lento = 0;
      var orden = js > med * .5 ? ['carga', 'res'] : ['res', 'carga'];
      for (var i = 0; i < 2; i++) {
        var q = orden[i], de = c[q], fa = c.fallos[q + de], a;
        if (ahora < c.bloqueo[q]) continue;
        if (fa && fa.n >= 2 && med <= fa.med * 1.3) continue;   // ya falló dos veces y no va mucho peor que entonces
        if ((a = siguiente(q, de)) < 0) continue;
        c.pila.push({ palanca: q, de: de });
        this.cambiar(q, a);
        c.prueba = { baja: true, palanca: q, de: de, antes: med };
        break;
      }
    } else if (c.sobra >= (tope < 60 ? Math.max(40, c.paciencia) : c.paciencia) && c.pila.length) {
      var u = c.pila.pop();
      this.cambiar(u.palanca, u.de);
      c.prueba = { baja: false };
      c.sobra = 0;
    }
  };

  Oficina.prototype.cambiar = function (palanca, i) {
    this.cal[palanca] = i;
    this.cal.espera = performance.now() / 1000 + 1;
    this.aplicarCalidad();
  };

  /* ---------- Fotograma ---------- */
  Oficina.prototype.cuadro = function (dt) {
    var anim = !QUIETO;
    this.reloj += dt;
    var t = this.reloj;
    // Fuera de la vista solo sigue la lógica (agentes, vuelos y luz: los eventos no se atascan); nada de pintar. Al volver, las
    // sombras se rehacen al momento (lo que se movió entretanto)
    if (this.enVista === false) {
      for (var n0 in this.agentes) this.animarAgente(this.agentes[n0], t, dt, anim);
      this.pasoVuelos(dt);
      this.luzDelDia(false);
      this.sombraYa = true;
      return;
    }
    var w = this.raiz.clientWidth, h = this.raiz.clientHeight;
    if (!w || !h) return;
    if ((window.devicePixelRatio || 1) !== this.dpr) this.aplicarCalidad();   // la ventana pasó a otra pantalla
    if (w !== this.w || h !== this.h) {
      this.w = w; this.h = h;
      this.r.setSize(w, h, false);
      this.camara.aspect = w / h;
      this.camara.updateProjectionMatrix();
    }
    this.moverCamara(dt);

    for (var n in this.agentes) this.animarAgente(this.agentes[n], t, dt, anim);
    // IBIA flota y mira hacia quien le habla; en la visita, cuando habla ella, mira a la cámara (el visor mira a +x) y la antena late
    var habla = !!(this.visita && this.visita.habla === 'IBIA');
    if (habla) {
      var cp = this.camara.position;
      this.ibiaCuerpo.rotation.y = acercarAng(this.ibiaCuerpo.rotation.y, Math.atan2(-(cp.z - this.ibia.pos[1]), cp.x - this.ibia.pos[0]), anim ? 1 - Math.exp(-dt * 5) : 1);
    }
    if (anim) {
      this.ibiaCuerpo.position.y = Math.sin(t * 2.2) * .05;
      if (!habla) this.ibiaCuerpo.rotation.y = acercarAng(this.ibiaCuerpo.rotation.y, Math.sin(t * .6) * .25, 1 - Math.exp(-dt * 5));
    }
    this.ibiaAntena.material.emissiveIntensity = this.ibia.ocupado || habla ? .7 + Math.sin(t * 8) * .3 : .35;
    var parpadea = anim && (t % 4) < .12;
    this.ibiaOjos.forEach(function (o) { o.scale.y = parpadea ? .15 : 1; });
    // Reloj de tareas y racks
    var rt = this.relojTareas;
    rt.esfera.material.emissiveIntensity = rt.ocupado ? .5 + Math.sin(t * 6) * .3 : 0;
    if (anim) { rt.aguja.rotation.z = -t * (rt.ocupado ? 4 : .3); }
    // LEDs (una InstancedMesh): brillo de cada uno, como antes su emissiveIntensity
    var L = this.leds;
    if (L) {
      for (var k in this.racks) {
        var rk = this.racks[k];
        // rk.visita: lo enseña la visita guiada (parpadeo en ola; no cuenta como consulta ni sale en el monitor)
        for (var i = 0; i < rk.leds.length; i++) L.setX(rk.leds[i], rk.ocupado ? (Math.sin(t * 14 + i * 1.7) > 0 ? 1.2 : .1)
          : rk.visita ? (!anim || Math.sin(t * 7 - rk.ola + i * .5) > -.2 ? 1.2 : .1) : (anim && Math.sin(t * .8 + i * 2 + k.length) > .9 ? .6 : .15));
      }
      (this.ledsDeco || []).forEach(function (l) { L.setX(l.i, anim && Math.sin(t * l.v + l.f) > .2 ? 1.4 : .25); });
      L.needsUpdate = true;
    }
    this.pasoVuelos(dt);
    // Banderas al viento (onda a lo largo del paño, más amplia en el extremo libre)
    if (anim && this.banderasMov) {
      this.banderasMov.forEach(function (b) {
        var pos = b.m.geometry.attributes.position, base = b.base;
        for (var i = 0; i < pos.count; i++) {
          var x = base[i * 3];
          pos.setZ(i, Math.sin(x * 3.2 - t * 4.2 + b.fase) * x * .13 + Math.sin(x * 7 - t * 7) * x * .02);
        }
        pos.needsUpdate = true;
        b.m.geometry.computeVertexNormals();
      });
    }
    // La otra luz, casi lista (ver prepararLuz). Antes de luzDelDia y de updateMatrixWorld: la última tanda mueve el sol y pide
    // repintar las sombras, y así este mismo fotograma ya sale con su posición nueva (su render solo prepara programas: le dan
    // igual las matrices del fotograma anterior)
    if (this.prepTandas) this.prepararTanda();
    this.luzDelDia(false);
    this.repintar(t);
    this.ponerEtiquetas(w, h);
    // Matrices de lo que se mueve (lo fundido no se recalcula) y piezas de los muñecos a sus instancias
    this.escena.updateMatrixWorld();
    this.colocarPiezas();
    // Sombras: el mapa se repinta cada «sombraCada» fotogramas (los muñecos se mueven) o al momento si cambia la luz
    if (++this.nSombra >= this.sombraCada || this.sombraYa) { this.r.shadowMap.needsUpdate = true; this.nSombra = 0; this.sombraYa = false; }
    this.r.render(this.escena, this.camara);
  };

  /** Avanza los vuelos en curso y quita los que han llegado. */
  Oficina.prototype.pasoVuelos = function (dt) {
    if (this.vuelos.length) this.vuelos = this.vuelos.filter(function (v) { if (v.paso(dt)) return true; v.fin(); return false; });
  };

  Oficina.prototype.animarAgente = function (a, t, dt, anim) {
    var m = a.m;
    var k = anim ? 1 - Math.exp(-dt * 12) : 1;
    // Andar por la ruta
    var andando = false;
    if (a.ruta.length) {
      var obj = a.ruta[0], dx = obj[0] - a.pos[0], dz = obj[1] - a.pos[1], d = Math.sqrt(dx * dx + dz * dz), paso = a.vel * dt;
      if (d <= paso || d < .001) {
        a.pos = obj.slice();
        a.ruta.shift();
        if (!a.ruta.length && a.alLlegar) { var f = a.alLlegar; a.alLlegar = null; f(); }
      } else {
        a.pos[0] += dx / d * paso;
        a.pos[1] += dz / d * paso;
        a.yawObjetivo = Math.atan2(dx, dz);
        andando = true;
      }
    } else if (!a.ocupado && a.activo && !a.visita && a.actividad !== 'yendo' && a.actividad !== 'corre') {
      // Cambia de actividad cuando se cansa (no mientras la visita guiada lo presenta)
      a.espera -= dt;
      if (a.espera <= 0 && anim) this.descansar(a, false);
    }
    a.yaw = acercarAng(a.yaw, a.yawObjetivo == null ? a.yaw : a.yawObjetivo, anim ? 1 - Math.exp(-dt * 10) : 1);
    m.root.position.set(a.pos[0], 0, a.pos[1]);
    m.root.rotation.y = a.yaw;

    var corre = andando && a.vel > ANDA + .1;
    m.amp = acercar(m.amp, andando ? 1 : 0, k);
    if (andando && anim) m.fase += dt * (corre ? 16 : 9);
    var sw = Math.sin(m.fase) * m.amp * (corre ? 1.3 : 1);
    var sentado = a.sentado && !andando;
    var piernaX = sentado ? -Math.PI / 2 : 0;
    m.piernas[0].rotation.x = acercar(m.piernas[0].rotation.x, piernaX + sw * .6, k);
    m.piernas[1].rotation.x = acercar(m.piernas[1].rotation.x, piernaX - sw * .6, k);
    var yCuerpo = sentado ? (a.altura || .34) - .4 + .02 : Math.abs(Math.sin(m.fase)) * .04 * m.amp;
    m.cuerpo.position.y = acercar(m.cuerpo.position.y, yCuerpo, k);
    var trabaja = a.actividad === 'trabaja' && sentado;
    var recostado = sentado && a.hueco && a.hueco.recostado;
    // Trabajo largo sin eventos: cada pocos segundos cambia de gesto (0 teclea, 1 se rasca la cabeza, 2 se echa atrás, 3 mira los papeles)
    var gesto = 0, piensa = a.piensa > 0 && trabaja;
    if (trabaja && a.ocupado && anim && !piensa) {
      var quieto = t - (a.tEvento == null ? t : a.tEvento);
      if (quieto > 6) gesto = Math.floor((quieto - 6) / 4 + m.semilla) % 4;
    }
    m.cuerpo.rotation.x = acercar(m.cuerpo.rotation.x, corre ? .25 : recostado ? -.18 : gesto === 2 ? -.16 : trabaja ? .08 : 0, k);
    // Pantalla viva mientras trabaja: las líneas de «trabaja» se redibujan cada poco
    if (trabaja && a.ocupado && anim && a.mesa.modo === 'trabaja' + a.color && t > (a.tPant || 0)) {
      a.mesa.modo = '';
      this.pintarPantalla(a.mesa, 'trabaja', a.color);
      a.tPant = t + .7;
    }
    // Brazos
    var saluda = !!(a.visita && t < a.visita.saludo && !a.ocupado && !andando);
    var hablaYo = !!(this.visita && this.visita.habla === a);
    m.brazos.forEach(function (b, i) {
      var l = b.userData.lado, rx = (i ? 1 : -1) * sw * .7, rz = l * .1;
      if (saluda && l > 0) { rx = -2.8; rz = -.35 + (anim ? Math.sin(t * 9) * .35 : 0); }   // saluda (visita; quieto: mano en alto)
      else if (piensa && l > 0) { rx = -2.3; rz = -.55; }                              // mano en la barbilla
      else if (gesto === 1 && l > 0) { rx = -2.9 + (Math.sin(t * 9) * .1); rz = -.75; } // se rasca la cabeza
      else if (gesto === 2) { rx = -2.9; rz = l * .8; }                                 // manos detrás de la nuca
      else if (gesto === 3) { rx = l > 0 ? -1.1 : -.6; rz = 0; }                        // repasa los papeles
      else if (trabaja) { rx = -1.25 + (anim ? Math.sin(t * (piensa ? 5 : 18) + i * 2) * .12 : 0); rz = l * .02; }
      else if (a.dormido) { rx = recostado ? .1 : -1.4; rz = l * (recostado ? .25 : 0); }
      else if (l > 0 && m.taza.visible && !andando) {
        // Sorbo de café cada pocos segundos
        var ciclo = ((t + a.m.sorbo) % 5) / 5;
        rx = ciclo > .75 ? -2.2 : -.7;
        rz = ciclo > .75 ? -.45 : 0;
      } else if (a.actividad === 'paseo' && !andando) { rx = l > 0 && Math.sin(t * .7 + m.semilla) > .6 ? -2.6 : 0; }
      else if (a.actividad === 'mesa' && sentado) { rx = -1.0; rz = 0; }
      b.rotation.x = acercar(b.rotation.x, rx, k);
      b.rotation.z = acercar(b.rotation.z, rz, k);
    });
    // Cabeza: mira alrededor, se inclina pensando o dormido
    var cz = 0, cx = 0, cy = 0;
    if (a.dormido) { cz = .35; cx = .15; }
    else if (a.piensa > 0) { cz = .2; cx = -.2; }
    else if (gesto === 1) { cz = .15; }
    else if (gesto === 2) { cx = -.25; }
    else if (gesto === 3) { cx = .35; cy = .55; }
    else if (hablaYo) { if (anim) cx = Math.sin(t * 7) * .06; }                      // habla en la visita: mira a la cámara y asiente
    else if (!andando && anim) cy = Math.sin(t * .5 + m.semilla) * .5 * (trabaja ? .15 : 1);
    m.cabeza.rotation.z = acercar(m.cabeza.rotation.z, cz, k);
    m.cabeza.rotation.x = acercar(m.cabeza.rotation.x, cx, k);
    m.cabeza.rotation.y = acercar(m.cabeza.rotation.y, cy, k * .5);
    m.parpadeo -= dt;
    if (m.parpadeo < 0) m.parpadeo = 2.5 + Math.random() * 3.5;
    var ojo = a.dormido ? .15 : (anim && m.parpadeo < .12 ? .15 : 1);
    m.ojos.forEach(function (o) { o.scale.y = ojo; });
    if (a.piensa > 0) a.piensa -= dt;
    // Icono de la etiqueta según lo que hace
    var ico = saluda ? '👋' : a.piensa > 0 ? 'piensa' : a.dormido ? 'zzz' : trabaja ? '💻' : a.actividad === 'corre' ? '🏃' : m.taza.visible ? '☕' : a.actividad === 'sofa' ? '🛋️' : '';
    if (ico !== a.etq.icoTxt) {
      a.etq.icoTxt = ico;
      a.etq.ico.innerHTML = ico === 'piensa' ? '<span class="ibia-o-burbuja"><i></i><i></i><i></i></span>' : ico === 'zzz' ? '<span class="ibia-o-zzz">z<small>z</small></span>' : ico;
      if (this.sel === a) this.pintarFicha();
    }
  };

  /* ---------- Etiquetas y cámara ---------- */
  Oficina.prototype.ponerEtiquetas = function (w, h) {
    var v = this.v, cam = this.camara, self = this, t = this.reloj;
    // Solo se ven con trabajo en curso, la del seleccionado y la del muñeco bajo el ratón (con fundido por CSS). Excepción: en
    // la visita guiada, la de IBIA, la de los agentes que presenta y la del reloj cuando lo enseña
    var ver = function (etq, si) { if (etq.ver !== si) { etq.ver = si; etq.hasta = t + .4; etq.el.classList.toggle('ibia-o-oculta', !si); } };
    for (var n0 in this.agentes) { var a0 = this.agentes[n0]; ver(a0.etq, a0.ocupado > 0 || a0 === self.sel || a0 === self.encima || !!a0.visita); }
    ver(this.ibia.etq, this.ibia.ocupado > 0 || !!this.visita);
    var reloj = !!(this.visita && this.visita.reloj);
    this.etiquetas.forEach(function (e) { ver(e.etq, e.nodo.ocupado > 0 || (reloj && e.nodo === self.relojTareas)); });
    // Solo se recolocan las visibles y las que se están desvaneciendo; el estilo se toca solo si cambia
    var poner = function (etq, x, y, z) {
      if (!etq.ver && t > etq.hasta) return;
      v.set(x, y, z).project(cam);
      var fuera = v.z > 1 || v.x < -1.2 || v.x > 1.2 || v.y < -1.2 || v.y > 1.2;
      if (fuera !== etq.fuera) { etq.fuera = fuera; etq.el.style.display = fuera ? 'none' : ''; }
      if (fuera) return;
      var tr = 'translate(' + ((v.x * .5 + .5) * w).toFixed(1) + 'px,' + ((-v.y * .5 + .5) * h).toFixed(1) + 'px) translate(-50%,-100%)';
      if (tr !== etq.tr) { etq.tr = tr; etq.el.style.transform = tr; }
    };
    for (var n in this.agentes) {
      var a = this.agentes[n];
      poner(a.etq, a.pos[0], a.sentado ? 1.25 : 1.4, a.pos[1]);
    }
    poner(this.ibia.etq, this.ibia.pos[0], 2.35, this.ibia.pos[1]);
    this.etiquetas.forEach(function (e) { poner(e.etq, e.nodo.pos[0], e.altura, e.nodo.pos[1]); });
  };

  // Vista general: tres cuartos desde la calle y algo a la izquierda (se ve la entrada), como una maqueta
  var VISTA = { theta: -.36, phi: .92, x: -5, z: -1.5 };
  Oficina.prototype.vistaGeneral = function (ya) {
    var d = Math.max(40, this.anchoTotal * 1.45 + 20);
    this.seguir = false;
    this.cam = this.cam || {};
    this.objetivo = { x: VISTA.x, z: VISTA.z, dist: d, theta: VISTA.theta, phi: VISTA.phi };
    if (ya) { for (var k in this.objetivo) this.cam[k] = this.objetivo[k]; }
  };

  Oficina.prototype.volarA = function (x, z, dist) {
    this.objetivo = { x: x, z: z, dist: dist, theta: this.objetivo.theta, phi: Math.min(this.objetivo.phi, .95) };
  };

  Oficina.prototype.moverCamara = function (dt) {
    var c = this.cam, o = this.objetivo;
    if (this.seguir && this.sel) { o.x = this.sel.pos[0]; o.z = this.sel.pos[1]; }
    var k = QUIETO ? 1 : 1 - Math.exp(-dt * 4);
    ['x', 'z', 'dist', 'theta', 'phi'].forEach(function (p) { c[p] = acercar(c[p], o[p], k); });
    this.camara.position.set(c.x + Math.sin(c.theta) * Math.sin(c.phi) * c.dist, Math.cos(c.phi) * c.dist, c.z + Math.cos(c.theta) * Math.sin(c.phi) * c.dist);
    this.camara.lookAt(c.x, 0, c.z);
  };

  Oficina.prototype.controles = function () {
    var self = this, el = this.raiz, T = this.T;
    var ray = new T.Raycaster(), ptr = new T.Vector2();
    var arr = null, movido = 0;
    var pick = function (e) {
      var r = el.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, self.camara);
      var munecos = [];
      for (var n in self.agentes) munecos.push(self.agentes[n].m.root);
      var h = ray.intersectObjects(munecos, true)[0];
      if (h) {
        var m = h.object.userData.muneco;
        for (var n2 in self.agentes) if (self.agentes[n2].m === m) return { agente: self.agentes[n2] };
      }
      var s = ray.intersectObjects(self.pulsables, false)[0];
      return s ? { oficina: s.object.userData.oficina, punto: s.point } : null;
    };
    // Lo que hay bajo el ratón (mano y etiqueta), como mucho 10 veces por segundo; el último movimiento siempre se mira
    var pend = null, tPick = 0, tmr = 0;
    var mirar = function () {
      tmr = 0;
      if (!pend || arr || !self.r) return;
      tPick = performance.now();
      var p = pick(pend);
      pend = null;
      el.classList.toggle('ibia-o-mano', !!(p && (p.agente || p.oficina)));
      self.encima = (p && p.agente) || null;   // su etiqueta se muestra mientras el ratón esté encima
    };
    // Botones, ficha y panel de la visita no mueven la cámara
    var fuera = function (e) { return e.target.closest && e.target.closest('button, .ibia-o-ficha, .ibia-o-visita'); };
    // En la visita guiada, si el usuario toca la cámara, las frases de esa parada ya no la mueven (ver frase)
    var libre = function () { if (self.visita) self.camLibreVisita(); };
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.addEventListener('pointerdown', function (e) {
      if (fuera(e)) return;
      libre();
      arr = { x: e.clientX, y: e.clientY, mover: e.button === 2 || e.shiftKey };
      movido = 0;
      el.classList.add('ibia-o-arrastra');
      if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', function (e) {
      if (!arr) {
        if (fuera(e)) return;
        pend = { clientX: e.clientX, clientY: e.clientY };
        if (!tmr) tmr = setTimeout(mirar, Math.max(0, 100 - (performance.now() - tPick)));
        return;
      }
      var dx = e.clientX - arr.x, dy = e.clientY - arr.y;
      movido += Math.abs(dx) + Math.abs(dy);
      var o = self.objetivo;
      if (arr.mover) {
        var f = o.dist * .0018;
        o.x -= (Math.cos(o.theta) * dx + Math.sin(o.theta) * dy) * f;
        o.z -= (Math.cos(o.theta) * dy - Math.sin(o.theta) * dx) * f;
        self.seguir = false;
      } else {
        o.theta -= dx * .006;
        o.phi = Math.max(.3, Math.min(1.35, o.phi - dy * .005));
      }
      arr.x = e.clientX; arr.y = e.clientY;
    });
    var soltar = function (e) {
      if (!arr) return;
      var clic = movido < 6;
      arr = null;
      el.classList.remove('ibia-o-arrastra');
      if (!clic || !e || e.button === 2) return;
      if (self.visita) return;   // en la visita no se abre ficha ni se vuela: se pelearía con el guion
      var p = pick(e);
      if (p && p.agente) self.seleccionar(p.agente);
      else if (p && p.oficina) { self.seleccionar(null); self.volarA(p.oficina.cx, p.oficina.cz * .85, Math.max(13, p.oficina.ancho * 1.3)); }
    };
    el.addEventListener('pointerup', soltar);
    el.addEventListener('pointercancel', function () { arr = null; el.classList.remove('ibia-o-arrastra'); });
    el.addEventListener('pointerleave', function () { pend = null; self.encima = null; });
    el.addEventListener('dblclick', function (e) { if (!fuera(e)) { libre(); self.seleccionar(null); self.vistaGeneral(); } });
    el.addEventListener('wheel', function (e) {
      e.preventDefault();
      libre();
      self.objetivo.dist = Math.max(5, Math.min(self.anchoTotal * 2 + 20, self.objetivo.dist * (1 + e.deltaY * .0012)));
    }, { passive: false });
  };

  /* ---------- Ficha del agente seleccionado ---------- */
  var ACTIVIDAD = {
    trabaja: 'Working at the desk', corre: 'Running to the desk', yendo: 'Walking', cafe: 'Having a coffee at the bar',
    mesa: 'Sitting at the desk', sofa: 'Resting on the sofa', paseo: 'Stretching the legs', duerme: 'Inactive agent (sleeping)'
  };
  Oficina.prototype.seleccionar = function (a) {
    if (this.sel) this.sel.etq.el.classList.remove('ibia-o-sel');
    this.sel = a;
    this.seguir = !!a;   // al elegir un agente la cámara le sigue (se puede desactivar en la ficha)
    if (!a) { this.ficha.hidden = true; return; }
    a.etq.el.classList.add('ibia-o-sel');
    this.volarA(a.pos[0], a.pos[1], 9);
    this.pintarFicha();
  };
  Oficina.prototype.pintarFicha = function () {
    var a = this.sel;
    if (!a) return;
    var act = a.dormido && a.activo ? 'Taking a nap on the sofa' : (a.hueco && a.hueco.tipo === 'mesa' && a.actividad === 'mesa' ? 'Having a coffee at a table' : ACTIVIDAD[a.actividad] || 'Around the office');
    if (a.ocupado && a.fuente) act = 'Querying <b>' + esc(a.fuente) + '</b>';
    this.ficha.innerHTML = '<button type="button" class="ibia-o-x" data-o="cerrar" aria-label="Close">✕</button>'
      + '<h4><i style="background:' + (a.activo ? a.color : C.gris) + '"></i>' + esc(a.nombre) + '</h4>'
      + '<p>' + esc(a.area) + ' · ' + esc(a.activo ? 'Active' : a.estado === 'Borrador' ? 'In preparation' : 'Inactive') + '</p>'
      + '<div class="ibia-o-act">' + act + '</div>'
      + '<p>Queries since you opened this view: <b>' + a.consultas + '</b></p>'
      + '<div class="ibia-o-acc"><button type="button" class="ibia-o-btn' + (this.seguir ? ' ibia-o-pri' : '') + '" data-o="seguir">' + (this.seguir ? 'Following' : 'Follow with the camera') + '</button>'
      + (this.op.simular && a.activo ? '<button type="button" class="ibia-o-btn" data-o="simular" title="Only on your screen: nothing runs on any server">Simulate a query</button>' : '') + '</div>';
    this.ficha.hidden = false;
  };

  /* ---------- Vuelos: aviones de papel (preguntas y respuestas) y cubos de datos ---------- */
  Oficina.prototype.avion = function (color) {
    var T = this.T, g = new T.Group();
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([0, 0, .35, -.22, 0, -.2, 0, .02, -.12, 0, 0, .35, 0, .02, -.12, .22, 0, -.2, 0, 0, .35, 0, .02, -.12, 0, -.1, -.15], 3));
    geo.computeVertexNormals();
    var m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: '#ffffff', emissive: color, emissiveIntensity: .35, side: T.DoubleSide }));
    m.castShadow = true;
    m.scale.setScalar(1.7);
    g.add(m);
    return g;
  };

  /** Lanza un objeto por un arco de a hasta b (puntos {pos:[x,z], altura}); la promesa se cumple al llegar. */
  Oficina.prototype.volar = function (obj, a, b, seg, alto) {
    var T = this.T, self = this, t = 0;
    this.linealizar(obj);
    this.escena.add(obj);
    seg = QUIETO ? .01 : seg;
    var p0 = new T.Vector3(), p1 = new T.Vector3(), c = new T.Vector3(), q = new T.Vector3(), q2 = new T.Vector3();
    return new Promise(function (listo) {
      self.vuelos.push({
        paso: function (dt) {
          var A = a.pos ? a : a(), B = b.pos ? b : b();
          p0.set(A.pos[0], A.altura, A.pos[1]);
          p1.set(B.pos[0], B.altura, B.pos[1]);
          c.addVectors(p0, p1).multiplyScalar(.5);
          c.y += alto + p0.distanceTo(p1) * .12;
          t = Math.min(1, t + dt / seg);
          var e = suave(t), e2 = Math.min(1, e + .02);
          var u = 1 - e, u2 = 1 - e2;
          q.set(u * u * p0.x + 2 * u * e * c.x + e * e * p1.x, u * u * p0.y + 2 * u * e * c.y + e * e * p1.y, u * u * p0.z + 2 * u * e * c.z + e * e * p1.z);
          q2.set(u2 * u2 * p0.x + 2 * u2 * e2 * c.x + e2 * e2 * p1.x, u2 * u2 * p0.y + 2 * u2 * e2 * c.y + e2 * e2 * p1.y, u2 * u2 * p0.z + 2 * u2 * e2 * c.z + e2 * e2 * p1.z);
          obj.position.copy(q);
          if (q2.distanceToSquared(q) > 1e-6) obj.lookAt(q2);
          // El grupo mira hacia donde va (lookAt rehace su giro cada fotograma); lo que da vueltas es la pieza de dentro
          if (obj.userData.gira && obj.children[0]) obj.children[0].rotation.x += dt * 6;
          if (t >= 1) { listo(); return false; }
          return true;
        },
        fin: function () {
          self.escena.remove(obj);
          obj.traverse(function (x) { if (x.isMesh) { x.geometry.dispose(); x.material.dispose(); } });
        }
      });
    });
  };

  /** Cubo de datos; eco = el pequeño y translúcido del vaivén mientras se espera. */
  Oficina.prototype.cubo = function (color, eco) {
    var T = this.T;
    var m = new T.Mesh(new T.BoxGeometry(.22, .22, .22), new T.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: eco ? .35 : .6, transparent: !!eco, opacity: eco ? .65 : 1 }));
    if (eco) m.scale.setScalar(.55);
    m.castShadow = true;
    var g = new T.Group();
    g.add(m);
    g.userData.gira = true;   // volar() hace girar el cubo (su primera pieza) dentro del grupo
    return g;
  };

  /** Punto de vuelo de un agente (su pantalla si está en la mesa; su cabeza si no). */
  function puntoAgente(a) {
    return function () {
      if (a.esIbia) return { pos: a.pos, altura: 2 };
      return { pos: a.pos, altura: a.sentado ? 1.1 : 1.3 };
    };
  }

  /* ---------- Eventos de traza ---------- */
  Oficina.prototype.evento = function (e) {
    if (!this.r) return Promise.resolve();
    var self = this;
    this.anotar(e);   // tablón y monitor, al momento
    var info = this.ids[e.id] || (this.ids[e.id] = { cola: Promise.resolve(), agentes: [], gen: this.gen || 0 });
    // gen cambia con ponerAlDia: lo que quedara en cola de antes ya no se aplica
    info.cola = info.cola.then(function () { if (self.r && info.gen === (self.gen || 0)) return self.paso(e, info); })
      .then(function () { self.sucio = true; })
      .catch(function (err) { if (window.console) console.error(err); });
    return info.cola;
  };

  /** Cubo pequeño que va y vuelve despacio entre el rack y el agente mientras se espera el dato (w.activo). */
  Oficina.prototype.vaiven = function (w, col) {
    if (QUIETO) return;
    var self = this, ida = false, rack = { pos: w.rk.pos, altura: w.rk.altura };
    var vuelta = function () {
      if (!w.activo || !self.r) return;
      ida = !ida;
      self.volar(self.cubo(col, true), ida ? rack : puntoAgente(w.a), ida ? puntoAgente(w.a) : rack, 2.6, .6).then(vuelta);
    };
    setTimeout(vuelta, 300);
  };

  /** Deja de esperar datos (de una traza o de un rack/agente concreto). */
  function pararEsperas(info, rk, a) {
    (info.esperas || []).forEach(function (w) { if (w.activo && (!rk || (w.rk === rk && (!a || w.a === a)))) w.activo = false; });
  }

  /** Pone la escena al día sin animar lo atrasado (p. ej. al volver a una pestaña que estaba oculta).
     trazas: lista con los eventos de cada traza aún abierta (con «inicio» y sin «fin»). */
  Oficina.prototype.ponerAlDia = function (trazas) {
    if (!this.r) return;
    var self = this, n;
    this.gen = (this.gen || 0) + 1;
    for (var id0 in this.ids) pararEsperas(this.ids[id0]);
    this.ids = {};
    for (n in this.agentes) { var a0 = this.agentes[n]; a0.ocupado = 0; a0.fuente = null; a0.piensa = 0; }
    this.ibia.ocupado = 0;
    this.relojTareas.ocupado = 0;
    for (var k in this.racks) this.racks[k].ocupado = 0;
    (trazas || []).forEach(function (evs) {
      if (!evs || !evs.length) return;
      var id = evs[0].id, info = self.ids[id] = { cola: Promise.resolve(), agentes: [], gen: self.gen, esperas: [] }, pend = {};
      evs.forEach(function (e) {
        self.anotar(e);
        if (e.fase === 'inicio') {
          if (e.origen === 'tarea') { info.tarea = { nombre: e.tarea || '', disparador: e.disparador }; self.relojTareas.ocupado++; }
          else { self.ibia.ocupado++; info.ibia = true; }
        }
        var a = self.agentes[e.agente];
        if (a && (e.fase === 'agente' || e.fase === 'herramienta') && info.agentes.indexOf(a) < 0) { info.agentes.push(a); a.ocupado++; }
        if (a) a.ultima = e.fase;
        if (e.fase === 'herramienta') pend[e.agente || ''] = e;
        else if (e.fase === 'dato') delete pend[e.agente || ''];
      });
      // Sus agentes, ya sentados y trabajando (pensando si fue lo último que hicieron)
      info.agentes.forEach(function (a) {
        a.ruta = []; a.alLlegar = null; a.m.taza.visible = false;
        self.irAMesa(a, true, 'trabajo');
        self.pintarPantalla(a.mesa, 'trabaja', a.color);
        a.tEvento = self.reloj;
        if (a.ultima === 'piensa') a.piensa = 120;
      });
      // Consultas sin dato todavía: rack ocupado y cubo en vaivén
      for (var q in pend) {
        var e = pend[q], rk = self.racks[e.fuente] || self.racks.conocimiento, ag = self.agente(e.agente);
        rk.ocupado++;
        ag.fuente = rk.nombre;
        self.pintarPantalla(ag === self.ibia ? self.mesaIbia : ag.mesa, 'fuente', rk.color, rk.nombre);
        var w = { rk: rk, a: ag, activo: true };
        info.esperas.push(w);
        self.vaiven(w, info.tarea ? C.prog : self.color(id));
      }
    });
    // Quien se quedó trabajando sin traza abierta vuelve a su rutina
    for (n in this.agentes) {
      var x = this.agentes[n];
      if (!x.ocupado && x.activo && (x.actividad === 'trabaja' || x.actividad === 'corre')) { this.pintarPantalla(x.mesa, 'reposo'); this.descansar(x, false, 'cafe'); }
    }
    if (!this.ibia.ocupado) this.pintarPantalla(this.mesaIbia, 'reposo');
    if (this.sel) this.pintarFicha();
    this.decir(Object.keys(this.ids).length ? 'Work in progress…' : 'Waiting for questions…');
  };

  Oficina.prototype.agente = function (nombre) {
    return (nombre && this.agentes[nombre]) || this.ibia;
  };

  Oficina.prototype.paso = function (e, info) {
    var self = this;
    if (e.fase === 'inicio' && e.origen === 'tarea') info.tarea = { nombre: e.tarea || '', disparador: e.disparador };
    var col = info.tarea ? C.prog : this.color(e.id);
    var a = this.agente(e.agente);
    var esIbia = a === this.ibia;
    var nA = esIbia ? 'IBIA' : '<b>' + esc(a.nombre) + '</b>';
    var nT = info.tarea && info.tarea.nombre ? ' «' + esc(info.tarea.nombre) + '»' : '';
    var pIbia = { pos: this.ibia.pos, altura: 1.9 };
    // Cada evento marca el momento (para los gestos de espera) y acaba el «pensando» anterior; «piensa» dura hasta el siguiente
    if (!esIbia) {
      a.tEvento = this.reloj;
      a.piensa = e.fase === 'piensa' ? (a.ocupado ? 120 : 1.2) : 0;
    }
    switch (e.fase) {
      case 'inicio':
        if (info.tarea) {
          this.relojTareas.ocupado++;
          this.decir('<b>Scheduled task' + nT + '</b> ' + esc(DISPARO[info.tarea.disparador] || ''));
          return esperar(.8);
        }
        this.ibia.ocupado++;
        info.ibia = true;
        // Demo: la pregunta sintética (opcional) se muestra escapada en el HUD
        this.decir(e.pregunta ? (e.dep ? '<b>' + esc(e.dep) + '</b> asks: ' : 'New question: ') + '«' + esc(corto(e.pregunta, 90)) + '»'
          : 'A question arrives' + (e.dep ? ' from <b>' + esc(e.dep) + '</b>' : '') + ' at reception');
        return this.volar(this.avion(col), { pos: this.entrada.pos, altura: this.entrada.altura }, pIbia, 1.4, 1);
      case 'memoria':
        this.decir('IBIA checks earlier conversations…');
        this.pintarPantalla(this.mesaIbia, 'fuente', C.ibia, 'Memory');
        return esperar(.9).then(function () { self.pintarPantalla(self.mesaIbia, 'reposo'); });
      case 'agente':
        if (esIbia) { this.decir('IBIA handles it personally'); this.pintarPantalla(this.mesaIbia, 'trabaja', C.ibia); return esperar(.6); }
        if (info.agentes.indexOf(a) < 0) { info.agentes.push(a); a.ocupado++; a.consultas++; }
        this.decir((info.tarea ? 'The task' + nT + ' goes straight to ' : 'IBIA passes the query to ') + nA + ', who heads to the desk');
        var corre = this.irAMesa(a, false, 'trabajo').then(function () { self.pintarPantalla(a.mesa, 'trabaja', a.color); });
        var desde = info.tarea ? { pos: this.relojTareas.pos, altura: this.relojTareas.altura } : pIbia;
        return Promise.all([this.volar(this.avion(col), desde, puntoAgente(a), 1.6, 1.5), corre]);
      case 'piensa':
        if (esIbia) a.piensa = 1.2;
        this.decir(esIbia ? 'IBIA works out who can help…' : nA + ' is thinking…');
        return esperar(.9);
      case 'herramienta':
        var rk = this.racks[e.fuente] || this.racks.conocimiento;
        if (!esIbia && info.agentes.indexOf(a) < 0) { info.agentes.push(a); a.ocupado++; a.consultas++; }
        var listo = esIbia ? Promise.resolve() : this.irAMesa(a, false, 'trabajo');
        rk.ocupado++;
        a.fuente = rk.nombre;
        if (this.sel === a) this.pintarFicha();
        this.decir(nA + ' queries <b>' + esc(rk.nombre) + '</b>' + (e.herramienta ? ' · ' + esc(e.herramienta) : ''));
        // Hasta que llegue el dato, el rack parpadea (rk.ocupado) y un cubo va y vuelve en bucle
        var espera = { rk: rk, a: a, activo: true };
        (info.esperas || (info.esperas = [])).push(espera);
        return listo.then(function () {
          self.pintarPantalla(esIbia ? self.mesaIbia : a.mesa, 'fuente', rk.color, rk.nombre);
          return self.volar(self.cubo(col), puntoAgente(a), { pos: rk.pos, altura: rk.altura }, 1.2, .8);
        }).then(function () { self.vaiven(espera, col); });
      case 'dato':
        var rk2 = this.racks[e.fuente] || this.racks.conocimiento;
        var mal = e.ok === false;
        pararEsperas(info, rk2, a);
        this.decir(mal ? '<b>' + esc(rk2.nombre) + '</b> could not return the data' : '<b>' + esc(rk2.nombre) + '</b> returns the data to ' + nA);
        return this.volar(this.cubo(mal ? C.rojo : rk2.color), { pos: rk2.pos, altura: rk2.altura }, puntoAgente(a), 1.2, .8).then(function () {
          if (info.gen !== (self.gen || 0)) return;
          rk2.ocupado = Math.max(0, rk2.ocupado - 1);
          self.pintarPantalla(esIbia ? self.mesaIbia : a.mesa, mal ? 'error' : 'ok', mal ? C.rojo : C.ok, rk2.nombre);
          return esperar(.4);
        }).then(function () { if (!esIbia && a.ocupado) self.pintarPantalla(a.mesa, 'trabaja', a.color); });
      case 'fin':
        var colFin = e.ok === false ? C.rojo : C.ok;
        var ms = e.ms ? ' · ' + (e.ms / 1000).toFixed(1) + ' s' : '';
        var vuelta;
        if (info.tarea) {
          this.decir('<b>Task' + nT + ' finished</b>' + (e.ok === false ? ' unresolved' : '') + ms);
          vuelta = esIbia ? Promise.resolve() : this.volar(this.avion(colFin), puntoAgente(a), { pos: this.relojTareas.pos, altura: this.relojTareas.altura }, 1.4, 1.2);
        } else {
          if (e.bloqueado) this.decir('<b>Blocked by permissions</b> · the question never reaches the model' + ms);
          else this.decir((esIbia ? 'IBIA' : nA + ' sends the result to IBIA, who') + (e.ok === false ? ' answers without a solution' : ' delivers the answer') + ms);
          vuelta = (esIbia ? Promise.resolve() : this.volar(this.avion(colFin), puntoAgente(a), pIbia, 1.5, 1.5)).then(function () {
            return self.volar(self.avion(colFin), pIbia, { pos: self.entrada.pos, altura: self.entrada.altura }, 1.2, 1);
          });
        }
        pararEsperas(info);
        return vuelta.then(function () {
          if (info.gen !== (self.gen || 0)) return;   // la escena se puso al día mientras tanto
          info.agentes.forEach(function (x) {
            x.ocupado = Math.max(0, x.ocupado - 1);
            if (!x.ocupado) x.piensa = 0;
            if (!x.ocupado) {
              x.fuente = null;
              // Trabajo hecho: un rato en la mesa y a por un café
              setTimeout(function () { if (!x.ocupado && self.r) { self.pintarPantalla(x.mesa, 'reposo'); self.descansar(x, false, 'cafe'); } }, QUIETO ? 0 : 2500);
            }
          });
          if (info.ibia) self.ibia.ocupado = Math.max(0, self.ibia.ocupado - 1);
          if (info.tarea) self.relojTareas.ocupado = Math.max(0, self.relojTareas.ocupado - 1);
          if (!self.ibia.ocupado) self.pintarPantalla(self.mesaIbia, 'reposo');
          delete self.ids[e.id];
          if (self.sel) self.pintarFicha();
          if (!Object.keys(self.ids).length) setTimeout(function () { if (!Object.keys(self.ids).length && self.r) self.decir('Waiting for questions…'); }, 3000);
        });
    }
    return Promise.resolve();
  };

  /* ---------- Visita guiada: IBIA enseña la oficina, con subtítulos y la voz del navegador (voz.js) ---------- */
  // Guion. quien: 'IBIA' | 'soporte' | 'pedidos'; cam: encuadre al empezar la parada (o en esa frase); racks: los que parpadean
  // en esa frase ('todos', en ola); saludo: el agente saluda con la mano. «otros» sustituye a «pedidos» si Pedidos no está en la
  // vista (hoy solo lo ve IT). Sin nombres de personas ni preguntas; los tickets son «tickets de IT», nunca el producto.
  var GUION = [
    { id: 'intro', quien: 'IBIA', cam: 'ibia', frases: [
      { t: 'Hi! I’m IBIA, Iberfrasa’s AI assistant.' },
      { t: 'You can find me on the company intranet, in the button at the bottom right.' },
      { t: 'This is my office. Each figure is an agent: a helper who is an expert in one topic.', cam: 'general' },
      { t: 'When you ask me something, I pick the agent who knows best and pass on your question.' },
      { t: 'If none of them fits, I answer you myself.' },
      { t: '{hoy}' }] },
    { id: 'soporte', quien: 'soporte', cam: 'agente', frases: [
      { t: 'Hi! I’m IT support. I help with the intranet and everyday IT problems.', saludo: true },
      { t: 'Signing in, two-step verification, e-mail, the printer or the VPN.' },
      { t: 'I explain the steps one by one, short and simple, so you can fix it yourself.' },
      { t: 'I also tell you how your IT tickets are going and, if needed, I open one for you.', racks: ['invgate'] },
      { t: 'First I show you what I’m going to send, and I only send it if you say yes.', racks: ['invgate'] },
      { t: 'And when a new ticket arrives, I leave IT a note on who could solve it.', racks: ['invgate'] },
      { t: 'Oh, and I will never ask for your login details.' }] },
    { id: 'pedidos', quien: 'pedidos', cam: 'agente', frases: [
      { t: 'Hi! I’m Orders. I turn customer orders into ERP orders automatically.', saludo: true },
      { t: 'I find them in your e-mail, if connected, or read the one you attach in the chat.', racks: ['outlook', 'dgx'] },
      { t: 'I pick out the customer, the delivery and every item with its quantity.' },
      { t: 'If something doesn’t add up, like a total or a barcode, I let you know.' },
      { t: 'I never make things up: it all comes from the document. Then I enter it in the ERP.', racks: ['ax'] }] },
    { id: 'otros', quien: 'IBIA', cam: 'general', frases: [   // en dos enunciados: ninguno pasa de ~90 caracteres
      { t: 'There are more agents for specific teams.' },
      { t: 'For example, one turns customer orders sent by e-mail into ERP orders automatically.' }] },
    { id: 'fuentes', quien: 'IBIA', cam: 'servidores', frases: [
      { t: 'To answer with real figures, the agents query the company’s data sources.', racks: 'todos' },
      { t: 'Each cabinet in this room is one of them: AX, Power BI, the intranet, IT tickets…', racks: ['ax', 'powerbi', 'intranet', 'invgate'] },
      { t: '…and, if you connect it, your Microsoft 365 account: e-mail and files, always as you.', racks: ['outlook', 'sharepoint', 'onedrive'] },
      { t: 'Each person can only use the agents they are allowed to.' },
      { t: 'And the brain behind it all runs on the company’s own server.', racks: ['dgx'] },
      { t: 'Some jobs we do on our own, without anyone asking: they go through this clock.', cam: 'reloj' }] },
    { id: 'adios', quien: 'IBIA', cam: 'tablon', frases: [
      { t: 'This screen shows what happens live, without the questions or who asks them.' },
      { t: 'Shall we try? Click the IBIA button and ask me anything.', cam: 'ibia' },
      { t: 'Thanks for visiting!', cam: 'general' }] }
  ];
  var ROL = { IBIA: 'IBIA', soporte: 'Soporte IT', pedidos: 'Pedidos' };   // papeles de IbiaVoz.elegir
  // Encuadres: [θ, φ, distancia, altura del sujeto] (θ = 0: desde la calle); el punto de mira sale de encuadre(). Ajustados con
  // capturas: IBIA, el reloj y el tablón están en alto y se apunta a esa altura (si no, quedaban cortados por arriba)
  var ENCUADRES = { ibia: [.85, 1.12, 10, 1.1], agente: [-.25, 1, 8, 0], servidores: [-.9, 1, 13, 0], reloj: [.2, 1.15, 7, 1.5], tablon: [-.3, 1.2, 10.5, 1.45] };
  /** Segundos de una frase sin voz: 0,067 s por carácter + 0,6, entre 1,8 y 9 (como IbiaVoz.estimar). */
  function duracionFrase(t) { return window.IbiaVoz ? window.IbiaVoz.estimar(t) : Math.max(1.8, Math.min(9, String(t).length * .067 + .6)); }

  /** Primer agente activo cuyo nombre encaja con re1; si no, con re2 y del área dada. */
  Oficina.prototype.buscarAgente = function (re1, re2, area) {
    var l = [];
    for (var n in this.agentes) if (this.agentes[n].activo) l.push(this.agentes[n]);
    return l.filter(function (a) { return re1.test(a.nombre); })[0]
      || (re2 ? l.filter(function (a) { return re2.test(a.nombre) && (!area || a.area === area); })[0] : null) || null;
  };

  /** Paradas de esta vista: {n}/{m} de los agentes activos, sin la parada de quien falte y la alternativa si falta Pedidos. */
  Oficina.prototype.montarGuion = function (ags) {
    var activos = this.lista.filter(function (a) { return (a.Estado || 'Activo') === 'Activo'; }), areas = {};
    activos.forEach(function (a) { areas[a.Area || 'Other'] = 1; });
    var n = activos.length, m = Object.keys(areas).length, dos = (ags.soporte ? 1 : 0) + (ags.pedidos ? 1 : 0);
    var hoy = n === 1 ? 'Today 1 agent works here, in 1 area. ' : n ? 'Today ' + n + ' agents work here, in ' + m + (m === 1 ? ' area. ' : ' areas. ') : '';
    hoy += !dos ? 'Now I’ll show you how they work.' : n < 2 ? 'Let me introduce one of them.' : dos === 1 ? 'Let me introduce one.' : 'Let me introduce two.';
    return GUION.filter(function (P) {
      return P.id === 'soporte' ? !!ags.soporte : P.id === 'pedidos' ? !!ags.pedidos : P.id === 'otros' ? !ags.pedidos : true;
    }).map(function (P) {
      return { id: P.id, quien: P.quien, cam: P.cam, agente: ags[P.quien] || null,
        frases: P.frases.map(function (F) { var x = {}; for (var k in F) x[k] = F[k]; x.t = x.t.replace('{hoy}', hoy); return x; }) };
    });
  };

  /** Duración estimada de la visita sin voz (s), con las paradas de esta vista. */
  Oficina.prototype.duracionVisita = function () {
    var ps = this.visita ? this.visita.paradas : this.montarGuion({ soporte: this.buscarAgente(/^it support$/i, /support/i, 'IT'), pedidos: this.buscarAgente(/^orders$/i) });
    var s = 0;
    ps.forEach(function (P) { P.frases.forEach(function (F) { s += duracionFrase(F.t) + .35; }); });
    return s;
  };

  Oficina.prototype.empezarVisita = function () {
    if (this.visita) return;
    if (!this.r) { if (!this.T) this.visitaPendiente = true; return; }   // empieza al final de iniciar
    var self = this, ags = { soporte: this.buscarAgente(/^it support$/i, /support/i, 'IT'), pedidos: this.buscarAgente(/^orders$/i) };
    var v = this.visita = { gen: (this.visitaGen = (this.visitaGen || 0) + 1), paradas: this.montarGuion(ags), p: 0, f: 0, n: 0,
      pausa: false, camLibre: false, habla: null, voces: null, vozOn: true, u: null, tmr: 0, presentados: [] };
    v.total = 0;
    v.paradas.forEach(function (P, i) { v.total += P.frases.length; if (P.agente) v.presentados.push({ a: P.agente, p: i }); });
    // Interfaz: fuera ficha, HUD y pista; panel, botón «Salir» y teclado (Esc, flechas, espacio o P)
    this.seleccionar(null);
    this.seguir = false;
    this.hud.hidden = true;
    this.pista.hidden = true;
    this.panelVisita.hidden = false;
    this.btnVisita.textContent = '■ Exit the tour';
    this.vTeclas = this.vTeclas || function (e) { self.teclaVisita(e); };
    this.vVisible = this.vVisible || function () { if (document.hidden && self.visita && !self.visita.pausa) self.pausarVisita('auto'); };
    this.vFuera = this.vFuera || function () { if (self.visita && window.IbiaVoz) window.IbiaVoz.callar(); };
    document.addEventListener('keydown', this.vTeclas);
    document.addEventListener('visibilitychange', this.vVisible);
    window.addEventListener('pagehide', this.vFuera);
    // Vigía barato: si la vista sale de la página (el SMA cambia de vista), calla en menos de un segundo aunque el bucle
    // vaya a pocos fps (WebGL por software)
    v.vigia = setInterval(function () { if (!self.raiz.isConnected) self.pararVisita(true); }, 400);
    // Los presentados echan a andar ya hacia su sitio: tienen toda la presentación de IBIA para llegar
    v.presentados.forEach(function (x) { self.prepararAgenteVisita(x.a); self.irAPresentarse(x.a, false); });
    this.pintarVisita(v.paradas[0], v.paradas[0].frases[0]);
    this.pintarBotones();
    var pausa = this.panelVisita.querySelector('[data-v="pausa"]');
    if (pausa.focus) pausa.focus({ preventScroll: true });
    // Voz: la lista se pide ahora (dentro del clic); sin voz en español, solo subtítulos
    var listo = function (voces) {
      if (self.visita !== v) return;
      v.voces = voces || null;
      v.vocesListas = true;
      self.pintarBotones();
      self.irParada(0, false);
    };
    if (window.IbiaVoz && window.IbiaVoz.disponible()) window.IbiaVoz.voces().then(window.IbiaVoz.elegir).then(listo, function () { listo(null); });
    else listo(null);
  };

  /** Termina la visita. silencio: sin mover el foco (al liberar la vista). */
  Oficina.prototype.pararVisita = function (silencio) {
    var v = this.visita, self = this;
    if (!v) return;
    this.callarVisita();
    this.visita = null;
    this.visitaGen = (this.visitaGen || 0) + 1;
    clearInterval(v.vigia);
    document.removeEventListener('keydown', this.vTeclas);
    document.removeEventListener('visibilitychange', this.vVisible);
    window.removeEventListener('pagehide', this.vFuera);
    v.presentados.forEach(function (x) { self.soltarAgenteVisita(x.a); });
    for (var k in this.racks || {}) this.racks[k].visita = false;
    if (this.ibia) this.ibia.etq.el.classList.remove('ibia-o-habla');
    this.panelVisita.hidden = true;
    this.btnVisita.textContent = '▶ Guided tour';
    this.hud.hidden = false;
    this.pista.hidden = false;
    this.decir(Object.keys(this.ids).length ? 'Work in progress…' : 'Waiting for questions…');
    this.sucio = true;
    if (this.objetivo) this.vistaGeneral();
    if (!silencio && this.btnVisita.focus) this.btnVisita.focus({ preventScroll: true });
  };

  /** Corta lo que se esté diciendo o esperando (las promesas y temporizadores viejos se ignoran: sube v.n). */
  Oficina.prototype.callarVisita = function () {
    var v = this.visita;
    if (!v) return;
    v.n++;
    clearTimeout(v.tmr);
    clearTimeout(v.tEsp);
    if (v.u) v.u.cancelar();
    v.u = null;
    v.finT = 0;
    if (window.IbiaVoz) window.IbiaVoz.callar();
  };

  /** Va a la parada p desde su primera frase. salto: con Siguiente/Anterior (el agente de esa parada se recoloca en silencio). */
  Oficina.prototype.irParada = function (p, salto) {
    var v = this.visita, self = this;
    if (!v) return;
    p = Math.max(0, Math.min(v.paradas.length - 1, p));
    this.callarVisita();
    v.p = p; v.f = 0; v.pausa = false; v.camLibre = false; v.terminada = false; v.resto = null;
    v.presentados.forEach(function (x) {
      if (x.p < p) { self.soltarAgenteVisita(x.a); return; }
      var nuevo = !x.a.visita;
      self.prepararAgenteVisita(x.a);
      if (x.p === p) self.irAPresentarse(x.a, salto, CORRE);   // si aún no ha llegado, corre
      else if (nuevo) self.irAPresentarse(x.a, false);         // al volver atrás: le da tiempo andando
      x.a.visita.ahora = x.p === p;
    });
    this.sucio = true;   // pantalla del área: «Presentándose»
    this.pintarBotones();
    this.frase();
  };

  /** Dice la frase v.f de la parada v.p y programa la siguiente. seguir: al reanudar (sin mover cámara ni volver a saludar). */
  Oficina.prototype.frase = function (seguir) {
    var v = this.visita, self = this;
    if (!v) return;
    var P = v.paradas[v.p], F = P.frases[v.f], n = ++v.n, a = P.agente;
    if (!seguir) {
      var cam = F.cam || (v.f === 0 ? P.cam : null);
      if (cam) v.camQuiere = cam;   // lo que vuelve a poner «Encuadrar»
      if (cam && (v.f === 0 || !v.camLibre)) this.camVisita(cam, P);
      v.reloj = cam === 'reloj';
      this.racksVisita(F.racks || []);
      if (F.saludo && a && a.visita && !a.ocupado) {
        if (a.visita.fase === 'aqui') a.visita.saludo = this.reloj + 2.4;
        else a.visita.saludar = true;   // al llegar (ver irAPresentarse)
      }
    }
    v.habla = P.quien === 'IBIA' ? 'IBIA' : a;
    this.pintarVisita(P, F);
    this.decirFrase(F.t, P, n, seguir).then(function () {
      if (self.visita !== v || v.n !== n || v.pausa) return;
      v.tmr = setTimeout(function () { if (self.visita === v && v.n === n) self.avanzar(); }, 350 / (self.velVisita || 1));
    });
  };

  /** Con voz: un enunciado (si falla de verdad, solo subtítulos para el resto). Sin voz: lo que dura la frase (o lo que le
     quedaba al pausar). La promesa se cumple al acabar; si entretanto se pausa o se salta, quien llama lo ve en v.n. */
  Oficina.prototype.decirFrase = function (texto, P, n, seguir) {
    var v = this.visita, self = this, esc = this.velVisita || 1, papel = v.vozOn && !v.vozRota && v.voces && v.voces[ROL[P.quien]];
    if (papel && window.IbiaVoz) {
      v.modo = 'voz';
      var h = v.u = window.IbiaVoz.decir(texto, papel, { escala: esc });
      return h.promesa.then(function (r) {
        if (self.visita !== v || v.n !== n || !r || !r.error) return;   // acabó, o saltó el vigilante: se sigue
        if (r.corta) { v.vozRota = true; self.pintarBotones(); }          // sin red, sin permiso…: solo subtítulos
        return self.esperarVisita(duracionFrase(texto) * 1000 / esc);
      });
    }
    var ms = seguir && v.resto != null ? v.resto : duracionFrase(texto) * 1000 / esc;
    v.resto = null;
    return this.esperarVisita(ms);
  };

  Oficina.prototype.esperarVisita = function (ms) {
    var v = this.visita;
    v.modo = 'tiempo';
    v.finT = Date.now() + ms;
    return new Promise(function (ok) { v.tEsp = setTimeout(ok, ms); });
  };

  Oficina.prototype.avanzar = function () {
    var v = this.visita;
    if (!v) return;
    if (v.f + 1 < v.paradas[v.p].frases.length) { v.f++; this.frase(); }
    else if (v.p + 1 < v.paradas.length) this.irParada(v.p + 1, false);
    else this.finVisita();
  };

  /** Última frase dicha: «Repetir» y «Cerrar». No se cierra sola. */
  Oficina.prototype.finVisita = function () {
    var v = this.visita, pv = this.panelVisita;
    if (!v || v.terminada) return;
    var foco = pv.contains(document.activeElement);
    this.callarVisita();
    v.terminada = true;
    v.habla = null;
    v.reloj = false;
    v.f = v.paradas[v.p].frases.length - 1;
    this.racksVisita([]);
    this.pintarHabla();
    pv.querySelector('.ibia-o-vbar i').style.width = '100%';
    this.pintarBotones();
    if (foco) pv.querySelector('[data-v="repetir"]').focus({ preventScroll: true });
  };

  /** Pausa o sigue. motivo 'auto': la pestaña se ha ocultado (solo pausa; al volver espera a «Seguir»). */
  Oficina.prototype.pausarVisita = function (motivo) {
    var v = this.visita;
    if (!v || v.terminada) return;
    if (v.pausa) {
      if (motivo === 'auto') return;
      v.pausa = false;
      this.pintarBotones();
      this.frase(true);   // con voz se repite la frase entera (pause/resume no son fiables); sin voz, lo que quedaba
      return;
    }
    var resto = v.modo === 'tiempo' && v.finT ? Math.max(0, v.finT - Date.now()) : null;
    this.callarVisita();
    v.pausa = true;
    v.resto = resto;
    v.habla = null;
    this.pintarHabla();
    this.pintarBotones();
  };

  Oficina.prototype.botonVisita = function (que) {
    var v = this.visita;
    if (!v) return;
    if (que === 'salir' || que === 'cerrar') this.pararVisita();
    else if (que === 'pausa') this.pausarVisita();
    else if (que === 'sig') { if (v.p + 1 < v.paradas.length) this.irParada(v.p + 1, true); else this.finVisita(); }
    else if (que === 'ant') this.irParada(v.terminada ? v.p : v.p - 1, true);
    else if (que === 'repetir') {
      this.irParada(0, true);
      this.panelVisita.querySelector('[data-v="pausa"]').focus({ preventScroll: true });
    } else if (que === 'encuadrar') {
      v.camLibre = false;
      if (v.camQuiere) this.camVisita(v.camQuiere, v.paradas[v.p]);
      this.pintarBotones();
      this.panelVisita.querySelector('[data-v="pausa"]').focus({ preventScroll: true });
    } else if (que === 'voz' && v.voces && !v.vozRota) {
      // Quitar o poner la voz: la frase vuelve a empezar en el modo nuevo (los subtítulos siguen igual)
      v.vozOn = !v.vozOn;
      this.pintarBotones();
      if (!v.pausa && !v.terminada) { this.callarVisita(); this.frase(true); }
    }
  };

  Oficina.prototype.teclaVisita = function (e) {
    if (!this.visita || !this.raiz.isConnected) return;
    var tg = e.target, tag = (tg && tg.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || (tg && tg.isContentEditable)) return;   // p. ej. el chat del widget
    if (e.key === 'Escape') { if (this.sel) this.seleccionar(null); else this.pararVisita(); return; }
    if (e.key === 'ArrowRight') { this.botonVisita('sig'); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { this.botonVisita('ant'); e.preventDefault(); }
    else if ((e.key === ' ' || e.key === 'p' || e.key === 'P') && this.raiz.contains(document.activeElement) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === ' ' && tag === 'BUTTON') return;   // el espacio ya pulsa el botón que tiene el foco
      this.pausarVisita();
      e.preventDefault();
    }
  };

  /** El usuario ha movido la cámara: el resto de esa parada no la mueve y aparece «Encuadrar». */
  Oficina.prototype.camLibreVisita = function () {
    var v = this.visita;
    if (!v || v.camLibre || v.terminada) return;
    v.camLibre = true;
    this.pintarBotones();
  };

  /** Punto de mira y ángulos de un encuadre. El punto se adelanta hacia la cámara dist·0,08 (el sujeto queda por encima del
     panel) y, si el sujeto está en alto, se retrasa lo justo para que esa altura caiga en el centro (la cámara mira al suelo).
     En pantallas estrechas (móvil en vertical) se aleja, que si no el sujeto no cabe de ancho. */
  Oficina.prototype.encuadre = function (cam, a) {
    var e = ENCUADRES[cam], p, asp = this.w && this.h ? this.w / this.h : 1.6;
    var d = e[2] * (asp < 1.1 ? Math.min(2, 1.3 / asp) : 1);
    if (cam === 'ibia') p = this.ibia.pos;
    else if (cam === 'agente') p = !a.visita || a.ocupado ? a.mesa.asiento : a.visita.pp;   // con trabajo real, en su mesa
    else if (cam === 'servidores') p = [this.xServidores + 1.3, 0];
    else if (cam === 'reloj') p = [this.relojTareas.pos[0] + .5, this.relojTareas.pos[1] - .3];
    else p = [this.xRecepcion - 1.85, -PASILLO + .1];
    var k = d * .08 - e[3] * Math.tan(e[1]);
    return { x: p[0] + Math.sin(e[0]) * k, z: p[1] + Math.cos(e[0]) * k, dist: d, theta: e[0], phi: e[1] };
  };

  /** Sustituye el objetivo de la cámara entero (moverCamara lo alcanza suave; con movimiento reducido, de golpe). */
  Oficina.prototype.encuadrar = function (o) {
    var th = this.cam ? this.cam.theta : o.theta;
    o.theta = th + (((o.theta - th + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI);   // por el lado corto
    this.seguir = false;
    this.objetivo = o;
  };

  Oficina.prototype.camVisita = function (cam, P) {
    this.visita.camActual = cam;
    if (cam === 'general') this.vistaGeneral();
    else this.encuadrar(this.encuadre(cam, P.agente));
  };

  /** Hacia dónde mira un agente en su punto de presentación: a la cámara del encuadre «agente» (no a la de ahora, que se mueve). */
  Oficina.prototype.yawACamara = function (a) {
    var o = this.encuadre('agente', a);
    var cx = o.x + Math.sin(o.theta) * Math.sin(o.phi) * o.dist, cz = o.z + Math.cos(o.theta) * Math.sin(o.phi) * o.dist;
    return Math.atan2(cx - a.visita.pp[0], cz - a.visita.pp[1]);
  };

  /** Punto de presentación: dentro de su oficina, junto a la fachada de cristal y lejos de mesas y muebles. */
  Oficina.prototype.prepararAgenteVisita = function (a) {
    if (a.visita) return;
    var o = a.oficina;
    a.visita = { pp: [o.cx, o.fila * (PASILLO + 1.6)], fase: 'va', saludo: 0, ahora: false };
  };

  /** Lleva al agente a su punto de presentación (ya: al momento; vel: CORRE si se le espera). Con trabajo real no se le mueve. */
  Oficina.prototype.irAPresentarse = function (a, ya, vel) {
    var v = a.visita, self = this;
    if (!v || a.ocupado || !a.activo) return;
    var llegar = function () {
      if (a.visita !== v) return;
      v.fase = 'aqui';
      v.yendo = false;
      a.sentado = false;
      a.actividad = 'visita';
      a.yawObjetivo = self.yawACamara(a);
      if (v.saludar) { v.saludar = false; v.saludo = self.reloj + 2.4; }
    };
    if (v.fase === 'aqui' && !a.ruta.length && a.pos[0] === v.pp[0] && a.pos[1] === v.pp[1]) { llegar(); return; }
    if (v.yendo && a.ruta.length && !ya && a.vel >= (vel || ANDA)) return;   // ya va hacia allí, y a buen paso
    this.soltarHueco(a);
    a.dormido = false;
    a.m.taza.visible = false;
    v.fase = 'va';
    if (ya) {
      a.ruta = []; a.alLlegar = null; a.pos = v.pp.slice();
      llegar();
      a.yaw = a.yawObjetivo;
      return;
    }
    a.actividad = 'yendo';
    v.yendo = true;
    this.ir(a, v.pp, vel || ANDA, llegar);
  };

  Oficina.prototype.soltarAgenteVisita = function (a) {
    if (!a.visita) return;
    a.visita = null;
    a.etq.el.classList.remove('ibia-o-sel', 'ibia-o-habla');
    this.sucio = true;
    if (!a.ocupado) this.descansar(a, false);   // vuelve a su rutina
  };

  /** LEDs que enseña la frase (lista de claves o 'todos'): solo un atributo de los LED ya instanciados. */
  Oficina.prototype.racksVisita = function (lista) {
    for (var k in this.racks) this.racks[k].visita = lista === 'todos' || lista.indexOf(k) >= 0;
  };

  /** Quién habla (chip), parada, progreso y subtítulo. Solo cambia textos: el foco sigue donde estaba. */
  Oficina.prototype.pintarVisita = function (P, F) {
    var v = this.visita, pv = this.panelVisita, a = P.agente, hechas = 0;
    for (var i = 0; i < v.p; i++) hechas += v.paradas[i].frases.length;
    pv.querySelector('.ibia-o-quien i').style.background = P.quien === 'IBIA' ? C.ibia : a.color;
    pv.querySelector('.ibia-o-quien b').textContent = P.quien === 'IBIA' ? 'IBIA' : a.nombre;
    pv.querySelector('.ibia-o-vpaso').textContent = 'Stop ' + (v.p + 1) + ' of ' + v.paradas.length;
    pv.querySelector('.ibia-o-vbar i').style.width = (100 * (hechas + v.f) / Math.max(1, v.total)).toFixed(1) + '%';
    var sub = pv.querySelector('.ibia-o-sub');
    if (sub.textContent !== F.t) sub.textContent = F.t;
    this.pintarHabla();
  };

  /** Resalte de etiquetas: el agente de la parada (azul) y quien habla (borde naranja que late). */
  Oficina.prototype.pintarHabla = function () {
    var v = this.visita;
    if (!v) return;
    v.presentados.forEach(function (x) {
      x.a.etq.el.classList.toggle('ibia-o-sel', !v.terminada && x.p === v.p && !!x.a.visita);
      x.a.etq.el.classList.toggle('ibia-o-habla', v.habla === x.a);
    });
    this.ibia.etq.el.classList.toggle('ibia-o-habla', v.habla === 'IBIA');
  };

  Oficina.prototype.pintarBotones = function () {
    var v = this.visita, pv = this.panelVisita;
    if (!v) return;
    var b = function (k) { return pv.querySelector('[data-v="' + k + '"]'); }, fin = !!v.terminada;
    ['ant', 'pausa', 'sig', 'voz'].forEach(function (k) { b(k).hidden = fin; });
    b('repetir').hidden = b('cerrar').hidden = !fin;
    b('encuadrar').hidden = fin || !v.camLibre;
    b('pausa').textContent = v.pausa ? '▶ Resume' : '❚❚ Pause';
    // Voz: hasta saber qué voces hay, «on»; sin voz en inglés (la elige voz.js, en-GB primero) o tras un fallo de verdad, «No voice»
    var vz = b('voz'), hay = !!(v.voces && !v.vozRota && window.IbiaVoz), sabe = !!v.vocesListas || !!v.vozRota;
    vz.disabled = sabe && !hay;
    vz.textContent = !sabe ? '🔊 Voice: on' : !hay ? '🔇 No voice' : v.vozOn ? '🔊 Voice: on' : '🔇 Voice: off';
    vz.setAttribute('aria-pressed', hay && v.vozOn ? 'true' : 'false');
  };

  /* ---------- Limpieza ---------- */
  Oficina.prototype.liberar = function () {
    this.pararVisita(true);   // voz, temporizadores y teclado fuera (p. ej. el SMA cambia de vista a media frase)
    if (!this.r) return;
    var r = this.r;
    this.r = null;
    if (this.obs) this.obs.disconnect();
    this.escena.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
      if (o.isInstancedMesh) o.dispose();   // búferes de matrices y colores por instancia
    });
    for (var k in this.texs) this.texs[k].dispose();
    [this.envLego, this.envDia, this.envNoche].forEach(function (t) { if (t) t.dispose(); });
    if (this.sol && this.sol.dispose) this.sol.dispose();   // mapa de sombras
    r.dispose();
    if (r.forceContextLoss) r.forceContextLoss();
    r.domElement.remove();
  };

  Oficina.prototype.quitar = function () { this.quitada = true; this.pararVisita(true); this.liberar(); this.raiz.remove(); };

  window.IbiaOficina = Oficina;
})();
