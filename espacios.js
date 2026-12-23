// Espacios del Inter: portada en video → maqueta 3D a pantalla completa (sede o estadio) → la cámara vuela de lugar
// en lugar. Una sola navegación (el dock de abajo: todos los sectores y lo que hay dentro del actual), el lugar y sus
// acciones arriba a la izquierda, y modos para verlo como patrocinador: con mi marca, noche de partido, cámara de TV.
// Las escenas viven en sede-3d/ y estadio/ y comparten motor.js; los textos, en datos.js; las marcas, en patrocinios.js.
import { SECCIONES } from './datos.js';
import * as PAT from './patrocinios.js';

const $ = (s) => document.querySelector(s);
const nuevo = (tag, mas = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), mas); e.append(...hijos); return e; };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tactil = !matchMedia('(hover: hover)').matches;
const esc = $('[data-escenario]'), rotulos = $('[data-rotulos]'), etiqueta = $('[data-etiqueta]'), ficha = $('[data-ficha]');
const cargando = $('[data-cargando]'), lugar = $('[data-lugar]'), dock = $('[data-dock]');
const interior = $('[data-interior]'), pasos = [...document.querySelectorAll('[data-paso]')];

const estado = { seccion: 'sede', nodo: 'general', visible: false, vuelo: 0, vestido: false };
const apis = {}, cargas = {}, llegadas = new Set();
globalThis.__espacios = apis; // para depurar desde la consola
const S = () => SECCIONES[estado.seccion];
const N = (id = estado.nodo) => S().nodos[id];
const api = () => apis[estado.seccion];
const esHoja = (n) => !!n?.publicidad && !n.hijos;
const TODO = { sede: 'Toda la sede', estadio: 'Todo el estadio' };
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
// todos los espacios publicitarios que cuelgan de un nodo
const hojasDe = (id, sec = estado.seccion) => { const n = SECCIONES[sec].nodos[id]; return esHoja(n) ? [id] : (n?.hijos || []).flatMap((h) => hojasDe(h, sec)); };
const libresDe = (id, sec = estado.seccion) => hojasDe(id, sec).filter((x) => !PAT.de(sec, x));
// lo que se ve en un espacio: la marca que tiene o, con "Con mi marca" encendido, la del visitante
const marcaEn = (sec, id) => PAT.de(sec, id) || (estado.vestido ? PAT.miMarca() : null);

// ---------- escenas (se cargan solo cuando hacen falta)
function cargarEscena(seccion) {
  if (cargas[seccion]) return cargas[seccion];
  const lienzo = $(`[data-lienzo="${seccion}"]`);
  cargas[seccion] = document.fonts.load('700 40px Owners').catch(() => {}).then(() => import(SECCIONES[seccion].escena)).then(async (m) => {
    const a = await m.crear(lienzo);
    apis[seccion] = a;
    for (const e of a.espacios) { const p = marcaEn(seccion, e.userData.id); if (p) a.pintar(e.userData.id, p); }
    a.alCuadro(() => { if (seccion === estado.seccion) { pintarRotulos(); pintarOjo(); } });
    a.alTocar(() => { esc.classList.remove('volando'); quitarPista(); if (a.girando) girarSolo(false); });
    medirMargenes(a);
    return a;
  });
  return cargas[seccion];
}
// la parte de la pantalla que queda libre para la maqueta (sin título, dock ni botones): ahí se encuadra todo
if (tactil) $('[data-i-vuelta]').textContent = 'Desliza para girar · pellizca para acercar';
function medirMargenes(a = api()) {
  const angosta = innerWidth <= 900, d = dock.offsetHeight || 60; esc.style.setProperty('--dock', d + 'px');
  a?.margenes(angosta ? { arriba: Math.min(innerHeight * 0.36, lugar.offsetHeight + 84), abajo: d + 58, izq: 12, der: 12 } : { arriba: 118, abajo: d + 18, izq: 32, der: 84 });
}
new ResizeObserver(() => medirMargenes()).observe(dock);

// ---------- rótulos: lo que hay en el lugar actual, clavado en su punto de la maqueta
function ancla(id) {
  const a = api(); if (!a) return null;
  if (a.anclas[id]) return a.anclas[id];
  const hijos = (S().nodos[id]?.hijos || []).map((h) => a.anclas[h]).filter(Boolean);
  if (!hijos.length) return null;
  const c = hijos[0].clone(); hijos.slice(1).forEach((h) => c.add(h)); return c.multiplyScalar(1 / hijos.length);
}
let rotulosDe = [];
function armarRotulos() {
  const n = N(), ids = (n.hijos || []).filter((id) => !esHoja(S().nodos[id]) || ancla(id) && n.hijos.length <= 8 && estado.nodo === 'publicidad');
  rotulosDe = ids.map((id) => ({ id, p: ancla(id) })).filter((r) => r.p);
  rotulos.replaceChildren(...rotulosDe.map((r) => {
    const libres = libresDe(r.id).length, texto = nuevo('span', {}, S().nodos[r.id].nombre);
    if (libres && !esHoja(S().nodos[r.id])) texto.append(nuevo('small', { textContent: plural(libres, 'libre', 'libres') }));
    const el = nuevo('button', { type: 'button', className: 'rotulo' }, texto); el.dataset.id = r.id; r.el = el;
    el.addEventListener('click', (e) => { e.stopPropagation(); irA(r.id); });
    el.addEventListener('pointerdown', (e) => e.stopPropagation()); // que no empiece a girar la cámara
    el.addEventListener('pointerenter', () => encender(r.id)); el.addEventListener('pointerleave', () => encender(null));
    return el;
  }));
  rotulosDe.forEach((r) => { r.w = r.el.offsetWidth; r.h = r.el.offsetHeight; });
}
function pintarRotulos() {
  const a = api(); if (!a || !rotulosDe.length || esc.classList.contains('volando')) return;
  const w = esc.clientWidth, h = esc.clientHeight, puestos = [];
  const lista = rotulosDe.map((r) => { const v = r.p.clone().project(a.camara); return { r, v, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h }; }).sort((p, q) => q.y - p.y);
  for (const { r, v, x: x0, y: y0 } of lista) {
    const fuera = v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.04 || Math.abs(v.y) > 1.04;
    let y = y0; const x = Math.max(r.w / 2 + 6, Math.min(w - r.w / 2 - 6, x0));
    if (!fuera) { // si dos se montan, el de más atrás sube
      for (let i = 0; i < 6; i++) { const c = puestos.find((p) => Math.abs(p.x - x) < (p.w + r.w) / 2 + 4 && Math.abs(p.y - y) < r.h - 10); if (!c) break; y = c.y - r.h + 10; }
      puestos.push({ x, y, w: r.w });
    }
    r.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    r.el.classList.toggle('fuera', fuera);
  }
}

