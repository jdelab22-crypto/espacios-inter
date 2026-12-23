// Patrocinios asignados a cada espacio (paneles 3D y superficies de los interiores).
// Se guardan en este navegador (localStorage): clave "seccion:id" → { marca, fondo, texto, logo }.
// Los logos van aparte, una sola vez cada uno, para no llenar el almacenamiento al aplicar a un grupo.
const CLAVE = 'espacios-inter:patrocinios:v1';
let datos = leer();
const oyentes = new Set();

// Ejemplo para que la maqueta se vea real: algunas vallas ya con artes de los patrocinadores (dibujadas con código
// en herramientas/vallas.html → media/vallas/), las demás libres. Se siembran una vez por navegador (EJEMPLOS_V);
// después se cambian o se liberan como cualquier otra. Subir EJEMPLOS_V vuelve a sembrar (cambia solo las de ejemplo).
const EJEMPLOS_V = 5;
const MARCAS_EJ = {
  mastercard: ['Mastercard', '#000000', '#ffffff'], envia: ['Envía', '#e30613', '#ffffff'], bolivariano: ['Bolivariano', '#113870', '#ffffff'],
  kgm: ['KGM', '#0b0b0c', '#ffffff'], tada: ['TaDa', '#ffffff', '#111111'], inter: ['Inter Bogotá', '#000000', '#e9cea9'],
  // las de la sede van en lonas blancas con el logo en negro
  ...Object.fromEntries(Object.entries({ agrifol: 'Agrifol', colanta: 'Colanta', umbro: 'Umbro', flashlyte: 'Flashlyte', juriscoop: 'Grupo Juriscoop', pintulor: 'Pintulor' }).map(([k, n]) => [k, [n, '#ffffff', '#232323']])),
};
const ej = (marca, formato) => { const [nombre, fondo, texto] = formato === 'lona' ? [MARCAS_EJ[marca][0], '#ffffff', '#232323'] : MARCAS_EJ[marca]; return { marca: nombre, fondo, texto, logo: `ej:${marca}-${formato}`, lleno: true, ejemplo: true }; };
const EJEMPLOS = {
  // la sede, en la cancha 1: la malla de la gradería como en el video de diciembre (las dos primeras, vacías) y la del
  // administrativo como en la foto marcada con números. Falta confirmar de qué cancha es cada una.
  ...Object.fromEntries([[3, 'agrifol'], [4, 'tada'], [5, 'umbro'], [6, 'flashlyte'], [7, 'juriscoop'], [8, 'kgm']].map(([k, m]) => [`sede:valla-1-g-${k}`, [m, 'lona']])),
  ...Object.fromEntries(['agrifol', 'colanta', 'tada', 'umbro', 'umbro', 'tada', 'colanta', 'pintulor'].map((m, i) => [`sede:valla-1-a-${i + 1}`, [m, 'lona']])),
  // el estadio: vallas de 6 × 1 m detrás de los arcos, LED y tapetes
  'estadio:led': ['mastercard', 'valla'], 'estadio:led-norte': ['envia', 'valla'],
  'estadio:valla-n-1': ['mastercard', 'valla'], 'estadio:valla-n-2': ['envia', 'valla'], 'estadio:valla-n-3': ['bolivariano', 'valla'], 'estadio:valla-n-5': ['kgm', 'valla'],
  'estadio:valla-n-6': ['inter', 'valla'], 'estadio:valla-n-7': ['tada', 'valla'],
  'estadio:valla-s-2': ['mastercard', 'valla'], 'estadio:valla-s-3': ['tada', 'valla'], 'estadio:valla-s-4': ['envia', 'valla'], 'estadio:valla-s-6': ['bolivariano', 'valla'], 'estadio:valla-s-7': ['inter', 'valla'],
  'estadio:valla-or-1': ['mastercard', 'valla'], 'estadio:valla-or-2': ['mastercard', 'valla'], 'estadio:valla-or-4': ['envia', 'valla'],
  'estadio:valla-or-6': ['bolivariano', 'valla'], 'estadio:valla-or-7': ['inter', 'valla'], 'estadio:valla-or-9': ['kgm', 'valla'],
  'estadio:tapete-1': ['mastercard', 'tapete'], 'estadio:tapete-2': ['kgm', 'tapete'], 'estadio:tapete-3': ['envia', 'tapete'],
};
if (datos.ejemplos !== EJEMPLOS_V) {
  // quita los ejemplos viejos (los de la versión 1 usaban logos 'ej:escudo' / 'ej:mastercard' o solo texto del Inter) sin tocar lo que puso el usuario
  const VIEJOS = new Set(['ej:escudo', 'ej:mastercard']);
  for (const [k, p] of Object.entries(datos.espacios)) if (p.ejemplo || VIEJOS.has(p.logo) || (!p.logo && ['INTER BOGOTÁ', 'INTERBOGOTA.COM'].includes(p.marca))) delete datos.espacios[k];
  // hasta la versión 4 la sede tenía una sola malla por cancha (valla-1-3): lo que puso el usuario pasa a la de la gradería
  for (const k of Object.keys(datos.espacios)) if (idNuevo(k) !== k) { datos.espacios[idNuevo(k)] ??= datos.espacios[k]; delete datos.espacios[k]; }
  for (const [k, [m, f]] of Object.entries(EJEMPLOS)) if (!(k in datos.espacios)) { datos.espacios[k] = ej(m, f); datos.logos[`ej:${m}-${f}`] = `media/vallas/${f === 'lona' ? `lona-${m}` : `${m}-${f}`}.png`; }
  datos.ejemplos = EJEMPLOS_V; guardar();
}

