// Espacios del Inter: portada en video → maqueta 3D (sede o estadio) → cámara que vuela de lugar en
// lugar → interior generado con IA (si lo hay) y ficha del lugar o del espacio publicitario disponible. Las escenas viven en sede-3d/ y estadio/
// y comparten motor.js; aquí solo va la interfaz. Datos y textos en datos.js.
import { SECCIONES } from './datos.js';
import * as PAT from './patrocinios.js';

const $ = (s) => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tactil = !matchMedia('(hover: hover)').matches;
const esc = $('[data-escenario]'), rotulos = $('[data-rotulos]'), etiqueta = $('[data-etiqueta]'), ficha = $('[data-ficha]');
const lista = $('[data-lista]'), volver = $('[data-volver]'), tarjeta = $('[data-tarjeta]'), filtros = $('[data-filtros]'), cargando = $('[data-cargando]');
const interior = $('[data-interior]'), pasos = [...document.querySelectorAll('[data-paso]')];

const estado = { seccion: 'sede', nodo: 'general', filtro: 'todo', visible: false, vuelo: 0, cerca: false };
const apis = {}, cargas = {};
globalThis.__espacios = apis; // para depurar desde la consola
const S = () => SECCIONES[estado.seccion];
const N = (id = estado.nodo) => S().nodos[id];
const api = () => apis[estado.seccion];

// ---------- escenas (se cargan solo cuando hacen falta)
function cargarEscena(seccion) {
  if (cargas[seccion]) return cargas[seccion];
  const lienzo = $(`[data-lienzo="${seccion}"]`);
  cargas[seccion] = import(SECCIONES[seccion].escena).then(async (m) => {
    const a = await m.crear(lienzo);
    apis[seccion] = a;
    for (const [id, p] of PAT.todos(seccion)) if (a.existe(id)) a.pintar(id, p);
    a.alCuadro(() => { if (seccion === estado.seccion) pintarRotulos(); });
    return a;
  });
  return cargas[seccion];
}

// ---------- rótulos: los hijos del lugar actual, pegados a su punto en 3D
function ancla(id) {
  const a = api(); if (!a) return null;
  if (a.anclas[id]) return a.anclas[id];
  const hijos = (S().nodos[id]?.hijos || []).map((h) => a.anclas[h]).filter(Boolean);
  if (!hijos.length) return null;
  const c = hijos[0].clone(); hijos.slice(1).forEach((h) => c.add(h)); return c.multiplyScalar(1 / hijos.length);
}
let rotulosDe = [];
function armarRotulos() {
  const n = N();
  const ids = (n.hijos || []).filter((id) => !S().nodos[id]?.publicidad || S().nodos[id]?.hijos);
  rotulosDe = ids.map((id) => ({ id, p: ancla(id) })).filter((r) => r.p);
  rotulos.replaceChildren(...rotulosDe.map((r) => {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'rotulo'; el.dataset.id = r.id; el.textContent = S().nodos[r.id].nombre; r.el = el;
    el.addEventListener('click', (e) => { e.stopPropagation(); irA(r.id); });
    el.addEventListener('pointerdown', (e) => e.stopPropagation()); // que no empiece a girar la cámara
    el.addEventListener('pointerenter', () => encender(r.id)); el.addEventListener('pointerleave', () => encender(null));
    return el;
  }));
}
function pintarRotulos() {
  const a = api(); if (!a || !rotulosDe.length) return;
  const w = esc.clientWidth, h = esc.clientHeight, cam = a.camara;
  for (const r of rotulosDe) {
    const v = r.p.clone().project(cam);
    const fuera = v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05;
    r.el.style.transform = `translate3d(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px, 0) translate(-50%, -50%)`;
    r.el.classList.toggle('fuera', fuera);
  }
}