// ---------- el lugar: ruta, nombre, una línea y sus acciones
const T = { dentro: $('[data-t-dentro]'), marca: $('[data-t-marca]'), quiero: $('[data-t-quiero]'), detalles: $('[data-t-detalles]') };
const camino = (id) => { const c = []; for (let x = id; x; x = S().nodos[x]?.padre) c.unshift(x); return c; };
function textos() {
  const n = N(), g = S().nodos.general;
  const poner = () => {
    const ruta = camino(estado.nodo);
    $('[data-migas]').replaceChildren(...(ruta.length === 1 ? [nuevo('span', { textContent: estado.seccion === 'sede' ? 'Sede deportiva' : 'Metropolitano de Techo' })]
      : ruta.slice(0, -1).map((id) => { const b = nuevo('button', { type: 'button', textContent: id === 'general' ? g.nombre : S().nodos[id].nombre }); b.addEventListener('click', () => irA(id)); return b; })));
    $('[data-titulo]').textContent = n === g ? g.nombre : n.nombre;
    $('[data-bajada]').textContent = n.corto || n.ante;
    pintarAcciones(); lugar.classList.remove('cambiando'); medirMargenes();
  };
  if (reduce || !$('[data-titulo]').textContent) poner(); else { lugar.classList.add('cambiando'); setTimeout(poner, 180); }
  $('[data-nota]').textContent = S().nota;
  document.title = `${n === g ? '' : n.nombre + ' · '}${g.nombre} · Espacios Inter`;
  pintarDock(); pintarPasos();
}
function pintarAcciones() {
  const n = N(), id = estado.nodo, hoja = esHoja(n), hojas = hojasDe(id), libres = libresDe(id), est = $('[data-estado]');
  const p = hoja ? PAT.de(estado.seccion, id) : null;
  est.hidden = !hojas.length; est.classList.toggle('ocupado', hoja ? !!p : !libres.length);
  est.textContent = hoja ? (p ? `${p.ejemplo ? 'Muestra' : 'Puesta'} con ${p.marca || 'una marca'}` : estado.vestido ? 'Libre · así se vería tu marca' : 'Libre') : `${libres.length} de ${hojas.length} espacios libres`;
  T.dentro.hidden = !n.interior?.length || !interior.hidden; T.dentro.textContent = n.vuelta ? 'Ver fotos reales' : 'Ver por dentro';
  T.marca.hidden = !hoja; T.marca.textContent = p ? 'Cambiar la marca' : 'Poner una marca';
  T.detalles.hidden = !n.ficha || hoja;
  // en un grupo (una cancha, un fondo) se piden todos los libres de una vez; en toda la sede o el estadio no
  const grupo = !hoja && n.padre && id !== 'publicidad' && id !== 'canchas' && libres.length > 1 ? libres : null;
  T.quiero.hidden = !hoja && !grupo;
  if (hoja) marcarQuiero(T.quiero, estado.seccion, id);
  else if (grupo) { const ya = grupo.every((x) => elegido(estado.seccion, x)); T.quiero.textContent = ya ? 'Todos en tu propuesta ✓' : `Me interesan los ${grupo.length} libres`; T.quiero.classList.toggle('activo', ya); T.quiero.setAttribute('aria-pressed', String(ya)); }
}
T.dentro.addEventListener('click', () => { const n = N(); if (n.interior?.length) entrar(n).then(pintarAcciones); pintarAcciones(); });
T.detalles.addEventListener('click', () => abrirFicha(N()));
T.marca.addEventListener('click', () => { abrirFicha(N()); });
T.quiero.addEventListener('click', () => { const id = estado.nodo; if (esHoja(N())) alternarPropuesta(estado.seccion, id); else pedirGrupo(libresDe(id)); });