// valla-1-3 (una malla por cancha) → valla-1-g-3 (dos mallas)
export function idNuevo(id) { return id.replace(/(^|:)valla-(\d)-(\d)$/, '$1valla-$2-g-$3'); }
function leer() {
  try { const d = JSON.parse(localStorage.getItem(CLAVE)); if (d?.espacios && d?.logos) return d; } catch { /* nada guardado */ }
  return { espacios: {}, logos: {} };
}
function guardar() {
  // los logos que ya nadie usa se borran
  const usados = new Set(Object.values(datos.espacios).map((p) => p.logo).filter(Boolean));
  for (const k of Object.keys(datos.logos)) if (!usados.has(k)) delete datos.logos[k];
  try { localStorage.setItem(CLAVE, JSON.stringify(datos)); return true; } catch { return false; }
}
const huella = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i += 7) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return 'l' + (h >>> 0).toString(36) + s.length.toString(36); };

// devuelve el patrocinio listo para pintar (con el logo como dataURL) o null
export function de(seccion, id) {
  const p = datos.espacios[`${seccion}:${id}`]; if (!p) return null;
  return { ...p, logo: p.logo ? datos.logos[p.logo] || null : null };
}
export function todos(seccion) {
  return Object.keys(datos.espacios).filter((k) => k.startsWith(seccion + ':')).map((k) => [k.slice(seccion.length + 1), de(seccion, k.slice(seccion.length + 1))]);
}
// poner(seccion, ids, patrocinio | null): asigna (o libera) uno o varios espacios a la vez
export function poner(seccion, ids, p) {
  let logo = null;
  if (p?.logo) { logo = huella(p.logo); datos.logos[logo] = p.logo; }
  for (const id of [].concat(ids)) {
    if (p && (p.marca || p.logo)) datos.espacios[`${seccion}:${id}`] = { marca: (p.marca || '').trim(), fondo: p.fondo, texto: p.texto, logo, ...(p.lleno && logo ? { lleno: true } : {}) };
    else delete datos.espacios[`${seccion}:${id}`];
  }
  const ok = guardar();
  oyentes.forEach((f) => f(seccion, [].concat(ids)));
  return ok;
}
// marcas ya usadas en la sección (para volver a ponerlas con un clic)
export function recientes() {
  const vistos = new Map();
  for (const p of Object.values(datos.espacios)) {
    const k = `${p.marca}|${p.fondo}|${p.texto}|${p.logo}|${!!p.lleno}`;
    if (!vistos.has(k)) vistos.set(k, { ...p, logo: p.logo ? datos.logos[p.logo] || null : null });
  }
  return [...vistos.values()].slice(-8);
}
// la marca del visitante: una sola, para verla en todos los espacios libres
const CLAVE_M = 'espacios-inter:mimarca:v1';
let mia = (() => { try { return JSON.parse(localStorage.getItem(CLAVE_M)); } catch { return null; } })();
export const miMarca = () => mia;
export function ponerMiMarca(p) { mia = p; try { if (p) localStorage.setItem(CLAVE_M, JSON.stringify(p)); else localStorage.removeItem(CLAVE_M); return true; } catch { return false; } }
export const alCambiar = (f) => oyentes.add(f);

// achica el logo subido (máx. 512 px) y lo deja como PNG en dataURL
export function leerLogo(archivo) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(archivo), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 512 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      ok(c.toDataURL('image/png'));
    };
    im.onerror = () => { URL.revokeObjectURL(url); mal(new Error('No se pudo leer la imagen')); };
    im.src = url;
  });
}