// ---------- textos, lista y controles
function textos() {
  const n = N(), g = S().nodos.general;
  const intro = $('[data-intro]');
  const poner = () => {
    $('[data-ante]').textContent = n === g ? g.ante : `${g.ante.split(' — ')[0]} — ${g.nombre}${n.padre && n.padre !== 'general' ? ' · ' + S().nodos[n.padre].nombre : ''}`;
    $('[data-titulo]').textContent = n === g ? g.titulo : n.nombre;
    $('[data-bajada]').textContent = n.texto || n.ficha?.texto || n.ante;
  };
  if (reduce) poner(); else { intro.classList.add('cambiando'); setTimeout(() => { poner(); intro.classList.remove('cambiando'); }, 200); }
  $('[data-nota]').textContent = S().nota;
  volver.hidden = !n.padre;
  $('[data-volver-texto]').textContent = n.padre ? (n.padre === 'general' ? (estado.seccion === 'sede' ? 'Toda la sede' : 'Todo el estadio') : S().nodos[n.padre].nombre) : '';
  pintarPasos(); pintarMapa();
  document.title = `${n === g ? '' : n.nombre + ' · '}${g.nombre} · Espacios Inter`;
}
// la parte de primer nivel (hija de "general") a la que pertenece un nodo, y el camino hasta él
function camino(id) { const c = []; for (let x = id; x; x = S().nodos[x]?.padre) c.unshift(x); return c; }
function pintarMapa() {
  const g = S().nodos.general, ruta = camino(estado.nodo), arriba = ruta[1] || null;
  const boton = (id, texto) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = texto;
    if (ruta.includes(id) && (id !== 'general' || ruta.length === 1)) b.setAttribute('aria-current', id === estado.nodo ? 'page' : 'true');
    b.addEventListener('click', () => irA(id));
    b.addEventListener('pointerenter', () => id !== 'general' && encender(id)); b.addEventListener('pointerleave', () => encender(null));
    return b;
  };
  // todos los sectores; debajo del sector actual, lo que hay dentro de él
  const items = [boton('general', estado.seccion === 'sede' ? 'Toda la sede' : 'Todo el estadio')];
  for (const id of g.hijos) {
    items.push(boton(id, S().nodos[id].nombre));
    if (id === arriba) for (const h of S().nodos[id].hijos || []) { const b = boton(h, S().nodos[h].nombre); b.classList.add('sub'); items.push(b); }
  }
  const caja = $('[data-mapa-1]'); caja.replaceChildren(...items);
  const actual = caja.querySelector('[aria-current="page"]') || caja.querySelector('[aria-current]');
  if (actual) caja.scrollTo({ left: actual.offsetLeft - 16, behavior: reduce ? 'auto' : 'smooth' });
}
function pintarLista() {
  const n = N();
  const padre = !n.hijos && n.padre ? S().nodos[n.padre] : n;
  const ids = padre.hijos || [];
  const muchos = ids.length > 4 && ids.every((x) => S().nodos[x].publicidad);
  lista.style.setProperty('--cols', ids.length <= 4 ? ids.length : ids.length <= 8 ? Math.ceil(ids.length / 2) : 5);
  lista.classList.toggle('compacta', muchos);
  lista.setAttribute('aria-label', `Espacios de ${padre.nombre}`);
  lista.replaceChildren(...ids.map((id, i) => {
    const h = S().nodos[id], b = document.createElement('button');
    b.dataset.id = id; b.setAttribute('aria-pressed', String(id === estado.nodo));
    if (h.publicidad) b.classList.add('es-publicidad');
    const nom = document.createElement('span'); nom.className = 'nombre';
    nom.append(muchos ? h.nombre.replace(/^Valla /, '') : h.nombre, Object.assign(document.createElement('span'), { className: 'flecha', textContent: '→' }));
    const dato = Object.assign(document.createElement('span'), { className: 'dato' });
    b.append(nom, dato); pintarDato(b, id, muchos);
    b.addEventListener('click', () => irA(id));
    b.addEventListener('pointerenter', () => encender(id));
    b.addEventListener('pointerleave', () => encender(null));
    if (!reduce) { b.classList.add('entra'); b.style.setProperty('--d', Math.min(i, 8) * 40 + 'ms'); requestAnimationFrame(() => requestAnimationFrame(() => b.classList.add('dentro'))); }
    return b;
  }));
  pintarResumen();
}
// el dato de cada botón: para un espacio publicitario, la marca que lo tiene o "Disponible"
function pintarDato(b, id, muchos = lista.classList.contains('compacta')) {
  const h = S().nodos[id], d = b.querySelector('.dato');
  const p = h.publicidad && !h.hijos ? PAT.de(estado.seccion, id) : null;
  b.classList.toggle('ocupado', !!p);
  d.textContent = p ? (p.marca || 'Con marca') : h.publicidad && !h.hijos ? (muchos ? 'Disponible' : h.ante + ' · Disponible') : grupoDato(h);
}
function grupoDato(h) {
  const hojas = (h.hijos || []).filter((x) => S().nodos[x]?.publicidad && !S().nodos[x]?.hijos);
  if (!hojas.length) return h.ante;
  const n = hojas.filter((x) => PAT.de(estado.seccion, x)).length;
  return n ? `${h.ante} · ${hojas.length - n} libres` : h.ante;
}
function hojasPublicidad() { return Object.entries(S().nodos).filter(([, n]) => n.publicidad && !n.hijos).map(([id]) => id); }
function pintarResumen() {
  const hojas = hojasPublicidad(), con = hojas.filter((x) => PAT.de(estado.seccion, x)).length;
  $('[data-resumen]').replaceChildren(...[...S().resumen, [`${con}/${hojas.length}`, 'espacios con marca']].map(([cifra, texto]) => {
    const d = document.createElement('div'); d.append(Object.assign(document.createElement('b'), { textContent: cifra }), Object.assign(document.createElement('span'), { textContent: texto })); return d;
  }));
}
function pintarFiltros() {
  const f = S().filtros; filtros.hidden = !f;
  if (!f) return;
  filtros.replaceChildren(...f.map(([id, nombre]) => {
    const b = document.createElement('button'); b.textContent = nombre; b.dataset.filtro = id; b.setAttribute('aria-pressed', String(estado.filtro === id));
    b.addEventListener('click', () => {
      estado.filtro = id; pintarFiltros(); marcar();
      // además del filtro, la cámara va a donde están esos espacios
      const destino = S().irFiltro?.[id]; if (destino && destino !== estado.nodo) irA(destino);
    });
    return b;
  }));
}
// qué espacios publicitarios quedan encendidos: el filtro, o el grupo en el que se está
function marcar() {
  const a = api(); if (!a) return;
  const n = N();
  if (n.publicidad && n.hijos) return a.marcar(new Set(n.hijos));
  if (n.publicidad) return a.marcar(new Set([estado.nodo]));
  if (n.hijos?.some((h) => S().nodos[h]?.publicidad && !S().nodos[h]?.hijos)) return a.marcar(new Set(n.hijos));
  a.marcar(estado.filtro === 'todo' ? null : new Set([estado.filtro]));
}
function encender(id) {
  api()?.encender(id);
  rotulos.querySelectorAll('.rotulo').forEach((r) => r.classList.toggle('activo', r.dataset.id === id));
  lista.querySelectorAll('button').forEach((b) => b.classList.toggle('encendido', b.dataset.id === id));
}
function hash() {
  const h = `${estado.seccion}${estado.nodo === 'general' ? '' : '--' + estado.nodo}`;
  if (location.hash.slice(1) !== h) history.replaceState(null, '', '#' + h);
}

// ---------- ir a un lugar: vuela la cámara y, al llegar, muestra lo que hay ahí
async function irA(id, { inmediato = false } = {}) {
  const n = S().nodos[id]; if (!n) return;
  const a = await cargarEscena(estado.seccion);
  const token = ++estado.vuelo;
  cerrarFicha();
  estado.nodo = id; estado.cerca = false;
  etiqueta.hidden = true; encender(null); tarjeta.hidden = true;
  esc.classList.add('volando');
  textos(); pintarLista(); marcar(); hash();
  salirInterior({ rapido: true });
  const cargas = (n.interior || []).map((im) => precargar(im.src)); // se bajan mientras vuela la cámara
  const vista = a.vistas[n.vista || id] ? (n.vista || id) : null;
  if (vista) await a.ir(vista, { inmediato });
  if (token !== estado.vuelo) return; // otro clic empezó otro vuelo
  esc.classList.remove('volando');
  armarRotulos(); pintarRotulos();
  if (n.interior?.length && !inmediato) {
    await Promise.race([Promise.all(cargas), new Promise((ok) => setTimeout(ok, 2500))]);
    if (token !== estado.vuelo) return;
    await entrar(n);
    if (token !== estado.vuelo) return;
  } else if (n.interior?.length) entrar(n, { inmediato: true });
  pintarTarjeta(); pista();
}