// ---------- dock: siempre todos los sectores; arriba, lo que hay dentro del sector y del grupo actual
function pintarDock() {
  const g = S().nodos.general, ruta = camino(estado.nodo);
  const boton = (id, texto, clase = '') => {
    const b = nuevo('button', { type: 'button', className: clase }, texto); b.dataset.id = id;
    if (id === estado.nodo) b.setAttribute('aria-current', 'page'); else if (ruta.includes(id) && id !== 'general') b.setAttribute('aria-current', 'true');
    b.addEventListener('click', () => irA(id));
    b.addEventListener('pointerenter', () => id !== 'general' && encender(id)); b.addEventListener('pointerleave', () => encender(null));
    return b;
  };
  $('[data-dock-sectores]').replaceChildren(...['general', ...g.hijos].map((id) => {
    const b = boton(id, id === 'general' ? TODO[estado.seccion] : S().nodos[id].nombre), libres = libresDe(id).length;
    if (id !== 'general' && hojasDe(id).length) b.append(nuevo('small', { textContent: plural(libres, 'libre', 'libres') }));
    return b;
  }));
  const filas = [];
  for (const id of ruta.slice(1)) {
    const hijos = S().nodos[id].hijos; if (!hijos) continue;
    const f = nuevo('div', { className: 'dock-fila' }); f.setAttribute('role', 'group'); f.setAttribute('aria-label', S().nodos[id].nombre);
    f.append(...hijos.map((h) => { const n = S().nodos[h], hoja = esHoja(n), b = boton(h, hoja ? n.nombre.replace(/^Valla /, '') : n.nombre, hoja ? 'hoja' : ''); if (hoja && PAT.de(estado.seccion, h)) b.classList.add('ocupado'); if (hoja) b.title = `${n.nombre} · ${PAT.de(estado.seccion, h)?.marca || 'Libre'}`; return b; }));
    filas.push(f);
  }
  const sub = $('[data-dock-sub]'), antes = [...sub.children].map((x) => x.getAttribute('aria-label')); sub.replaceChildren(...filas);
  filas.forEach((f) => { if (antes.includes(f.getAttribute('aria-label'))) f.style.animation = 'none'; });
  dock.querySelectorAll('.dock-fila, .dock-sectores').forEach((f) => { const a = f.querySelector('[aria-current]'); if (a) f.scrollTo({ left: a.offsetLeft - (f.clientWidth - a.offsetWidth) / 2, behavior: 'auto' }); });
  medirMargenes();
}
// qué espacios quedan encendidos: los del lugar actual
function marcar() {
  const a = api(); if (!a) return; const hojas = hojasDe(estado.nodo), n = N();
  a.marcar(estado.nodo === 'general' || !hojas.length ? null : new Set(hojas));
  a.escoger(esHoja(n) ? estado.nodo : null);
}
function encender(id) {
  api()?.encender(id);
  rotulos.querySelectorAll('.rotulo').forEach((r) => r.classList.toggle('activo', r.dataset.id === id));
  $('[data-minimapa]').querySelectorAll('.z').forEach((z) => z.classList.toggle('en', z.dataset.id === id || camino(estado.nodo).includes(z.dataset.id)));
}
function hash() {
  const h = `${estado.seccion}${estado.nodo === 'general' ? '' : '--' + estado.nodo}`;
  if (location.hash.slice(1) !== h) history.replaceState(null, '', '#' + h);
}

// ---------- ir a un lugar: vuela la cámara y, al llegar, muestra lo que hay ahí
async function irA(id, { inmediato = false, desde = null } = {}) {
  const n = S().nodos[id]; if (!n) return;
  const a = await cargarEscena(estado.seccion), token = ++estado.vuelo;
  cerrarFicha(); quitarPista(); girarSolo(false);
  estado.nodo = id; etiqueta.hidden = true;
  esc.classList.add('volando');
  textos(); marcar(); encender(null); hash();
  salirInterior({ rapido: true });
  const fotos = n.vuelta ? [] : (n.interior || []), bajan = fotos.map((im) => precargar(im.src)); // se bajan mientras vuela la cámara
  const vista = [n.vista, id, n.padre].find((v) => v && a.vistas[v]);
  const llego = vista ? await a.ir(vista, { inmediato, reposo: id === 'general', ...(desde ? { desde, dur: 3600 } : {}) }) : true;
  if (token !== estado.vuelo) return; // otro clic empezó otro vuelo
  esc.classList.remove('volando');
  armarRotulos(); pintarRotulos();
  // a los lugares con interior se entra al llegar, salvo que el visitante haya cogido la cámara en el camino
  if (fotos.length && llego) {
    if (!inmediato) await Promise.race([Promise.all(bajan), new Promise((ok) => setTimeout(ok, 2500))]);
    if (token !== estado.vuelo) return;
    await entrar(n, { inmediato });
    if (token !== estado.vuelo) return;
  }
  pintarAcciones(); if (llego) pista();
}

// ---------- pista de uso (una vez) y avisos cortos
let pistaVista = false, relojPista = 0, relojAviso = 0;
function pista() {
  if (pistaVista || !estado.visible || !llegadas.has(estado.seccion)) return; pistaVista = true;
  const el = $('[data-pista]'); el.textContent = tactil ? 'Arrastra para girar · pellizca para acercar · toca un lugar para ir' : 'Arrastra para girar · rueda para acercar · clic derecho para desplazarte · doble clic para ir a un punto';
  el.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('visible'))); relojPista = setTimeout(quitarPista, 6500);
}
function quitarPista() { const el = $('[data-pista]'); clearTimeout(relojPista); if (el.hidden) return; el.classList.remove('visible'); setTimeout(() => (el.hidden = true), 420); }
function avisar(texto) {
  const el = $('[data-aviso]'); clearTimeout(relojAviso); el.textContent = texto; el.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('visible')));
  relojAviso = setTimeout(() => { el.classList.remove('visible'); setTimeout(() => (el.hidden = true), 420); }, 2600);
}

