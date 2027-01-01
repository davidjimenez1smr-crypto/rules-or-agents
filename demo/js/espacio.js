/* IBIA "Neural network" view (public static demo: simulated events, synthetic data).
   Explains what happens inside when IBIA is asked something. The network is drawn from left to right:
   input (tokens) → embeddings → transformer layers (attention + experts) → output (tokens) → answer.
   Around it: memory, IBIA as the router, one node per agent (colour by area; grey if not active), the data
   sources as external memory banks and the trigger for scheduled tasks. It is animated by the event trace
   (inicio, memoria, piensa, agente, herramienta, dato, fin) and has a step bar, info panels when a node is clicked and a
   simulated guided tour ("Explain step by step").
   Teaching note: gpt-oss-120b is a mixture-of-experts transformer, but IBIA's agents are NOT those experts:
   they are specialisations (instructions + knowledge + tools) on top of the same model.
   Interface: new IbiaEspacio(container, {areas, agentes, simular}), .evento(e), .color(id),
   .ponerAlDia(traces), .quitar(). Needs Three.js (r149, ../lib/three.min.js); everything uses the "ibia-n-" prefix.
   Performance: neurons, connections, sparks, pulses and waves are animated on the GPU with shared uniforms; JS only
   moves a few glows, the labels and the camera. */