// ---------- tarjeta del lugar: nombre y acciones, chiquita, para que el lugar se vea (el texto va en "Detalles")
const T = {
  ante: $('[data-t-ante]'), nombre: $('[data-t-nombre]'), dato: $('[data-t-dato]'), dentro: $('[data-t-dentro]'),
  marca: $('[data-t-marca]'), quiero: $('[data-t-quiero]'), cerca: $('[data-t-cerca]'), detalles: $('[data-t-detalles]'),
};
const esHoja = (n) => n.publicidad && !n.hijos;
function pintarTarjeta() {
  const n = N(), id = estado.nodo;
  if (!n || id === 'general' || esc.classList.contains('volando')) { tarjeta.hidden = true; return; }
  const hoja = esHoja(n), p = hoja ? PAT.de(estado.seccion, id) : null, padre = S().nodos[n.padre];
  T.ante.textContent = hoja ? (p ? `Con marca · ${p.marca || 'logo'}` : 'Espacio disponible') : (padre && n.padre !== 'general' ? padre.nombre : S().nombre);
  T.nombre.textContent = n.nombre;
  T.dato.textContent = hoja ? n.ante : (grupoDato(n) || n.ante);
  T.dentro.hidden = !(n.interior?.length) || !interior.hidden;
  T.dentro.textContent = n.vuelta ? 'Ver fotos' : 'Ver por dentro';
  T.marca.hidden = !hoja;
  T.quiero.hidden = !hoja; marcarQuiero(T.quiero, estado.seccion, id);
  T.cerca.hidden = hoja || !api()?.vistas[n.vista || id] || !interior.hidden;
  T.cerca.textContent = estado.cerca ? 'Alejarse' : 'Acercarse';
  T.detalles.hidden = !n.ficha;
  tarjeta.classList.toggle('es-espacio', !!hoja);
  tarjeta.hidden = false;
}
T.dentro.addEventListener('click', () => { const n = N(); if (n.interior?.length) entrar(n).then(pintarTarjeta); pintarTarjeta(); });
T.detalles.addEventListener('click', () => abrirFicha(N()));
T.marca.addEventListener('click', () => { abrirFicha(N()); setTimeout(() => $('[data-ed-marca]').focus({ preventScroll: false }), 380); });
T.quiero.addEventListener('click', () => alternarPropuesta(estado.seccion, estado.nodo));
T.cerca.addEventListener('click', async () => {
  const n = N(), a = api(); if (!a) return;
  estado.cerca = !estado.cerca; pintarTarjeta();
  await a.ir(n.vista || estado.nodo, { cerca: estado.cerca ? 0.55 : 0 });
});
// la primera vez que se llega a un lugar, una pista corta de que se puede girar
let pistaVista = false;
function pista() {
  if (pistaVista || estado.nodo === 'general') return; pistaVista = true;
  const el = $('[data-pista]'); el.hidden = false;
  requestAnimationFrame(() => el.classList.add('visible'));
  setTimeout(() => { el.classList.remove('visible'); setTimeout(() => (el.hidden = true), 400); }, 3200);
}