// ---------- mover la vista: acercar, dar la vuelta, volver al encuadre, foto; y los modos
function girarSolo(si) { const a = api(); if (!a) return; a.girar(si); $('[data-girar]').setAttribute('aria-pressed', String(si)); }
document.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => api()?.acercar(0.42 * b.dataset.zoom)));
$('[data-girar]').addEventListener('click', () => { const a = api(); if (a) girarSolo(!a.girando); });
$('[data-recentrar]').addEventListener('click', () => { const a = api(), n = N(); if (!a) return; girarSolo(false); a.ir([n.vista, estado.nodo, n.padre].find((v) => v && a.vistas[v]), { reposo: estado.nodo === 'general' }); });
$('[data-foto]').addEventListener('click', async () => {
  const a = api(); if (!a) return;
  const f = a.foto(), c = nuevo('canvas', { width: f.width, height: f.height }), g = c.getContext('2d'); g.drawImage(f, 0, 0);
  const u = c.height / 100, pie = 9 * u; g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(0, c.height - pie, c.width, pie); g.fillStyle = '#e9cea9'; g.fillRect(0, c.height - pie, c.width, u * 0.35);
  const im = await precargar('media/escudo-dorado.png'); g.drawImage(im, 2.5 * u, c.height - pie + 1.5 * u, 6.3 * u, 6 * u);
  g.textBaseline = 'middle'; g.font = `700 ${3.8 * u}px Owners, sans-serif`; g.fillStyle = '#fff'; g.fillText(`${S().nombre}${estado.nodo === 'general' ? '' : ' · ' + N().nombre}`.toUpperCase(), 11 * u, c.height - pie / 2 + u * 0.3);
  c.toBlob(async (b) => {
    const nombre = `inter-${estado.seccion}-${estado.nodo}.jpg`, archivo = new File([b], nombre, { type: 'image/jpeg' });
    if (tactil && navigator.canShare?.({ files: [archivo] })) { try { await navigator.share({ files: [archivo] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const url = URL.createObjectURL(b); nuevo('a', { href: url, download: nombre }).click(); setTimeout(() => URL.revokeObjectURL(url), 4000); avisar('Foto lista en tus descargas');
  }, 'image/jpeg', 0.92);
});
const bPartido = $('[data-partido]'), bTv = $('[data-tv]'), bVestir = $('[data-vestir]');
bPartido.addEventListener('click', () => { const a = api(); if (!a?.partido) return; const si = !a.esPartido; a.partido(si); bPartido.setAttribute('aria-pressed', String(si)); });
bTv.addEventListener('click', () => irA('led'));

// ---------- minimapa: el plano, con el lugar actual en dorado y hacia dónde mira la cámara
function armarMinimapa() {
  const a = api(), caja = $('[data-minimapa]'); caja.replaceChildren(); if (!a?.plano) return;
  const zs = a.plano.filter((z) => S().nodos[z.id]); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const z of zs) { x0 = Math.min(x0, z.x - z.w / 2); x1 = Math.max(x1, z.x + z.w / 2); y0 = Math.min(y0, z.y - z.h / 2); y1 = Math.max(y1, z.y + z.h / 2); }
  const de = (t, at) => { const e = document.createElementNS(SVG, t); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); return e; };
  // la sede es una tira larga hacia el sur: se acuesta para que quede como se ve en la maqueta (se mira desde el occidente)
  const acostado = y1 - y0 > (x1 - x0) * 1.6, m = 12, w = x1 - x0, h = y1 - y0;
  if (estado.seccion === 'estadio') zs.unshift({ id: 'publicidad', x: 0, y: 0, w: 68, h: 105, giro: 0 });
  const svg = de('svg', { viewBox: acostado ? `${y0 - m} ${-x1 - m} ${h + 2 * m} ${w + 2 * m}` : `${x0 - m} ${y0 - m} ${w + 2 * m} ${h + 2 * m}` }), g = de('g', acostado ? { transform: 'rotate(-90)' } : {});
  for (const z of zs) { const r = de('rect', { x: z.x - z.w / 2, y: z.y - z.h / 2, width: z.w, height: z.h, transform: `rotate(${z.giro} ${z.x} ${z.y})`, class: 'z' }); r.dataset.id = z.id; r.addEventListener('click', () => irA(z.id)); r.addEventListener('pointerenter', () => encender(z.id)); r.addEventListener('pointerleave', () => encender(null)); g.append(r); }
  ojo = de('path', { class: 'ojo' }); g.append(ojo); svg.append(g); caja.append(svg); ojoK = Math.max(w, h) / 5; encender(null);
}
let ojo = null, ojoK = 30, ojoT = 0;
function pintarOjo() {
  if (!ojo || ++ojoT % 3) return; const { camara: c, controles: k } = api(), a = Math.atan2(k.target.z - c.position.z, k.target.x - c.position.x), ab = Math.atan(Math.tan(c.fov * Math.PI / 360) * c.aspect);
  // si la cámara queda por fuera del plano, el cono sale desde el borde hacia lo que mira
  const lejos = Math.hypot(k.target.x - c.position.x, k.target.z - c.position.z), r = Math.min(lejos, ojoK * 2), x = k.target.x - Math.cos(a) * r, y = k.target.z - Math.sin(a) * r;
  const q = (s) => `${(x + Math.cos(a + s * Math.min(ab, 0.8)) * ojoK).toFixed(1)} ${(y + Math.sin(a + s * Math.min(ab, 0.8)) * ojoK).toFixed(1)}`;
  ojo.setAttribute('d', `M${x.toFixed(1)} ${y.toFixed(1)}L${q(-1)}L${q(1)}Z`);
}

// ---------- inventario: todos los espacios de la sección, con lo que está libre y lo que ya se pidió
function pintarInventario() {
  const hojas = hojasDe('general'), libres = libresDe('general'), grupos = [];
  const andar = (id) => { const n = S().nodos[id], hijos = n.hijos || []; if (hijos.length && hijos.every((h) => esHoja(S().nodos[h]))) grupos.push([id, hijos]); else { const sueltos = hijos.filter((h) => esHoja(S().nodos[h])); if (sueltos.length) grupos.push([id, sueltos]); hijos.filter((h) => !sueltos.includes(h)).forEach(andar); } };
  andar('general');
  $('[data-inv-titulo]').textContent = `Espacios en ${estado.seccion === 'sede' ? 'la sede' : 'el estadio'}`;
  $('[data-inv-resumen]').replaceChildren(nuevo('b', { textContent: `${libres.length} libres` }), ` de ${hojas.length}. En dorado los que puedes tomar.`);
  $('[data-inventario]').replaceChildren(...grupos.map(([id, ids]) => {
    const n = S().nodos[id], lb = ids.filter((x) => !PAT.de(estado.seccion, x));
    const cab = nuevo('button', { type: 'button' }, id === 'publicidad' ? 'Vallas LED' : n.enLista || n.nombre, nuevo('small', { textContent: `${id === 'publicidad' ? 'Oriental y detrás de los arcos' : n.enLista ? '6 × 2,5 m' : n.ante} · ${plural(lb.length, 'libre', 'libres')}` })); cab.addEventListener('click', () => volverAlMapa(id));
    const cas = nuevo('div', { className: 'inv-casillas' }, ...ids.map((x) => { const h = S().nodos[x], p = PAT.de(estado.seccion, x), b = nuevo('button', { type: 'button', textContent: h.nombre.replace(/^(Valla|Tapete|Dummy) /, ''), title: `${h.nombre} · ${p?.marca || 'Libre'}` }); b.setAttribute('aria-label', `${h.nombre}, ${p ? 'con ' + (p.marca || 'marca') : 'libre'}`); b.classList.toggle('ocupado', !!p); b.classList.toggle('quiero', elegido(estado.seccion, x)); b.addEventListener('click', () => volverAlMapa(x)); return b; }));
    const todas = nuevo('button', { type: 'button', className: 'inv-todas', textContent: lb.length && lb.every((x) => elegido(estado.seccion, x)) ? 'Pedidas ✓' : 'Me interesan', disabled: !lb.length }); todas.addEventListener('click', () => pedirGrupo(lb)); todas.setAttribute('aria-label', `Me interesan los libres de ${n.enLista || n.nombre}`);
    return nuevo('div', { className: 'inv-grupo' }, cab, cas, todas);
  }));
}
function volverAlMapa(id) { esc.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); irA(id); }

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
    const p = marcaEn(estado.seccion, m.dataset.sup);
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
  setTimeout(() => { if (!interiorDe) { interior.hidden = true; pintarAcciones(); } }, rapido ? 260 : 520);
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
  if (!n.padre) return [ids[ids.length - 1], ids[1]]; // en la vista general las flechas llevan al primero y al último
  const i = ids.indexOf(estado.nodo), k = ids.length;
  return [ids[(i - 1 + k) % k], ids[(i + 1) % k]];
}
function pintarPasos() {
  const v = vecinos();
  pasos.forEach((b, i) => {
    const id = v[i]; b.hidden = !id; if (!id) return;
    b.dataset.id = id; b.title = S().nodos[id].nombre;
    b.setAttribute('aria-label', `${i ? 'Siguiente' : 'Anterior'}: ${S().nodos[id].nombre}`);
  });
}
pasos.forEach((b) => b.addEventListener('click', () => b.dataset.id && irA(b.dataset.id)));
function subir() { const n = N(); if (n.padre) irA(n.padre); }

