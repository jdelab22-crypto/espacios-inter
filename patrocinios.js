// Patrocinios asignados a cada espacio (paneles 3D y superficies de los interiores).
// Se guardan en este navegador (localStorage): clave "seccion:id" → { marca, fondo, texto, logo }.
// Los logos van aparte, una sola vez cada uno, para no llenar el almacenamiento al aplicar a un grupo.
const CLAVE = 'espacios-inter:patrocinios:v1';
let datos = leer();
const oyentes = new Set();

// Ejemplo para que la maqueta se vea real: algunas vallas ya con marcas del Inter y de Mastercard, las demás libres.
// Se siembran una sola vez por navegador (EJEMPLOS_V); después se cambian o se liberan como cualquier otra.
const EJEMPLOS_V = 1;
const LOGOS_EJEMPLO = { 'ej:escudo': 'media/marcas/escudo-inter.png', 'ej:mastercard': 'media/marcas/mastercard.svg' };
const MARCAS = {
  escudo: { marca: 'Inter de Bogotá', fondo: '#000000', texto: '#e9cea9', logo: 'ej:escudo' },
  mc: { marca: 'Mastercard', fondo: '#000000', texto: '#ffffff', logo: 'ej:mastercard' },
  mcBlanco: { marca: 'Mastercard', fondo: '#ffffff', texto: '#111111', logo: 'ej:mastercard' },
  inter: { marca: 'INTER BOGOTÁ', fondo: '#000000', texto: '#e9cea9', logo: null },
  web: { marca: 'INTERBOGOTA.COM', fondo: '#e9cea9', texto: '#000000', logo: null },
};
const EJEMPLOS = {
  'sede:valla-1-1': 'escudo', 'sede:valla-1-2': 'mc', 'sede:valla-1-4': 'mcBlanco', 'sede:valla-1-6': 'inter',
  'sede:valla-2-1': 'mc', 'sede:valla-2-3': 'escudo', 'sede:valla-3-2': 'web', 'sede:valla-3-5': 'mc',
  'estadio:valla-n-1': 'mc', 'estadio:valla-n-2': 'escudo', 'estadio:valla-n-4': 'web', 'estadio:valla-n-5': 'mc', 'estadio:valla-n-7': 'inter',
  'estadio:valla-s-2': 'mcBlanco', 'estadio:valla-s-3': 'escudo', 'estadio:valla-s-6': 'mc',
  'estadio:tapete-1': 'mc', 'estadio:tapete-3': 'escudo',
};
if (datos.ejemplos !== EJEMPLOS_V) {
  for (const [k, m] of Object.entries(EJEMPLOS)) if (!(k in datos.espacios)) datos.espacios[k] = { ...MARCAS[m] };
  Object.assign(datos.logos, LOGOS_EJEMPLO); datos.ejemplos = EJEMPLOS_V; guardar();
}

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
    if (p && (p.marca || p.logo)) datos.espacios[`${seccion}:${id}`] = { marca: (p.marca || '').trim(), fondo: p.fondo, texto: p.texto, logo };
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
    const k = `${p.marca}|${p.fondo}|${p.texto}|${p.logo}`;
    if (!vistos.has(k)) vistos.set(k, { ...p, logo: p.logo ? datos.logos[p.logo] || null : null });
  }
  return [...vistos.values()].slice(-8);
}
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