// ---------- interior: al llegar, la maqueta se acerca y aparece la imagen generada del lugar por dentro
const cacheImg = new Map();
function precargar(src) {
  if (!cacheImg.has(src)) cacheImg.set(src, new Promise((ok) => { const im = new Image(); im.decoding = 'async'; im.onload = im.onerror = () => ok(im); im.src = src; }));
  return cacheImg.get(src);
}
let interiorDe = null, interiorK = 0;
const SVG = 'http://www.w3.org/2000/svg', RW = 1600, RH = 900; // las superficies se miden sobre una imagen de 1600 × 900
// homografía: lleva un rectángulo de w × h a las 4 esquinas q (px) → matrix3d de CSS
function matriz(w, h, q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det, k = (dx1 * dy3 - dx3 * dy1) / det;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, d = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
  return `matrix3d(${[a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].map((v) => +v.toFixed(8)).join(',')})`;
}
const supId = (im, sup) => `sup:${im.nombre}:${sup.id}`;
function lamina(im, i) {
  const l = document.createElement('div'); l.className = 'lamina' + (i === interiorK ? ' activa' : ''); l.dataset.k = i;
  const dentro = document.createElement('div'); dentro.className = 'lamina-dentro';
  dentro.append(Object.assign(document.createElement('img'), { src: im.src, alt: im.pie || '', decoding: 'async' }));
  const capa = document.createElement('div'); capa.className = 'sup-capa';
  const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.classList.add('sup-lineas');
  for (const sup of im.superficies || []) {
    const id = supId(im, sup), q = sup.q.map(([x, y]) => [x / 100 * RW, y / 100 * RH]);
    // la marca en perspectiva
    const ancho = (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / 2;
    const alto = sup.piso ? ancho * 0.62 : (Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) + Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1])) / 2;
    const m = document.createElement('div'); m.className = 'sup-marca' + (sup.piso ? ' piso' : ''); m.dataset.sup = id;
    m.style.width = ancho + 'px'; m.style.height = alto + 'px'; m.style.transform = matriz(ancho, alto, q);
    capa.append(m);
    // contorno dorado que se puede escoger
    const pol = document.createElementNS(SVG, 'polygon'); pol.setAttribute('points', sup.q.map((p) => p.join(',')).join(' '));
    pol.dataset.sup = id; pol.setAttribute('vector-effect', 'non-scaling-stroke');
    pol.addEventListener('click', (e) => { e.stopPropagation(); abrirSuperficie(im, sup); });
    pol.addEventListener('pointerenter', () => l.querySelector(`.sup-boton[data-sup="${id}"]`)?.classList.add('encendido'));
    pol.addEventListener('pointerleave', () => l.querySelector(`.sup-boton[data-sup="${id}"]`)?.classList.remove('encendido'));
    svg.append(pol);
  }
  dentro.append(capa, svg);
  for (const sup of im.superficies || []) {
    const id = supId(im, sup), cx = sup.q.reduce((t, p) => t + p[0], 0) / 4, cy = sup.q.reduce((t, p) => t + p[1], 0) / 4;
    const b = document.createElement('button'); b.className = 'sup-boton'; b.dataset.sup = id;
    b.style.left = cx + '%'; b.style.top = cy + '%';
    b.innerHTML = '<span class="sup-mas" aria-hidden="true">+</span><span class="sup-nombre"></span>';
    b.querySelector('.sup-nombre').textContent = sup.nombre;
    b.setAttribute('aria-label', `${sup.nombre}: poner marca`);
    b.addEventListener('click', (e) => { e.stopPropagation(); abrirSuperficie(im, sup); });
    dentro.append(b);
  }
  for (const en of im.enlaces || []) {
    const b = document.createElement('button'); b.className = 'enlace'; b.style.left = en.x + '%'; b.style.top = en.y + '%';
    b.innerHTML = '<span class="enlace-punto" aria-hidden="true"></span><span class="enlace-texto"></span>';
    b.querySelector('.enlace-texto').textContent = en.texto + ' →';
    b.addEventListener('click', (e) => { e.stopPropagation(); verInterior(en.a, { hacia: [en.x, en.y] }); });
    dentro.append(b);
  }
  l.append(dentro);
  return l;
}
// pinta las marcas guardadas sobre las superficies del interior abierto
function pintarSuperficies() {
  const marco = $('[data-i-marco]');
  marco.querySelectorAll('.sup-marca').forEach((m) => {
    const p = PAT.de(estado.seccion, m.dataset.sup);
    m.classList.toggle('con', !!p); m.replaceChildren();
    marco.querySelectorAll(`[data-sup="${m.dataset.sup}"]`).forEach((x) => x.classList.toggle('ocupada', !!p));
    if (!p) { m.style.background = ''; return; }
    m.style.background = m.classList.contains('piso') ? 'transparent' : p.fondo;
    if (p.logo) m.append(Object.assign(document.createElement('img'), { src: p.logo, alt: p.marca || '' }));
    else {
      const t = document.createElement('span'); t.textContent = (p.marca || '').toUpperCase(); t.style.color = p.texto;
      const w = parseFloat(m.style.width), h = parseFloat(m.style.height);
      t.style.fontSize = Math.min(h * 0.62, (w * 0.86) / Math.max(1, t.textContent.length * 0.42)) + 'px';
      m.append(t);
    }
  });
}
function escalaInterior() { const m = $('[data-i-marco]'), l = m.querySelector('.lamina'); if (l) m.style.setProperty('--k', l.offsetWidth / RW); }
new ResizeObserver(escalaInterior).observe($('[data-i-marco]'));
function entrar(n, { inmediato = false } = {}) {
  interiorDe = n; interiorK = 0;
  interior.classList.toggle('vuelta', !!n.vuelta); reiniciarVista(); $('[data-i-vuelta]').hidden = !n.vuelta;
  const marco = $('[data-i-marco]'), puntos = $('[data-i-puntos]');
  marco.replaceChildren(...n.interior.map((im, i) => lamina(im, i)));
  escalaInterior(); pintarSuperficies(); interior.style.setProperty('--pan', '0px');
  // pestañas con el nombre de cada parte (en el gimnasio: la nave y la zona de fuerza, al fondo)
  puntos.replaceChildren(...(n.interior.length > 1 ? n.interior.map((im, i) => {
    const b = document.createElement('button'); b.textContent = im.zona || `Vista ${i + 1}`; b.setAttribute('aria-pressed', String(!i));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const en = n.interior[interiorK].enlaces?.find((x) => x.a === i); // si hay un camino hacia allá, se "camina"
      verInterior(i, { hacia: en ? [en.x, en.y] : null });
    }); return b;
  }) : []));
  $('[data-i-pie]').textContent = n.interior[0].pie || '';
  interior.hidden = false; esc.classList.add('adentro');
  if (inmediato || reduce) { interior.classList.add('visible'); return Promise.resolve(); }
  esc.classList.add('entrando');
  return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    interior.classList.add('visible');
    setTimeout(() => { esc.classList.remove('entrando'); ok(); }, 900);
  })));
}
// pasar a otra imagen; con "hacia" la actual se acerca a ese punto (como caminar hasta allá) mientras aparece la otra
function verInterior(i, { hacia } = {}) {
  const n = interiorDe; if (!n) return;
  const antes = interiorK;
  interiorK = (i + n.interior.length) % n.interior.length;
  if (antes === interiorK) return;
  if (n.vuelta) reiniciarVista();
  $('[data-i-marco]').querySelectorAll('.lamina').forEach((l, k) => {
    l.classList.remove('hacia', 'llega');
    if (k === antes && hacia && !reduce && !n.vuelta) { l.style.transformOrigin = `${hacia[0]}% ${hacia[1]}%`; l.classList.add('hacia'); }
    if (k === interiorK && hacia && !reduce) { l.classList.add('llega'); requestAnimationFrame(() => requestAnimationFrame(() => l.classList.remove('llega'))); }
    l.classList.toggle('activa', k === interiorK);
  });
  setTimeout(() => $('[data-i-marco]').querySelectorAll('.lamina.hacia').forEach((l) => l.classList.remove('hacia')), 1300);
  $('[data-i-puntos]').querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === interiorK)));
  const pie = $('[data-i-pie]'); pie.classList.add('cambiando');
  setTimeout(() => { pie.textContent = n.interior[interiorK].pie || ''; pie.classList.remove('cambiando'); }, 200);
  if (fichaDe?.tipo === 'superficie') cerrarFicha();
}
function salirInterior({ rapido = false } = {}) {
  esc.classList.remove('entrando', 'adentro');
  if (fichaDe?.tipo === 'superficie') cerrarFicha();
  if (interior.hidden) return;
  interior.classList.remove('visible');
  interiorDe = null;
  setTimeout(() => { if (!interiorDe) { interior.hidden = true; pintarTarjeta(); } }, rapido ? 260 : 520);
}
// en pantallas angostas la imagen no cabe entera: se arrastra de lado a lado para recorrer el lugar
let arrastre = null, arrastro = false;
function panMax() { const l = $('[data-i-marco] .lamina'); return l ? Math.max(0, (l.offsetWidth - interior.clientWidth) / 2) : 0; }
function fijarPan(x) { const m = panMax(); interior.style.setProperty('--pan', Math.max(-m, Math.min(m, x)) + 'px'); return Math.max(-m, Math.min(m, x)); }
interior.addEventListener('pointerdown', (e) => {
  arrastro = false; if (enVuelta() || !panMax()) return;
  arrastre = { x: e.clientX, y: e.clientY, pan: parseFloat(interior.style.getPropertyValue('--pan')) || 0 };
});
interior.addEventListener('pointermove', (e) => {
  if (!arrastre) return;
  const dx = e.clientX - arrastre.x;
  if (!arrastro && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - arrastre.y)) { arrastro = true; interior.classList.add('arrastrando'); }
  if (arrastro) fijarPan(arrastre.pan + dx);
});
const soltar = () => { arrastre = null; interior.classList.remove('arrastrando'); };
interior.addEventListener('pointerup', soltar); interior.addEventListener('pointercancel', soltar);
interior.addEventListener('click', (e) => { if (arrastro) { e.stopPropagation(); e.preventDefault(); arrastro = false; } }, true);
// con el mouse, la imagen se mueve apenas: se siente como mirar alrededor dentro del lugar
if (!tactil && !reduce) interior.addEventListener('pointermove', (e) => {
  const r = interior.getBoundingClientRect();
  interior.style.setProperty('--px', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
  interior.style.setProperty('--py', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
}, { passive: true });
$('[data-i-salir]').addEventListener('click', () => salirInterior());
interior.addEventListener('click', (e) => { if (!enVuelta() && interiorDe?.interior.length > 1 && !e.target.closest('button, polygon')) verInterior(interiorK + 1); });

// ---------- fotos reales con vuelta (administrativo, gradería): son tomas de dron alrededor del edificio, en orden.
// Arrastrar de lado pasa de una toma a la siguiente (como girar alrededor); rueda, pellizco o doble clic acercan,
// y acercado se arrastra para recorrer la foto. Nunca vuelve a la maqueta hasta que se pide.
const enVuelta = () => !!interiorDe?.vuelta && !interior.hidden;
const VV = { z: 1, x: 0, y: 0, punteros: new Map(), giro: null, pellizco: null };
function aplicarVista(suave = true) {
  interior.classList.toggle('sin-transicion', !suave);
  interior.style.setProperty('--zoom', VV.z.toFixed(4));
  interior.style.setProperty('--zx', VV.x.toFixed(1) + 'px'); interior.style.setProperty('--zy', VV.y.toFixed(1) + 'px');
  interior.classList.toggle('acercada', VV.z > 1.01);
}
function reiniciarVista() { VV.z = 1; VV.x = VV.y = 0; aplicarVista(); }
function limitarVista() {
  const l = $('[data-i-marco] .lamina'); if (!l) return;
  const mx = Math.max(0, (l.offsetWidth * VV.z - interior.clientWidth) / 2), my = Math.max(0, (l.offsetHeight * VV.z - interior.clientHeight) / 2);
  VV.x = Math.max(-mx, Math.min(mx, VV.x)); VV.y = Math.max(-my, Math.min(my, VV.y));
}
// acerca o aleja dejando quieto el punto (x, y) de la pantalla
function acercar(x, y, z, suave = true) {
  const r = interior.getBoundingClientRect(), px = x - r.left - r.width / 2, py = y - r.top - r.height / 2;
  const qx = (px - VV.x) / VV.z, qy = (py - VV.y) / VV.z;
  VV.z = Math.max(1, Math.min(4, z)); VV.x = px - VV.z * qx; VV.y = py - VV.z * qy;
  limitarVista(); aplicarVista(suave);
}
function girar(k) {
  const n = interiorDe; if (!n) return;
  verInterior(Math.max(0, Math.min(n.interior.length - 1, k)));
}
interior.addEventListener('wheel', (e) => { if (!enVuelta()) return; e.preventDefault(); acercar(e.clientX, e.clientY, VV.z * Math.exp(-e.deltaY * 0.0016), false); }, { passive: false });
interior.addEventListener('dblclick', (e) => { if (!enVuelta() || e.target.closest('button')) return; acercar(e.clientX, e.clientY, VV.z > 1.4 ? 1 : 2.4); });
interior.addEventListener('pointerdown', (e) => {
  if (!enVuelta() || e.target.closest('button')) return;
  VV.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (VV.punteros.size === 1) VV.giro = { x: e.clientX, y: e.clientY, vx: VV.x, vy: VV.y, k: interiorK, paso: 0 };
  if (VV.punteros.size === 2) { const [a, b] = [...VV.punteros.values()]; VV.pellizco = { d: Math.hypot(a.x - b.x, a.y - b.y), m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; VV.giro = null; }
});
interior.addEventListener('pointermove', (e) => {
  if (!enVuelta() || !VV.punteros.has(e.pointerId)) return;
  VV.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (VV.pellizco && VV.punteros.size >= 2) {
    const [a, b] = [...VV.punteros.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    VV.x += m.x - VV.pellizco.m.x; VV.y += m.y - VV.pellizco.m.y;
    acercar(m.x, m.y, VV.z * d / Math.max(1, VV.pellizco.d), false); VV.pellizco = { d, m }; arrastro = true; return;
  }
  const g = VV.giro; if (!g) return;
  const dx = e.clientX - g.x, dy = e.clientY - g.y;
  if (Math.hypot(dx, dy) > 6) { arrastro = true; interior.classList.add('girando'); }
  if (VV.z > 1.01) { VV.x = g.vx + dx; VV.y = g.vy + dy; limitarVista(); aplicarVista(false); return; }
  // arrastrar a la izquierda es dar la vuelta hacia la derecha del edificio
  const umbral = Math.max(48, Math.min(150, interior.clientWidth / (interiorDe.interior.length * 1.6)));
  const paso = Math.trunc(dx / umbral);
  if (paso !== g.paso) { g.paso = paso; girar(g.k - paso); }
});
const soltarVuelta = (e) => {
  VV.punteros.delete(e.pointerId);
  if (VV.punteros.size < 2) VV.pellizco = null;
  if (!VV.punteros.size) { VV.giro = null; interior.classList.remove('girando'); aplicarVista(true); }
};
interior.addEventListener('pointerup', soltarVuelta); interior.addEventListener('pointercancel', soltarVuelta);

// ---------- flechas: pasar de una instalación a la siguiente (los hermanos del lugar actual)
function vecinos() {
  const n = N(), lista = n.padre ? S().nodos[n.padre].hijos : n.hijos?.length ? [null, ...n.hijos] : [];
  const ids = lista.filter((x) => x === null || S().nodos[x]);
  if (ids.length < 2) return [null, null];
  if (!n.padre) return [null, ids[1]]; // en la vista general la flecha lleva al primer lugar
  const i = ids.indexOf(estado.nodo), k = ids.length;
  return [ids[(i - 1 + k) % k], ids[(i + 1) % k]];
}
function pintarPasos() {
  const v = vecinos();
  pasos.forEach((b, i) => {
    const id = v[i]; b.hidden = !id; if (!id) return;
    b.dataset.id = id; b.querySelector('.paso-nombre').textContent = S().nodos[id].nombre;
    b.setAttribute('aria-label', `${i ? 'Siguiente' : 'Anterior'}: ${S().nodos[id].nombre}`);
  });
}
pasos.forEach((b) => b.addEventListener('click', () => b.dataset.id && irA(b.dataset.id)));
function subir() { const n = N(); if (n.padre) irA(n.padre); }
volver.addEventListener('click', subir);

// ---------- ficha (de un lugar, de un espacio publicitario o de una superficie del interior)
let fichaDe = null;
function llenarFicha({ ante, titulo, texto, marcas = [], datos = [], vacia = null }) {
  $('[data-f-ante]').textContent = ante;
  $('[data-f-titulo]').textContent = titulo;
  $('[data-f-texto]').textContent = texto;
  $('[data-f-marcas]').replaceChildren(...marcas.map((m) => Object.assign(document.createElement('li'), { textContent: m })));
  $('.ficha-sub').hidden = !marcas.length;
  const dl = $('[data-f-datos]'); dl.replaceChildren();
  for (const [k, v] of datos) { const d = document.createElement('div'); d.append(Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v })); dl.append(d); }
  dl.hidden = !datos.length;
  $('[data-galeria]').hidden = !vacia;
  if (vacia) { $('[data-g-vacia-titulo]').textContent = vacia[0]; $('[data-g-vacia-texto]').textContent = vacia[1]; }
}
function mostrarFicha() {
  ficha.hidden = false; esc.classList.add('con-ficha');
  if (innerWidth > 900) { const k = (Math.min(460, esc.clientWidth * 0.46) / esc.clientWidth) / 2; api()?.correr(k); esc.style.setProperty('--corrida', `${-k * 100}%`); esc.style.setProperty('--ficha-w', Math.min(460, esc.clientWidth * 0.46) + 'px'); }
  requestAnimationFrame(() => requestAnimationFrame(() => ficha.classList.add('abierta')));
  setTimeout(() => $('[data-f-titulo]').focus({ preventScroll: true }), 60);
}
function abrirFicha(n) {
  const f = n.ficha, padre = n.padre ? S().nodos[n.padre] : null, hoja = n.publicidad && !n.hijos;
  const p = hoja ? PAT.de(estado.seccion, estado.nodo) : null;
  llenarFicha({
    ante: `${S().nombre}${padre && padre.padre ? ' · ' + padre.nombre : ''}`, titulo: n.nombre, texto: f.texto, marcas: f.marcas,
    datos: (f.datos || []).map(([k, v]) => (k === 'Estado' && hoja ? [k, p ? 'Con marca' : 'Disponible'] : [k, v])),
    // el recuadro dorado solo mientras el espacio está libre; con marca, la marca se ve en la maqueta
    vacia: f.vacia && !p ? [f.vacia, `${n.ante}. Ponle una marca aquí abajo y mírala en la maqueta.`] : null,
  });
  fichaDe = { tipo: 'nodo', id: estado.nodo };
  if (hoja) {
    const hermanos = padre ? (padre.hijos || []).filter((x) => S().nodos[x]?.publicidad && !S().nodos[x]?.hijos) : [];
    abrirEditor({ id: estado.nodo, grupo: hermanos.length > 1 ? { ids: hermanos, texto: `Aplicar a ${hermanos.length === 2 ? 'los' : 'las'} ${hermanos.length} de ${padre.nombre}` } : null });
  } else cerrarEditor();
  mostrarFicha();
}
function abrirSuperficie(im, sup) {
  const id = supId(im, sup), p = PAT.de(estado.seccion, id), todas = (im.superficies || []).map((x) => supId(im, x));
  llenarFicha({
    ante: `${S().nombre} · ${N().nombre}`, titulo: sup.nombre,
    texto: `Superficie para marca en ${N().nombre}. Escoge la marca y mírala pintada en la imagen, en perspectiva.`,
    datos: [['Formato', sup.medida], ['Estado', p ? 'Con marca' : 'Disponible']],
  });
  fichaDe = { tipo: 'superficie', id };
  if (panMax()) { const l = $('[data-i-marco] .lamina'), cx = sup.q.reduce((t, p) => t + p[0], 0) / 4; fijarPan((0.5 - cx / 100) * l.offsetWidth); }
  $('[data-i-marco]').querySelectorAll('[data-sup]').forEach((x) => x.classList.toggle('escogida', x.dataset.sup === id));
  abrirEditor({ id, grupo: todas.length > 1 ? { ids: todas, texto: `Aplicar a las ${todas.length} superficies de esta imagen` } : null });
  mostrarFicha();
}
function cerrarFicha() {
  if (ficha.hidden) return;
  $('[data-i-marco]').querySelectorAll('.escogida').forEach((x) => x.classList.remove('escogida'));
  fichaDe = null;
  ficha.classList.remove('abierta'); esc.classList.remove('con-ficha'); api()?.correr(0); esc.style.setProperty('--corrida', '0%');
  setTimeout(() => { if (!ficha.classList.contains('abierta')) ficha.hidden = true; }, 330);
}
// cerrar la ficha solo la cierra: el lugar queda a la vista para seguir mirando
$('[data-cerrar]').addEventListener('click', () => cerrarFicha());

// ---------- editor de patrocinador: nombre, colores y logo; se pinta en vivo en la maqueta o en el interior
const editor = $('[data-editor]'), ed = {
  marca: $('[data-ed-marca]'), fondo: $('[data-ed-fondo]'), texto: $('[data-ed-texto]'), logo: $('[data-ed-logo]'),
  logoTxt: $('[data-ed-logo-txt]'), quitar: $('[data-ed-quitar-logo]'), grupo: $('[data-ed-grupo]'), liberar: $('[data-ed-liberar]'),
  estado: $('[data-ed-estado]'), recientes: $('[data-ed-recientes]'), nota: $('[data-ed-nota]'), quiero: $('[data-ed-quiero]'),
};
let edDe = null, edLogo = null, edPausa = 0;
function abrirEditor({ id, grupo }) {
  edDe = { id, grupo };
  const p = PAT.de(estado.seccion, id);
  ed.marca.value = p?.marca || ''; ed.fondo.value = p?.fondo || '#ffffff'; ed.texto.value = p?.texto || '#111111'; edLogo = p?.logo || null;
  ed.grupo.hidden = !grupo; if (grupo) ed.grupo.textContent = grupo.texto;
  pintarEditor(); marcarQuiero(ed.quiero, estado.seccion, id); editor.hidden = false;
}
function cerrarEditor() { edDe = null; editor.hidden = true; }
function pintarEditor() {
  if (!edDe) return;
  const p = PAT.de(estado.seccion, edDe.id);
  ed.estado.textContent = p ? 'Con marca' : 'Disponible'; ed.estado.classList.toggle('con', !!p);
  ed.liberar.hidden = !p; ed.quitar.hidden = !edLogo; ed.logoTxt.textContent = edLogo ? 'Cambiar logo' : 'Subir logo';
  const rec = PAT.recientes();
  ed.recientes.hidden = !rec.length;
  ed.recientes.replaceChildren(...rec.map((r) => {
    const b = document.createElement('button'); b.className = 'reciente'; b.title = `Poner ${r.marca || 'esta marca'}`;
    b.style.background = r.fondo; b.style.color = r.texto;
    if (r.logo) b.append(Object.assign(document.createElement('img'), { src: r.logo, alt: '' }));
    b.append(Object.assign(document.createElement('span'), { textContent: r.marca || 'Logo' }));
    b.addEventListener('click', () => { ed.marca.value = r.marca; ed.fondo.value = r.fondo; ed.texto.value = r.texto; edLogo = r.logo; aplicar(); });
    return b;
  }));
}
function formulario() { return { marca: ed.marca.value.trim(), fondo: ed.fondo.value, texto: ed.texto.value, logo: edLogo }; }
function aplicar(ids = edDe?.id) {
  if (!edDe) return;
  const p = formulario();
  const ok = PAT.poner(estado.seccion, ids, p.marca || p.logo ? p : null);
  ed.nota.textContent = ok ? 'Se ve al instante en la maqueta y queda guardado en este navegador.' : 'No se pudo guardar: el navegador no tiene espacio. Prueba con un logo más liviano.';
}
ed.marca.addEventListener('input', () => { clearTimeout(edPausa); edPausa = setTimeout(() => aplicar(), 160); });
ed.fondo.addEventListener('input', () => aplicar());
ed.texto.addEventListener('input', () => aplicar());
ed.logo.addEventListener('change', async () => {
  const f = ed.logo.files[0]; if (!f) return;
  try { edLogo = await PAT.leerLogo(f); aplicar(); } catch { ed.nota.textContent = 'No se pudo leer esa imagen. Prueba con PNG o JPG.'; }
  ed.logo.value = '';
});
ed.quitar.addEventListener('click', () => { edLogo = null; aplicar(); });
ed.quiero.addEventListener('click', () => { if (edDe) alternarPropuesta(estado.seccion, edDe.id); });
ed.grupo.addEventListener('click', () => { if (edDe?.grupo) aplicar(edDe.grupo.ids); });
ed.liberar.addEventListener('click', () => { if (!edDe) return; ed.marca.value = ''; edLogo = null; PAT.poner(estado.seccion, edDe.id, null); });
// cualquier cambio: repinta los paneles 3D, las superficies, la lista y el resumen
PAT.alCambiar((seccion, ids) => {
  const a = apis[seccion];
  if (a) for (const id of ids) if (a.existe(id)) a.pintar(id, PAT.de(seccion, id));
  if (seccion !== estado.seccion) return;
  pintarSuperficies(); pintarEditor(); pintarResumen(); pintarTarjeta(); pintarPropuesta();
  lista.querySelectorAll('button[data-id]').forEach((b) => pintarDato(b, b.dataset.id));
  if (fichaDe) {
    const est = PAT.de(seccion, fichaDe.id) ? 'Con marca' : 'Disponible';
    $('[data-f-datos]').querySelectorAll('div').forEach((d) => { if (d.querySelector('dt').textContent === 'Estado') d.querySelector('dd').textContent = est; });
    if (fichaDe.tipo === 'nodo' && PAT.de(seccion, fichaDe.id)) $('[data-galeria]').hidden = true;
  }
});

// ---------- mi propuesta: los espacios que le interesan a la marca (se guarda en el navegador)
const propuesta = $('[data-propuesta]'), CLAVE_P = 'espacios-inter:propuesta:v1';
let elegidos = (() => { try { return JSON.parse(localStorage.getItem(CLAVE_P)) || []; } catch { return []; } })();
// los que ya no existen (el estadio cambió de vallas y dummies) se sacan
elegidos = elegidos.filter((e) => SECCIONES[e.seccion] && (SECCIONES[e.seccion].nodos[e.id] || (e.id.startsWith('sup:') && describir(e.seccion, e.id).detalle)));
const clave = (sec, id) => `${sec}:${id}`;
const elegido = (sec, id) => elegidos.some((e) => clave(e.seccion, e.id) === clave(sec, id));
function describir(sec, id) {
  // espacios del árbol o superficies de un interior ("sup:imagen:superficie")
  const nodos = SECCIONES[sec].nodos;
  if (nodos[id]) { const n = nodos[id], padre = nodos[n.padre]; return { nombre: n.nombre, detalle: `${padre && n.padre !== 'general' ? padre.nombre + ' · ' : ''}${n.ante}` }; }
  const [, im, sid] = id.split(':');
  for (const [nid, n] of Object.entries(nodos)) for (const i of n.interior || []) if (i.nombre === im) {
    const sup = i.superficies.find((x) => x.id === sid); if (sup) return { nombre: sup.nombre, detalle: `${n.nombre} · ${sup.medida}`, nodo: nid };
  }
  return { nombre: id, detalle: '' };
}
function guardarPropuesta() { try { localStorage.setItem(CLAVE_P, JSON.stringify(elegidos)); } catch { /* sin espacio */ } pintarPropuesta(); }
function alternarPropuesta(sec, id) {
  if (elegido(sec, id)) elegidos = elegidos.filter((e) => clave(e.seccion, e.id) !== clave(sec, id));
  else { elegidos.push({ seccion: sec, id }); const b = $('[data-propuesta-abrir]'); b.classList.remove('late'); void b.offsetWidth; b.classList.add('late'); }
  guardarPropuesta();
}
function marcarQuiero(b, sec, id) {
  const si = elegido(sec, id); b.textContent = si ? 'En tu propuesta ✓' : 'Me interesa'; b.setAttribute('aria-pressed', String(si)); b.classList.toggle('activo', si);
}
function pintarPropuesta() {
  $('[data-propuesta-n]').textContent = elegidos.length;
  $('[data-propuesta-abrir]').classList.toggle('con', elegidos.length > 0);
  $('[data-propuesta-vacia]').hidden = elegidos.length > 0; $('[data-propuesta-acciones]').hidden = !elegidos.length;
  $('[data-propuesta-lista]').replaceChildren(...elegidos.map((e) => {
    const d = describir(e.seccion, e.id), p = PAT.de(e.seccion, e.id), li = document.createElement('li');
    const ir = document.createElement('button'); ir.className = 'p-ir';
    ir.append(Object.assign(document.createElement('span'), { className: 'micro', textContent: SECCIONES[e.seccion].nombre }),
      Object.assign(document.createElement('b'), { textContent: d.nombre }),
      Object.assign(document.createElement('span'), { className: 'p-detalle', textContent: d.detalle + (p ? ` · probado con ${p.marca || 'logo'}` : '') }));
    ir.addEventListener('click', () => { cerrarPropuesta(); irAEspacio(e.seccion, e.id); });
    const quitar = Object.assign(document.createElement('button'), { className: 'p-quitar', textContent: '✕' }); quitar.setAttribute('aria-label', `Quitar ${d.nombre}`);
    quitar.addEventListener('click', () => alternarPropuesta(e.seccion, e.id));
    li.append(ir, quitar); return li;
  }));
  if (T.quiero && !tarjeta.hidden) marcarQuiero(T.quiero, estado.seccion, estado.nodo);
  if (edDe) marcarQuiero(ed.quiero, estado.seccion, edDe.id);
}
async function irAEspacio(sec, id) {
  $('#explorar').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  const d = describir(sec, id), nodo = d.nodo || id;
  if (sec !== estado.seccion) await cambiarSeccion(sec, { nodo }); else await irA(nodo);
}
function abrirPropuesta() {
  pintarPropuesta(); propuesta.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => propuesta.classList.add('abierta')));
  setTimeout(() => $('#propuesta-titulo').focus({ preventScroll: true }), 60);
}
function cerrarPropuesta() { propuesta.classList.remove('abierta'); setTimeout(() => { if (!propuesta.classList.contains('abierta')) propuesta.hidden = true; }, 330); }
$('[data-propuesta-abrir]').addEventListener('click', abrirPropuesta);
$('[data-propuesta-cerrar]').addEventListener('click', cerrarPropuesta);
$('[data-propuesta-vaciar]').addEventListener('click', () => { elegidos = []; guardarPropuesta(); });
$('[data-propuesta-copiar]').addEventListener('click', async () => {
  const lineas = elegidos.map((e, i) => { const d = describir(e.seccion, e.id), p = PAT.de(e.seccion, e.id); return `${i + 1}. ${SECCIONES[e.seccion].nombre} · ${d.nombre} (${d.detalle})${p?.marca ? ` — con ${p.marca}` : ''}`; });
  const texto = `Espacios que nos interesan · Inter de Bogotá\n\n${lineas.join('\n')}\n\nVisto en ${location.href.split('#')[0]}`;
  const nota = $('[data-propuesta-nota]');
  try { await navigator.clipboard.writeText(texto); nota.textContent = 'Lista copiada. Pégala en un correo o WhatsApp para el área comercial del Inter.'; }
  catch { nota.textContent = texto; }
});
pintarPropuesta();