// ---------- ficha (de un lugar, de un espacio publicitario o de una superficie del interior)
let fichaDe = null;
function llenarFicha({ ante, titulo, texto, marcas = [], datos = [] }) {
  $('[data-f-ante]').textContent = ante;
  $('[data-f-titulo]').textContent = titulo;
  $('[data-f-texto]').textContent = texto;
  $('[data-f-marcas]').replaceChildren(...marcas.map((m) => Object.assign(document.createElement('li'), { textContent: m })));
  $('.ficha-sub').hidden = !marcas.length;
  const dl = $('[data-f-datos]'); dl.replaceChildren();
  for (const [k, v] of datos) { const d = document.createElement('div'); d.append(Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v })); dl.append(d); }
  dl.hidden = !datos.length;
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
  });
  fichaDe = { tipo: 'nodo', id: estado.nodo };
  if (hoja) {
    const hermanos = padre ? (padre.hijos || []).filter((x) => S().nodos[x]?.publicidad && !S().nodos[x]?.hijos) : [];
    abrirEditor({ id: estado.nodo, grupo: hermanos.length > 1 ? { ids: hermanos, texto: `Aplicar a ${hermanos.length === 2 ? 'los' : 'las'} ${hermanos.length} de ${padre.enLista ? 'esta malla' : padre.nombre}` } : null });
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
const NOTA_ED = 'Se ve al instante en la maqueta y queda guardado en este navegador.', NOTA_LONA = 'En la sede las lonas son blancas con el logo en negro: el tuyo se convierte solo. Queda guardado en este navegador.';
function abrirEditor({ id, grupo }) {
  edDe = { id, grupo };
  const p = PAT.de(estado.seccion, id);
  ed.marca.value = p?.marca || ''; ed.fondo.value = p?.fondo || '#ffffff'; ed.texto.value = p?.texto || '#111111'; edLogo = p?.logo || null;
  // en la sede todas las lonas van en blanco con el logo en negro: no hay colores que escoger
  const lona = estado.seccion === 'sede' && !!S().nodos[id]; for (const c of [ed.fondo, ed.texto]) c.closest('.campo').hidden = lona;
  ed.nota.textContent = lona ? NOTA_LONA : NOTA_ED;
  ed.grupo.hidden = !grupo; if (grupo) ed.grupo.textContent = grupo.texto;
  pintarEditor(); marcarQuiero(ed.quiero, estado.seccion, id); editor.hidden = false;
}
function cerrarEditor() { edDe = null; editor.hidden = true; }
function pintarEditor() {
  if (!edDe) return;
  const p = PAT.de(estado.seccion, edDe.id);
  ed.estado.textContent = p ? 'Con marca' : 'Disponible'; ed.estado.classList.toggle('con', !!p);
  ed.liberar.hidden = !p; ed.quitar.hidden = !edLogo; ed.logoTxt.textContent = edLogo ? 'Cambiar logo' : 'Subir logo';
  const mia = PAT.miMarca(), rec = [...(mia ? [mia] : []), ...PAT.recientes().filter((r, i, l) => l.findIndex((x) => x.marca === r.marca) === i && (!mia || r.marca !== mia.marca))].slice(0, 8);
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
  ed.nota.textContent = ok ? (ed.fondo.closest('.campo').hidden ? NOTA_LONA : NOTA_ED) : 'No se pudo guardar: el navegador no tiene espacio. Prueba con un logo más liviano.';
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
  if (a) for (const id of ids) if (a.existe(id)) a.pintar(id, marcaEn(seccion, id));
  if (seccion !== estado.seccion) return;
  pintarSuperficies(); pintarEditor(); pintarAcciones(); pintarDock(); pintarInventario(); pintarPropuesta();
  if (fichaDe) {
    const est = PAT.de(seccion, fichaDe.id) ? 'Con marca' : 'Disponible';
    $('[data-f-datos]').querySelectorAll('div').forEach((d) => { if (d.querySelector('dt').textContent === 'Estado') d.querySelector('dd').textContent = est; });
  }
});