(function () {
  'use strict';
  if (window.IbiaEspacio) return;

  var QUIETO = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var YO = document.currentScript && document.currentScript.src;
  var RUTA_TRES = (YO ? YO.replace(/[^\/]*$/, '') : '../js/') + '../lib/three.min.js';
  // One colour per conversation (same palette as the other views, so the activity list matches what is shown)
  var COLORES = ['#FF7900', '#00A3A3', '#8E44AD', '#E74C3C', '#2E86DE', '#27AE60', '#D35400', '#C2185B'];
  var C = {
    prog: '#9b8cff', ok: '#3ddc84', rojo: '#ff5a4e', gris: '#7d88a6', ibia: '#8fd0ff', memoria: '#5fe3ff', guia: '#FF7900',
    neurona: '#6f9dff', emb: '#46cfff', exp: '#aa8eff', sal: '#5cf0c6', red: '#3a66c4', chip: '#122148', marco: '#3e72dc'
  };
  // Own list (English names) so this view never depends on labels from other scripts
  var FUENTES = {
    conocimiento: { nombre: 'Knowledge', color: '#5B687D' }, powerbi: { nombre: 'Power BI', color: '#D9A400' },
    invgate: { nombre: 'IT tickets', color: '#0A9BD7' }, ax: { nombre: 'AX', color: '#0063B1' }, intranet: { nombre: 'Intranet', color: '#0057B8' },
    dgx: { nombre: 'IBIA (files)', color: '#5E9E00' }, internet: { nombre: 'Internet', color: '#2E86DE' },
    outlook: { nombre: 'Outlook', color: '#0F6CBD' }, sharepoint: { nombre: 'SharePoint', color: '#038387' },
    onedrive: { nombre: 'OneDrive', color: '#0364B8' }, otro: { nombre: 'Data', color: '#5B687D' }
  };
  var ORDEN = ['conocimiento', 'powerbi', 'invgate', 'ax', 'intranet', 'outlook', 'sharepoint', 'onedrive', 'internet', 'dgx'];
  var DESC_FUENTE = {
    conocimiento: 'The agents’ knowledge base: questions, answers and documents maintained by their trainers.',
    powerbi: 'Power BI reports and data models.',
    invgate: 'IT support tickets and articles.',
    ax: 'The company ERP (AX): orders, items, stock… (read-only in this demo).',
    intranet: 'Data from the company intranet’s applications.',
    outlook: 'The person’s Microsoft 365 mail and calendar.',
    sharepoint: 'SharePoint sites and documents.',
    onedrive: 'The person’s OneDrive files.',
    internet: 'Internet searches.',
    dgx: 'Files stored on the IBIA server.',
    otro: 'Another data source connected to IBIA.'
  };
  var DISPARO = { reloj: 'on a schedule', correo: 'when an email arrives', evento: 'triggered by an event' };
  var COL_AREAS = ['#4cc3ff', '#7be495', '#ffb547', '#ff7aa8', '#3fe0d0', '#b48cff', '#ffd95a', '#ff8a5c', '#8fb3ff', '#c5e86c'];
  var PASOS = ['Question', 'Tokens', 'Memory', 'Router', 'Agent', 'Tools & data', 'Answer'];
  var ESTADOS = { Activo: 'Active', Borrador: 'Draft' };
  function estadoTxt(s) { return ESTADOS[s] || s || ''; }
  var NO = 8;      // activation waves at once (uniforms)
  var NP = 18;     // points per pulse (head + trail)
  var MAXP = 48;   // pulses at once
  var NF = 120;    // glows (halos moved from JS)
  // Network layout (world units): x left to right, y up, z towards the camera
  var L = {
    entrada: -50, tok: -42, emb0: -38, nEmb: 7,
    capas: [-28, -20, -12, -4, 4, 15.5], exp: 2.4, puntos: 10.9,
    prob: 25, sal: 30.5, resp: 39,
    filas: 10, paso: 1.18, nProb: 15,
    nAt: 12, nEx: 8, rAt: [3.4, 2.3], rEx: [6.1, 4.0],
    memoria: [-50, 9.5, -1], router: [-4, 14.5, 0], disparo: [-48, 21.5, 0],
    agY: 22, agX0: -36, agX1: 38, agCx: 1,
    fuY: -16.5, fuX0: -36, fuX1: 34,
    marco: [-45, 34, -9.4, 9.4, -5.5],
    centro: [-4, 4, 0], theta: -.17, phi: 1.37
  };
  // Guided tour: synthetic example (approximate) of how a question and its answer are split into tokens.
  // At most L.filas (10) tokens each: there are 10 input chips and 10 output chips.
  var EJEMPLO = 'Cost to send a pallet to postcode 16001?';
  var TOK_GUIA = ['Cost', ' to', ' send', ' a', ' pallet', ' to', ' postcode', ' 160', '01', '?'];
  var TOK_SAL = ['Sending', ' one', ' pallet', ' to', ' 16001', ' costs', ' 52', ' €', '.'];

  var TEXTOS = {
    entrada: { t: 'The question', s: 'Step 1 · arrives through the intranet', c: C.ibia, x: [
      'Questions arrive here from the browser through the company’s intranet, which acts as an intermediary: the browser never talks to the model directly.',
      'This is a simulated demo with synthetic questions; the real system never shows question text or who asked, at most their department.'] },
    tokens: { t: 'Tokens', s: 'Step 2 · the text, split up', c: C.ibia, x: [
      'The model does not read letters or whole words: it splits the text into tokens, which are short words or pieces of words.',
      'Everything that goes into the model becomes tokens: the question, the previous conversation, the agent’s instructions and the data brought by tools. All of that together is called the “context”.'] },
    embeddings: { t: 'Embeddings', s: 'Step 2 · from words to numbers', c: C.emb, x: [
      'Each token is turned into a vector: a very long list of numbers that sums up its meaning (here, each row of dots).',
      'Words with similar meanings end up with similar vectors. From here on, the model only handles numbers.'] },
    capa: { t: 'Transformer layers', s: 'Attention + mixture of experts', c: C.neurona, x: [
      'The information goes through one layer after another. In each one, attention (the curves of the inner ring) relates every token to the others: that is how it understands that “16001” is the postcode the “pallet” is going to.',
      'Then the experts act (the groups of the outer ring). gpt-oss-120b is a mixture-of-experts model: in each layer only a few are activated per token, which is why it is fast for its size.',
      'Six layers are drawn here; the real model has many more. And note: these internal experts are not IBIA’s agents.'] },
    salida: { t: 'Output', s: 'Step 7 · the answer, token by token', c: C.sal, x: [
      'After the last layer, the model works out which token is most likely to come next (the column of dots), picks it and adds it to the text.',
      'That token goes back in and the network makes another pass to choose the next one: that is how the answer is written, piece by piece.'] },
    respuesta: { t: 'Answer', s: 'Goes back through the intranet', c: C.ok, x: [
      'The generated text goes back through the intranet to whoever asked (or wherever it belongs, if it is a scheduled task).',
      'For privacy, the real system never shows its content here.'] },
    memoria: { t: 'Memory', s: 'Step 3 · previous conversations', c: C.memoria, x: [
      'Before answering, IBIA reviews previous conversations and adds whatever is useful to the context, so it does not lose the thread.',
      'The model remembers nothing by itself: what it “knows” about the conversation is read again with every question.'] },
    router: { t: 'IBIA · router', s: 'Step 4 · chooses the agent', c: C.ibia, x: [
      'It receives every question, analyses it with the model and decides which agent is best suited to answer, or whether to answer itself.',
      'Scheduled tasks do not go through here: they go straight to their agent.'] },
    agentes: { t: 'Agents', s: 'Step 5 · specialists on the same model', c: '#ffb547', x: [
      'Each agent is a specialisation of IBIA for one area: its own instructions, knowledge and tools, on top of the same model.',
      'They are not the model’s internal “experts”, nor separate brains. Each colour is an area; the grey ones are not active.'] },
    herramientas: { t: 'Tools & data', s: 'Step 6 · querying the sources', c: '#D9A400', x: [
      'If the agent is missing data, it asks to use a tool: for example, looking up a tariff in the knowledge base or classifying an IT ticket.',
      'IBIA makes the call, waits for the result and adds it to the model’s context, which reads it as part of the conversation (this is called RAG). That way it answers with real, up-to-date data, not from memory.'] },
    fuentes: { t: 'Data sources', s: 'Memory banks outside the model', c: '#D9A400', x: [
      'The model does not contain the company’s data. When an agent needs it, it asks for a tool and IBIA queries the source: AX, Power BI, IT tickets, the knowledge base…',
      'The result enters the model’s context (RAG): that is why answers use real, up-to-date data.'] },
    disparo: { t: 'Scheduled tasks', s: 'Work without anyone asking', c: C.prog, x: [
      'Some tasks are done by an agent on its own: on a schedule, when an email arrives or when an event happens (for example, a new ticket).',
      'They go straight to their agent, without going through the router.'] },
    modelo: { t: 'The model: gpt-oss-120b', s: 'On the company’s own NVIDIA DGX Spark', c: '#7fb0ff', x: [
      'IBIA’s language model is gpt-oss-120b, a mixture-of-experts transformer. It runs on-premises, on an NVIDIA DGX Spark owned by the company.',
      'The intranet acts as an intermediary: the browser never calls the DGX directly.',
      'All agents use this same model; what changes are their instructions, their knowledge and their tools.'] }
  };
  var PILDORA = [null, 'entrada', 'tokens', 'memoria', 'router', 'agentes', 'herramientas', 'salida'];

  var CSS = [
    '.ibia-n{position:relative;width:100%;aspect-ratio:16/10;min-height:440px;max-height:80vh;border-radius:14px;overflow:hidden;',
    'background:radial-gradient(ellipse 85% 75% at 50% 42%,#0d1c40 0%,#091433 38%,#050b1f 70%,#02050e 100%);color:#e6eeff;',
    'user-select:none;-webkit-user-select:none;touch-action:none;cursor:grab;font-family:Aeonik,Verdana,Geneva,sans-serif;line-height:1.4}',
    '.ibia-n.ibia-n-arrastra{cursor:grabbing}.ibia-n.ibia-n-mano{cursor:pointer}',
    '.ibia-n canvas{position:absolute;inset:0;display:block;width:100%;height:100%}',
    '.ibia-n-etqs{position:absolute;inset:0;pointer-events:none;overflow:hidden}',
    '.ibia-n-etq{position:absolute;left:0;top:0;white-space:nowrap;font:600 11.5px/1.2 Aeonik,Verdana,Geneva,sans-serif;color:#dfe8ff;text-shadow:0 1px 3px #000,0 0 10px rgba(0,0,0,.85);transition:opacity .35s ease;will-change:transform}',
    '.ibia-n-etq.ibia-n-clic{pointer-events:auto;cursor:pointer}',
    '.ibia-n-etq.ibia-n-clic:hover{color:#fff}',
    '.ibia-n-etq.ibia-n-oculta{opacity:0;pointer-events:none}',
    '.ibia-n-grupo{font-size:10px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:rgba(165,192,255,.82)}',
    '.ibia-n-area{font-size:9.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}',
    '.ibia-n-ag{font-size:11px;background:rgba(6,14,36,.86);border:1px solid rgba(140,170,240,.22);border-left:3px solid #8fb3ff;border-radius:6px;padding:3px 8px;text-shadow:none}',
    '.ibia-n-fu{font-size:11px}',
    '.ibia-n-marco{font-size:9.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:rgba(120,165,255,.72)}',
    '.ibia-n-marco b{color:#d4e2ff}',
    '.ibia-n-tok{font:700 11px/1 Consolas,Menlo,monospace;color:#fff;background:rgba(6,14,36,.9);border:1px solid #8fb3ff;border-radius:5px;padding:3px 6px;text-shadow:none}',
    '.ibia-n-mas{font-size:9px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:rgba(165,192,255,.55)}',
    '.ibia-n-ley{position:absolute;left:14px;top:12px;font:11px/1.75 Aeonik,Verdana,Geneva,sans-serif;color:#9fb0d6;pointer-events:none}',
    '.ibia-n-ley i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px;vertical-align:-1px}',
    '.ibia-n-pista{position:absolute;left:14px;top:96px;font:11px Aeonik,Verdana,Geneva,sans-serif;color:#6f80aa;pointer-events:none}',
    '.ibia-n-barra{position:absolute;right:12px;top:10px;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}',
    '.ibia-n .ibia-n-btn{font:600 12px/1 Aeonik,Verdana,Geneva,sans-serif;color:#d6e2ff;background:rgba(12,24,56,.8);border:1px solid rgba(130,165,255,.3);border-radius:8px;padding:7px 11px;cursor:pointer;margin:0;width:auto;height:auto;transition:background .2s,border-color .2s}',
    '.ibia-n .ibia-n-btn:hover{background:rgba(30,52,110,.92);border-color:rgba(160,190,255,.6);color:#fff}',
    '.ibia-n .ibia-n-btn:disabled{opacity:.4;cursor:default}',
    '.ibia-n .ibia-n-btn.ibia-n-pri{background:linear-gradient(135deg,#2a62e8,#6a4fe0);border-color:rgba(170,190,255,.55);color:#fff;box-shadow:0 0 18px rgba(80,120,255,.35)}',
    '.ibia-n .ibia-n-btn.ibia-n-pri:hover{filter:brightness(1.12)}',
    '.ibia-n-abajo{position:absolute;left:0;right:0;bottom:12px;display:flex;flex-direction:column;align-items:center;gap:8px;padding:0 12px;pointer-events:none}',
    '.ibia-n-hud{max-width:920px;text-align:center;font:13.5px/1.45 Aeonik,Verdana,Geneva,sans-serif;color:#d7e3ff;text-shadow:0 1px 3px #000,0 0 12px rgba(0,0,0,.95);min-height:20px}',
    '.ibia-n-hud[hidden]{display:none}',
    '.ibia-n-hud b{color:#fff}',
    '.ibia-n-punto{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px;vertical-align:0}',
    '.ibia-n-crono{color:#9fb6ea;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.ibia-n-pasos{display:flex;gap:3px;list-style:none;margin:0;padding:4px;background:rgba(7,14,34,.8);border:1px solid rgba(120,160,255,.2);border-radius:999px;pointer-events:auto;max-width:100%}',
    '.ibia-n-pasos li{margin:0;padding:0;list-style:none}',
    '.ibia-n .ibia-n-paso{display:flex;align-items:center;gap:6px;margin:0;padding:4px 11px 4px 4px;border:0;border-radius:999px;background:none;font:600 12px/1 Aeonik,Verdana,Geneva,sans-serif;color:#8796bd;cursor:pointer;white-space:nowrap;width:auto;height:auto;transition:background .35s,color .35s,box-shadow .35s,opacity .35s}',
    '.ibia-n .ibia-n-paso:hover{color:#dfe8ff}',
    '.ibia-n-paso b{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:rgba(140,165,220,.15);font-size:11px;color:#c3cff0;transition:background .35s,color .35s}',
    '.ibia-n .ibia-n-paso.ibia-n-hecho{color:#b8c7ea}',
    '.ibia-n-paso.ibia-n-hecho b{background:rgba(61,220,132,.2);color:#a6f3cb}',
    '.ibia-n .ibia-n-paso.ibia-n-ahora{color:#fff}',
    '.ibia-n-paso.ibia-n-ahora b{background:#fff;color:#0b1430}',
    '.ibia-n .ibia-n-paso.ibia-n-salta{opacity:.4}',
    '.ibia-n-paso.ibia-n-salta span{text-decoration:line-through}',
    '.ibia-n-estrecho .ibia-n-paso span{display:none}',
    '.ibia-n.ibia-n-estrecho .ibia-n-paso{padding:4px}',
    '.ibia-n-estrecho .ibia-n-paso.ibia-n-ahora span{display:inline}',
    '.ibia-n.ibia-n-estrecho .ibia-n-paso.ibia-n-ahora{padding-right:10px}',
    '.ibia-n-medio .ibia-n-ley,.ibia-n-medio .ibia-n-pista{display:none}',
    '.ibia-n-medio .ibia-n-area{font-size:8.5px;letter-spacing:.08em}',
    '.ibia-n-medio .ibia-n-grupo{font-size:9px;letter-spacing:.12em}',
    '.ibia-n-ficha{position:absolute;right:12px;top:52px;width:300px;max-width:calc(100% - 24px);max-height:calc(100% - 160px);overflow:auto;background:rgba(8,16,40,.94);border:1px solid rgba(130,165,255,.28);border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.5);padding:14px 16px;font:13px/1.5 Aeonik,Verdana,Geneva,sans-serif;color:#cfdaf5;cursor:auto;user-select:text;-webkit-user-select:text}',
    '.ibia-n-ficha[hidden]{display:none}',
    '.ibia-n .ibia-n-ficha h4{margin:0 26px 0 0;font:700 15px/1.3 Aeonik,Verdana,Geneva,sans-serif;color:#fff;display:flex;align-items:center;gap:9px}',
    '.ibia-n-ficha h4 i{width:11px;height:11px;border-radius:50%;flex:none}',
    '.ibia-n-ficha .ibia-n-sub{margin:3px 0 0;font-size:11.5px;color:#8ea2cf}',
    '.ibia-n-ficha p{margin:9px 0 0}',
    '.ibia-n-ficha .ibia-n-est{margin-top:10px;padding:7px 10px;border-radius:9px;background:rgba(120,160,255,.1);color:#e6eeff;font-size:12.5px}',
    '.ibia-n-ficha .ibia-n-acc{display:flex;gap:6px;margin-top:12px;flex-wrap:wrap}',
    '.ibia-n .ibia-n-x{position:absolute;right:9px;top:8px;border:0;background:none;font-size:15px;line-height:1;color:#8ea2cf;cursor:pointer;padding:4px;margin:0;width:auto;height:auto}',
    '.ibia-n .ibia-n-x:hover{color:#fff}',
    '.ibia-n-guia{position:relative;width:min(680px,100%);background:rgba(8,16,40,.94);border:1px solid rgba(130,165,255,.34);border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.55);padding:13px 18px 14px;pointer-events:auto;cursor:auto;font:13.5px/1.55 Aeonik,Verdana,Geneva,sans-serif;color:#d3def8;text-align:left}',
    '.ibia-n-guia[hidden]{display:none}',
    '.ibia-n-gcab{display:flex;align-items:center;gap:12px;margin-right:24px;font-size:10.5px;font-weight:700;letter-spacing:.13em;text-transform:uppercase;color:#8ea2cf}',
    '.ibia-n-gbar{flex:1;height:3px;border-radius:3px;background:rgba(140,165,220,.18);overflow:hidden}',
    '.ibia-n-gbar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#4f8cff,#9b7bff)}',
    '.ibia-n .ibia-n-guia h4{margin:7px 0 4px;font:700 17px/1.3 Aeonik,Verdana,Geneva,sans-serif;color:#fff;text-align:left}',
    '.ibia-n-guia p{margin:0}',
    '.ibia-n-gej{margin-top:9px;display:flex;flex-wrap:wrap;align-items:center;gap:4px;font-size:12.5px;color:#9fb0d6}',
    '.ibia-n-gej span{font:700 11.5px/1 Consolas,Menlo,monospace;padding:4px 7px;border-radius:5px;background:rgba(80,130,255,.16);border:1px solid rgba(130,170,255,.38);color:#e8efff}',
    '.ibia-n-gej em{color:#fff}',
    '.ibia-n-gacc{display:flex;gap:6px;margin-top:12px;justify-content:flex-end;flex-wrap:wrap}',
    '.ibia-n-mudo{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#9fb0d4;font-size:13px}',
    '.ibia-n:fullscreen{max-height:none;aspect-ratio:auto;border-radius:0}',
    '@media (prefers-reduced-motion: reduce){.ibia-n *{transition:none!important}}'
  ].join('\n');

  /* ---------- Shaders (GLSL compatible con WebGL 1 y 2) ---------- */
  // Ondas de activación: cada una es un frente que recorre la red en x (una «pasada» del modelo)
  var GLSL_ONDAS = [
    '#define NO ' + NO,
    'uniform float uTiempo;',
    'uniform float uLatido;',
    'uniform float uEscala;',
    'uniform float uRealce;',
    'uniform float uPixel;',
    'uniform vec4 uOnda[NO];',     // x: frente, y: fuerza, z: anchura, w: semilla
    'uniform vec3 uOndaCol[NO];',
    'float azar(float n) { return fract(sin(n) * 43758.5453123); }',
    // Mezcla de expertos: de los 8 grupos de cada capa, cada pasada (semilla) enciende exactamente 2
    'float puerta(vec4 info, float semilla) {',
    '  if (info.z < 0.0) return 1.0;',
    '  float r1 = floor(azar(info.y * 7.13 + semilla * 13.7) * 8.0);',
    '  float r2 = mod(r1 + 1.0 + floor(azar(info.y * 3.71 + semilla * 5.3) * 7.0), 8.0);',
    '  return (abs(info.z - r1) < 0.5 || abs(info.z - r2) < 0.5) ? 1.35 + 0.5 * uRealce : 0.07 * (1.0 - uRealce);',
    '}',
    'float activar(float x, vec4 info, out vec3 col) {',
    '  float I = 0.0; col = vec3(0.0);',
    '  for (int i = 0; i < NO; i++) {',
    '    vec4 o = uOnda[i];',
    '    if (o.y <= 0.0) continue;',
    '    float d = (x - o.x) / o.z;',
    '    float k = o.y * exp(-d * d) * puerta(info, o.w);',
    '    I += k; col += uOndaCol[i] * k;',
    '  }',
    '  if (I > 0.001) col /= I;',
    '  return I;',
    '}'
  ].join('\n');

  // Brillo de un punto: núcleo nítido + halo suave (hace de «bloom» sin posprocesado)
  var FRAG_BRILLO = [
    'varying vec3 vCol;',
    'varying float vI;',
    'void main() {',
    '  vec2 p = gl_PointCoord * 2.0 - 1.0;',
    '  float d = dot(p, p);',
    '  if (d > 1.0) discard;',
    '  float nucleo = smoothstep(0.12, 0.0, d);',
    '  float halo = exp(-d * 4.2) * (1.0 - d);',
    '  vec3 c = vCol * (nucleo * (0.9 + 0.5 * vI) + halo * (0.24 + 0.95 * vI)) + vec3(1.0) * nucleo * vI * 0.42;',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'
  ].join('\n');

  var VERT_NEURONA = GLSL_ONDAS + '\n' + [
    'attribute vec3 aColor;',
    'attribute float aTam;',
    'attribute vec4 aInfo;',       // x: tipo, y: capa, z: experto (-1 si no), w: azar
    'uniform float uReposo;',
    'varying vec3 vCol;',
    'varying float vI;',
    'void main() {',
    '  vec3 cw;',
    '  float on = clamp(activar(position.x, aInfo, cw), 0.0, 1.0);',
    // En el paso de los expertos del recorrido, la atención se apaga para que destaquen los grupos elegidos
    '  if (abs(aInfo.x - 1.0) < 0.5) on *= 1.0 - 0.7 * uRealce;',
    '  float latido = 0.72 + 0.28 * sin(uLatido * (0.5 + aInfo.w) + aInfo.w * 40.0);',
    '  vCol = aColor * uReposo * latido * (1.0 - 0.35 * on) + cw * on * 1.5;',
    '  vI = on;',
    '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
    '  gl_Position = projectionMatrix * mv;',
    // Tope en píxeles: de cerca, las neuronas no se convierten en manchas enormes (los expertos elegidos, algo más grandes en el recorrido)
    '  float crece = 1.0 + 1.2 * on + (aInfo.z >= 0.0 ? 0.9 * uRealce * on : 0.0);',
    '  gl_PointSize = min((34.0 + 30.0 * on + 24.0 * uRealce * on) * uPixel, aTam * crece * uEscala / -mv.z);',
    '}'
  ].join('\n');

  var VERT_RED = GLSL_ONDAS + '\n' + [
    'attribute vec4 aInfo;',
    'uniform vec3 uRed;',
    'uniform float uReposoRed;',
    'varying vec3 vCol;',
    'void main() {',
    '  vec3 cw;',
    '  float on = clamp(activar(position.x, aInfo, cw), 0.0, 1.0);',
    '  vCol = uRed * uReposoRed * (0.55 + 0.9 * aInfo.w) + cw * on * 0.85 * (1.0 - 0.55 * uRealce);',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');

  var FRAG_LINEA = 'varying vec3 vCol;\nvoid main() { gl_FragColor = vec4(vCol, 1.0); }';

  // Atención: curvas dentro de cada capa; se encienden (unas sí y otras no, distintas en cada pasada) al pasar la onda
  var VERT_ATENCION = GLSL_ONDAS + '\n' + [
    'attribute vec4 aArco;',       // x: x de la capa, y: id de la curva, z: posición a lo largo (0-1)
    'uniform float uPiensa;',
    'uniform float uAtencion;',     // realce en el recorrido guiado
    'varying vec3 vCol;',
    'void main() {',
    '  vec3 col = vec3(0.0); float I = 0.0;',
    '  for (int i = 0; i < NO; i++) {',
    '    vec4 o = uOnda[i];',
    '    if (o.y <= 0.0) continue;',
    '    float d = (aArco.x - o.x) / (o.z * 1.6);',
    '    float k = o.y * exp(-d * d) * step(0.45, azar(aArco.y * 1.37 + o.w * 11.3));',
    '    I += k; col += uOndaCol[i] * k;',
    '  }',
    '  float viaja = smoothstep(0.3, 0.0, abs(aArco.z - fract(uLatido * 0.9 + azar(aArco.y))));',
    '  float fondo = max(uPiensa * 0.2, uAtencion * 0.9) * step(0.62 - 0.25 * uAtencion, azar(aArco.y * 2.9 + floor(uLatido * 1.3)));',
    '  float on = clamp(I * (1.0 + uAtencion), 0.0, 1.0);',
    '  vec3 base = vec3(0.55, 0.7, 1.0);',
    '  vCol = (I > 0.001 ? col / I : base) * on * (0.45 + 0.75 * viaja) + base * fondo * (0.4 + 0.6 * viaja);',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');

  // Chispas: un impulso por conexión que viaja con el frente de la onda (de la neurona de origen a la de destino)
  var VERT_CHISPA = GLSL_ONDAS + '\n' + [
    'attribute vec3 aB;',
    'attribute vec4 aInfo;',
    'attribute float aAzar;',
    'varying vec3 vCol;',
    'varying float vI;',
    'void main() {',
    '  float mejor = 0.0; float tt = 0.0; vec3 col = vec3(0.0);',
    '  float largo = max(0.001, aB.x - position.x);',
    '  for (int i = 0; i < NO; i++) {',
    '    vec4 o = uOnda[i];',
    '    if (o.y <= 0.0) continue;',
    '    float t = clamp((o.x - position.x) / largo, 0.0, 1.0);',
    '    float d = (mix(position.x, aB.x, t) - o.x) / o.z;',
    '    float k = o.y * exp(-d * d * 0.7) * puerta(aInfo, o.w) * step(0.3, azar(aAzar * 7.7 + o.w * 3.1));',
    '    if (k > mejor) { mejor = k; tt = t; col = uOndaCol[i]; }',
    '  }',
    '  float on = clamp(mejor, 0.0, 1.0);',
    '  vec4 mv = modelViewMatrix * vec4(mix(position, aB, tt), 1.0);',
    '  gl_Position = projectionMatrix * mv;',
    '  vI = on;',
    '  vCol = col * on * 1.3;',
    '  gl_PointSize = min(26.0 * uPixel, 0.95 * (0.4 + on) * uEscala / -mv.z);',
    '  if (on < 0.03) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
    '}'
  ].join('\n');

  // Pulsos: cabeza + estela por una curva de Bézier (modo 0, un viaje) o flujo continuo (modo 1, hasta que se cierra)
  var VERT_PULSO = [
    'attribute vec3 aP1;',
    'attribute vec3 aP2;',
    'attribute vec4 aT;',          // x: inicio, y: duración, z: cierre (-1 si sigue abierto), w: modo
    'attribute float aK;',
    'attribute vec3 aColor;',
    'attribute float aTam;',
    'uniform float uTiempo;',
    'uniform float uEscala;',
    'uniform float uVelFlujo;',
    'varying vec3 vCol;',
    'varying float vI;',
    'vec3 bez(vec3 a, vec3 b, vec3 c, float s) { float u = 1.0 - s; return u * u * a + 2.0 * u * s * b + s * s * c; }',
    'void main() {',
    '  float edad = uTiempo - aT.x;',
    '  float s; float alfa;',
    '  if (aT.w < 0.5) {',
    '    float h = edad / aT.y;',
    '    s = h - aK * aT.z;',          // en los viajes, z es el largo de la estela (fracción de la curva)
    '    alfa = pow(1.0 - aK, 1.5) * (1.0 - smoothstep(1.0, 1.3, h));',
    '    if (edad < 0.0 || s < 0.0 || s > 1.0) alfa = 0.0;',
    '    s = clamp(s, 0.0, 1.0);',
    '  } else {',
    '    s = fract(aK + edad * uVelFlujo);',
    '    float abre = clamp(edad / 0.6, 0.0, 1.0);',
    '    float cierra = aT.z > 0.0 ? 1.0 - clamp((uTiempo - aT.z) / 0.6, 0.0, 1.0) : 1.0;',
    '    alfa = sin(s * 3.14159) * abre * cierra * 0.85;',
    '    if (edad < 0.0) alfa = 0.0;',
    '  }',
    '  vec4 mv = modelViewMatrix * vec4(bez(position, aP1, aP2, s), 1.0);',
    '  gl_Position = projectionMatrix * mv;',
    '  vCol = aColor;',
    '  vI = alfa;',
    '  gl_PointSize = min(160.0, aTam * (aK < 0.01 && aT.w < 0.5 ? 1.7 : 1.0) * uEscala / -mv.z);',
    '  if (alfa < 0.01) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
    '}'
  ].join('\n');

  var FRAG_PULSO = [
    'varying vec3 vCol;',
    'varying float vI;',
    'void main() {',
    '  vec2 p = gl_PointCoord * 2.0 - 1.0;',
    '  float d = dot(p, p);',
    '  if (d > 1.0) discard;',
    '  float nucleo = smoothstep(0.14, 0.0, d);',
    '  float halo = exp(-d * 3.6) * (1.0 - d);',
    '  gl_FragColor = vec4((vCol * (nucleo * 1.1 + halo * 0.9) + vec3(1.0) * nucleo * 0.5) * vI, 1.0);',
    '}'
  ].join('\n');

  // Cable de una consulta en espera: trazos que fluyen del agente a la fuente mientras no llega el dato
  var VERT_CABLE = [
    'attribute float aS;',
    'varying float vS;',
    'void main() { vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
  ].join('\n');

  var FRAG_CABLE = [
    'uniform float uLatido;',
    'uniform vec3 uColor;',
    'uniform float uAlfa;',
    'varying float vS;',
    'void main() {',
    '  float d = fract(vS * 18.0 - uLatido * 1.3);',
    '  float trazo = smoothstep(0.0, 0.12, d) * (1.0 - smoothstep(0.42, 0.58, d));',
    '  float bordes = smoothstep(0.0, 0.05, vS) * (1.0 - smoothstep(0.95, 1.0, vS));',
    '  gl_FragColor = vec4(uColor * (0.22 + 0.95 * trazo) * uAlfa * bordes, 1.0);',
    '}'
  ].join('\n');

  var VERT_FOCO = [
    'attribute vec3 aColor;',
    'attribute float aTam;',
    'attribute float aI;',
    'uniform float uEscala;',
    'varying vec3 vCol;',
    'varying float vI;',
    'void main() {',
    '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
    '  gl_Position = projectionMatrix * mv;',
    '  vI = clamp(aI, 0.0, 1.5);',
    '  vCol = aColor * (0.3 + 0.7 * min(aI, 1.0));',
    '  gl_PointSize = min(240.0, aTam * uEscala / -mv.z);',
    '  if (aI < 0.01) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
    '}'
  ].join('\n');

  // Orbes (agentes, enrutador, bancos de datos): brillo en el borde (fresnel); vale con y sin instancias
  var VERT_ORBE = [
    'uniform vec3 uColor;',
    'varying vec3 vN;',
    'varying vec3 vV;',
    'varying vec3 vC;',
    'void main() {',
    '  vec4 p = vec4(position, 1.0);',
    '  vec3 n = normal;',
    '  #ifdef USE_INSTANCING',
    '    p = instanceMatrix * p;',
    '    n = mat3(instanceMatrix) * n;',
    '  #endif',
    '  vec4 mv = modelViewMatrix * p;',
    '  vN = normalize(normalMatrix * n);',
    '  vV = normalize(-mv.xyz);',
    '  vC = uColor;',
    '  #ifdef USE_INSTANCING_COLOR',
    '    vC *= instanceColor;',
    '  #endif',
    '  gl_Position = projectionMatrix * mv;',
    '}'
  ].join('\n');

  var FRAG_ORBE = [
    'uniform float uBrillo;',
    'varying vec3 vN;',
    'varying vec3 vV;',
    'varying vec3 vC;',
    'void main() {',
    '  float f = 1.0 - max(0.0, dot(normalize(vN), normalize(vV)));',
    '  vec3 c = vC * (0.42 + 0.7 * f * f) + vec3(1.0) * pow(f, 5.0) * 0.3;',
    '  gl_FragColor = vec4(c * uBrillo, 1.0);',
    '}'
  ].join('\n');

  /* ---------- Utilidades ---------- */
  function css() {
    if (document.getElementById('ibia-n-estilos')) return;
    var s = document.createElement('style');
    s.id = 'ibia-n-estilos';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function cargarTres() {
    if (window.THREE) return Promise.resolve(window.THREE);
    return new Promise(function (ok) {
      // La Escena o la Oficina pueden haberlo pedido ya: se espera a ese mismo <script> en vez de cargarlo dos veces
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
  function yFila(k) { return ((L.filas - 1) / 2 - k) * L.paso; }
  function angDist(a, b) { var d = Math.abs(a - b) % (Math.PI * 2); return d > Math.PI ? Math.PI * 2 - d : d; }
  function bez(a, m, b, t, out) {
    var u = 1 - t;
    return out.set(u * u * a.x + 2 * u * t * m.x + t * t * b.x, u * u * a.y + 2 * u * t * m.y + t * t * b.y, u * u * a.z + 2 * u * t * m.z + t * t * b.z);
  }
  function rgb(hex) { var c = parseInt(String(hex).slice(1), 16); return [c >> 16 & 255, c >> 8 & 255, c & 255]; }
  function rgba(hex, a) { var c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function aclarar(hex, k) {
    return '#' + rgb(hex).map(function (v) { return ('0' + Math.round(v + (255 - v) * k).toString(16)).slice(-2); }).join('');
  }
  function seg(ms) { return ms ? ' in ' + (ms / 1000).toFixed(1) + ' s' : ''; }
  function punto(hex) { return '<i class="ibia-n-punto" style="background:' + hex + ';box-shadow:0 0 8px ' + hex + '"></i>'; }
  function esGuia(id) { return id === 'guia' || id === 'guia2'; }
  function pasoDe(e, info) {
    switch (e.fase) {
      case 'inicio': return info && info.tarea ? 1 : 2;
      case 'memoria': return 3;
      case 'piensa': return e.agente || (info && info.agente) ? 5 : 4;
      case 'agente': return 5;
      case 'herramienta': case 'dato': return 6;
      case 'fin': return 7;
    }
    return 0;
  }
  var ANCLAS = { arriba: ' translate(-50%,-100%)', abajo: ' translate(-50%,0)', centro: ' translate(-50%,-50%)', der: ' translate(0,-50%)', izq: ' translate(-100%,-50%)', derArriba: ' translate(0,-100%)' };

  function texBrillo(T) {
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var x = c.getContext('2d');
    var g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(.25, 'rgba(255,255,255,.5)');
    g.addColorStop(.6, 'rgba(255,255,255,.1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  }

  /** Fondo azul noche (degradado radial con un poco de grano para que no se vean bandas). */
  function texFondo(T) {
    var w = 512, h = 320, c = document.createElement('canvas');
    c.width = w; c.height = h;
    var x = c.getContext('2d');
    var g = x.createRadialGradient(w * .5, h * .42, 0, w * .5, h * .42, w * .62);
    g.addColorStop(0, '#0f2048');
    g.addColorStop(.38, '#0a1636');
    g.addColorStop(.7, '#050c22');
    g.addColorStop(1, '#02050f');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    var img = x.getImageData(0, 0, w, h), d = img.data;
    for (var i = 0; i < d.length; i += 4) { var r = (Math.random() - .5) * 3; d[i] += r; d[i + 1] += r; d[i + 2] += r; }
    x.putImageData(img, 0, 0);
    return new T.CanvasTexture(c);
  }

  function rectRedondo(s, x, y, w, h, r) {
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  }

  /* ---------- Red ---------- */
  function Red(contenedor, opciones) {
    css();
    var self = this;
    this.op = opciones || {};
    this.lista = (this.op.agentes || []).map(function (a) { return typeof a === 'string' ? { Nombre: a, Estado: 'Activo' } : a; });
    this.trazas = {};
    this.colorDe = {};
    this.nColor = 0;
    this.tareas = {};
    this.tour = null;
    var raiz = this.raiz = document.createElement('div');
    raiz.className = 'ibia-n';
    raiz.setAttribute('role', 'region');
    raiz.setAttribute('aria-label', 'IBIA neural network: how each question is processed inside');
    raiz.innerHTML = '<div class="ibia-n-etqs"></div>'
      + '<div class="ibia-n-ley" aria-hidden="true">'
      + '<div><i style="background:#8fd0ff;box-shadow:0 0 8px #8fd0ff"></i>Model neurons and connections</div>'
      + '<div><i style="background:conic-gradient(#FF7900 0 25%,#00A3A3 0 50%,#8E44AD 0 75%,#E74C3C 0)"></i>One colour per conversation</div>'
      + '<div><i style="background:' + C.prog + ';box-shadow:0 0 8px ' + C.prog + '"></i>Scheduled task</div>'
      + '<div><i style="background:' + C.rojo + ';box-shadow:0 0 8px ' + C.rojo + '"></i>Error, missing data or blocked</div></div>'
      + '<div class="ibia-n-pista">Drag to rotate · scroll to zoom · click a node to learn what it is</div>'
      + '<div class="ibia-n-barra"><button type="button" class="ibia-n-btn ibia-n-pri" data-n="guia">▶ Explain step by step</button>'
      + '<button type="button" class="ibia-n-btn" data-n="general">Overview</button>'
      + '<button type="button" class="ibia-n-btn" data-n="completa">Full screen</button></div>'
      + '<div class="ibia-n-ficha" role="dialog" aria-label="What is this" hidden></div>'
      + '<div class="ibia-n-abajo"><div class="ibia-n-guia" role="region" aria-label="Guided tour" hidden></div>'
      + '<div class="ibia-n-hud" aria-live="polite"></div>'
      + '<ol class="ibia-n-pasos" aria-label="Steps of a question">' + PASOS.map(function (p, i) {
        return '<li><button type="button" class="ibia-n-paso" data-n="paso" data-i="' + (i + 1) + '" title="What happens in this step?"><b>' + (i + 1) + '</b><span>' + p + '</span></button></li>';
      }).join('') + '</ol></div>';
    contenedor.appendChild(raiz);
    this.etqs = raiz.querySelector('.ibia-n-etqs');
    this.hud = raiz.querySelector('.ibia-n-hud');
    this.ficha = raiz.querySelector('.ibia-n-ficha');
    this.panelGuia = raiz.querySelector('.ibia-n-guia');
    this.pills = [].slice.call(raiz.querySelectorAll('.ibia-n-paso'));
    this.btnGuia = raiz.querySelector('[data-n="guia"]');
    raiz.addEventListener('click', function (e) { self.pulsar(e); });
    this.teclas = function (e) { self.tecla(e); };
    document.addEventListener('keydown', this.teclas);
    this.reposo();

    this.previos = [];   // eventos que llegan antes de que la vista esté lista (se aplican al arrancar)
    cargarTres().then(function (T) {
      if (self.quitada) return;
      var ok = false;
      try { ok = !!T && self.iniciar(T); } catch (e) { if (window.console) console.error(e); self.liberar(); }
      if (!ok) {
        self.previos = null;
        var m = document.createElement('div');
        m.className = 'ibia-n-mudo';
        m.textContent = 'This browser cannot display the 3D view.';
        raiz.appendChild(m);
      }
    });
  }

  Red.prototype.color = function (id) {
    if (!id) return COLORES[0];
    if (this.tareas[id]) return C.prog;
    if (id === 'guia') return C.guia;
    if (!this.colorDe[id]) this.colorDe[id] = COLORES[this.nColor++ % COLORES.length];
    return this.colorDe[id];
  };

  Red.prototype.iniciar = function (T) {
    var r;
    try { r = new T.WebGLRenderer({ antialias: true, alpha: false }); } catch (e) { return false; }
    this.T = T;
    this.r = r;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.raiz.insertBefore(r.domElement, this.raiz.firstChild);
    this.escena = new T.Scene();
    this.texFondo = texFondo(T);
    this.escena.background = this.texFondo;
    this.camara = new T.PerspectiveCamera(30, 16 / 10, .5, 2500);
    this.v = new T.Vector3();
    this.v2 = new T.Vector2();
    this.cTmp = new T.Color();
    this.cTmp2 = new T.Color();
    this.reloj = 0;
    this.base = 0;
    this.agenda = [];
    this.etiquetas = [];
    this.pulsables = [];
    this.U = {
      uTiempo: { value: 0 }, uLatido: { value: 0 }, uEscala: { value: 900 }, uReposo: { value: .62 }, uReposoRed: { value: .26 },
      uRealce: { value: 0 }, uAtencion: { value: 0 }, uPixel: { value: 1 }, uPiensa: { value: 0 }, uVelFlujo: { value: QUIETO ? 0 : .42 }, uRed: { value: new T.Color(C.red) },
      uOnda: { value: [] }, uOndaCol: { value: [] }
    };
    this.ondas = [];
    for (var i = 0; i < NO; i++) {
      this.U.uOnda.value.push(new T.Vector4(0, 0, 1, 0));
      this.U.uOndaCol.value.push(new T.Color());
      this.ondas.push({ viva: false, col: new T.Color() });
    }
    this.brillo = texBrillo(T);
    this.prepararFocos();
    this.construir();
    this.controles();
    this.vistaGeneral(true);
    // Lo que llegó mientras se cargaba Three.js, en el mismo orden
    var antes = this.previos || [];
    this.previos = null;
    antes.forEach(function (x) { if (x.alDia) this.ponerAlDia(x.alDia); else this.evento(x.e); }, this);
    if (this.guiaPendiente) { this.guiaPendiente = false; this.empezarGuia(); }

    var self = this, visto = false, fuera = 0, ultimo = 0, salto = 0;
    var bucle = function (ms) {
      if (!self.r) return;
      // Fuera de la página (el SMA cambia de vista): se libera el contexto WebGL
      if (self.raiz.isConnected) { visto = true; fuera = 0; }
      else if (++fuera > (visto ? 30 : 600)) { self.liberar(); return; }
      // En reposo (sin trabajo, sin recorrido y sin que nadie la toque) basta con la mitad de fotogramas
      if (ultimo && self.reposando() && (salto++ & 1)) { requestAnimationFrame(bucle); return; }
      // Hasta 1/4 de segundo por fotograma: en un PC lento la animación va a su ritmo y al volver de otra pestaña no salta
      var dt = ultimo ? Math.min(.25, (ms - ultimo) / 1000) : 0;
      ultimo = ms;
      try { self.cuadro(dt); } catch (e) { if (window.console) console.error(e); self.liberar(); return; }
      requestAnimationFrame(bucle);
    };
    requestAnimationFrame(bucle);
    return true;
  };

  /** Material de shader con los uniforms compartidos (todas las capas de la red ven las mismas ondas). */
  Red.prototype.shader = function (vert, frag, extra) {
    var T = this.T, p = { uniforms: this.U, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: T.AdditiveBlending };
    for (var k in extra || {}) p[k] = extra[k];
    return new T.ShaderMaterial(p);
  };

  Red.prototype.orbe = function (hex, brillo) {
    var T = this.T;
    return new T.ShaderMaterial({ uniforms: { uColor: { value: new T.Color(hex) }, uBrillo: { value: brillo || 1 } }, vertexShader: VERT_ORBE, fragmentShader: FRAG_ORBE });
  };

  /* ---------- Construcción ---------- */
  Red.prototype.construir = function () {
    this.polvo();
    this.redNeuronal();
    this.fichasTokens();
    this.nodosEspeciales();
    this.arcoAgentes();
    this.bancosDatos();
    this.crearPulsos();
    this.rotulos();
    this.listo = true;
  };

  /** Polvo de estrellas y nebulosas muy suaves al fondo, para dar profundidad. */
  Red.prototype.polvo = function () {
    var T = this.T, n = 1300, P = [], CO = [], c = new T.Color();
    for (var i = 0; i < n; i++) {
      var z = -40 - Math.random() * 220;
      P.push((Math.random() - .5) * (260 - z * 1.4), (Math.random() - .5) * (160 - z * .9), z);
      c.setHSL(.6 + Math.random() * .1, .5, .45 + Math.random() * .4).multiplyScalar(.35 + Math.random() * .65);
      CO.push(c.r, c.g, c.b);
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(CO, 3));
    this.escena.add(new T.Points(g, new T.PointsMaterial({ size: 1.1, map: this.brillo, vertexColors: true, transparent: true, opacity: .8, blending: T.AdditiveBlending, depthWrite: false })));
    [['#1d3fa8', 0, 10, -230, 520, .16], ['#4b2a9c', -150, 70, -260, 420, .1], ['#0b6f8c', 160, -60, -250, 420, .09]].forEach(function (nb) {
      var s = new T.Sprite(new T.SpriteMaterial({ map: this.brillo, color: nb[0], transparent: true, opacity: nb[5], blending: T.AdditiveBlending, depthWrite: false }));
      s.position.set(nb[1], nb[2], nb[3]);
      s.scale.setScalar(nb[4]);
      this.escena.add(s);
    }, this);
  };

  /** Neuronas (embeddings, capas, salida), conexiones, chispas, anillos de las capas y curvas de atención. */
  Red.prototype.redNeuronal = function () {
    var T = this.T, self = this, col = new T.Color();
    var P = [], CO = [], TA = [], IN = [];
    var nodo = function (x, y, z, hex, k, tam, tipo, capa, pod) {
      var w = Math.random();
      col.set(hex).multiplyScalar(k);
      P.push(x, y, z); CO.push(col.r, col.g, col.b); TA.push(tam); IN.push(tipo, capa, pod, w);
      return { p: new T.Vector3(x, y, z), info: [tipo, capa, pod, w] };
    };
    // Embeddings: una fila de números por token
    this.emb = [];
    for (var r = 0; r < L.filas; r++) {
      var fila = [];
      for (var k = 0; k < L.nEmb; k++) fila.push(nodo(L.emb0 + k, yFila(r), 0, C.emb, .3 + Math.pow(Math.random(), .7) * .8, .95, 0, -1, -1));
      this.emb.push(fila);
    }
    // Capas: anillo interior de atención y anillo exterior de expertos (8 grupos de 3 neuronas)
    this.capas = [];
    L.capas.forEach(function (xa, ci) {
      var capa = { x: xa, xe: xa + L.exp, at: [], ex: [] };
      for (var k = 0; k < L.nAt; k++) {
        var a = k / L.nAt * Math.PI * 2 + ci * .21;
        var n = nodo(xa, Math.cos(a) * L.rAt[0], Math.sin(a) * L.rAt[1], C.neurona, .75 + Math.random() * .45, 1.3, 1, ci, -1);
        n.ang = a;
        capa.at.push(n);
      }
      for (var q = 0; q < L.nEx; q++) {
        var b = (q + .5) / L.nEx * Math.PI * 2, cy = Math.cos(b) * L.rEx[0], cz = Math.sin(b) * L.rEx[1], grupo = [];
        for (var j = 0; j < 3; j++) {
          var g = j / 3 * Math.PI * 2 + b * 2;
          grupo.push(nodo(capa.xe, cy + Math.cos(g) * .6, cz + Math.sin(g) * .6, C.exp, .7 + Math.random() * .45, 1.1, 2, ci, q));
        }
        grupo.ang = b;
        capa.ex.push(grupo);
      }
      self.capas.push(capa);
    });
    // «Más capas»: tres puntos entre la quinta y la sexta
    for (var m = -1; m <= 1; m++) nodo(L.puntos + m * .95, 0, 0, '#9fb8ff', .7, .75, 4, -1, -1);
    // Salida: probabilidad de cada token posible
    this.prob = [];
    for (var s = 0; s < L.nProb; s++) this.prob.push(nodo(L.prob, ((L.nProb - 1) / 2 - s) * .82, 0, C.sal, .3 + Math.random() * .55, .95, 3, -1, -1));
    var gn = new T.BufferGeometry();
    gn.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    gn.setAttribute('aColor', new T.Float32BufferAttribute(CO, 3));
    gn.setAttribute('aTam', new T.Float32BufferAttribute(TA, 1));
    gn.setAttribute('aInfo', new T.Float32BufferAttribute(IN, 4));
    var neuronas = new T.Points(gn, this.shader(VERT_NEURONA, FRAG_BRILLO));
    neuronas.renderOrder = 3;
    this.escena.add(neuronas);

    // Conexiones (y una chispa por conexión)
    var LP = [], LI = [], CA = [], CB = [], CI = [], CZ = [];
    var unir = function (n1, n2) {
      LP.push(n1.p.x, n1.p.y, n1.p.z, n2.p.x, n2.p.y, n2.p.z);
      LI.push(n1.info[0], n1.info[1], n1.info[2], n1.info[3], n2.info[0], n2.info[1], n2.info[2], n2.info[3]);
      CA.push(n1.p.x, n1.p.y, n1.p.z);
      CB.push(n2.p.x, n2.p.y, n2.p.z);
      CI.push(n2.info[0], n2.info[1], n2.info[2], n2.info[3]);
      CZ.push(Math.random());
    };
    var barajar = function (l) { return l.map(function (x) { return [Math.random(), x]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; }); };
    var porAltura = function (lista, y, n) {
      return lista.slice().sort(function (a, b) { return Math.abs(a.p.y - y) - Math.abs(b.p.y - y); }).slice(0, n);
    };
    var porAngulo = function (lista, ang, n) {
      return lista.slice().sort(function (a, b) { return angDist(a.ang, ang) - angDist(b.ang, ang); }).slice(0, n);
    };
    this.emb.forEach(function (fila, r) {
      for (var k = 0; k < fila.length - 1; k++) unir(fila[k], fila[k + 1]);       // el vector, de número en número
      unir({ p: new T.Vector3(L.tok + 1.2, yFila(r), 0), info: [0, -1, -1, .6] }, fila[0]);   // ficha del token → su vector
      var ult = fila[fila.length - 1];
      barajar(porAltura(self.capas[0].at, ult.p.y * .6, 4)).slice(0, 2).forEach(function (n) { unir(ult, n); });
    });
    this.capas.forEach(function (capa, ci) {
      capa.at.forEach(function (n) { porAngulo(capa.ex, n.ang, 2).forEach(function (gr) { unir(n, gr[Math.floor(Math.random() * 3)]); }); });
      var sig = self.capas[ci + 1];
      capa.ex.forEach(function (gr) {
        gr.forEach(function (n) {
          var cuantos = 1 + (Math.random() < .5 ? 1 : 0);
          if (sig) barajar(porAngulo(sig.at, gr.ang, 3)).slice(0, cuantos).forEach(function (m2) { unir(n, m2); });
          else porAltura(self.prob, n.p.y * 1.1, 2).slice(0, cuantos).forEach(function (m2) { unir(n, m2); });
        });
      });
    });
    for (r = 0; r < L.filas; r++) {
      var ch = { p: new T.Vector3(L.sal - 1.2, yFila(r), 0), info: [3, -1, -1, .6] };
      porAltura(this.prob, yFila(r), 2).forEach(function (pn) { unir(pn, ch); });
    }
    var gl = new T.BufferGeometry();
    gl.setAttribute('position', new T.Float32BufferAttribute(LP, 3));
    gl.setAttribute('aInfo', new T.Float32BufferAttribute(LI, 4));
    var lineas = new T.LineSegments(gl, this.shader(VERT_RED, FRAG_LINEA));
    lineas.renderOrder = 1;
    this.escena.add(lineas);
    var gc = new T.BufferGeometry();
    gc.setAttribute('position', new T.Float32BufferAttribute(CA, 3));
    gc.setAttribute('aB', new T.Float32BufferAttribute(CB, 3));
    gc.setAttribute('aInfo', new T.Float32BufferAttribute(CI, 4));
    gc.setAttribute('aAzar', new T.Float32BufferAttribute(CZ, 1));
    var chispas = new T.Points(gc, this.shader(VERT_CHISPA, FRAG_BRILLO));
    chispas.frustumCulled = false;
    chispas.renderOrder = 4;
    this.escena.add(chispas);

    // Anillos de cada capa (dan la forma del bloque y se iluminan al pasar la onda)
    var RP = [], RI = [];
    var elipse = function (x, ry, rz, ci, n, w) {
      for (var k = 0; k < n; k++) {
        var a0 = k / n * Math.PI * 2, a1 = (k + 1) / n * Math.PI * 2;
        RP.push(x, Math.cos(a0) * ry, Math.sin(a0) * rz, x, Math.cos(a1) * ry, Math.sin(a1) * rz);
        RI.push(6, ci, -1, w, 6, ci, -1, w);
      }
    };
    this.capas.forEach(function (c, ci) {
      elipse(c.x, L.rAt[0], L.rAt[1], ci, 56, .6);
      elipse(c.xe, L.rEx[0] + .95, L.rEx[1] + .95, ci, 72, .45);
      elipse(c.xe, L.rEx[0] - .95, L.rEx[1] - .95, ci, 72, .2);
    });
    var gr = new T.BufferGeometry();
    gr.setAttribute('position', new T.Float32BufferAttribute(RP, 3));
    gr.setAttribute('aInfo', new T.Float32BufferAttribute(RI, 4));
    var anillos = new T.LineSegments(gr, this.shader(VERT_RED, FRAG_LINEA));
    anillos.renderOrder = 1;
    this.escena.add(anillos);

    // Atención: curvas entre neuronas del anillo interior de cada capa
    var AP = [], AA = [], id = 0, q = new T.Vector3(), prev = new T.Vector3();
    this.capas.forEach(function (c) {
      for (var n = 0; n < 9; n++) {
        var i = Math.floor(Math.random() * L.nAt), j = (i + 3 + Math.floor(Math.random() * 4)) % L.nAt;
        var A = c.at[i].p, B = c.at[j].p;
        var M = new T.Vector3((A.x + B.x) / 2 + 1.1, (A.y + B.y) / 2 * .25, (A.z + B.z) / 2 * .25);
        for (var k = 0; k <= 12; k++) {
          bez(A, M, B, k / 12, q);
          if (k) { AP.push(prev.x, prev.y, prev.z, q.x, q.y, q.z); AA.push(c.x, id, (k - 1) / 12, 0, c.x, id, k / 12, 0); }
          prev.copy(q);
        }
        id++;
      }
    });
    var ga = new T.BufferGeometry();
    ga.setAttribute('position', new T.Float32BufferAttribute(AP, 3));
    ga.setAttribute('aArco', new T.Float32BufferAttribute(AA, 4));
    var atencion = new T.LineSegments(ga, this.shader(VERT_ATENCION, FRAG_LINEA));
    atencion.renderOrder = 2;
    this.escena.add(atencion);
  };

  /** Fichas de los tokens de entrada y de salida (una sola malla instanciada) y su contorno. */
  Red.prototype.fichasTokens = function () {
    var T = this.T, n = L.filas * 2, m = new T.Matrix4(), base = new T.Color(C.chip);
    var im = new T.InstancedMesh(new T.BoxGeometry(2.3, .74, .2), new T.MeshBasicMaterial({ color: 0xffffff }), n);
    im.frustumCulled = false;
    this.chips = [];
    for (var i = 0; i < n; i++) {
      var sal = i >= L.filas, fila = i % L.filas, x = sal ? L.sal : L.tok, y = yFila(fila);
      m.makeTranslation(x, y, 0);
      im.setMatrixAt(i, m);
      im.setColorAt(i, base);
      this.chips.push({ i: i, sal: sal, fila: fila, pos: new T.Vector3(x, y, 0), base: 0, nivel: 0, flash: 0, caida: sal ? .5 : 1.3,
        col: new T.Color(C.ibia), colFlash: new T.Color(C.ibia), visto: -1, foco: this.foco(new T.Vector3(x, y, .3), C.ibia, 2.6, 0) });
    }
    im.instanceMatrix.needsUpdate = true;
    this.escena.add(im);
    this.chipsMalla = im;
    var P = [];
    this.chips.forEach(function (c) {
      var x0 = c.pos.x - 1.15, x1 = c.pos.x + 1.15, y0 = c.pos.y - .37, y1 = c.pos.y + .37, z = .11;
      P.push(x0, y0, z, x1, y0, z, x1, y0, z, x1, y1, z, x1, y1, z, x0, y1, z, x0, y1, z, x0, y0, z);
    });
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    this.escena.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: '#3f6fd0', transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false })));
    this.ctx = null;
  };

  /** Entrada, memoria, enrutador, disparador de tareas, pantalla de respuesta y marco del modelo (DGX). */
  Red.prototype.nodosEspeciales = function () {
    var T = this.T, add = T.AdditiveBlending;
    var basico = function (hex, op) { return new T.MeshBasicMaterial({ color: hex, transparent: true, opacity: op, blending: add, depthWrite: false }); };
    // Input: ring (portal) through which questions arrive from the intranet
    var ent = new T.Group();
    ent.position.set(L.entrada, 0, 0);
    var aro1 = new T.Mesh(new T.TorusGeometry(1.7, .07, 8, 56), basico(C.ibia, .8));
    var aro2 = new T.Mesh(new T.TorusGeometry(1.1, .04, 6, 48), basico(C.ibia, .45));
    aro1.rotation.y = aro2.rotation.y = Math.PI / 2;
    ent.add(aro1, aro2);
    this.escena.add(ent);
    this.entrada = { pos: ent.position.clone(), foco: this.foco(ent.position, C.ibia, 7, .3) };

    // Memoria: un tambor de tres anillos de puntos que gira
    var mp = [];
    for (var a = 0; a < 3; a++) for (var k = 0; k < 22; k++) { var an = k / 22 * Math.PI * 2 + a * .4; mp.push(Math.cos(an) * 2.1, (a - 1) * .75, Math.sin(an) * 2.1); }
    var gm = new T.BufferGeometry();
    gm.setAttribute('position', new T.Float32BufferAttribute(mp, 3));
    var mem = new T.Points(gm, new T.PointsMaterial({ color: C.memoria, size: .8, map: this.brillo, transparent: true, opacity: .7, blending: add, depthWrite: false }));
    mem.position.set(L.memoria[0], L.memoria[1], L.memoria[2]);
    [-.75, 0, .75].forEach(function (y) {
      var aro = new T.Mesh(new T.TorusGeometry(2.1, .025, 4, 64), basico(C.memoria, .28));
      aro.rotation.x = Math.PI / 2;
      aro.position.y = y;
      mem.add(aro);
    });
    this.escena.add(mem);
    this.memoria = { pos: mem.position.clone(), obj: mem, mat: mem.material, giro: 0, foco: this.foco(mem.position, C.memoria, 6, .35) };

    // IBIA · enrutador: núcleo con brillo y jaula de alambre que gira
    var gr = new T.Group();
    gr.position.set(L.router[0], L.router[1], L.router[2]);
    var jaula = new T.Mesh(new T.IcosahedronGeometry(2.3, 1), new T.MeshBasicMaterial({ color: C.ibia, wireframe: true, transparent: true, opacity: .32, blending: add, depthWrite: false }));
    var nucleo = new T.Mesh(new T.IcosahedronGeometry(1.05, 3), this.orbe(C.ibia, .9));
    gr.add(jaula, nucleo);
    this.escena.add(gr);
    this.router = { pos: gr.position.clone(), jaula: jaula, nucleo: nucleo, ocupado: 0, foco: this.foco(gr.position, C.ibia, 12, .5) };

    // Disparador de tareas programadas: esfera de reloj
    var gd = new T.Group();
    gd.position.set(L.disparo[0], L.disparo[1], L.disparo[2]);
    var esfera = new T.Mesh(new T.TorusGeometry(1.55, .1, 8, 56), basico(C.prog, .85));
    var aguja = new T.Mesh(new T.BoxGeometry(.11, 1.1, .05), basico('#ddd6ff', .95));
    aguja.geometry.translate(0, .45, 0);
    var aguja2 = new T.Mesh(new T.BoxGeometry(.11, .7, .05), basico('#ddd6ff', .7));
    aguja2.geometry.translate(0, .28, 0);
    aguja2.rotation.z = -1.2;
    gd.add(esfera, aguja, aguja2);
    this.escena.add(gd);
    this.disparo = { pos: gd.position.clone(), aguja: aguja, aguja2: aguja2, ocupado: 0, foco: this.foco(gd.position, C.prog, 8, .35) };

    // Respuesta: una pantalla donde se van escribiendo líneas
    var gres = new T.Group();
    gres.position.set(L.resp, 0, 0);
    var forma = new T.Shape();
    rectRedondo(forma, -2.9, -3.8, 5.8, 7.6, .6);
    var marcoR = new T.LineLoop(new T.BufferGeometry().setFromPoints(forma.getPoints(6)), new T.LineBasicMaterial({ color: C.sal, transparent: true, opacity: .6, blending: add, depthWrite: false }));
    var fondo = new T.Mesh(new T.PlaneGeometry(5.8, 7.6), new T.MeshBasicMaterial({ color: '#0a1838', transparent: true, opacity: .6, depthWrite: false }));
    fondo.position.z = -.05;
    var lineasR = new T.InstancedMesh(new T.PlaneGeometry(1, .3), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: add, depthWrite: false }), 6);
    lineasR.frustumCulled = false;
    var cero = new T.Matrix4().makeScale(0, 0, 0);
    for (var li = 0; li < 6; li++) { lineasR.setMatrixAt(li, cero); lineasR.setColorAt(li, new T.Color(0, 0, 0)); }
    gres.add(fondo, marcoR, lineasR);
    this.escena.add(gres);
    this.resp = { pos: gres.position.clone(), lineas: lineasR, prog: 0, nivel: 0, vida: 0, apaga: false, col: new T.Color(C.sal), visto: -1,
      foco: this.foco(new T.Vector3(L.resp, 0, -.6), C.sal, 5.5, .12) };

    // Marco del modelo: esquinas y un borde punteado alrededor de todo lo que pasa dentro del DGX
    var M = L.marco, lb = 2.6, P = [];
    [[M[0], M[2], 1, 1], [M[1], M[2], -1, 1], [M[0], M[3], 1, -1], [M[1], M[3], -1, -1]].forEach(function (c) {
      P.push(c[0], c[1], M[4], c[0] + c[2] * lb, c[1], M[4], c[0], c[1], M[4], c[0], c[1] + c[3] * lb, M[4]);
    });
    var gmc = new T.BufferGeometry();
    gmc.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    this.marco = new T.LineSegments(gmc, new T.LineBasicMaterial({ color: C.marco, transparent: true, opacity: .7, blending: add, depthWrite: false }));
    var borde = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(M[0], M[2], M[4]), new T.Vector3(M[1], M[2], M[4]), new T.Vector3(M[1], M[3], M[4]), new T.Vector3(M[0], M[3], M[4]), new T.Vector3(M[0], M[2], M[4])]),
      new T.LineDashedMaterial({ color: C.marco, dashSize: .5, gapSize: .9, transparent: true, opacity: .22, blending: add, depthWrite: false }));
    borde.computeLineDistances();
    // Relleno muy suave del recuadro: solo se ve cuando el recorrido explica dónde se ejecuta el modelo
    var relleno = new T.Mesh(new T.PlaneGeometry(M[1] - M[0], M[3] - M[2]), new T.MeshBasicMaterial({ color: C.marco, transparent: true, opacity: 0, blending: add, depthWrite: false }));
    relleno.position.set((M[0] + M[1]) / 2, (M[2] + M[3]) / 2, M[4] - .1);
    relleno.visible = false;
    this.escena.add(this.marco, borde, relleno);
    this.marcoBorde = borde;
    this.marcoRelleno = relleno;
    this.marcoRealce = 0;

    // Foco que se mueve a la probabilidad elegida en cada pasada
    this.probFoco = this.foco(new T.Vector3(L.prob, 0, 0), C.sal, 4.5, 0);
    // Destellos sueltos (anillo de focos reutilizables)
    this.destellos = [];
    for (var dI = 0; dI < 14; dI++) this.destellos.push(this.foco(new T.Vector3(), '#ffffff', 5, 0));
    this.nDest = 0;
  };

  /** Agentes: un arco por encima de la red, agrupados por área (en el orden del SMA). */
  function posArco(x) { var u = x / 42; return [x, L.agY + 2.4 * (1 - u * u), -5 * u * u]; }

  Red.prototype.arcoAgentes = function () {
    var T = this.T, self = this;
    var orden = (this.op.areas || []).slice();
    this.lista.forEach(function (a) { var ar = a.Area || 'Other'; if (orden.indexOf(ar) < 0) orden.push(ar); });
    this.colArea = {};
    orden.forEach(function (area, i) { self.colArea[area] = COL_AREAS[i % COL_AREAS.length]; });
    var grupos = [];
    orden.forEach(function (area) {
      var suyos = self.lista.filter(function (a) { return (a.Area || 'Other') === area; });
      if (suyos.length) grupos.push({ area: area, agentes: suyos });
    });
    var n = this.lista.length, hueco = .9, huecos = Math.max(0, grupos.length - 1);
    var paso = Math.min(5.4, (L.agX1 - L.agX0) / Math.max(1, n - 1 + huecos * hueco));
    var x = L.agCx - paso * (n - 1 + huecos * hueco) / 2;
    this.agMalla = new T.InstancedMesh(new T.SphereGeometry(1, 28, 18), this.orbe('#ffffff', 1), n + 8);
    this.agMalla.frustumCulled = false;
    this.agMalla.count = 0;
    this.escena.add(this.agMalla);
    this.agentes = {};
    this.agLista = [];
    this.areasEtq = [];
    grupos.forEach(function (g) {
      var x0 = x;
      g.agentes.forEach(function (a, i) { if (i) x += paso; self.crearAgente(a, x); });
      self.areasEtq.push({ area: g.area, x: (x0 + x) / 2 });
      x += paso * (1 + hueco);
    });
    this.agSigX = x;
    this.agPaso = paso;
    this.lineasAgentes();
  };

  Red.prototype.crearAgente = function (datos, x) {
    var T = this.T, area = datos.Area || 'Other', activo = (datos.Estado || 'Activo') === 'Activo';
    if (!this.colArea[area]) this.colArea[area] = COL_AREAS[Object.keys(this.colArea).length % COL_AREAS.length];
    var hex = activo ? this.colArea[area] : C.gris, p = posArco(x), i = this.agLista.length;
    if (i >= this.agMalla.instanceMatrix.count) return null;
    var a = { nombre: datos.Nombre, area: area, estado: datos.Estado || 'Activo', activo: activo, hex: hex, i: i,
      pos: new T.Vector3(p[0], p[1], p[2]), r: activo ? .85 : .55, ocupado: 0, consultas: 0, visto: -1 };
    this.agMalla.setMatrixAt(i, new T.Matrix4().compose(a.pos, new T.Quaternion(), new T.Vector3(a.r, a.r, a.r)));
    this.agMalla.setColorAt(i, new T.Color(hex).multiplyScalar(activo ? .9 : .8));
    this.agMalla.count = i + 1;
    this.agMalla.instanceMatrix.needsUpdate = true;
    this.agMalla.instanceColor.needsUpdate = true;
    a.foco = this.foco(a.pos, hex, activo ? 6.5 : 3, activo ? .32 : .06);
    this.agLista.push(a);
    this.agentes[a.nombre] = a;
    return a;
  };

  /** Agent by name (null = IBIA). Unknown ones are added at the end of the arc, under "Other". */
  Red.prototype.agenteDe = function (nombre) {
    if (!nombre || nombre === 'IBIA') return null;
    if (this.agentes[nombre]) return this.agentes[nombre];
    var a = this.crearAgente({ Nombre: nombre, Estado: 'Activo', Area: 'Other' }, this.agSigX);
    if (!a) return null;
    this.agSigX += this.agPaso;
    this.lineasAgentes();
    this.rotuloAgente(a);
    return a;
  };

  /** Curvas finas del enrutador a cada agente (se iluminan con el color del área cuando el agente trabaja). */
  Red.prototype.lineasAgentes = function () {
    var T = this.T, P = [], A = new T.Vector3(L.router[0], L.router[1], L.router[2]), q = new T.Vector3(), prev = new T.Vector3(), seg = 16;
    this.agLista.forEach(function (a) {
      a.linea = { desde: P.length / 3, n: seg * 2 };
      var B = a.pos, M = new T.Vector3(B.x * .8 + A.x * .2, A.y + 2.2, B.z * .5);
      for (var s = 0; s <= seg; s++) {
        bez(A, M, B, s / seg, q);
        if (s) P.push(prev.x, prev.y, prev.z, q.x, q.y, q.z);
        prev.copy(q);
      }
    });
    if (this.agLineas) { this.escena.remove(this.agLineas); this.agLineas.geometry.dispose(); this.agLineas.material.dispose(); }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(P.length), 3));
    this.agLineas = new T.LineSegments(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
    this.escena.add(this.agLineas);
    this.agLista.forEach(function (a) { this.pintarLineaAgente(a); }, this);
  };

  Red.prototype.pintarLineaAgente = function (a) {
    var col = this.agLineas.geometry.attributes.color, c = this.cTmp2.set(a.hex), on = a.viaRouter > 0;
    var k0 = on ? .8 : (a.activo ? .15 : .05);
    for (var j = 0; j < a.linea.n; j++) {
      var k = k0 * (.3 + .7 * Math.floor(j / 2) / (a.linea.n / 2));
      col.setXYZ(a.linea.desde + j, c.r * k, c.g * k, c.b * k);
    }
    col.needsUpdate = true;
  };

  /** Fuentes de datos: bancos de memoria externos (pilas de discos), en una fila por debajo de la red. */
  Red.prototype.bancosDatos = function () {
    var T = this.T, n = ORDEN.length + 1;
    this.discos = new T.InstancedMesh(new T.CylinderGeometry(1.35, 1.35, .3, 40), this.orbe('#ffffff', 1), n * 3);
    this.aros = new T.InstancedMesh(new T.TorusGeometry(1.36, .045, 6, 48), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: T.AdditiveBlending, depthWrite: false }), n * 3);
    this.discos.frustumCulled = this.aros.frustumCulled = false;
    this.discos.count = this.aros.count = 0;
    this.escena.add(this.discos, this.aros);
    this.fuentes = {};
    this.nFu = 0;
    ORDEN.forEach(function (k) { this.fuente(k); }, this);
  };

  Red.prototype.fuente = function (clave) {
    if (!FUENTES[clave]) clave = 'otro';
    if (this.fuentes[clave]) return this.fuentes[clave];
    var T = this.T, f0 = FUENTES[clave], i = this.nFu++;
    var x = i < ORDEN.length ? L.fuX0 + i * (L.fuX1 - L.fuX0) / (ORDEN.length - 1) : L.fuX1 + 7;
    var pos = new T.Vector3(x, L.fuY, 2), hex = aclarar(f0.color, .32);
    var m = new T.Matrix4(), q0 = new T.Quaternion(), qa = new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2, 0, 0)), uno = new T.Vector3(1, 1, 1);
    for (var d = 0; d < 3; d++) {
      var y = pos.y + (d - 1) * .58;
      this.discos.setMatrixAt(i * 3 + d, m.compose(new T.Vector3(x, y, pos.z), q0, uno));
      this.aros.setMatrixAt(i * 3 + d, m.compose(new T.Vector3(x, y + .15, pos.z), qa, uno));
    }
    this.discos.count = this.aros.count = (i + 1) * 3;
    this.discos.instanceMatrix.needsUpdate = this.aros.instanceMatrix.needsUpdate = true;
    var f = { clave: clave, nombre: f0.nombre, hex: hex, i: i, pos: pos, ocupado: 0, usos: 0, visto: -1, foco: this.foco(pos, hex, 7.5, .22) };
    this.fuentes[clave] = f;
    this.pintarFuente(f, false);
    if (this.listo) this.rotuloFuente(f);
    return f;
  };

  Red.prototype.pintarFuente = function (f, on) {
    var c = this.cTmp2.set(f.hex);
    for (var d = 0; d < 3; d++) {
      this.discos.setColorAt(f.i * 3 + d, this.cTmp.copy(c).multiplyScalar(on ? 1.1 : .55));
      this.aros.setColorAt(f.i * 3 + d, this.cTmp.copy(c).multiplyScalar(on ? 1 : .45));
    }
    this.discos.instanceColor.needsUpdate = this.aros.instanceColor.needsUpdate = true;
  };

  /* ---------- Focos: halos movidos desde JS (fichas, nodos especiales, destellos) ---------- */
  Red.prototype.prepararFocos = function () {
    var T = this.T, g = new T.BufferGeometry();
    this.fPos = new Float32Array(NF * 3);
    this.fCol = new Float32Array(NF * 3);
    this.fTam = new Float32Array(NF);
    this.fI = new Float32Array(NF);
    g.setAttribute('position', new T.BufferAttribute(this.fPos, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('aColor', new T.BufferAttribute(this.fCol, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('aTam', new T.BufferAttribute(this.fTam, 1).setUsage(T.DynamicDrawUsage));
    g.setAttribute('aI', new T.BufferAttribute(this.fI, 1).setUsage(T.DynamicDrawUsage));
    var p = new T.Points(g, this.shader(VERT_FOCO, FRAG_BRILLO));
    p.frustumCulled = false;
    p.renderOrder = 6;
    this.escena.add(p);
    this.focosGeo = g;
    this.focos = [];
  };

  Red.prototype.foco = function (pos, hex, tam, base) {
    var T = this.T;
    var f = { pos: pos.clone(), col: new T.Color(hex), colFlash: new T.Color(hex), tam: tam, obj: base, nivel: base, flash: 0, crece: 1 };
    if (this.focos.length < NF) { f.i = this.focos.length; this.focos.push(f); }
    return f;
  };

  Red.prototype.destello = function (pos, hex, tam, fuerza) {
    var f = this.destellos[this.nDest++ % this.destellos.length];
    f.pos.copy(pos);
    f.col.set(hex);
    f.colFlash.set(hex);
    f.tam = tam || 5;
    f.flash = fuerza || 1;
    f.crece = 1.4;
  };

  Red.prototype.moverFocos = function (dt) {
    var k = QUIETO ? 1 : 1 - Math.exp(-dt * 6), caida = Math.exp(-dt * 2.6);
    for (var i = 0; i < this.focos.length; i++) {
      var f = this.focos[i], o = i * 3;
      f.nivel += (f.obj - f.nivel) * k;
      f.flash *= caida;
      if (f.flash < .004) f.flash = 0;
      var m = f.flash / (f.nivel + f.flash + 1e-4);
      this.fPos[o] = f.pos.x; this.fPos[o + 1] = f.pos.y; this.fPos[o + 2] = f.pos.z;
      this.fCol[o] = f.col.r + (f.colFlash.r - f.col.r) * m;
      this.fCol[o + 1] = f.col.g + (f.colFlash.g - f.col.g) * m;
      this.fCol[o + 2] = f.col.b + (f.colFlash.b - f.col.b) * m;
      this.fTam[i] = f.tam * (1 + f.flash * .5 * f.crece);
      this.fI[i] = f.nivel + f.flash * 1.15;
    }
    var at = this.focosGeo.attributes;
    at.position.needsUpdate = at.aColor.needsUpdate = at.aTam.needsUpdate = at.aI.needsUpdate = true;
  };

  /* ---------- Pulsos (en la GPU): viajes con estela y flujos continuos ---------- */
  Red.prototype.crearPulsos = function () {
    var T = this.T, n = MAXP * NP, g = new T.BufferGeometry();
    var at = function (k) { return new T.BufferAttribute(new Float32Array(n * k), k).setUsage(T.DynamicDrawUsage); };
    g.setAttribute('position', at(3));
    g.setAttribute('aP1', at(3));
    g.setAttribute('aP2', at(3));
    g.setAttribute('aT', at(4));
    g.setAttribute('aK', at(1));
    g.setAttribute('aColor', at(3));
    g.setAttribute('aTam', at(1));
    for (var i = 0; i < n; i++) g.attributes.aT.setXYZW(i, -1e6, 1, -1, 0);
    var p = new T.Points(g, this.shader(VERT_PULSO, FRAG_PULSO));
    p.frustumCulled = false;
    p.renderOrder = 7;
    this.escena.add(p);
    this.pul = { g: g, libres: [], vivos: [], sucio: false };
    for (var s = MAXP - 1; s >= 0; s--) this.pul.libres.push(s);
    this.cables = [];
  };

  Red.prototype.lanzar = function (p0, p1, p2, hex, dur, modo, tam) {
    var P = this.pul;
    if (!P.libres.length) return null;
    var s = P.libres.pop(), a = P.g.attributes, t0 = this.tRel(), c = this.cTmp.set(hex);
    // Estela de unas 9 unidades sea cual sea el largo de la curva (en las largas no queda punteada)
    var estela = Math.max(.06, Math.min(.3, 9 / (p0.distanceTo(p1) + p1.distanceTo(p2) + .01)));
    for (var k = 0; k < NP; k++) {
      var i = s * NP + k;
      a.position.setXYZ(i, p0.x, p0.y, p0.z);
      a.aP1.setXYZ(i, p1.x, p1.y, p1.z);
      a.aP2.setXYZ(i, p2.x, p2.y, p2.z);
      a.aT.setXYZW(i, t0, dur, modo ? -1 : estela, modo);
      a.aK.setX(i, modo ? k / NP : k / (NP - 1));
      a.aColor.setXYZ(i, c.r, c.g, c.b);
      a.aTam.setX(i, tam * (modo ? .75 : 1 - k / NP * .45));
    }
    P.sucio = true;
    var h = { s: s, t0: t0, dur: dur, modo: modo, fin: -1 };
    P.vivos.push(h);
    return h;
  };

  /** Pulso que viaja de p0 a p2 (p1, punto de control); la promesa se cumple al llegar. */
  Red.prototype.pulso = function (p0, p1, p2, hex, dur, tam) {
    if (!this.r) return Promise.resolve();
    if (!QUIETO && dur > .02) this.lanzar(p0, p1, p2, hex, dur, 0, tam || 1);
    return this.esperar(QUIETO ? 0 : dur);
  };

  /** Conexión abierta mientras se espera un dato: cable de trazos que fluyen + partículas que van hacia la fuente. */
  Red.prototype.flujo = function (p0, p1, p2, hex) {
    if (!this.r) return null;
    return { p: this.lanzar(p0, p1, p2, hex, 1, 1, 1.05), c: this.cable(p0, p1, p2, hex) };
  };

  Red.prototype.cerrarFlujo = function (h) {
    if (!h || h.cerrado || !this.r) return;
    h.cerrado = true;
    if (h.c) h.c.cierra = true;
    var p = h.p;
    if (!p || p.fin >= 0) return;
    p.fin = this.tRel();
    var a = this.pul.g.attributes;
    for (var k = 0; k < NP; k++) a.aT.setZ(p.s * NP + k, p.fin);
    this.pul.sucio = true;
  };

  /** Cables reutilizables (como mucho 12 a la vez; si no hay, la espera se ve solo con partículas). */
  Red.prototype.cable = function (p0, p1, p2, hex) {
    var T = this.T, libres = this.cables.filter(function (x) { return !x.uso; }), c = libres[0];
    if (!c) {
      if (this.cables.length >= 12) return null;
      var n = 56, g = new T.BufferGeometry(), s = new Float32Array(n);
      for (var i = 0; i < n; i++) s[i] = i / (n - 1);
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('aS', new T.BufferAttribute(s, 1));
      var mat = new T.ShaderMaterial({ uniforms: { uLatido: this.U.uLatido, uColor: { value: new T.Color() }, uAlfa: { value: 0 } },
        vertexShader: VERT_CABLE, fragmentShader: FRAG_CABLE, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
      c = { linea: new T.Line(g, mat), n: n };
      c.linea.frustumCulled = false;
      c.linea.renderOrder = 6;
      this.escena.add(c.linea);
      this.cables.push(c);
    }
    var pos = c.linea.geometry.attributes.position, q = this.v;
    for (var k = 0; k < c.n; k++) { bez(p0, p1, p2, k / (c.n - 1), q); pos.setXYZ(k, q.x, q.y, q.z); }
    pos.needsUpdate = true;
    c.linea.material.uniforms.uColor.value.set(hex);
    c.uso = true;
    c.cierra = false;
    c.alfa = QUIETO ? 1 : 0;
    c.linea.visible = true;
    return c;
  };

  Red.prototype.moverCables = function (dt) {
    for (var i = 0; i < this.cables.length; i++) {
      var c = this.cables[i];
      if (!c.uso) continue;
      c.alfa = c.cierra ? c.alfa - dt * 1.8 : Math.min(1, c.alfa + dt * 2.2);
      if (c.alfa <= 0) { c.uso = false; c.linea.visible = false; c.alfa = 0; }
      c.linea.material.uniforms.uAlfa.value = c.alfa;
    }
  };

  Red.prototype.moverPulsos = function (t) {
    var P = this.pul, a = P.g.attributes;
    for (var i = P.vivos.length - 1; i >= 0; i--) {
      var h = P.vivos[i];
      if (h.modo ? (h.fin >= 0 && t > h.fin + .9) : (t > h.t0 + h.dur * 1.4 + .15)) {
        for (var k = 0; k < NP; k++) a.aT.setX(h.s * NP + k, -1e6);
        P.libres.push(h.s);
        P.vivos.splice(i, 1);
        P.sucio = true;
      }
    }
    if (P.sucio) {
      P.sucio = false;
      ['position', 'aP1', 'aP2', 'aT', 'aK', 'aColor', 'aTam'].forEach(function (n) { a[n].needsUpdate = true; });
    }
  };

  /* ---------- Ondas de activación (una «pasada» por la red) ---------- */
  Red.prototype.onda = function (info, x0, x1, dur, op) {
    op = op || {};
    var o = null;
    for (var i = 0; i < NO; i++) if (!this.ondas[i].viva) { o = this.ondas[i]; break; }
    if (!o) return null;   // demasiadas a la vez: esta se salta
    if (QUIETO) { o.x0 = o.x1 = (x0 + x1) / 2; o.ancho = Math.abs(x1 - x0) / 2 + 3; o.dur = 1.4; }
    else { o.x0 = x0; o.x1 = x1; o.ancho = op.ancho || 4.2; o.dur = Math.max(.05, dur); }
    o.viva = true;
    o.fija = false;
    o.t0 = this.tRel();
    o.fuerza = op.fuerza || 1;
    o.semilla = Math.random() * 100;
    o.col.set(op.hex || (info && info.hex) || C.ibia);
    o.alFin = op.alFin || null;
    return o;
  };

  Red.prototype.moverOndas = function (t) {
    for (var i = 0; i < NO; i++) {
      var o = this.ondas[i], u = this.U.uOnda.value[i];
      if (!o.viva) { u.y = 0; continue; }
      if (o.fija) { u.set(o.x0, o.fuerza * .55, o.ancho, o.semilla); this.U.uOndaCol.value[i].copy(o.col); continue; }
      var k = (t - o.t0) / o.dur;
      if (k >= 1 && o.alFin) { var f = o.alFin; o.alFin = null; f(); }
      if (k > 1.15) { o.viva = false; u.y = 0; continue; }
      var env = QUIETO ? Math.sin(Math.min(1, k) * Math.PI) : Math.min(1, k / .1) * (k > 1 ? Math.max(0, 1 - (k - 1) / .15) : 1);
      u.set(o.x0 + (o.x1 - o.x0) * k, o.fuerza * env, o.ancho, o.semilla);
      this.U.uOndaCol.value[i].copy(o.col);
    }
  };

  /** Mientras una traza «piensa», cada poco sale una pasada nueva: la vista nunca se queda quieta con trabajo pendiente. */
  Red.prototype.motor = function (t) {
    var piensa = 0;
    for (var id in this.trazas) {
      var tr = this.trazas[id];
      // Sin noticias en 10 minutos se da por perdida (como en el SMA), para no quedarse pensando para siempre
      if (!esGuia(id) && this.reloj - tr.ultimoT > 600) { this.cerrarTraza(tr, true); continue; }
      if (!tr.piensa || tr.cerrada) { this.soltarFija(tr); continue; }
      piensa = 1;
      if (QUIETO) {
        // Movimiento reducido: mientras piensa, la red se queda iluminada de forma fija (sin ondas que se desplacen)
        if (!tr.fija) { tr.fija = this.onda(tr, L.emb0 - 1, L.prob + 1.5, 1, {}); if (tr.fija) tr.fija.fija = true; }
        continue;
      }
      if (t >= tr.proxOnda) {
        // En el paso de los expertos del recorrido, pasadas más lentas para que se vea qué grupos se encienden
        var lenta = this.U.uRealce.value > 0 || this.U.uAtencion.value > 0;
        tr.proxOnda = t + (QUIETO ? 1.6 : (lenta ? 2.4 : 1.45) + Math.random() * .4);
        this.onda(tr, L.emb0 - 1, L.prob + 1.5, lenta ? 2.6 : 1.3, { ancho: lenta ? 6 : 4.2, alFin: this.finPasada(tr) });
      }
    }
    this.U.uPiensa.value += (piensa - this.U.uPiensa.value) * .05;
  };

  Red.prototype.soltarFija = function (tr) {
    if (!tr.fija) return;
    tr.fija.viva = false;
    tr.fija.fija = false;
    tr.fija = null;
  };

  Red.prototype.finPasada = function (tr) {
    var self = this;
    return function () {
      if (tr.cerrada || !tr.piensa) return;
      self.destelloProb(tr.hex, .6);
      var q = tr.quien;
      if (!q) return;
      if (q === self.router && !QUIETO) {
        // IBIA decidiendo: lo que sale de la red sube al enrutador
        var A = new self.T.Vector3(L.capas[L.capas.length - 1] + L.exp, L.rEx[0] + 1, 0);
        self.lanzar(A, new self.T.Vector3((A.x + q.pos.x) / 2, q.pos.y + 1, 1), q.pos, tr.hex, .55, 0, .7);
      }
      q.foco.flash = Math.max(q.foco.flash, .5);
      q.foco.colFlash.set(tr.hex);
    };
  };

  Red.prototype.destelloProb = function (hex, fuerza) {
    var u = Math.random(), s = Math.floor(L.nProb * (.5 + (u - .5) * Math.abs(u - .5) * 2));
    var p = this.prob[Math.max(0, Math.min(L.nProb - 1, s))].p;
    this.probFoco.pos.copy(p);
    this.probFoco.col.set(hex);
    this.probFoco.colFlash.set(hex);
    this.probFoco.flash = fuerza || 1;
  };

  /* ---------- Agenda (esperas ligadas al reloj de la vista) ---------- */
  Red.prototype.tRel = function () { return this.reloj - this.base; };

  Red.prototype.esperar = function (s) {
    var self = this;
    if (!this.r || !(s > 0)) return Promise.resolve();
    return new Promise(function (ok) { self.agenda.push({ t: self.tRel() + s, ok: ok }); });
  };

  Red.prototype.revisarAgenda = function (t) {
    if (!this.agenda.length) return;
    var vencidas = [];
    this.agenda = this.agenda.filter(function (x) { if (x.t <= t) { vencidas.push(x); return false; } return true; });
    vencidas.forEach(function (x) { x.ok(); });
  };

  /** El reloj de los shaders es float: si lleva mucho tiempo abierta y no hay nada en marcha, se vuelve a poner a cero. */
  Red.prototype.reajustarReloj = function () {
    var t = this.tRel();
    if (t < 3000 || this.agenda.length || this.pul.vivos.length) return;
    for (var i = 0; i < NO; i++) if (this.ondas[i].viva) return;
    this.base += t;
    for (var id in this.trazas) {
      var tr = this.trazas[id];
      tr.proxOnda -= t;
      tr.esperas.forEach(function (w) { w.t0 -= t; });
    }
  };

  /* ---------- Fotograma ---------- */
  Red.prototype.reposando = function () {
    if (this.tour || this.quieto < 8 || this.agenda.length || this.pul.vivos.length) return false;
    for (var id in this.trazas) return false;
    for (var i = 0; i < NO; i++) if (this.ondas[i].viva) return false;
    return true;
  };

  Red.prototype.cuadro = function (dt) {
    this.reloj += dt;
    var w = this.raiz.clientWidth, h = this.raiz.clientHeight;
    if (!w || !h) return;
    if (w !== this.w || h !== this.h) this.redimensionar(w, h);
    this.reajustarReloj();
    var t = this.tRel();
    this.U.uTiempo.value = t;
    if (!QUIETO) this.U.uLatido.value = t;
    this.revisarAgenda(t);
    this.motor(t);
    this.moverOndas(t);
    this.moverPulsos(t);
    this.moverCables(dt);
    this.animarNodos(dt, t);
    this.moverChips(dt);
    this.moverRespuesta(dt);
    this.moverFocos(dt);
    this.moverCamara(dt);
    this.moverRotulos(w, h);
    this.moverGuia(dt);
    this.r.render(this.escena, this.camara);
  };

  Red.prototype.redimensionar = function (w, h) {
    this.w = w;
    this.h = h;
    this.r.setSize(w, h, false);
    this.camara.aspect = w / h;
    this.camara.updateProjectionMatrix();
    this.r.getDrawingBufferSize(this.v2);
    this.U.uEscala.value = this.v2.y / (2 * Math.tan(this.camara.fov * Math.PI / 360));
    this.U.uPixel.value = this.r.getPixelRatio();
    this.raiz.classList.toggle('ibia-n-estrecho', w < 820);
    this.medio = w < 1150;   // sin leyenda y con los rótulos de área alternos, para que no se pisen
    this.raiz.classList.toggle('ibia-n-medio', this.medio);
    if (this.enGeneral) this.vistaGeneral(!this.medido);   // la primera vez, sin animar el encuadre
    this.medido = true;
  };

  Red.prototype.animarNodos = function (dt, t) {
    var anim = !QUIETO, i;
    var osc = anim ? Math.sin : function () { return 0; };   // con movimiento reducido, sin parpadeos
    var R = this.router, on = R.ocupado > 0;
    if (anim) { R.jaula.rotation.y += dt * (on ? .9 : .18); R.jaula.rotation.x += dt * (on ? .35 : .06); R.nucleo.rotation.y -= dt * .3; }
    R.foco.obj = on ? .85 + .2 * osc(t * 4.5) : .45;
    R.nucleo.material.uniforms.uBrillo.value = on ? 1.25 : .9;
    var M = this.memoria;
    M.giro = Math.max(0, M.giro - dt * 1.1);
    if (anim) M.obj.rotation.y += dt * (.15 + M.giro);
    M.mat.opacity = .55 + Math.min(.45, M.giro * .3);
    M.foco.obj = .3 + Math.min(.7, M.giro * .4);
    var D = this.disparo, od = D.ocupado > 0;
    if (anim) { D.aguja.rotation.z -= dt * (od ? 3 : .45); D.aguja2.rotation.z -= dt * (od ? .25 : .04); }
    D.foco.obj = od ? .9 + .2 * osc(t * 5) : .3;
    this.entrada.foco.obj = this.router.ocupado > 0 ? .55 : .3;
    for (i = 0; i < this.agLista.length; i++) {
      var a = this.agLista[i], oa = a.ocupado > 0;
      a.foco.obj = oa ? .95 + .25 * osc(t * 5 + i) : (a.activo ? .3 : .05) + (a.selec ? .35 : 0);
      var va = (oa ? 1 : 0) + (a.selec ? 2 : 0) + (a === this.encimaRef ? 4 : 0) + (a.viaRouter > 0 ? 8 : 0);
      if (va !== a.visto) {
        a.visto = va;
        this.agMalla.setColorAt(a.i, this.cTmp.set(a.hex).multiplyScalar(oa ? 1.35 : (a.activo ? .9 : .8)));
        this.agMalla.instanceColor.needsUpdate = true;
        this.pintarLineaAgente(a);
        if (a.etq) this.ver(a.etq, (va & 7) > 0);
      }
    }
    for (var k in this.fuentes) {
      var f = this.fuentes[k], of = f.ocupado > 0, ko = f.error > t;
      f.foco.obj = of ? .9 + .3 * osc(t * 6) : (ko ? .7 + .2 * osc(t * 8) : .22 + (f.selec ? .3 : 0));
      f.foco.col.set(ko && !of ? C.rojo : f.hex);
      var vf = (of ? 1 : 0) + (ko ? 2 : 0);
      if (vf !== f.visto) {
        f.visto = vf;
        this.pintarFuente(f, of);
        if (f.etq) { f.etq.el.style.color = ko && !of ? C.rojo : (of ? '#fff' : f.hex); f.etq.el.textContent = f.nombre + (ko && !of ? ' ✕' : ''); }
      }
    }
    this.marcoRealce = Math.max(0, this.marcoRealce - dt * .15);
    this.marco.material.opacity = .7 + .3 * this.marcoRealce * (.6 + .4 * osc(t * 3));
    this.marcoBorde.material.opacity = .22 + .5 * this.marcoRealce;
    this.marcoRelleno.visible = this.marcoRealce > .01;
    this.marcoRelleno.material.opacity = .08 * Math.min(1, this.marcoRealce);
    // Ficha abierta: se repinta cada segundo (estado del agente o de la fuente)
    if (this.sel && (this.sel.tipo === 'agente' || this.sel.tipo === 'fuente' || this.sel.tipo === 'router')) {
      this.tFicha = (this.tFicha || 0) + dt;
      if (this.tFicha > 1) { this.tFicha = 0; this.pintarFicha(true); }
    }
    // Crono de la espera de una herramienta en la frase de abajo
    if (this.cronoW && this.cronoEl) {
      var s = Math.floor(t - this.cronoW.t0);
      if (s !== this.cronoS) { this.cronoS = s; this.cronoEl.textContent = this.cronoW.viva && s >= 1 ? '· waiting ' + s + ' s' : ''; }
    }
  };

  Red.prototype.moverChips = function (dt) {
    var k = QUIETO ? 1 : 1 - Math.exp(-dt * 5), cambio = false, c0 = this.cBase || (this.cBase = new this.T.Color(C.chip)), tmp = this.cTmp;
    var ctx = this.ctx && !this.ctx.info.cerrada ? this.ctx : null;
    for (var i = 0; i < this.chips.length; i++) {
      var c = this.chips[i];
      c.base = !c.sal && ctx && c.fila < ctx.n ? .55 : 0;
      if (!c.sal && ctx) c.col.copy(ctx.info.col);
      c.nivel += (c.base - c.nivel) * k;
      c.flash = Math.max(0, c.flash - dt * c.caida);
      var v = Math.round(c.nivel * 200) + Math.round(c.flash * 200) * 1000 + (c.col.r + c.col.g * 3 + c.col.b * 7) * 1e6;
      if (v !== c.visto) {
        c.visto = v;
        tmp.copy(c0).lerp(c.col, Math.min(1, c.nivel * .85)).lerp(c.colFlash, Math.min(1, c.flash));
        this.chipsMalla.setColorAt(i, tmp);
        cambio = true;
      }
      c.foco.obj = c.nivel * .35;
      c.foco.col.copy(c.col);
    }
    if (cambio) this.chipsMalla.instanceColor.needsUpdate = true;
  };

  Red.prototype.moverRespuesta = function (dt) {
    var R = this.resp;
    if (R.vida > 0) { R.vida -= dt; if (R.vida <= 0) R.apaga = true; }
    if (R.apaga) { R.nivel = Math.max(0, R.nivel - dt * .7); if (!R.nivel) { R.apaga = false; R.prog = 0; } }
    R.foco.obj = .12 + R.nivel * .1;
    var v = Math.round(R.prog * 100) + Math.round(R.nivel * 100) * 1000;
    if (v === R.visto) return;
    R.visto = v;
    var m = new this.T.Matrix4(), c = this.cTmp;
    for (var i = 0; i < 6; i++) {
      var lleno = Math.max(0, Math.min(1, R.prog - i)), ancho = 4.4 * lleno * (i === 5 ? .55 : 1);
      if (ancho < .01) m.makeScale(0, 0, 0);
      else m.makeScale(ancho, 1, 1).setPosition(-2.2 + ancho / 2, 2.65 - i * 1.06, .03);
      R.lineas.setMatrixAt(i, m);
      R.lineas.setColorAt(i, c.copy(R.col).multiplyScalar(.85 * R.nivel));
    }
    R.lineas.instanceMatrix.needsUpdate = true;
    R.lineas.instanceColor.needsUpdate = true;
  };

  /* ---------- Etiquetas HTML sobre la proyección de cada nodo ---------- */
  Red.prototype.rotulo = function (texto, pos, clase, ancla, tipo, ref, html) {
    var el = document.createElement('div');
    el.className = 'ibia-n-etq ' + clase + (tipo ? ' ibia-n-clic' : '');
    if (html) el.innerHTML = texto; else el.textContent = texto;
    var e = { el: el, pos: pos, ancla: ANCLAS[ancla] || ANCLAS.centro, dx: 0, dy: 0, x: -1e4, y: -1e4, ver: true, tipo: tipo, ref: ref || null };
    if (tipo) { el.setAttribute('data-n', 'etq'); el.setAttribute('data-i', String(this.etiquetas.length)); el.title = 'Click to learn what this is'; }
    this.etqs.appendChild(el);
    this.etiquetas.push(e);
    return e;
  };

  Red.prototype.ver = function (e, si) {
    if (e.ver === si) return;
    e.ver = si;
    e.el.classList.toggle('ibia-n-oculta', !si);
  };

  Red.prototype.rotuloAgente = function (a) {
    var e = this.rotulo(corto(a.nombre, 34), new this.T.Vector3(a.pos.x, a.pos.y - 1.25, a.pos.z), 'ibia-n-ag', 'abajo', 'agente', a);
    e.el.style.borderLeftColor = a.hex;
    if (!a.activo) e.el.style.color = '#9aa6c2';
    a.etq = e;
    this.ver(e, false);
    this.pulsables.push({ tipo: 'agente', ref: a, pos: a.pos, radio: 1.3, prio: 0 });
  };

  Red.prototype.rotuloFuente = function (f) {
    var e = this.rotulo(f.nombre, new this.T.Vector3(f.pos.x, f.pos.y - 1.35, f.pos.z), 'ibia-n-fu', 'abajo', 'fuente', f);
    e.el.style.color = f.hex;
    e.dy = f.i % 2 ? 13 : 0;   // alternas, para que no se pisen en pantallas estrechas
    f.etq = e;
    this.pulsables.push({ tipo: 'fuente', ref: f, pos: f.pos, radio: 1.8, prio: 0 });
  };

  Red.prototype.rotulos = function () {
    var T = this.T, self = this, V = function (x, y, z) { return new T.Vector3(x, y, z || 0); };
    var xb = (L.capas[0] + L.capas[L.capas.length - 1] + L.exp) / 2;
    this.rotulo('Question', V(L.entrada, -2.3), 'ibia-n-nodo', 'abajo', 'entrada');
    this.rotulo('Tokens', V(L.tok, yFila(0) + 1.1), 'ibia-n-grupo', 'arriba', 'tokens');
    this.rotulo('Embeddings', V(L.emb0 + (L.nEmb - 1) / 2, yFila(0) + 1.1), 'ibia-n-grupo', 'arriba', 'embeddings').dyMedio = -12;
    this.rotulo('Transformer layers · attention + experts', V(xb, L.rEx[0] + 2.1), 'ibia-n-grupo', 'arriba', 'capa');
    this.rotulo('more layers', V(L.puntos, -.9), 'ibia-n-mas', 'abajo', 'capa');
    this.rotulo('Output', V((L.prob + L.sal) / 2, (L.nProb - 1) / 2 * .82 + 1.1), 'ibia-n-grupo', 'arriba', 'salida');
    this.rotulo('Answer', V(L.resp, 4.2), 'ibia-n-nodo', 'arriba', 'respuesta');
    this.rotulo('Memory', V(L.memoria[0], L.memoria[1] - 2.2, L.memoria[2]), 'ibia-n-nodo', 'abajo', 'memoria');
    this.rotulo('IBIA · router', V(L.router[0] + 2.9, L.router[1], L.router[2]), 'ibia-n-nodo', 'der', 'router');
    this.rotulo('Scheduled tasks', V(L.disparo[0], L.disparo[1] - 2.2), 'ibia-n-nodo', 'abajo', 'disparo');
    var p0 = posArco(L.agCx);
    this.rotulo('Agents', V(L.agCx, p0[1] + 4.2, p0[2]), 'ibia-n-grupo', 'arriba', 'agentes');
    this.areasEtq.forEach(function (ar, i) {
      var p = posArco(ar.x), e = self.rotulo(ar.area, V(p[0], p[1] + 1.5, p[2]), 'ibia-n-area', 'arriba', 'agentes');
      e.el.style.color = self.colArea[ar.area];
      e.dyMedio = i % 2 ? -11 : 0;
    });
    this.agLista.forEach(function (a) { self.rotuloAgente(a); });
    this.rotulo('Data sources · external memory banks', V((L.fuX0 + L.fuX1) / 2, L.fuY + 2.4), 'ibia-n-grupo', 'arriba', 'fuentes');
    for (var k in this.fuentes) this.rotuloFuente(this.fuentes[k]);
    this.rotulo('<b>gpt-oss-120b</b> · on-premises NVIDIA DGX Spark', V(L.marco[0] + .5, L.marco[2] + .45, L.marco[4]), 'ibia-n-marco', 'derArriba', 'modelo', null, true);
    // Textos de los tokens del recorrido guiado (ocultos hasta entonces)
    this.etqTok = this.chips.map(function (c) {
      var e = self.rotulo('', V(c.pos.x, c.pos.y, .4), 'ibia-n-tok', 'centro');
      self.ver(e, false);
      return e;
    });
    // Zonas que se pueden pulsar en el 3D (además de las etiquetas)
    var P = this.pulsables;
    P.push({ tipo: 'entrada', pos: this.entrada.pos, radio: 2.2, prio: 0 });
    this.chips.forEach(function (c) { P.push({ tipo: c.sal ? 'salida' : 'tokens', pos: c.pos, radio: 1.1, prio: .2 }); });
    this.emb.forEach(function (fila) { P.push({ tipo: 'embeddings', pos: fila[3].p, radio: 2.6, prio: .3 }); });
    this.capas.forEach(function (c, i) { P.push({ tipo: 'capa', ref: i, pos: V(c.x + L.exp / 2, 0), radio: 6.2, prio: .6 }); });
    P.push({ tipo: 'capa', pos: V(L.puntos, 0), radio: 1.6, prio: .2 });
    P.push({ tipo: 'salida', pos: V(L.prob, 0), radio: 2, prio: .4 });
    P.push({ tipo: 'respuesta', pos: this.resp.pos, radio: 3.6, prio: .3 });
    P.push({ tipo: 'memoria', pos: this.memoria.pos, radio: 2.6, prio: 0 });
    P.push({ tipo: 'router', pos: this.router.pos, radio: 2.6, prio: 0 });
    P.push({ tipo: 'disparo', pos: this.disparo.pos, radio: 2.2, prio: 0 });
  };

  Red.prototype.moverRotulos = function (w, h) {
    var v = this.v, cam = this.camara;
    for (var i = 0; i < this.etiquetas.length; i++) {
      var e = this.etiquetas[i];
      v.copy(e.pos).project(cam);
      var fuera = v.z > 1 || v.x < -1.3 || v.x > 1.3 || v.y < -1.3 || v.y > 1.3;
      if (fuera !== e.fuera) { e.fuera = fuera; e.el.style.display = fuera ? 'none' : ''; }
      if (fuera) continue;
      var x = (v.x * .5 + .5) * w + e.dx, y = (-v.y * .5 + .5) * h + e.dy + (this.medio && e.dyMedio || 0);
      if (Math.abs(x - e.x) < .25 && Math.abs(y - e.y) < .25) continue;
      e.x = x;
      e.y = y;
      e.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)' + e.ancla;
    }
  };

  /* ---------- Cámara e interacción ---------- */
  /** Distancia a la que cabe todo (con sitio para los botones de arriba y la barra de pasos de abajo):
     se proyectan los puntos extremos de la composición y se busca la distancia por bisección. */
  Red.prototype.distGeneral = function () {
    var T = this.T, cam = this.camara, v = this.v, w = this.w || 1600, h = this.h || 1000;
    if (!this.extremos) {
      var M = L.marco, pa = posArco(L.agX0), pb = posArco(L.agX1), p0 = posArco(L.agCx);
      this.extremos = [[L.entrada - 2, -3.6, 0], [L.entrada - 2, 2, 0], [L.disparo[0] - 2.5, L.disparo[1] + 1.8, 0], [L.disparo[0] - 3, L.disparo[1] - 3.3, 0],
        [L.resp + 3, 4.8, 0], [L.resp + 3, -3.9, 0], [M[0], M[2], M[4]], [M[1], M[3], M[4]], [pa[0], pa[1] + 2.4, pa[2]], [pb[0] + 1, pb[1] + 2.4, pb[2]],
        [p0[0], p0[1] + 5.2, p0[2]], [L.fuX0 - 2, L.fuY - 3.2, 2], [L.fuX1 + 2.5, L.fuY - 3.2, 2], [L.memoria[0] - 2.5, L.memoria[1], 0]]
        .map(function (p) { return new T.Vector3(p[0], p[1], p[2]); });
    }
    // Márgenes en coordenadas de pantalla (-1..1): laterales, arriba (botones) y abajo (frase y barra de pasos,
    // o el panel del recorrido guiado, que es más alto)
    var mx = 1 - 2 * 18 / w, arriba = 1 - 2 * 50 / h, abajo = -1 + 2 * this.pie() / h, self = this;
    var c = [L.centro[0], L.centro[1], L.centro[2]], d = 100;
    var poner = function (dist) {
      cam.position.set(c[0] + Math.sin(L.phi) * Math.sin(L.theta) * dist, c[1] + Math.cos(L.phi) * dist, c[2] + Math.sin(L.phi) * Math.cos(L.theta) * dist);
      cam.lookAt(c[0], c[1], c[2]);
      cam.updateMatrixWorld();
    };
    for (var vuelta = 0; vuelta < 3; vuelta++) {
      var lo = 20, hi = 600;
      for (var it = 0; it < 22; it++) {
        d = (lo + hi) / 2;
        poner(d);
        var cabe = true;
        for (var i = 0; i < this.extremos.length && cabe; i++) {
          v.copy(this.extremos[i]).project(cam);
          if (v.z > 1 || Math.abs(v.x) > mx || v.y > arriba || v.y < abajo) cabe = false;
        }
        if (cabe) hi = d; else lo = d;
      }
      d = hi;
      // Centrar la caja proyectada en el hueco libre y volver a ajustar
      poner(d);
      var x0 = 1, x1 = -1, y0 = 1, y1 = -1;
      this.extremos.forEach(function (p) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
      var t = Math.tan(cam.fov * Math.PI / 360) * d;
      c[0] += (x0 + x1) / 2 * t * cam.aspect * Math.cos(L.theta);
      c[2] -= (x0 + x1) / 2 * t * cam.aspect * Math.sin(L.theta);
      c[1] += ((y0 + y1) / 2 - (arriba + abajo) / 2) * t;
    }
    self.centroGeneral = c;
    return d;
  };

  Red.prototype.vistaGeneral = function (ya) {
    this.enGeneral = true;
    var d = this.distGeneral(), c = this.centroGeneral;
    this.obj = { x: c[0], y: c[1], z: c[2], dist: d, theta: L.theta, phi: L.phi };
    if (ya || !this.cam) { var o = this.obj; this.cam = { x: o.x, y: o.y, z: o.z, dist: o.dist, theta: o.theta, phi: o.phi }; }
    this.quieto = 0;
  };

  /** Alto ocupado abajo (px): la frase y la barra de pasos, o el panel del recorrido guiado. */
  Red.prototype.pie = function () {
    var h = this.h || 1000;
    if (!this.tour) return 96;
    return Math.min(h * .58, (this.panelGuia.offsetHeight || 190) + 66);
  };

  Red.prototype.volarA = function (x, y, z, dist, theta, phi) {
    this.enGeneral = false;
    if (this.tour && this.h) {
      // Durante el recorrido, lo que se explica se centra en el hueco que deja el panel (y se aleja si el hueco es pequeño)
      var arriba = 1 - 2 * 50 / this.h, abajo = -1 + 2 * this.pie() / this.h;
      dist *= Math.max(1, 1.3 / (arriba - abajo));
      y -= (arriba + abajo) / 2 * dist * Math.tan(this.camara.fov * Math.PI / 360);
    }
    this.obj = { x: x, y: y, z: z, dist: dist, theta: theta, phi: phi };
  };

  Red.prototype.moverCamara = function (dt) {
    var c = this.cam, o = this.obj, k = QUIETO ? 1 : 1 - Math.exp(-dt * 2.4);
    c.x += (o.x - c.x) * k; c.y += (o.y - c.y) * k; c.z += (o.z - c.z) * k;
    c.dist += (o.dist - c.dist) * k; c.theta += (o.theta - c.theta) * k; c.phi += (o.phi - c.phi) * k;
    this.quieto = (this.quieto || 0) + dt;
    // Si nadie la toca, la cámara se balancea despacio (la red «respira»)
    var obj = !QUIETO && !this.tour && this.quieto > 6 ? Math.sin(this.reloj * .09) * .14 : 0;
    this.vaiven = (this.vaiven || 0) + (obj - (this.vaiven || 0)) * Math.min(1, dt * .8);
    var th = c.theta + this.vaiven, ph = c.phi;
    this.camara.position.set(c.x + Math.sin(ph) * Math.sin(th) * c.dist, c.y + Math.cos(ph) * c.dist, c.z + Math.sin(ph) * Math.cos(th) * c.dist);
    this.camara.lookAt(c.x, c.y, c.z);
    this.camara.updateMatrixWorld();   // las etiquetas se proyectan con la cámara de este mismo fotograma
  };

  /** Nodo bajo el puntero (en pantalla: cada zona pulsable es un círculo proyectado). */
  Red.prototype.elegir = function (cx, cy) {
    if (!this.r) return null;
    var r = this.raiz.getBoundingClientRect(), x = cx - r.left, y = cy - r.top, w = r.width, h = r.height;
    var f = h / 2 / Math.tan(this.camara.fov * Math.PI / 360), v = this.v, mejor = null, md = 1e9;
    for (var i = 0; i < this.pulsables.length; i++) {
      var p = this.pulsables[i];
      v.copy(p.pos).applyMatrix4(this.camara.matrixWorldInverse);
      if (v.z > -1) continue;
      var rad = p.radio * f / -v.z + 5;
      v.copy(p.pos).project(this.camara);
      var d = Math.hypot((v.x * .5 + .5) * w - x, (-v.y * .5 + .5) * h - y);
      if (d > rad) continue;
      var nota = d / rad + p.prio;
      if (nota < md) { md = nota; mejor = p; }
    }
    return mejor;
  };

  Red.prototype.controles = function () {
    var self = this, el = this.raiz, arr = null, movido = 0;
    var ignorar = function (t) { return t && t.closest && t.closest('button, .ibia-n-ficha, .ibia-n-guia, .ibia-n-pasos, .ibia-n-clic'); };
    el.addEventListener('contextmenu', function (e) { if (!ignorar(e.target)) e.preventDefault(); });
    el.addEventListener('pointerdown', function (e) {
      if (ignorar(e.target)) return;
      arr = { x: e.clientX, y: e.clientY, mover: e.button === 2 || e.shiftKey };
      movido = 0;
      el.classList.add('ibia-n-arrastra');
      try { el.setPointerCapture(e.pointerId); } catch (x) { /* sin captura */ }
    });
    el.addEventListener('pointermove', function (e) {
      if (!arr) {
        var p = e.pointerType === 'mouse' && !ignorar(e.target) ? self.elegir(e.clientX, e.clientY) : null;
        self.encimaRef = p && (p.tipo === 'agente' || p.tipo === 'fuente') ? p.ref : null;
        el.classList.toggle('ibia-n-mano', !!p);
        return;
      }
      var dx = e.clientX - arr.x, dy = e.clientY - arr.y;
      movido += Math.abs(dx) + Math.abs(dy);
      arr.x = e.clientX;
      arr.y = e.clientY;
      if (movido < 4) return;
      var o = self.obj;
      self.enGeneral = false;
      self.quieto = 0;
      if (arr.mover) {
        var f = o.dist * .0016;
        o.x -= Math.cos(o.theta) * dx * f;
        o.z += Math.sin(o.theta) * dx * f;
        o.y += dy * f;
      } else {
        o.theta -= dx * .005;
        o.phi = Math.max(.35, Math.min(2.2, o.phi - dy * .004));
      }
    });
    var soltar = function (e) {
      if (!arr) return;
      var clic = movido < 6;
      arr = null;
      el.classList.remove('ibia-n-arrastra');
      if (clic && e && e.button !== 2) self.seleccionar(self.elegir(e.clientX, e.clientY));
    };
    el.addEventListener('pointerup', soltar);
    el.addEventListener('pointercancel', function () { arr = null; el.classList.remove('ibia-n-arrastra'); });
    el.addEventListener('pointerleave', function () { if (!arr) { self.encimaRef = null; el.classList.remove('ibia-n-mano'); } });
    el.addEventListener('dblclick', function (e) { if (!ignorar(e.target)) { self.seleccionar(null); self.vistaGeneral(); } });
    el.addEventListener('wheel', function (e) {
      if (ignorar(e.target)) return;
      e.preventDefault();
      self.obj.dist = Math.max(14, Math.min(320, self.obj.dist * (1 + Math.max(-.5, Math.min(.5, e.deltaY * .0011)))));
      self.enGeneral = false;
      self.quieto = 0;
    }, { passive: false });
  };

  /** Clics en botones, pasos, etiquetas y fichas (delegados en la raíz). */
  Red.prototype.pulsar = function (e) {
    var b = e.target.closest && e.target.closest('[data-n]');
    if (!b || !this.raiz.contains(b)) return;
    var n = b.getAttribute('data-n'), tr = this.tour;
    if (n === 'guia') this.alternarGuia();
    else if (n === 'general') { this.seleccionar(null); this.vistaGeneral(); }
    else if (n === 'completa') {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (this.raiz.requestFullscreen) this.raiz.requestFullscreen();
    } else if (n === 'cerrar') this.seleccionar(null);
    else if (n === 'simular') { if (this.op.simular && this.sel && this.sel.tipo === 'agente') this.op.simular(this.sel.ref.nombre); }
    else if (n === 'paso') this.seleccionar({ tipo: PILDORA[Number(b.getAttribute('data-i'))] });
    else if (n === 'etq') { var et = this.etiquetas[Number(b.getAttribute('data-i'))]; if (et) this.seleccionar({ tipo: et.tipo, ref: et.ref }); }
    else if (tr && n === 'ant') this.irGuia(tr.k - 1);
    else if (tr && n === 'sig') this.irGuia(tr.k + 1);
    else if (tr && n === 'pausa') this.pausarGuia();
    else if (tr && n === 'repetir') this.irGuia(0);
    else if (n === 'salir') this.pararGuia();
  };

  Red.prototype.tecla = function (e) {
    if (!this.raiz.isConnected) return;
    var tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.target.isContentEditable) return;
    if (e.key === 'Escape') {
      if (this.sel) this.seleccionar(null);
      else if (this.tour) this.pararGuia();
      return;
    }
    if (!this.tour) return;
    if (e.key === 'ArrowRight') { this.irGuia(this.tour.k + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { this.irGuia(this.tour.k - 1); e.preventDefault(); }
  };

  /* ---------- Fichas: qué es cada nodo ---------- */
  Red.prototype.seleccionar = function (p) {
    if (this.sel && this.sel.ref && typeof this.sel.ref === 'object') this.sel.ref.selec = false;
    this.sel = p && p.tipo ? p : null;
    if (!this.sel) { this.ficha.hidden = true; return; }
    if (p.ref && typeof p.ref === 'object') p.ref.selec = true;
    this.tFicha = 0;
    this.pintarFicha();
  };

  Red.prototype.pintarFicha = function (refresco) {
    var p = this.sel;
    if (!p) return;
    var cab = function (t, s, c) { return '<h4><i style="background:' + c + ';box-shadow:0 0 8px ' + c + '"></i>' + esc(t) + '</h4><div class="ibia-n-sub">' + esc(s) + '</div>'; };
    var h;
    if (p.tipo === 'agente') {
      var a = p.ref;
      var est = a.ocupado ? '● Working now' : (a.activo ? 'Available' : 'Not active (' + estadoTxt(a.estado) + '): receives no questions');
      h = cab(a.nombre, 'Agent · ' + a.area, a.hex)
        + '<p>An agent is a specialisation of IBIA: instructions, knowledge and tools for one area, on top of the same model. It is not one of the model’s internal “experts”, nor a separate brain.</p>'
        + '<div class="ibia-n-est">' + esc(est) + '</div>'
        + '<p>Queries since you opened this view: <b>' + a.consultas + '</b></p>'
        + (this.op.simular && a.activo ? '<div class="ibia-n-acc"><button type="button" class="ibia-n-btn" data-n="simular" title="Only on your screen: nothing runs on any server">Simulate a question</button></div>' : '');
    } else if (p.tipo === 'fuente') {
      var f = p.ref;
      h = cab(f.nombre, 'Data source · external memory bank', f.hex)
        + '<p>' + esc(DESC_FUENTE[f.clave] || DESC_FUENTE.otro) + '</p>'
        + '<p>When an agent needs data, it asks for a tool; IBIA runs the query and the result enters the model’s context (RAG). That way it answers with real, up-to-date data.</p>'
        + '<div class="ibia-n-est">' + (f.ocupado ? '● Querying now' : 'No queries in progress') + '</div>'
        + '<p>Queries since you opened this view: <b>' + f.usos + '</b></p>';
    } else {
      var x = TEXTOS[p.tipo];
      if (!x) return;
      var sub = x.s;
      if (p.tipo === 'capa' && typeof p.ref === 'number') sub = 'Layer ' + (p.ref + 1) + ' of the ' + L.capas.length + ' drawn · attention + experts';
      h = cab(x.t, sub, x.c) + x.x.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('');
      if (p.tipo === 'router') h += '<div class="ibia-n-est">' + (this.router.ocupado ? '● Handling ' + this.router.ocupado + (this.router.ocupado === 1 ? ' question' : ' questions') : 'No questions in progress') + '</div>';
    }
    if (refresco && this.fichaHtml === h) return;
    this.fichaHtml = h;
    this.ficha.innerHTML = '<button type="button" class="ibia-n-x" data-n="cerrar" aria-label="Close" title="Close (Esc)">✕</button>' + h;
    this.ficha.hidden = false;
  };

  /* ---------- Caption at the bottom and step bar ---------- */
  Red.prototype.reposo = function () {
    if (this.tour) return;
    this.hud.innerHTML = 'Waiting for questions… Click <b>Explain step by step</b> to see how IBIA answers, from the inside.';
    this.cronoW = null;
    this.pintarPasos(0);
  };

  Red.prototype.decir = function (info, html, espera) {
    if (info) { info.frase = html; info.espera = espera || null; }
    if (this.tour || (info && this.vista !== info)) return;
    this.hud.innerHTML = (info ? punto(info.hex) : '') + html + (espera ? ' <span class="ibia-n-crono"></span>' : '');
    this.cronoEl = espera ? this.hud.querySelector('.ibia-n-crono') : null;
    this.cronoW = espera || null;
    this.cronoS = -1;
  };

  Red.prototype.marcar = function (info, n) {
    if (info) info.paso = n;
    if (this.tour || (info && this.vista !== info)) return;
    this.pintarPasos(n, info ? info.hex : null, !!(info && info.tarea));
  };

  Red.prototype.pintarPasos = function (n, hex, tarea) {
    this.pills.forEach(function (b, i) {
      var k = i + 1, salta = tarea && (k === 3 || k === 4);
      b.classList.toggle('ibia-n-ahora', k === n);
      b.classList.toggle('ibia-n-hecho', n > 0 && k < n && !salta);
      b.classList.toggle('ibia-n-salta', !!salta && n > 0);
      b.style.background = k === n && hex ? rgba(hex, .3) : '';
      b.style.boxShadow = k === n && hex ? '0 0 0 1px ' + rgba(hex, .75) + ',0 0 16px ' + rgba(hex, .45) : '';
      b.querySelector('span').textContent = k === 1 && tarea ? 'Task' : PASOS[i];
    });
  };

  Red.prototype.enfocar = function (info) {
    if (this.tour && !esGuia(info.id)) return;
    this.vista = info;
  };

  Red.prototype.ultimaTraza = function () {
    var m = null;
    for (var id in this.trazas) {
      var tr = this.trazas[id];
      if (tr.cerrada || !this.tour !== !esGuia(id)) continue;
      if (!m || tr.ultimoT > m.ultimoT) m = tr;
    }
    return m;
  };

  /* ---------- Trazas ---------- */
  Red.prototype.traza = function (id) {
    if (this.trazas[id]) return this.trazas[id];
    var info = { id: id, cola: Promise.resolve(), pend: 0, agentes: [], ruteados: [], esperas: [], col: new this.T.Color(C.ibia), hex: C.ibia,
      piensa: false, proxOnda: 0, quien: null, paso: 0, nTok: 8, ultimoT: this.reloj };
    this.trazas[id] = info;
    this.tenir(info);
    return info;
  };

  Red.prototype.tenir = function (info) {
    info.hex = this.color(info.id);
    info.col.set(info.hex);
  };

  /** Cada traza (id) avanza en orden; trazas distintas, a la vez. Si se acumulan eventos, se anima más deprisa. */
  Red.prototype.evento = function (e) {
    if (!e || !e.id) return Promise.resolve();
    if (!this.r) {
      if (this.previos) { this.previos.push({ e: e }); if (this.previos.length > 200) this.previos.shift(); }
      return Promise.resolve();
    }
    var self = this, info = this.traza(e.id);
    info.pend++;
    info.ultimoT = this.reloj;
    info.cola = info.cola.then(function () {
      info.pend--;
      if (!self.r || info.cerrada) return;
      return self.paso(e, info);
    }).catch(function (err) { if (window.console) console.error(err); });
    return info.cola;
  };

  Red.prototype.ocupar = function (info, a) {
    if (info.agentes.indexOf(a) >= 0) return;
    info.agentes.push(a);
    a.ocupado++;
    a.consultas++;
  };

  /** El enrutador le ha pasado la consulta: su línea desde IBIA queda encendida mientras trabaja (en las tareas, no). */
  Red.prototype.rutear = function (info, a) {
    if (info.ruteados.indexOf(a) >= 0) return;
    info.ruteados.push(a);
    a.viaRouter = (a.viaRouter || 0) + 1;
  };

  Red.prototype.pensar = function (info, quien) {
    if (info.cerrada) return;
    info.piensa = true;
    info.quien = quien || null;
    var t = this.tRel();
    if (!(info.proxOnda > t) || info.proxOnda > t + .4) info.proxOnda = t + .05;
  };

  Red.prototype.flashChip = function (c, hex) {
    c.flash = 1;
    c.colFlash.set(hex);
    c.foco.flash = Math.max(c.foco.flash, .8);
    c.foco.colFlash.set(hex);
  };

  Red.prototype.flashChips = function (hex, d, n) {
    var self = this, m = n || (this.ctx ? this.ctx.n : 8);
    for (var k = 0; k < m; k++) (function (c, r) { self.esperar(d(.05) * r).then(function () { self.flashChip(c, hex); }); })(this.chips[k], k);
  };

  /** El agente mete sus instrucciones y su conocimiento en el contexto del modelo. */
  Red.prototype.instrucciones = function (info, a, d) {
    var T = this.T, self = this;
    var A = a.pos, B = new T.Vector3(L.tok - .4, yFila(0) + .55, 0), M = new T.Vector3((A.x + B.x) / 2, Math.max(A.y, B.y) + 3.5, 3);
    if (!this.ctx || this.ctx.info.cerrada) this.ctx = { n: info.nTok || 8, info: info };
    return this.pulso(A, M, B, a.hex, d(1.0), 1.1).then(function () {
      self.flashChips(a.hex, d, 5);
      self.pensar(info, a);
    });
  };

  /** De quien pide el dato a la fuente: pasa por detrás de la red, arqueada hacia fuera. */
  Red.prototype.curvaHerramienta = function (quien, f) {
    var T = this.T, A = quien.pos, B = new T.Vector3(f.pos.x, f.pos.y + 1, f.pos.z), lado = B.x < A.x ? -1 : 1;
    return [A.clone(), new T.Vector3((A.x + B.x) / 2 + lado * Math.min(14, 4 + Math.abs(B.x - A.x) * .35), 3, -16), B];
  };

  Red.prototype.curvaDato = function (f) {
    var T = this.T, A = new T.Vector3(f.pos.x, f.pos.y + .9, f.pos.z), B = new T.Vector3(L.tok - .4, yFila(L.filas - 1) - .55, 0);
    return [A, new T.Vector3((A.x + B.x) / 2, -15, 9), B];
  };

  Red.prototype.cerrarEsperas = function (info) {
    var self = this;
    info.esperas.forEach(function (w) {
      if (!w.viva) return;
      w.viva = false;
      self.cerrarFlujo(w.flujo);
      w.f.ocupado = Math.max(0, w.f.ocupado - 1);
    });
    info.esperas = [];
  };

  Red.prototype.cerrarEspera = function (info, f, quien) {
    var w = null;
    info.esperas.forEach(function (x) { if (x.viva && x.f === f && (!w || x.a === quien)) w = x; });
    if (!w) return null;
    w.viva = false;
    this.cerrarFlujo(w.flujo);
    f.ocupado = Math.max(0, f.ocupado - 1);
    info.esperas.splice(info.esperas.indexOf(w), 1);
    return w;
  };

  Red.prototype.cerrarTraza = function (info, silencio) {
    if (!info || info.cerrada) return;
    info.cerrada = true;
    info.piensa = false;
    this.soltarFija(info);
    this.cerrarEsperas(info);
    info.agentes.forEach(function (x) { x.ocupado = Math.max(0, x.ocupado - 1); });
    info.ruteados.forEach(function (x) { x.viaRouter = Math.max(0, (x.viaRouter || 0) - 1); });
    if (info.ibia) this.router.ocupado = Math.max(0, this.router.ocupado - 1);
    if (info.disparo) this.disparo.ocupado = Math.max(0, this.disparo.ocupado - 1);
    if (this.trazas[info.id] === info) delete this.trazas[info.id];
    if (this.vista !== info) return;
    this.vista = this.ultimaTraza();
    var self = this;
    if (this.vista) { this.marcar(this.vista, this.vista.paso); this.decir(this.vista, this.vista.frase || '', this.vista.espera); }
    else if (silencio) this.reposo();
    else this.esperar(2.5).then(function () { if (!self.vista) self.reposo(); });
  };

  Red.prototype.paso = function (e, info) {
    var self = this, T = this.T;
    var vel = 1 + Math.min(4, info.pend) * .55;
    var d = function (s) { return QUIETO ? 0 : s / vel; };
    if (e.fase === 'inicio' && e.origen === 'tarea') { info.tarea = { nombre: e.tarea || '', disparador: e.disparador }; this.tareas[info.id] = true; }
    this.tenir(info);
    var hex = info.hex;
    var a = this.agenteDe(e.agente);
    var nA = a ? '<b>' + esc(a.nombre) + '</b>' : 'IBIA';
    var nT = info.tarea && info.tarea.nombre ? ' «' + esc(info.tarea.nombre) + '»' : '';
    this.enfocar(info);
    switch (e.fase) {
      case 'inicio':
        if (info.tarea) {
          if (!info.disparo) { info.disparo = true; this.disparo.ocupado++; }
          this.marcar(info, 1);
          this.decir(info, '<b>Scheduled task' + nT + '</b> ' + esc(DISPARO[info.tarea.disparador] || '') + '. It goes straight to its agent, without going through the router.');
          this.disparo.foco.flash = 1;
          this.disparo.foco.colFlash.set(C.prog);
          return this.esperar(d(.9));
        }
        if (!info.ibia) { info.ibia = true; this.router.ocupado++; }
        this.marcar(info, 1);
        var nDep = e.dep ? ' from <b>' + esc(e.dep) + '</b>' : '';
        this.decir(info, e.pregunta
          ? 'A question arrives' + nDep + ': <b>«' + esc(corto(e.pregunta, 90)) + '»</b>. The model splits it into tokens…'
          : 'A question arrives' + nDep + ' through the intranet. The model splits it into tokens…');
        var n = info.id === 'guia' ? TOK_GUIA.length : 6 + Math.floor(Math.random() * 4);
        info.nTok = n;
        this.ctx = { n: n, info: info };
        this.entrada.foco.flash = 1;
        this.entrada.foco.colFlash.set(hex);
        var ps = [];
        for (var k = 0; k < n; k++) {
          ps.push((function (c, r) {
            var A = self.entrada.pos, B = new T.Vector3(c.pos.x - 1.2, c.pos.y, 0), M = new T.Vector3((A.x + B.x) / 2, B.y * .6, 1.5);
            return self.esperar(d(.07) * r).then(function () { return self.pulso(A, M, B, hex, d(.55), .85); }).then(function () { self.flashChip(c, hex); });
          })(this.chips[k], k));
        }
        return Promise.all(ps).then(function () {
          self.marcar(info, 2);
          self.decir(info, 'Each token becomes a vector of numbers (its “embedding”): that is what the model can work with.');
          self.onda(info, L.tok - 1.5, L.emb0 + L.nEmb, d(.8), { ancho: 2.6, fuerza: 1.3 });
          return self.esperar(d(1.0));
        });

      case 'memoria':
        this.marcar(info, 3);
        this.decir(info, 'IBIA reviews previous conversations and adds whatever is useful to the context.');
        this.memoria.giro = 2.5;
        this.memoria.foco.flash = 1;
        var pm = [];
        for (var j = 0; j < 3; j++) {
          pm.push((function (r) {
            var A = self.memoria.pos, B = new T.Vector3(L.emb0 + 1 + r, yFila(r), 0), M = new T.Vector3((A.x + B.x) / 2, Math.max(A.y, B.y) + 1.5, 2);
            return self.esperar(d(.12) * r).then(function () { return self.pulso(A, M, B, C.memoria, d(.8), .9); });
          })(j));
        }
        return Promise.all(pm).then(function () {
          self.flashChips(C.memoria, d);
          self.onda(info, L.tok - 1.5, L.emb0 + L.nEmb, d(.6), { ancho: 2.4, fuerza: 1.1, hex: C.memoria });
          return self.esperar(d(.5));
        });

      case 'piensa':
        if (a) { this.ocupar(info, a); info.agente = a; }
        if (a) { this.marcar(info, 5); this.decir(info, nA + ' reasons: the information goes through the layers and attention relates words to one another.'); }
        else if (!info.agente && !info.sola) { this.marcar(info, 4); this.decir(info, 'IBIA analyses the question with the model to decide who can help…'); }
        else { this.marcar(info, 5); this.decir(info, 'IBIA reasons: the information goes through the model’s layers.'); }
        this.pensar(info, a || info.agente || (info.tarea ? null : this.router));
        return this.esperar(d(.8));

      case 'agente':
        info.piensa = false;
        if (!a) {
          info.sola = true;
          this.marcar(info, 5);
          this.decir(info, 'IBIA handles it itself: no agent is needed.');
          this.router.foco.flash = 1;
          this.pensar(info, this.router);
          return this.esperar(d(.9));
        }
        this.ocupar(info, a);
        info.agente = a;
        var nArea = ' (' + esc(a.area) + ')';
        if (info.tarea) {
          this.marcar(info, 5);
          this.decir(info, 'The task' + nT + ' goes directly to ' + nA + nArea + ', with no router.');
          var At = this.disparo.pos;
          return this.pulso(At, new T.Vector3((At.x + a.pos.x) / 2, Math.max(At.y, a.pos.y) + 6, 0), a.pos, hex, d(1.1), 1).then(function () {
            a.foco.flash = 1;
            a.foco.colFlash.set(a.hex);
            self.decir(info, nA + ' starts on the task' + nT + ': its instructions enter the model’s context.');
            return self.instrucciones(info, a, d);
          });
        }
        this.rutear(info, a);
        this.marcar(info, 4);
        this.decir(info, 'IBIA (the router) decides that ' + nA + nArea + ' should handle it.');
        var A0 = new T.Vector3(L.capas[L.capas.length - 1] + L.exp, L.rEx[0] + 1, 0);
        return this.pulso(A0, new T.Vector3((A0.x + this.router.pos.x) / 2, this.router.pos.y + 1, 1), this.router.pos, hex, d(.55), .8).then(function () {
          self.router.foco.flash = 1;
          self.router.foco.colFlash.set(hex);
          var R = self.router.pos;
          return self.pulso(R, new T.Vector3(a.pos.x * .8 + R.x * .2, R.y + 2.2, a.pos.z * .5), a.pos, hex, d(.95), 1);
        }).then(function () {
          a.foco.flash = 1;
          a.foco.colFlash.set(a.hex);
          self.marcar(info, 5);
          self.decir(info, nA + ' gets to work: the same model, with its own instructions, knowledge and tools.');
          return self.instrucciones(info, a, d);
        });

      case 'herramienta':
        var f = this.fuente(e.fuente), quien = a || this.router;
        if (a) { this.ocupar(info, a); info.agente = a; }
        info.piensa = false;
        f.ocupado++;
        f.usos++;
        this.marcar(info, 6);
        var w = { f: f, a: quien, viva: true, t0: this.tRel(), flujo: null };
        info.esperas.push(w);
        this.decir(info, nA + ' needs data: it asks <b>' + esc(f.nombre) + '</b> ' + (e.herramienta ? 'with the tool «' + esc(e.herramienta) + '»' : 'for a query') + '. IBIA makes the call and waits for the result…', w);
        var cur = this.curvaHerramienta(quien, f);
        return this.pulso(cur[0], cur[1], cur[2], hex, d(1.15), 1.05).then(function () {
          f.foco.flash = 1;
          f.foco.colFlash.set(hex);
          if (w.viva && !info.cerrada) w.flujo = self.flujo(cur[0], cur[1], cur[2], hex);
        });

      case 'dato':
        var f2 = this.fuente(e.fuente), mal = e.ok === false;
        this.cerrarEspera(info, f2, a || this.router);
        this.marcar(info, 6);
        this.decir(info, mal ? '<b>' + esc(f2.nombre) + '</b> could not provide the data: the model carries on with what it has.'
          : '<b>' + esc(f2.nombre) + '</b> returns the result' + seg(e.ms) + ': it enters the model’s context, which reads it as part of the conversation.');
        var colD = mal ? C.rojo : f2.hex, cd = this.curvaDato(f2);
        f2.foco.flash = 1;
        f2.foco.colFlash.set(colD);
        if (mal) f2.error = this.tRel() + 4;   // la fuente se queda en rojo unos segundos
        return this.pulso(cd[0], cd[1], cd[2], colD, d(1.15), 1.1).then(function () {
          self.flashChips(colD, d);
          self.onda(info, L.tok - 1.5, L.emb0 + L.nEmb, d(.7), { ancho: 2.6, fuerza: 1.2, hex: colD });
          self.pensar(info, a || info.agente || self.router);
          return self.esperar(d(.5));
        });

      case 'fin':
        info.piensa = false;
        this.cerrarEsperas(info);
        var ok = e.ok !== false;
        if (e.bloqueado) {
          // Demo: question rejected by permissions before reaching the model (no answer is generated)
          this.marcar(info, 7);
          this.decir(info, '<b>Blocked by permissions</b> — it never reached the model.');
          this.router.foco.flash = 1;
          this.router.foco.colFlash.set(C.rojo);
          this.entrada.foco.flash = 1;
          this.entrada.foco.colFlash.set(C.rojo);
          this.destello(this.entrada.pos, C.rojo, 7, 1);
          return this.esperar(d(1.6)).then(function () { self.cerrarTraza(info); });
        }
        this.marcar(info, 7);
        this.decir(info, 'The model writes the answer token by token: on each pass it picks the most likely one…');
        var K = info.id === 'guia' ? TOK_SAL.length : 7 + Math.floor(Math.random() * 3);
        var R = this.resp;
        R.prog = 0; R.nivel = 1; R.vida = 0; R.apaga = false; R.col.set(hex); R.visto = -1;
        var pt = [];
        for (var q = 0; q < K; q++) pt.push(this.tokenSalida(info, q, hex, d(.27) * q, d));
        return Promise.all(pt).then(function () {
          R.foco.flash = .7;
          R.foco.colFlash.set(ok ? C.ok : C.rojo);
          self.destello(new T.Vector3(R.pos.x, R.pos.y - 3.4, R.pos.z + .3), ok ? C.ok : C.rojo, 6, .9);
          R.vida = 3.5;
          var txt = info.tarea ? '<b>Task' + nT + ' finished</b>' + (ok ? '' : ' unresolved') : (ok ? '✓ Answer delivered' : 'The answer goes out unresolved');
          self.decir(info, txt + seg(e.ms) + '.');
          return self.esperar(d(.7));
        }).then(function () { self.cerrarTraza(info); });
    }
    return Promise.resolve();
  };

  Red.prototype.tokenSalida = function (info, j, hex, retraso, d) {
    var self = this, T = this.T, c = this.chips[L.filas + j % L.filas];
    return this.esperar(retraso).then(function () {
      self.onda(info, L.emb0 - 1, L.prob + 1, d(.5), { ancho: 3.2, fuerza: .95 });
      return self.esperar(d(.5));
    }).then(function () {
      self.destelloProb(hex, 1);
      self.flashChip(c, hex);
      if (info.id === 'guia' && self.tour) self.textoToken(L.filas + j, TOK_SAL[j], hex);
      var A = new T.Vector3(c.pos.x + 1.2, c.pos.y, 0), B = new T.Vector3(L.resp - 1.8 + (j % 3) * 1.3, 2.65 - Math.min(5, Math.floor(j * .72)) * 1.06, .2);
      return self.pulso(A, new T.Vector3((A.x + B.x) / 2, (A.y + B.y) / 2 + .8, 1.2), B, hex, d(.42), .8);
    }).then(function () {
      self.resp.prog = Math.min(6, self.resp.prog + .72);
      self.resp.foco.flash = Math.max(self.resp.foco.flash, .35);
    });
  };

  /** Pone la vista al día sin animar lo atrasado (al abrir o al volver a una pestaña oculta).
     trazas: lista con los eventos de cada traza aún abierta (con «inicio» y sin «fin»). */
  Red.prototype.ponerAlDia = function (trazas) {
    if (!this.r) { if (this.previos) this.previos.push({ alDia: trazas || [] }); return; }
    for (var id in this.trazas) if (!esGuia(id)) this.cerrarTraza(this.trazas[id], true);
    (trazas || []).forEach(function (evs) { this.aplicarTraza(evs); }, this);
    if (!this.tour && !this.vista) this.reposo();
  };

  /** Deja una traza en el estado que marcan sus eventos, sin animación. */
  Red.prototype.aplicarTraza = function (evs) {
    if (!evs || !evs.length || !evs[0].id) return;
    var self = this, id = evs[0].id;
    if (this.trazas[id]) this.cerrarTraza(this.trazas[id], true);
    var info = this.traza(id), pend = [], ultima = null, cerrada = false;
    evs.forEach(function (e) {
      if (e.fase === 'inicio') {
        if (e.origen === 'tarea') {
          info.tarea = { nombre: e.tarea || '', disparador: e.disparador };
          self.tareas[id] = true;
          if (!info.disparo) { info.disparo = true; self.disparo.ocupado++; }
        } else if (!info.ibia) { info.ibia = true; self.router.ocupado++; }
      }
      var a = self.agenteDe(e.agente);
      if (a && (e.fase === 'agente' || e.fase === 'herramienta' || e.fase === 'piensa')) { self.ocupar(info, a); info.agente = a; }
      if (a && e.fase === 'agente' && !info.tarea) self.rutear(info, a);
      if (e.fase === 'agente' && !a) info.sola = true;
      if (e.fase === 'herramienta') pend.push(e);
      else if (e.fase === 'dato') {
        for (var j = pend.length - 1; j >= 0; j--) if ((pend[j].fuente || '') === (e.fuente || '')) { pend.splice(j, 1); break; }
      }
      if (e.fase === 'fin') cerrada = true;
      ultima = e;
    });
    this.tenir(info);
    info.ultimoT = this.reloj;
    if (cerrada) { this.cerrarTraza(info, true); return; }
    info.paso = pasoDe(ultima, info);
    if (!this.ctx || this.ctx.info.cerrada) this.ctx = { n: 8, info: info };
    pend.forEach(function (e) {
      var f = self.fuente(e.fuente), quien = self.agenteDe(e.agente) || self.router, cur = self.curvaHerramienta(quien, f);
      f.ocupado++;
      info.esperas.push({ f: f, a: quien, viva: true, t0: self.tRel(), flujo: self.flujo(cur[0], cur[1], cur[2], info.hex) });
    });
    if (!pend.length) this.pensar(info, info.agente || (info.tarea ? null : this.router));
    var nombre = info.agente ? '<b>' + esc(info.agente.nombre) + '</b>' : 'IBIA';
    var frase = pend.length ? nombre + ' is waiting for the result from <b>' + esc(info.esperas[0].f.nombre) + '</b>…'
      : (info.tarea ? '<b>Scheduled task' + (info.tarea.nombre ? ' «' + esc(info.tarea.nombre) + '»' : '') + '</b> in progress…' : nombre + ' is working on a question…');
    if (!this.tour || esGuia(id)) this.vista = info;
    this.marcar(info, info.paso);
    this.decir(info, frase, pend.length ? info.esperas[0] : null);
  };

  /* ---------- Guided tour ("Explain step by step"): simulated, only in this browser ---------- */
  Red.prototype.agenteGuia = function () {
    var act = this.agLista.filter(function (a) { return a.activo; });
    return act.filter(function (a) { return /^orders?$/i.test(a.nombre); })[0] || act.filter(function (a) { return /order/i.test(a.nombre); })[0]
      || act.filter(function (a) { return /administr|sales/i.test(a.area); })[0] || act[0] || null;
  };

  Red.prototype.agenteTarea = function () {
    var act = this.agLista.filter(function (a) { return a.activo; });
    return act.filter(function (a) { return /power bi/i.test(a.nombre); })[0] || act.filter(function (a) { return /it support/i.test(a.nombre); })[0]
      || act.filter(function (a) { return /^it$/i.test(a.area); })[0] || act[0] || null;
  };

  Red.prototype.pasosGuia = function () {
    var ag = this.agenteGuia(), nA = ag ? ag.nombre : 'IBIA';
    var quien = ag ? '«' + ag.nombre + '» (' + ag.area + ')' : 'IBIA';
    return [
      { t: 'One question, from start to finish', p: 0, cam: 'general',
        x: 'Let’s follow a synthetic example question through IBIA. Each point of light is a “neuron” of the model and each line a connection the information flows through. You can pause, go back or leave at any time.' },
      { t: 'The question arrives', p: 1, cam: 'entrada', ejemplo: true, ev: [{ fase: 'inicio', dep: 'Example', pregunta: EJEMPLO }],
        x: 'Someone writes to IBIA. The question arrives through the company’s intranet, which acts as the intermediary with the model. This is a simulated demo with synthetic questions; the real system never shows question text.' },
      { t: 'Split into tokens', p: 2, cam: 'entrada', tok: true,
        x: 'The model does not read letters or whole words: it splits the text into “tokens”, which are short words or pieces of words. Our question becomes ' + TOK_GUIA.length + ' pieces (the exact split is approximate).' },
      { t: 'From words to numbers', p: 2, cam: 'embeddings', tok: true, accion: 'emb',
        x: 'Each token becomes an “embedding”: a very long list of numbers that sums up its meaning. Similar words, such as “pallet” and “shipment”, get similar numbers. From here on, the model only handles numbers.' },
      { t: 'Memory', p: 3, cam: 'memoria', ev: [{ fase: 'memoria' }],
        x: 'IBIA reviews previous conversations and adds whatever is useful to the context, so it does not lose the thread. The model remembers nothing by itself: it reads everything again with every question.' },
      { t: 'Layers and attention', p: 4, cam: 'capas', atencion: 1, ev: [{ fase: 'piensa' }],
        x: 'The numbers go through one layer after another (six are drawn here; the real model has many more). In each layer, “attention” (the curves of the inner ring) relates every token to the others: that is how it understands that “16001” is where the “pallet” is going.' },
      { t: 'Mixture of experts', p: 4, cam: 'experto', realce: 1,
        x: 'gpt-oss-120b is a “mixture of experts” model: each layer has many specialised blocks (the outer ring), but only a few light up for each token. That is why it is fast for its size. Note: these internal experts are not IBIA’s agents.' },
      { t: 'The router chooses an agent', p: 4, cam: 'enrutador', ev: [{ fase: 'agente', agente: nA }],
        x: 'With what it has understood, IBIA acts as the router: it decides which agent is best suited to answer, or whether to handle it itself.' },
      { t: 'The agent gets to work', p: 5, cam: 'agente', ev: [{ fase: 'piensa', agente: nA }],
        x: (ag ? 'It is handled by ' + quien + '. An agent is not another brain: it is the same model with the instructions, knowledge and tools of its area. Its instructions enter the context and the model reasons with them.'
          : 'IBIA handles it itself. An agent is not another brain: it is the same model with the instructions, knowledge and tools of one area.') },
      { t: 'It asks for data with a tool', p: 6, cam: 'fuentes', ev: [{ fase: 'herramienta', agente: nA, fuente: 'conocimiento', conector: 'Knowledge', herramienta: 'lookup_tariff' }],
        x: 'If data is missing, the agent asks to use a tool; here, looking up the pallet tariff in the Knowledge base. IBIA runs the query and waits for the result: meanwhile, the connection stays open.' },
      { t: 'The data enters the context', p: 6, cam: 'entrada', ev: [{ fase: 'dato', agente: nA, fuente: 'conocimiento', herramienta: 'lookup_tariff', ok: true, ms: 900 }, { fase: 'piensa', agente: nA }],
        x: 'The result (the tariff for postcode 16001) comes back and is added to the context, as if the model were reading it right then (this is called RAG). That way it answers with real, up-to-date data, not from memory.' },
      { t: 'The answer, token by token', p: 7, cam: 'salida', tokSal: true, ev: [{ fase: 'fin', agente: nA, ok: true, ms: 7400 }],
        x: 'With the full context, the model writes the answer piece by piece: on each pass through the network it works out which token is most likely to come next, picks it and starts again with it added.' },
      { t: 'Where all this happens', p: 0, cam: 'general', accion: 'modelo',
        x: 'The model, gpt-oss-120b, runs on-premises on an NVIDIA DGX Spark owned by the company (the frame). The intranet acts as the intermediary: the browser never talks to the model directly. All agents use this same model.' },
      { t: 'Scheduled tasks', p: 1, tarea: true, cam: 'tareas', accion: 'tarea',
        x: 'Some tasks are done by an agent on its own, without anyone asking: on a schedule, when an email arrives or when something happens, such as a new ticket. They come in here and go straight to their agent, without going through the router.' },
      { t: 'End of the tour', p: 0, cam: 'general', final: true,
        x: 'From now on you will see simulated IBIA activity here (synthetic data, no real questions): each conversation in its own colour. Click any node or step to learn what it is.' }
    ];
  };

  Red.prototype.alternarGuia = function () { if (this.tour) this.pararGuia(); else this.empezarGuia(); };

  Red.prototype.empezarGuia = function () {
    if (!this.r) { if (this.previos) this.guiaPendiente = true; return; }   // empieza en cuanto se cargue el 3D
    this.seleccionar(null);
    this.tour = { k: -1, pausa: false, t: 0, dur: 1, pasos: this.pasosGuia() };
    this.btnGuia.textContent = '■ Stop the explanation';
    this.panelGuia.hidden = false;
    this.hud.hidden = true;
    this.irGuia(0);
  };

  Red.prototype.pararGuia = function () {
    if (!this.tour) return;
    this.tour = null;
    this.limpiarGuia();
    this.btnGuia.textContent = '▶ Explain step by step';
    this.panelGuia.hidden = true;
    this.panelGuia.innerHTML = '';
    this.hud.hidden = false;
    this.vista = this.ultimaTraza();
    if (this.vista) { this.marcar(this.vista, this.vista.paso); this.decir(this.vista, this.vista.frase || 'Work in progress…', this.vista.espera); }
    else this.reposo();
    this.vistaGeneral();
  };

  Red.prototype.limpiarGuia = function () {
    ['guia', 'guia2'].forEach(function (id) { if (this.trazas[id]) this.cerrarTraza(this.trazas[id], true); }, this);
    this.U.uRealce.value = 0;
    this.U.uAtencion.value = 0;
    this.marcoRealce = 0;
    (this.etqTok || []).forEach(function (e) { this.ver(e, false); }, this);
    this.tokGen = (this.tokGen || 0) + 1;
  };

  Red.prototype.irGuia = function (k) {
    var tr = this.tour, self = this;
    if (!tr || !this.r) return;
    if (k < 0) k = 0;
    if (k >= tr.pasos.length) { this.pararGuia(); return; }
    var atras = k <= tr.k || k > tr.k + 1;   // al retroceder o saltar, el estado se rehace en silencio
    tr.k = k;
    tr.t = 0;
    var p = tr.pasos[k];
    tr.dur = p.final ? 1e9 : Math.max(9, Math.min(18, 5 + p.x.length * .045));
    if (atras || k === 0) {
      // Al ir atrás se rehace en silencio lo de los pasos anteriores
      this.limpiarGuia();
      var evs = [];
      for (var j = 0; j < k; j++) (tr.pasos[j].ev || []).forEach(function (e) { evs.push(Object.assign({ id: 'guia', t: 0 }, e)); });
      if (evs.length) this.aplicarTraza(evs);
    } else {
      this.U.uRealce.value = 0;
      this.marcoRealce = 0;
      if (this.trazas.guia2) this.cerrarTraza(this.trazas.guia2, true);
      this.etqTok.forEach(function (e) { self.ver(e, false); });
      this.tokGen = (this.tokGen || 0) + 1;
    }
    this.U.uRealce.value = p.realce || 0;
    this.U.uAtencion.value = p.atencion || 0;
    if (p.tok) TOK_GUIA.forEach(function (t, i) { self.textoToken(i, t, C.guia); });
    this.pintarGuia();
    this.camGuia(p.cam);
    this.pintarPasos(p.p, p.tarea ? C.prog : C.guia, !!p.tarea);
    (p.ev || []).forEach(function (e) { self.evento(Object.assign({ id: 'guia', t: Date.now() / 1000, simulacion: true }, e)); });
    if (p.accion) this.accionGuia(p.accion, k);
  };

  Red.prototype.textoToken = function (i, texto, hex) {
    var e = this.etqTok[i];
    if (!e) return;
    e.el.textContent = texto;
    e.el.style.borderColor = hex;
    this.ver(e, true);
  };

  Red.prototype.accionGuia = function (que, k) {
    var self = this, tr = this.tour, gen = this.tokGen;
    var sigue = function () { return self.tour === tr && tr.k === k && self.tokGen === gen; };
    var info = this.trazas.guia;
    if (que === 'emb' && info) {
      var ola = function () {
        if (!sigue()) return;
        self.flashChips(C.guia, function (s) { return QUIETO ? 0 : s; }, TOK_GUIA.length);
        self.onda(info, L.tok - 1.5, L.emb0 + L.nEmb, 1.1, { ancho: 2.4, fuerza: 1.4 });
        self.esperar(3.2).then(ola);
      };
      this.esperar(.6).then(ola);
    } else if (que === 'modelo') {
      this.marcoRealce = 1.6;
    } else if (que === 'tarea') {
      var ag = this.agenteTarea(), nA = ag ? ag.nombre : 'IBIA';
      this.evento({ id: 'guia2', t: Date.now() / 1000, simulacion: true, fase: 'inicio', origen: 'tarea', tarea: 'Review incomplete items', disparador: 'reloj' });
      this.esperar(1.6).then(function () {
        if (!sigue()) return;
        self.evento({ id: 'guia2', t: Date.now() / 1000, simulacion: true, fase: 'agente', agente: nA });
        self.evento({ id: 'guia2', t: Date.now() / 1000, simulacion: true, fase: 'piensa', agente: nA });
      });
    }
  };

  Red.prototype.camGuia = function (nombre) {
    var a = this.agenteGuia();
    switch (nombre) {
      case 'entrada': return this.volarA(-38, 0, 0, 36, -.42, 1.36);
      case 'embeddings': return this.volarA(-36, .5, 0, 38, -.28, 1.32);
      case 'memoria': return this.volarA(-43, 5, 0, 40, -.25, 1.3);
      case 'capas': return this.volarA(-6, .5, 0, 62, -.5, 1.3);
      case 'experto': return this.volarA(-11, .5, 0, 30, -1.0, 1.32);
      case 'enrutador': return this.volarA(-2, 15, 0, 64, -.12, 1.42);
      case 'agente': return a ? this.volarA((a.pos.x + L.router[0]) / 2, 17, 0, 62, -.12, 1.4) : this.volarA(L.router[0], 15, 0, 54, -.12, 1.4);
      case 'fuentes': return this.volarA(-1, -6, 0, 76, -.08, 1.22);
      case 'salida': return this.volarA(29, 0, 0, 38, .35, 1.36);
      case 'tareas': return this.volarA(-24, 17.5, 0, 80, -.08, 1.42);
      default: return this.vistaGeneral();
    }
  };

  Red.prototype.pintarGuia = function () {
    var tr = this.tour, p = tr.pasos[tr.k], n = tr.pasos.length, ej = '';
    if (p.ejemplo) ej = '<div class="ibia-n-gej">Synthetic example: <em>«' + esc(EJEMPLO) + '»</em></div>';
    if (p.tok) ej = '<div class="ibia-n-gej">' + TOK_GUIA.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>';
    if (p.tokSal) ej = '<div class="ibia-n-gej">Example answer: ' + TOK_SAL.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>';
    var acc = p.final
      ? '<button type="button" class="ibia-n-btn" data-n="repetir">↺ Replay</button><button type="button" class="ibia-n-btn ibia-n-pri" data-n="salir">Close</button>'
      : '<button type="button" class="ibia-n-btn" data-n="ant"' + (tr.k ? '' : ' disabled') + '>◀ Back</button>'
        + '<button type="button" class="ibia-n-btn" data-n="pausa">' + (tr.pausa ? '▶ Resume' : '❚❚ Pause') + '</button>'
        + '<button type="button" class="ibia-n-btn ibia-n-pri" data-n="sig">Next ▶</button>';
    this.panelGuia.innerHTML = '<div class="ibia-n-gcab"><span>Step ' + (tr.k + 1) + ' of ' + n + '</span><div class="ibia-n-gbar"><i></i></div></div>'
      + '<button type="button" class="ibia-n-x" data-n="salir" aria-label="Exit the tour" title="Exit (Esc)">✕</button>'
      + '<h4>' + esc(p.t) + '</h4><p>' + esc(p.x) + '</p>' + ej + '<div class="ibia-n-gacc">' + acc + '</div>';
    this.barraGuia = this.panelGuia.querySelector('.ibia-n-gbar i');
    if (p.final) this.barraGuia.style.width = '100%';
  };

  Red.prototype.pausarGuia = function () {
    var tr = this.tour;
    if (!tr) return;
    tr.pausa = !tr.pausa;
    var b = this.panelGuia.querySelector('[data-n="pausa"]');
    if (b) b.textContent = tr.pausa ? '▶ Resume' : '❚❚ Pause';
  };

  Red.prototype.moverGuia = function (dt) {
    var tr = this.tour;
    if (!tr || tr.pausa || tr.pasos[tr.k].final) return;
    tr.t += dt;
    if (this.barraGuia) this.barraGuia.style.width = Math.min(100, tr.t / tr.dur * 100).toFixed(1) + '%';
    if (tr.t >= tr.dur) this.irGuia(tr.k + 1);
  };

  /* ---------- Limpieza ---------- */
  Red.prototype.liberar = function () {
    if (!this.r) return;
    var r = this.r;
    this.r = null;
    this.tour = null;
    document.removeEventListener('keydown', this.teclas);
    this.escena.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    });
    if (this.brillo) this.brillo.dispose();
    if (this.texFondo) this.texFondo.dispose();
    this.agenda = [];
    r.dispose();
    if (r.forceContextLoss) r.forceContextLoss();
    r.domElement.remove();
  };

  Red.prototype.quitar = function () {
    this.quitada = true;
    document.removeEventListener('keydown', this.teclas);
    this.liberar();
    this.raiz.remove();
  };

  window.IbiaEspacio = Red;
})();