// ---------- mouse sobre la maqueta: señalar, etiqueta y clic
let pend = false, ultimo = null, abajo = null;
function revisar() {
  pend = false;
  const a = api();
  if (!a || !ultimo || a.volando || ultimo.target.closest('[data-ficha], .volver, .filtros, .ver-fotos, .paso, .interior')) { etiqueta.hidden = true; return; }
  const id = a.señalar(ultimo.clientX, ultimo.clientY);
  const n = id && S().nodos[id];
  if (!n || id === estado.nodo) { encender(null); etiqueta.hidden = true; esc.classList.remove('encima'); return; }
  encender(id); esc.classList.add('encima');
  const r = esc.getBoundingClientRect();
  const pe = n.publicidad && !n.hijos ? PAT.de(estado.seccion, id) : null;
  $('[data-e-ante]').textContent = pe ? `Con marca · ${pe.marca || 'logo'}` : n.publicidad ? 'Espacio disponible' : (S().nodos[n.padre]?.nombre || '');
  $('[data-e-nombre]').textContent = n.nombre; $('[data-e-dato]').textContent = n.ante;
  etiqueta.hidden = false;
  const w = etiqueta.offsetWidth, h = etiqueta.offsetHeight;
  let x = ultimo.clientX - r.left + 18, y = ultimo.clientY - r.top + 18;
  if (x + w > r.width - 8) x = ultimo.clientX - r.left - w - 18;
  if (y + h > r.height - 8) y = ultimo.clientY - r.top - h - 18;
  etiqueta.style.setProperty('--ex', x + 'px'); etiqueta.style.setProperty('--ey', y + 'px');
}
if (!tactil) {
  esc.addEventListener('pointermove', (e) => { ultimo = e; if (!pend) { pend = true; requestAnimationFrame(revisar); } }, { passive: true });
  esc.addEventListener('pointerleave', () => { ultimo = null; encender(null); etiqueta.hidden = true; esc.classList.remove('encima'); });
}
esc.addEventListener('pointerdown', (e) => (abajo = [e.clientX, e.clientY]));
esc.addEventListener('click', (e) => {
  const a = api();
  if (!a || a.volando || e.target.closest('[data-ficha], .volver, .filtros, .ver-fotos, .paso, .interior')) return;
  if (abajo && Math.hypot(e.clientX - abajo[0], e.clientY - abajo[1]) > 6) return; // fue un arrastre para girar
  const id = a.señalar(e.clientX, e.clientY);
  if (id && S().nodos[id] && id !== estado.nodo) irA(id);
});