// ---------- mi propuesta: los espacios que le interesan a la marca (se guarda en el navegador)
const propuesta = $('[data-propuesta]'), CLAVE_P = 'espacios-inter:propuesta:v1';
let elegidos = (() => { try { return JSON.parse(localStorage.getItem(CLAVE_P)) || []; } catch { return []; } })();
elegidos = elegidos.map((e) => (e.seccion === 'sede' ? { ...e, id: PAT.idNuevo(e.id) } : e));
// los que ya no existen (el estadio cambió de vallas y dummies) se sacan
elegidos = elegidos.filter((e) => SECCIONES[e.seccion] && (SECCIONES[e.seccion].nodos[e.id] || (e.id.startsWith('sup:') && describir(e.seccion, e.id).detalle)));
const clave = (sec, id) => `${sec}:${id}`;
const elegido = (sec, id) => elegidos.some((e) => clave(e.seccion, e.id) === clave(sec, id));
function describir(sec, id) {
  // espacios del árbol o superficies de un interior ("sup:imagen:superficie")
  const nodos = SECCIONES[sec].nodos;
  if (nodos[id]) { const n = nodos[id], padre = nodos[n.padre]; return { nombre: n.nombre, detalle: `${padre && n.padre !== 'general' && !n.ante.toLowerCase().includes(padre.nombre.toLowerCase()) ? padre.nombre + ' · ' : ''}${n.ante}` }; }
  const [, im, sid] = id.split(':');
  for (const [nid, n] of Object.entries(nodos)) for (const i of n.interior || []) if (i.nombre === im) {
    const sup = i.superficies.find((x) => x.id === sid); if (sup) return { nombre: sup.nombre, detalle: `${n.nombre} · ${sup.medida}`, nodo: nid };
  }
  return { nombre: id, detalle: '' };
}
function pedirGrupo(ids) {
  const faltan = ids.filter((x) => !elegido(estado.seccion, x));
  if (faltan.length) elegidos.push(...faltan.map((id) => ({ seccion: estado.seccion, id }))); else elegidos = elegidos.filter((e) => e.seccion !== estado.seccion || !ids.includes(e.id));
  guardarPropuesta(); latir(); avisar(faltan.length ? `${plural(faltan.length, 'espacio agregado', 'espacios agregados')} a tu propuesta` : 'Quitados de tu propuesta');
}
function latir() { const b = $('[data-propuesta-abrir]'); b.classList.remove('late'); void b.offsetWidth; b.classList.add('late'); }
function guardarPropuesta() { try { localStorage.setItem(CLAVE_P, JSON.stringify(elegidos)); } catch { /* sin espacio */ } pintarPropuesta(); }
function alternarPropuesta(sec, id) {
  if (elegido(sec, id)) elegidos = elegidos.filter((e) => clave(e.seccion, e.id) !== clave(sec, id));
  else { elegidos.push({ seccion: sec, id }); latir(); avisar('Agregado a tu propuesta'); }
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
  const suma = $('[data-propuesta-suma]'); suma.hidden = !elegidos.length;
  suma.textContent = ['sede', 'estadio'].map((s) => [s, elegidos.filter((e) => e.seccion === s).length]).filter(([, n]) => n).map(([s, n]) => `${n} en ${s === 'sede' ? 'la sede' : 'el estadio'}`).join(' + ');
  $('[data-propuesta-wa]').href = 'https://wa.me/?text=' + encodeURIComponent(textoPropuesta());
  pintarAcciones(); pintarInventario();
  if (edDe) marcarQuiero(ed.quiero, estado.seccion, edDe.id);
}
async function irAEspacio(sec, id) {
  esc.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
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
function textoPropuesta() {
  const mia = PAT.miMarca()?.marca, porSec = Object.keys(SECCIONES).map((s) => [s, elegidos.filter((e) => e.seccion === s)]).filter(([, l]) => l.length);
  return `${mia ? mia + ': espacios' : 'Espacios'} que nos interesan con el Inter de Bogotá\n\n` + porSec.map(([s, l]) => `*${SECCIONES[s].nombre}* (${l.length})\n` + l.map((e) => { const d = describir(e.seccion, e.id); return `- ${d.nombre} · ${d.detalle}`; }).join('\n')).join('\n\n') + `\n\n${location.href.split('#')[0]}`;
}
$('[data-propuesta-copiar]').addEventListener('click', async () => {
  const nota = $('[data-propuesta-nota]'), texto = textoPropuesta();
  try { await navigator.clipboard.writeText(texto); nota.textContent = 'Lista copiada. Pégala en un correo o en WhatsApp.'; } catch { nota.textContent = texto; }
});

// ---------- tu marca: se define una vez y viste todos los espacios libres (sin tocar los que ya tienen marca)
const panelM = $('[data-mimarca]'), mm = { marca: $('[data-mm-marca]'), logo: $('[data-mm-logo]'), fondo: $('[data-mm-fondo]'), texto: $('[data-mm-texto]') };
let mmLogo = null, mmPausa = 0;
const COLORES = [['#ffffff', '#111111'], ['#000000', '#ffffff'], ['#000000', '#e9cea9'], ['#e30613', '#ffffff'], ['#0a3d91', '#ffffff'], ['#ffd200', '#111111'], ['#0f8a4b', '#ffffff'], ['#ff6a13', '#111111']];
$('[data-mm-colores]').append(...COLORES.map(([f, t]) => { const b = nuevo('button', { type: 'button', textContent: 'Aa' }); b.style.background = f; b.style.color = t; b.setAttribute('aria-label', `Fondo ${f}, letra ${t}`); b.addEventListener('click', () => { mm.fondo.value = f; mm.texto.value = t; cambioMiMarca(); }); return b; }));
function vestirTodo(gira) {
  // de los espacios más cercanos a los más lejanos, como una ola
  for (const [sec, a] of Object.entries(apis)) {
    const c = a.camara.position, l = a.espacios.filter((m) => !PAT.de(sec, m.userData.id)).sort((p, q) => p.position.distanceTo(c) - q.position.distanceTo(c));
    l.forEach((m, i) => a.pintar(m.userData.id, marcaEn(sec, m.userData.id), { gira: gira && sec === estado.seccion, espera: Math.min(1800, i * 45) }));
  }
  bVestir.setAttribute('aria-pressed', String(estado.vestido)); pintarSuperficies(); pintarAcciones();
}
function pintarMiMarca() {
  const p = PAT.miMarca(), v = $('[data-mm-vista]'), mu = $('[data-mm-muestra]'), alma = () => [...(p?.logo ? [nuevo('img', { src: p.logo, alt: '' })] : [])];
  v.style.background = p?.fondo || '#f3f3f3'; v.style.color = p?.texto || '#9a9a9a'; v.replaceChildren(...alma(), ...(p?.marca || !p ? [nuevo('span', { textContent: p?.marca || 'Tu marca aquí' })] : []));
  v.style.fontSize = Math.min(40, 620 / Math.max(8, (p?.marca || '').length + (p?.logo ? 8 : 0))) + 'px';
  mu.style.background = p?.fondo || ''; mu.style.color = p?.texto || ''; mu.replaceChildren(...(p?.logo ? alma() : [p?.marca ? p.marca[0].toUpperCase() : '+']));
  $('[data-mm-txt]').textContent = p?.marca || 'Tu marca';
  $('[data-mm-vestir]').disabled = !p; $('[data-mm-borrar]').hidden = !p; $('[data-mm-quitar-logo]').hidden = !mmLogo; $('[data-mm-logo-txt]').textContent = mmLogo ? 'Cambiar logo' : 'Subir logo';
}
function cambioMiMarca() {
  const p = { marca: mm.marca.value.trim(), fondo: mm.fondo.value, texto: mm.texto.value, logo: mmLogo };
  if (!PAT.ponerMiMarca(p.marca || p.logo ? p : null)) $('[data-mm-nota]').textContent = 'No se pudo guardar en este navegador: se ve ahora, pero se pierde al cerrar.';
  if (!PAT.miMarca()) estado.vestido = false;
  pintarMiMarca(); clearTimeout(mmPausa); mmPausa = setTimeout(() => vestirTodo(false), 140); pintarPropuesta();
}
{ const p = PAT.miMarca(); if (p) { mm.marca.value = p.marca || ''; mm.fondo.value = p.fondo; mm.texto.value = p.texto; mmLogo = p.logo || null; } }
[mm.marca, mm.fondo, mm.texto].forEach((x) => x.addEventListener('input', cambioMiMarca));
mm.logo.addEventListener('change', async () => { const f = mm.logo.files[0]; if (!f) return; try { mmLogo = await PAT.leerLogo(f); cambioMiMarca(); } catch { $('[data-mm-nota]').textContent = 'No se pudo leer esa imagen. Prueba con PNG, JPG o SVG.'; } mm.logo.value = ''; });
$('[data-mm-quitar-logo]').addEventListener('click', () => { mmLogo = null; cambioMiMarca(); });
$('[data-mm-borrar]').addEventListener('click', () => { mm.marca.value = ''; mmLogo = null; cambioMiMarca(); });
function abrirMiMarca() { pintarMiMarca(); cerrarPropuesta(); panelM.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => panelM.classList.add('abierta'))); setTimeout(() => (tactil ? $('#mimarca-titulo') : mm.marca).focus({ preventScroll: true }), 80); }
function cerrarMiMarca() { panelM.classList.remove('abierta'); setTimeout(() => { if (!panelM.classList.contains('abierta')) panelM.hidden = true; }, 330); }
$('[data-mimarca-abrir]').addEventListener('click', abrirMiMarca); $('[data-mimarca-cerrar]').addEventListener('click', cerrarMiMarca);
$('[data-mm-vestir]').addEventListener('click', () => { cerrarMiMarca(); esc.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); estado.vestido = true; setTimeout(() => { vestirTodo(true); avisar(`Tu marca en ${libresDe('general').length} espacios libres`); }, 380); });
bVestir.addEventListener('click', () => { if (!PAT.miMarca()) return abrirMiMarca(); estado.vestido = !estado.vestido; vestirTodo(true); });
pintarMiMarca(); pintarPropuesta();

