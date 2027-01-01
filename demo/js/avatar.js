/* Look of each agent in the Office view (Lego-style minifigures): option catalogue, default design and SVG preview.
   Classic script (not a module): window.IbiaAvatar. In this public demo every agent uses its default design, generated
   from its Id as the seed (varied, but always the same for each agent). */
(function () {
  'use strict';

  var OPCIONES = {
    ojos: [['puntos', 'Puntos'], ['grandes', 'Grandes'], ['alegres', 'Alegres'], ['guino', 'Guiño'], ['pestanas', 'Con pestañas']],
    cejas: [['normales', 'Normales'], ['gruesas', 'Gruesas'], ['arqueadas', 'Arqueadas'], ['ninguna', 'Sin cejas']],
    boca: [['sonrisa', 'Sonrisa'], ['grande', 'Risa'], ['seria', 'Seria'], ['abierta', 'Hablando'], ['labios', 'Labios pintados']],
    gafas: [['ninguna', 'Sin gafas'], ['redondas', 'Redondas'], ['cuadradas', 'Cuadradas'], ['sol', 'De sol']],
    pelo: [['corto', 'Corto'], ['largo', 'Largo'], ['coleta', 'Coleta'], ['mono', 'Moño'], ['rizado', 'Rizado'], ['rapado', 'Rapado'], ['calvo', 'Calvo']],
    barba: [['ninguna', 'Sin barba'], ['perilla', 'Perilla'], ['corta', 'Corta'], ['larga', 'Larga'], ['bigote', 'Bigote']],
    ropa: [['camiseta', 'Camiseta'], ['polo', 'Polo'], ['camisa', 'Camisa'], ['traje', 'Traje'], ['sudadera', 'Sudadera'], ['bata', 'Bata de laboratorio'],
      ['chaleco', 'Chaleco de seguridad']],
    calzado: [['zapatillas', 'Zapatillas'], ['zapatos', 'Zapatos'], ['botas', 'Botas de seguridad']],
    accesorio: [['ninguno', 'Ninguno'], ['gorra', 'Gorra'], ['casco', 'Casco'], ['auriculares', 'Auriculares']]
  };

  var PALETAS = {
    piel: [['#f5cd30', 'Amarillo Lego'], ['#f7dcc4', 'Muy clara'], ['#ebbd95', 'Clara'], ['#cf9467', 'Media'], ['#a06a43', 'Morena'], ['#70452a', 'Oscura'], ['#47291a', 'Muy oscura']],
    pelo: ['#1c1b1a', '#3b2a1c', '#6b4424', '#9c5a2b', '#c9a15a', '#e8d29a', '#9a9a9a', '#e6e6e6', '#b8322b', '#6d5bd0'],
    ropa: ['#0057B8', '#2D7DD2', '#FF7900', '#1d9e4b', '#d63a2f', '#6D5BD0', '#1f2a37', '#5b6472', '#ffffff', '#f2c94c', '#0f766e', '#8a4b2a'],
    oscuros: ['#1f2a37', '#2b3442', '#3a5a8c', '#5b4636', '#c8b38a', '#111111', '#7a1f1f', '#0057B8'],
    calzado: ['#ffffff', '#1c1b1a', '#5b4636', '#d63a2f', '#0057B8', '#9a9a9a'],
    accesorio: ['#0057B8', '#FF7900', '#ffffff', '#ffd400', '#1c1b1a', '#d63a2f']
  };

  var COLORES = ['piel', 'pelo_color', 'barba_color', 'ropa_color', 'corbata_color', 'pantalon_color', 'calzado_color', 'accesorio_color'];
  var CLAVES = ['piel', 'ojos', 'cejas', 'boca', 'gafas', 'pelo', 'pelo_color', 'barba', 'barba_color', 'ropa', 'ropa_color', 'corbata',
    'corbata_color', 'pantalon_color', 'calzado', 'calzado_color', 'accesorio', 'accesorio_color'];
  var HEX = /^#[0-9a-fA-F]{6}$/;

  /* ----- Diseño por defecto: variado, pero siempre el mismo para cada agente (semilla = su Id) ----- */
  function azar(semilla) {
    var h = 2166136261, s = String(semilla == null ? '' : semilla);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {   // mulberry32
      h = (h + 0x6D2B79F5) | 0;
      var t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function elegir(r, lista) { return lista[Math.floor(r() * lista.length) % lista.length]; }
  function pesos(r, tabla) {   // [[valor, peso], …]
    var total = 0, i;
    for (i = 0; i < tabla.length; i++) total += tabla[i][1];
    var x = r() * total;
    for (i = 0; i < tabla.length; i++) { x -= tabla[i][1]; if (x <= 0) return tabla[i][0]; }
    return tabla[tabla.length - 1][0];
  }

  /** Diseño por defecto de un agente: su color (el de la Oficina) para la ropa y algo de su área (bata en I+D y Calidad, chaleco en Operaciones…). */
  function porDefecto(semilla, color, area) {
    var r = azar(semilla);
    var a = String(area || '').toLowerCase();
    var ropa = /i\+d|r&d|calidad|quality|regulatory/.test(a) ? pesos(r, [['bata', 6], ['camisa', 2], ['polo', 2]])
      : /operaciones|operations|producci|production|log[ií]stic|almac|warehouse/.test(a) ? pesos(r, [['chaleco', 6], ['polo', 2], ['camiseta', 2]])
      : /^it$/.test(a) ? pesos(r, [['sudadera', 3], ['camiseta', 3], ['polo', 2], ['camisa', 2]])
      : pesos(r, [['traje', 4], ['camisa', 3], ['polo', 2], ['camiseta', 1]]);
    var pelo = pesos(r, [['corto', 5], ['largo', 3], ['coleta', 2], ['mono', 1], ['rizado', 2], ['rapado', 1], ['calvo', 1]]);
    var conBarba = pelo !== 'largo' && pelo !== 'coleta' && pelo !== 'mono' && r() < .35;
    var accesorio = ropa === 'chaleco' ? pesos(r, [['casco', 7], ['ninguno', 3]]) : pesos(r, [['ninguno', 14], ['auriculares', /^it$/.test(a) ? 4 : 1], ['gorra', 1]]);
    var colorPelo = elegir(r, PALETAS.pelo.slice(0, 8));
    return {
      piel: pesos(r, [['#f5cd30', 5], ['#f7dcc4', 1], ['#ebbd95', 2], ['#cf9467', 2], ['#a06a43', 1], ['#70452a', 1], ['#47291a', 1]]),
      ojos: pesos(r, [['puntos', 6], ['grandes', 1], ['alegres', 1], ['pestanas', pelo === 'largo' || pelo === 'coleta' || pelo === 'mono' ? 3 : 0]]),
      cejas: pesos(r, [['normales', 6], ['gruesas', 2], ['arqueadas', 2]]),
      boca: pesos(r, [['sonrisa', 6], ['grande', 2], ['seria', 1]]),
      gafas: pesos(r, [['ninguna', 7], ['redondas', 2], ['cuadradas', 2]]),
      pelo: pelo,
      pelo_color: colorPelo,
      barba: conBarba ? pesos(r, [['corta', 3], ['perilla', 2], ['bigote', 1], ['larga', 1]]) : 'ninguna',
      barba_color: colorPelo,
      ropa: ropa,
      ropa_color: HEX.test(color || '') ? color : elegir(r, PALETAS.ropa.slice(0, 6)),
      corbata: ropa === 'traje' ? r() < .75 : ropa === 'camisa' ? r() < .35 : ropa === 'bata' ? r() < .3 : false,
      corbata_color: elegir(r, ['#1f2a37', '#7a1f1f', '#0057B8', '#FF7900', '#5b6472']),
      pantalon_color: ropa === 'traje' ? '#2b3442' : pesos(r, [['#3a5a8c', 4], ['#2b3442', 3], ['#c8b38a', 1], ['#5b4636', 1]]),
      calzado: ropa === 'chaleco' ? 'botas' : ropa === 'traje' ? 'zapatos' : pesos(r, [['zapatillas', 3], ['zapatos', 2]]),
      calzado_color: ropa === 'chaleco' ? '#5b4636' : ropa === 'traje' ? '#1c1b1a' : elegir(r, PALETAS.calzado),
      accesorio: accesorio,
      accesorio_color: accesorio === 'casco' ? pesos(r, [['#ffffff', 2], ['#ffd400', 2], ['#0057B8', 1]]) : accesorio === 'auriculares' ? '#1c1b1a'
        : HEX.test(color || '') ? color : '#0057B8'
    };
  }

  function valido(clave, v) {
    if (COLORES.indexOf(clave) >= 0) return typeof v === 'string' && HEX.test(v);
    if (clave === 'corbata') return typeof v === 'boolean';
    var op = OPCIONES[clave];
    if (!op) return false;
    for (var i = 0; i < op.length; i++) if (op[i][0] === v) return true;
    return false;
  }

  /** Diseño completo y válido: lo guardado (av: objeto o JSON) encima del diseño por defecto del agente. */
  function normalizar(av, semilla, color, area) {
    if (typeof av === 'string') { try { av = JSON.parse(av); } catch (e) { av = null; } }
    var d = porDefecto(semilla, color, area), out = {};
    for (var i = 0; i < CLAVES.length; i++) {
      var k = CLAVES[i];
      out[k] = av && Object.prototype.hasOwnProperty.call(av, k) && valido(k, av[k]) ? av[k] : d[k];
    }
    for (var j = 0; j < COLORES.length; j++) out[COLORES[j]] = String(out[COLORES[j]]).toLowerCase();   // #rrggbb siempre en minúsculas
    return out;
  }

  /** Solo lo que el usuario ha elegido distinto de lo que saldría por defecto (para guardar poco y que el resto siga variando). */
  function diferencias(av, semilla, color, area) {
    var d = porDefecto(semilla, color, area), n = normalizar(av, semilla, color, area), out = {};
    for (var i = 0; i < CLAVES.length; i++) if (n[CLAVES[i]] !== d[CLAVES[i]]) out[CLAVES[i]] = n[CLAVES[i]];
    return out;
  }

  /* ----- Colores ----- */
  function mezclar(hex, otro, f) {
    var a = parseInt(hex.slice(1), 16), b = parseInt(otro.slice(1), 16);
    var c = [16, 8, 0].map(function (s) { var x = (a >> s) & 255, y = (b >> s) & 255; return Math.round(x + (y - x) * f); });
    return '#' + c.map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  function oscuro(hex, f) { return mezclar(hex, '#000000', f == null ? .25 : f); }
  function claro(hex, f) { return mezclar(hex, '#ffffff', f == null ? .3 : f); }
  function luminancia(hex) { var n = parseInt(hex.slice(1), 16); return (.299 * ((n >> 16) & 255) + .587 * ((n >> 8) & 255) + .114 * (n & 255)) / 255; }

  /* ----- Vista previa en SVG (de frente, como el muñeco de la Oficina) ----- */
  /** SVG del muñeco con el diseño av (ya normalizado). op.titulo: texto accesible. */
  function svg(av, op) {
    op = op || {};
    var p = av.piel, pc = av.pelo_color, rc = av.ropa_color, bc = av.barba_color, borde = '#1f2a37';
    var t = [];
    var add = function (s) { t.push(s); };
    var largoPelo = av.pelo === 'largo' || av.pelo === 'rizado';
    // Pelo por detrás de la cabeza (largo, coleta, rizado)
    if (av.pelo === 'largo') add('<path d="M62 44 Q60 24 100 20 Q140 24 138 44 L142 104 Q120 110 100 108 Q80 110 58 104 Z" fill="' + pc + '"/>');
    if (av.pelo === 'rizado') add('<g fill="' + pc + '">' + [[62, 40], [60, 58], [62, 76], [68, 92], [138, 40], [140, 58], [138, 76], [132, 92]].map(function (c) {
      return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="12"/>'; }).join('') + '</g>');
    if (av.pelo === 'coleta') add('<path d="M128 34 Q160 40 156 76 Q154 96 146 104 Q140 84 132 60 Z" fill="' + pc + '"/>');
    // Capucha de la sudadera (por detrás del cuello)
    if (av.ropa === 'sudadera') add('<path d="M68 92 Q100 76 132 92 L126 104 Q100 92 74 104 Z" fill="' + oscuro(rc, .2) + '"/>');
    // Piernas, cadera y calzado
    var pc2 = av.pantalon_color;
    add('<rect x="55" y="170" width="90" height="16" rx="3" fill="' + pc2 + '"/>');
    add('<rect x="56" y="186" width="42" height="72" rx="4" fill="' + pc2 + '"/><rect x="102" y="186" width="42" height="72" rx="4" fill="' + pc2 + '"/>');
    add('<rect x="98" y="186" width="4" height="72" fill="' + oscuro(pc2, .35) + '"/>');
    var cz = av.calzado_color;
    [[52, 98], [102, 148]].forEach(function (x) {
      var w = x[1] - x[0];
      if (av.calzado === 'zapatillas') {
        add('<path d="M' + x[0] + ' 248 h' + w + ' v12 q0 4 -4 4 h-' + (w - 8) + ' q-4 0 -4 -4 z" fill="' + cz + '"/>');
        add('<rect x="' + x[0] + '" y="258" width="' + w + '" height="6" rx="3" fill="' + (luminancia(cz) > .7 ? '#d0d5dd' : '#ffffff') + '"/>');
        add('<path d="M' + (x[0] + 8) + ' 252 l' + (w - 16) + ' 4" stroke="' + (luminancia(cz) > .7 ? '#0057B8' : '#ffffff') + '" stroke-width="3"/>');
      } else if (av.calzado === 'botas') {
        add('<rect x="' + x[0] + '" y="234" width="' + w + '" height="30" rx="5" fill="' + cz + '"/>');
        add('<rect x="' + x[0] + '" y="258" width="' + w + '" height="6" rx="2" fill="#1c1b1a"/><rect x="' + x[0] + '" y="240" width="' + w + '" height="3" fill="' + oscuro(cz, .3) + '"/>');
      } else {
        add('<path d="M' + x[0] + ' 250 h' + w + ' v10 q0 4 -6 4 h-' + (w - 12) + ' q-6 0 -6 -4 z" fill="' + cz + '"/>');
        add('<rect x="' + (x[0] + 4) + '" y="251" width="' + (w - 8) + '" height="3" rx="1.5" fill="' + claro(cz, .35) + '" opacity=".6"/>');
      }
    });
    // Brazos (manga del color de la ropa; la bata, blanca) y manos
    var manga = av.ropa === 'bata' ? '#f4f6f8' : av.ropa === 'chaleco' ? rc : rc;
    add('<path d="M72 94 L48 104 Q38 132 40 158 L58 160 Q58 134 70 112 Z" fill="' + manga + '"/>');
    add('<path d="M128 94 L152 104 Q162 132 160 158 L142 160 Q142 134 130 112 Z" fill="' + manga + '"/>');
    if (av.ropa === 'camiseta' || av.ropa === 'polo') {   // manga corta: brazo con piel
      add('<path d="M44 124 Q40 140 40 158 L58 160 Q58 142 62 126 Z" fill="' + p + '"/><path d="M156 124 Q160 140 160 158 L142 160 Q142 142 138 126 Z" fill="' + p + '"/>');
    }
    add('<path d="M38 160 a11 11 0 1 0 22 0 a5 5 0 0 1 -10 0 z" fill="' + p + '"/><path d="M140 160 a11 11 0 1 0 22 0 a5 5 0 0 1 -10 0 z" fill="' + p + '"/>');
    // Torso y ropa
    var cuerpo = av.ropa === 'bata' ? '#f4f6f8' : rc;
    add('<path d="M70 90 H130 L145 170 H55 Z" fill="' + cuerpo + '"/>');
    if (av.ropa === 'camiseta') add('<path d="M86 90 Q100 104 114 90" fill="none" stroke="' + oscuro(rc, .3) + '" stroke-width="4"/>');
    if (av.ropa === 'polo') {
      add('<path d="M84 90 L98 102 L92 108 Z M116 90 L102 102 L108 108 Z" fill="' + claro(rc, .25) + '"/>');
      add('<rect x="98" y="100" width="4" height="22" fill="' + oscuro(rc, .25) + '"/><circle cx="100" cy="108" r="2" fill="#fff"/><circle cx="100" cy="116" r="2" fill="#fff"/>');
    }
    if (av.ropa === 'camisa') {
      add('<path d="M84 90 L100 104 L116 90 L112 100 L100 108 L88 100 Z" fill="' + claro(rc, .45) + '"/>');
      add('<path d="M100 104 V170" stroke="' + oscuro(rc, .25) + '" stroke-width="2"/>');
      [118, 134, 150].forEach(function (y) { add('<circle cx="100" cy="' + y + '" r="2" fill="' + claro(rc, .6) + '"/>'); });
      add('<rect x="110" y="114" width="16" height="14" rx="2" fill="none" stroke="' + oscuro(rc, .25) + '" stroke-width="2"/>');
    }
    if (av.ropa === 'traje' || av.ropa === 'bata') {
      var debajo = av.ropa === 'traje' ? '#ffffff' : rc;
      add('<path d="M84 90 L100 128 L116 90 Z" fill="' + debajo + '"/>');
      var solapa = av.ropa === 'traje' ? oscuro(rc, .3) : '#d0d5dd';
      add('<path d="M84 90 L100 128 L90 132 L76 96 Z M116 90 L100 128 L110 132 L124 96 Z" fill="' + solapa + '"/>');
      if (av.ropa === 'traje') { add('<circle cx="100" cy="142" r="2.5" fill="' + oscuro(rc, .45) + '"/><circle cx="100" cy="154" r="2.5" fill="' + oscuro(rc, .45) + '"/>'); }
      else { add('<rect x="66" y="140" width="22" height="16" rx="2" fill="none" stroke="#c4cad4" stroke-width="2"/><rect x="112" y="140" width="22" height="16" rx="2" fill="none" stroke="#c4cad4" stroke-width="2"/>'); }
    }
    if (av.ropa === 'chaleco') {
      add('<path d="M70 90 L88 90 L96 170 H55 Z M130 90 L112 90 L104 170 H145 Z" fill="#d4f100"/>');
      add('<path d="M60 128 H93 M107 128 H140 M57 146 H94 M106 146 H143" stroke="#c0c6ce" stroke-width="6"/>');
    }
    if (av.ropa === 'sudadera') {
      add('<path d="M78 140 H122 L126 166 H74 Z" fill="' + oscuro(rc, .15) + '"/>');
      add('<path d="M92 94 V116 M108 94 V116" stroke="#f4f6f8" stroke-width="2.5" stroke-linecap="round"/>');
    }
    if (av.corbata && (av.ropa === 'traje' || av.ropa === 'camisa' || av.ropa === 'bata' || av.ropa === 'chaleco')) {
      add('<path d="M96 96 H104 L102 102 L108 140 L100 150 L92 140 L98 102 Z" fill="' + av.corbata_color + '"/>');
    }
    if (av.ropa !== 'chaleco') add('<circle cx="83" cy="112" r="5" fill="#ffffff" stroke="' + oscuro(cuerpo, .25) + '" stroke-width="1"/>');   // chapa de IBIA
    // Cuello y cabeza
    add('<rect x="88" y="82" width="24" height="10" fill="' + oscuro(p, .12) + '"/>');
    add('<rect x="88" y="16" width="24" height="12" rx="3" fill="' + oscuro(p, .06) + '"/>');
    add('<rect x="64" y="24" width="72" height="62" rx="18" fill="' + p + '"/>');
    // Barba (debajo de la boca)
    if (av.barba === 'corta') add('<path d="M66 56 Q66 92 100 92 Q134 92 134 56 Q128 76 100 78 Q72 76 66 56 Z" fill="' + bc + '"/>');
    if (av.barba === 'larga') add('<path d="M66 56 Q64 100 100 112 Q136 100 134 56 Q128 76 100 78 Q72 76 66 56 Z" fill="' + bc + '"/>');
    if (av.barba === 'perilla') add('<path d="M90 76 Q100 92 110 76 Q100 82 90 76 Z" fill="' + bc + '"/>');
    if (av.barba === 'bigote' || av.barba === 'corta' || av.barba === 'larga') add('<path d="M84 66 Q100 58 116 66 Q108 70 100 66 Q92 70 84 66 Z" fill="' + bc + '"/>');
    // Ojos
    var tinta = '#1c1b1a';
    if (av.ojos === 'grandes') add('<ellipse cx="87" cy="50" rx="7" ry="8" fill="#fff" stroke="' + tinta + '" stroke-width="1.5"/><ellipse cx="113" cy="50" rx="7" ry="8" fill="#fff" stroke="' + tinta + '" stroke-width="1.5"/><circle cx="88" cy="52" r="4" fill="' + tinta + '"/><circle cx="114" cy="52" r="4" fill="' + tinta + '"/>');
    else if (av.ojos === 'alegres') add('<path d="M81 52 Q87 44 93 52 M107 52 Q113 44 119 52" fill="none" stroke="' + tinta + '" stroke-width="3" stroke-linecap="round"/>');
    else if (av.ojos === 'guino') add('<circle cx="87" cy="50" r="4.5" fill="' + tinta + '"/><circle cx="88.5" cy="48.5" r="1.4" fill="#fff"/><path d="M107 51 Q113 47 119 51" fill="none" stroke="' + tinta + '" stroke-width="3" stroke-linecap="round"/>');
    else {
      add('<circle cx="87" cy="50" r="4.5" fill="' + tinta + '"/><circle cx="113" cy="50" r="4.5" fill="' + tinta + '"/><circle cx="88.5" cy="48.5" r="1.4" fill="#fff"/><circle cx="114.5" cy="48.5" r="1.4" fill="#fff"/>');
      if (av.ojos === 'pestanas') add('<path d="M81 46 l-3 -3 M84 44.5 l-1.5 -3.5 M119 46 l3 -3 M116 44.5 l1.5 -3.5" stroke="' + tinta + '" stroke-width="1.8" stroke-linecap="round"/>');
    }
    // Cejas
    var cejaColor = av.pelo === 'calvo' || av.pelo === 'rapado' ? oscuro(p, .55) : oscuro(pc, .1);
    if (av.cejas === 'normales') add('<path d="M80 40 Q87 37 94 40 M106 40 Q113 37 120 40" fill="none" stroke="' + cejaColor + '" stroke-width="2.5" stroke-linecap="round"/>');
    if (av.cejas === 'gruesas') add('<path d="M79 40 Q87 35 95 39 M105 39 Q113 35 121 40" fill="none" stroke="' + cejaColor + '" stroke-width="4.5" stroke-linecap="round"/>');
    if (av.cejas === 'arqueadas') add('<path d="M80 41 Q87 33 94 39 M106 39 Q113 33 120 41" fill="none" stroke="' + cejaColor + '" stroke-width="2.5" stroke-linecap="round"/>');
    // Boca
    if (av.boca === 'sonrisa') add('<path d="M88 68 Q100 78 112 68" fill="none" stroke="' + tinta + '" stroke-width="3" stroke-linecap="round"/>');
    if (av.boca === 'grande') add('<path d="M86 66 Q100 84 114 66 Z" fill="' + tinta + '"/><path d="M89 67 H111 Q110 71 100 71 Q90 71 89 67 Z" fill="#fff"/>');
    if (av.boca === 'seria') add('<path d="M90 71 H110" stroke="' + tinta + '" stroke-width="3" stroke-linecap="round"/>');
    if (av.boca === 'abierta') add('<ellipse cx="100" cy="71" rx="6" ry="5" fill="' + tinta + '"/><ellipse cx="100" cy="73.5" rx="3.5" ry="2" fill="#d65a5a"/>');
    if (av.boca === 'labios') add('<path d="M89 70 Q94 65 100 68 Q106 65 111 70 Q100 79 89 70 Z" fill="#c2302a"/>');
    // Gafas
    if (av.gafas === 'redondas') add('<g fill="none" stroke="' + tinta + '" stroke-width="2.2"><circle cx="87" cy="50" r="9"/><circle cx="113" cy="50" r="9"/><path d="M96 50 H104 M78 49 L66 46 M122 49 L134 46"/></g>');
    if (av.gafas === 'cuadradas') add('<g fill="none" stroke="' + tinta + '" stroke-width="2.4"><rect x="77" y="42" width="20" height="15" rx="3"/><rect x="103" y="42" width="20" height="15" rx="3"/><path d="M97 49 H103 M77 48 L66 46 M123 48 L134 46"/></g>');
    if (av.gafas === 'sol') add('<g><rect x="76" y="42" width="21" height="15" rx="5" fill="' + tinta + '"/><rect x="103" y="42" width="21" height="15" rx="5" fill="' + tinta + '"/><path d="M97 48 H103 M76 47 L66 45 M124 47 L134 45" stroke="' + tinta + '" stroke-width="2.4"/><path d="M80 46 l6 0" stroke="#fff" stroke-width="2" opacity=".6"/></g>');
    // Pelo por encima de la cabeza
    var cubre = av.accesorio === 'gorra' || av.accesorio === 'casco';
    if (av.pelo === 'corto' || av.pelo === 'coleta' || av.pelo === 'mono' || av.pelo === 'largo') {
      add('<path d="M62 46 Q58 14 100 12 Q142 14 138 46 Q130 30 112 28 Q100 36 84 28 Q70 30 62 46 Z" fill="' + pc + '"/>');
    }
    if (av.pelo === 'mono' && !cubre) add('<circle cx="100" cy="10" r="13" fill="' + pc + '"/><path d="M90 16 H110" stroke="' + oscuro(pc, .3) + '" stroke-width="2.5"/>');
    if (av.pelo === 'rizado') add('<g fill="' + pc + '">' + [[70, 30], [84, 20], [100, 16], [116, 20], [130, 30], [62, 44], [138, 44], [92, 26], [108, 26]].map(function (c) {
      return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="11"/>'; }).join('') + '</g>');
    if (av.pelo === 'rapado') add('<path d="M64 42 Q62 18 100 16 Q138 18 136 42 Q122 28 100 28 Q78 28 64 42 Z" fill="' + pc + '" opacity=".55"/>');
    // Accesorios
    var ac = av.accesorio_color;
    if (av.accesorio === 'gorra') {
      add('<path d="M62 40 Q62 8 100 8 Q138 8 138 40 Z" fill="' + ac + '"/><circle cx="100" cy="10" r="3" fill="' + oscuro(ac, .3) + '"/>');
      add('<path d="M60 40 H140 Q140 48 100 46 Q60 48 60 40 Z" fill="' + oscuro(ac, .2) + '"/>');
    }
    if (av.accesorio === 'casco') {
      add('<path d="M60 38 Q60 2 100 2 Q140 2 140 38 Z" fill="' + ac + '"/><path d="M96 4 H104 V36 H96 Z" fill="' + oscuro(ac, .12) + '"/>');
      add('<rect x="52" y="36" width="96" height="8" rx="4" fill="' + oscuro(ac, .08) + '"/>');
    }
    if (av.accesorio === 'auriculares') {
      add('<path d="M60 52 Q58 4 100 4 Q142 4 140 52" fill="none" stroke="' + ac + '" stroke-width="6"/>');
      add('<rect x="52" y="44" width="14" height="24" rx="6" fill="' + ac + '"/><rect x="134" y="44" width="14" height="24" rx="6" fill="' + ac + '"/>');
      add('<path d="M60 68 Q66 84 82 72" fill="none" stroke="' + ac + '" stroke-width="3"/><circle cx="83" cy="72" r="3" fill="' + ac + '"/>');
    }
    if (largoPelo && av.pelo === 'largo' && cubre) { /* el pelo largo asoma por los lados (ya dibujado por detrás) */ }
    var titulo = op.titulo ? '<title>' + String(op.titulo).replace(/[<&>]/g, '') + '</title>' : '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="30 0 140 270" role="img"' + (op.titulo ? '' : ' aria-hidden="true"') + '>' + titulo
      + '<ellipse cx="100" cy="266" rx="58" ry="4" fill="#000" opacity=".12"/>' + t.join('') + '</svg>';
  }

  window.IbiaAvatar = { OPCIONES: OPCIONES, PALETAS: PALETAS, CLAVES: CLAVES, COLORES: COLORES, porDefecto: porDefecto, normalizar: normalizar,
    diferencias: diferencias, svg: svg, oscuro: oscuro, claro: claro };
})();