// ---------- secciones (pestañas)
const pestanas = [...document.querySelectorAll('[role="tab"]')];
function barra() {
  const t = pestanas.find((p) => p.dataset.seccion === estado.seccion), b = $('.pestanas-barra');
  b.style.setProperty('--bw', t.offsetWidth + 'px'); b.style.setProperty('--bx', t.offsetLeft + 'px');
}
async function cambiarSeccion(id, { nodo = 'general', inmediato = true } = {}) {
  if (!SECCIONES[id]) return;
  const cambia = id !== estado.seccion;
  apis[estado.seccion]?.activar(false);
  estado.seccion = id; estado.filtro = 'todo';
  pestanas.forEach((p) => { const on = p.dataset.seccion === id; p.setAttribute('aria-selected', String(on)); p.tabIndex = on ? 0 : -1; });
  esc.setAttribute('aria-labelledby', 'tab-' + id); barra();
  document.querySelectorAll('[data-lienzo]').forEach((c) => (c.hidden = c.dataset.lienzo !== id));
  rotulosDe = []; rotulos.replaceChildren(); cerrarFicha(); salirInterior({ rapido: true });
  estado.nodo = S().nodos[nodo] ? nodo : 'general';
  textos(); pintarLista(); pintarFiltros(); hash();
  const listo = !!apis[id];
  if (!listo) { cargando.hidden = false; esc.classList.add('cargando-escena'); }
  const a = await cargarEscena(id);
  if (estado.seccion !== id) return;
  a.activar(estado.visible);
  if (!listo || cambia) {
    // entrada: arranca desde la vista general y, si se pidió un lugar, vuela hasta él
    await a.ir(S().nodos.general.vista || 'general', { inmediato: true });
    setTimeout(() => { cargando.hidden = true; esc.classList.remove('cargando-escena'); }, 250);
  }
  await irA(estado.nodo, { inmediato: inmediato && estado.nodo === 'general' });
}
pestanas.forEach((p, i) => {
  p.addEventListener('click', () => { if (p.dataset.seccion !== estado.seccion) cambiarSeccion(p.dataset.seccion); else irA('general'); });
  p.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const q = pestanas[(i + (e.key === 'ArrowRight' ? 1 : -1) + pestanas.length) % pestanas.length];
    q.focus(); cambiarSeccion(q.dataset.seccion);
  });
});