// ---------- mouse sobre la maqueta: señalar, etiqueta y clic
let pend = false, ultimo = null, abajo = null;
function revisar() {
  pend = false;
  const a = api();
  if (!a || !ultimo || a.volando || ultimo.target.closest('[data-ficha], .dock, .modos, .herramientas, .minimapa, .lugar, .interior')) { etiqueta.hidden = true; return; }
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
  if (!a || e.detail > 1 || a.volando || e.target.closest('[data-ficha], .dock, .modos, .herramientas, .minimapa, .lugar, .interior')) return;
  if (abajo && Math.hypot(e.clientX - abajo[0], e.clientY - abajo[1]) > 6) return; // fue un arrastre para girar
  const id = a.señalar(e.clientX, e.clientY);
  if (id && S().nodos[id] && id !== estado.nodo) irA(id);
});
esc.addEventListener('dblclick', (e) => { if (e.target.matches('.lienzo')) { ++estado.vuelo; esc.classList.remove('volando'); api()?.acercarA(e.clientX, e.clientY); } });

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
  estado.seccion = id;
  pestanas.forEach((p) => { const on = p.dataset.seccion === id; p.setAttribute('aria-selected', String(on)); p.tabIndex = on ? 0 : -1; });
  esc.setAttribute('aria-labelledby', 'tab-' + id); barra();
  document.querySelectorAll('[data-lienzo]').forEach((c) => (c.hidden = c.dataset.lienzo !== id));
  rotulosDe = []; rotulos.replaceChildren(); cerrarFicha(); salirInterior({ rapido: true });
  estado.nodo = S().nodos[nodo] ? nodo : 'general';
  textos(); pintarInventario(); hash(); ojo = null; $('[data-minimapa]').replaceChildren();
  bTv.hidden = bPartido.hidden = id !== 'estadio'; bPartido.setAttribute('aria-pressed', String(!!apis[id]?.esPartido));
  $('[data-cargando-txt]').textContent = id === 'sede' ? 'Armando la sede' : 'Armando el estadio';
  const listo = !!apis[id];
  if (!listo) { cargando.hidden = false; cargando.classList.remove('fuera'); esc.classList.add('cargando-escena'); }
  const a = await cargarEscena(id);
  if (estado.seccion !== id) return;
  a.activar(estado.visible); armarMinimapa();
  const general = estado.nodo === 'general';
  if (cambia || !llegadas.has(id)) await a.ir('general' in a.vistas ? 'general' : 'completo', { inmediato: true, reposo: true });
  setTimeout(() => { cargando.classList.add('fuera'); esc.classList.remove('cargando-escena'); setTimeout(() => (cargando.hidden = cargando.classList.contains('fuera')), 520); }, listo ? 0 : 200);
  if (general && estado.alaVista && !llegadas.has(id)) return llegar();
  if (!general) llegadas.add(id);
  await irA(estado.nodo, { inmediato: inmediato && general });
}
// la primera vez que se ve cada maqueta, la cámara baja desde lejos dando la vuelta hasta la vista general
function llegar() { llegadas.add(estado.seccion); return irA('general', { desde: estado.seccion === 'sede' ? { giro: -0.75, lejos: 1.55 } : { giro: 1.15, lejos: 1.6 } }); }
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
  esc.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  if (b.dataset.entrar !== estado.seccion) cambiarSeccion(b.dataset.entrar);
}));
$('[data-inicio]').addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });
if (reduce) video.removeAttribute('autoplay'), video.pause();
new IntersectionObserver(([e]) => { if (reduce) return; e.isIntersecting ? video.play().catch(() => {}) : video.pause(); }).observe(portada);
// la maqueta solo dibuja cuando se ve
new IntersectionObserver(([e]) => { estado.visible = e.isIntersecting; apis[estado.seccion]?.activar(estado.visible); }, { rootMargin: '100px' }).observe(esc);
new IntersectionObserver(([e]) => { estado.alaVista = e.intersectionRatio > 0.55; if (estado.alaVista && api() && estado.nodo === 'general' && !llegadas.has(estado.seccion)) llegar(); }, { threshold: [0, 0.6, 1] }).observe(esc);