// ---------- portada
const portada = $('[data-portada]'), video = portada.querySelector('video');
document.querySelectorAll('[data-entrar]').forEach((b) => b.addEventListener('click', () => {
  $('#explorar').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  if (b.dataset.entrar !== estado.seccion) cambiarSeccion(b.dataset.entrar);
}));
$('[data-inicio]').addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });
if (reduce) video.removeAttribute('autoplay'), video.pause();
new IntersectionObserver(([e]) => { if (reduce) return; e.isIntersecting ? video.play().catch(() => {}) : video.pause(); }).observe(portada);
// la maqueta solo dibuja cuando se ve
new IntersectionObserver(([e]) => { estado.visible = e.isIntersecting; apis[estado.seccion]?.activar(estado.visible); }, { rootMargin: '200px' }).observe(esc);

// ---------- teclado
addEventListener('keydown', (e) => {
  if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.target.closest?.('[role="tab"], input, textarea')) {
    const r = esc.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
    if (enVuelta()) { e.preventDefault(); girar(interiorK + (e.key === 'ArrowRight' ? 1 : -1)); return; }
    const b = pasos[e.key === 'ArrowRight' ? 1 : 0]; if (!b.hidden) { e.preventDefault(); b.click(); } return;
  }
  if (e.key !== 'Escape') return;
  if (!propuesta.hidden) cerrarPropuesta();
  else if (!ficha.hidden) cerrarFicha();
  else if (!interior.hidden) salirInterior();
  else subir();
});
addEventListener('resize', barra);
document.fonts?.ready.then(barra);

// ---------- arranque (#sede--cancha-2, #estadio--led…)
function desdeHash() {
  const [s, n] = location.hash.slice(1).split('--');
  return { s: SECCIONES[s] ? s : 'sede', n: n || 'general', conHash: !!SECCIONES[s] };
}
addEventListener('hashchange', () => { const { s, n } = desdeHash(); if (s !== estado.seccion) cambiarSeccion(s, { nodo: n }); else if (n !== estado.nodo) irA(n); });
{
  const { s, n, conHash } = desdeHash();
  if (conHash) $('#explorar').scrollIntoView();
  cambiarSeccion(s, { nodo: n });
  // el estadio se precarga en segundo plano para que la pestaña abra al instante
  setTimeout(() => cargarEscena(s === 'sede' ? 'estadio' : 'sede').then((a) => a.activar(false)), 2500);
}