// ---------- teclado
addEventListener('keydown', (e) => {
  if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.target.closest?.('[role="tab"], input, textarea')) {
    const r = esc.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
    if (enVuelta()) { e.preventDefault(); girar(interiorK + (e.key === 'ArrowRight' ? 1 : -1)); return; }
    const b = pasos[e.key === 'ArrowRight' ? 1 : 0]; if (!b.hidden) { e.preventDefault(); b.click(); } return;
  }
  if (e.key !== 'Escape') return;
  if (!panelM.hidden) cerrarMiMarca();
  else if (!propuesta.hidden) cerrarPropuesta();
  else if (!ficha.hidden) cerrarFicha();
  else if (!interior.hidden) salirInterior();
  else subir();
});
addEventListener('resize', () => { barra(); medirMargenes(); });
document.fonts?.ready.then(barra);

// ---------- arranque (#sede--cancha-2, #estadio--led…)
function desdeHash() {
  const [s, n] = location.hash.slice(1).split('--');
  return { s: SECCIONES[s] ? s : 'sede', n: n || 'general', conHash: !!SECCIONES[s] };
}
addEventListener('hashchange', () => { const { s, n } = desdeHash(); if (s !== estado.seccion) cambiarSeccion(s, { nodo: n }); else if (n !== estado.nodo) irA(n); });
{
  const { s, n, conHash } = desdeHash();
  if (conHash) esc.scrollIntoView({ behavior: 'instant' });
  cambiarSeccion(s, { nodo: n });
  // el estadio se precarga en segundo plano para que la pestaña abra al instante
  setTimeout(() => cargarEscena(s === 'sede' ? 'estadio' : 'sede').then((a) => a.activar(false)), 2500);
}
