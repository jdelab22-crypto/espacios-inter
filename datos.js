// Espacios del Inter para marcas: la sede y el Metropolitano de Techo, como un árbol de lugares.
// Cada nodo: nombre, ante (línea corta), vista (cámara de la maqueta 3D; por defecto la del propio id),
// hijos (lo que se puede escoger desde ahí) y, si tiene, ficha con texto, ideas y datos;
// interior (opcional): imágenes generadas que se muestran al llegar, como si se entrara al lugar.
// Los ids de los espacios publicitarios (valla-…, led, dummy-…) son los mismos de las escenas 3D.
// "Por confirmar" = falta validarlo con el club. Las ideas de "Para marcas" son para conversar, no inventario cerrado.

// interior: imágenes generadas con IA que se ven al llegar al lugar (después del vuelo), en vez de fotos reales
// superficies: paredes, columnas, tableros o piso donde se puede pintar una marca. q = las 4 esquinas
// (arriba-izq, arriba-der, abajo-der, abajo-izq) en % de la imagen; la marca se dibuja en perspectiva.
// enlaces: puntos de la imagen que llevan a otra imagen del mismo lugar (recorrer el gimnasio).
const SUPERFICIES = {
  'gimnasio-1': [
    { id: 'columna-izq', nombre: 'Columna izquierda', medida: 'Vinilo · 1 × 3 m', q: [[21.8, 22], [27.8, 22], [27.8, 48], [21.8, 48]] },
    { id: 'columna-der', nombre: 'Columna derecha', medida: 'Vinilo · 1 × 3 m', q: [[70.2, 22], [76, 22], [76, 48], [70.2, 48]] },
    { id: 'pared-fondo', nombre: 'Pared del fondo', medida: 'Pendón · 6 × 1,5 m', q: [[43.6, 33.6], [54, 33.6], [54, 38.2], [43.6, 38.2]] },
    { id: 'pista', nombre: 'Logo en la pista', medida: 'Césped · 4 × 6 m', q: [[42, 60], [56, 60], [66, 84], [33.5, 84]], piso: true },
  ],
  'gimnasio-2': [
    { id: 'pared-fondo', nombre: 'Pared del fondo', medida: 'Pendón · 8 × 2 m', q: [[52.6, 30.4], [71, 30.4], [71, 37.8], [52.6, 37.8]] },
    { id: 'columna-ladrillo', nombre: 'Columna de ladrillo', medida: 'Vinilo · 1 × 3 m', q: [[24.2, 33], [29.8, 32.4], [29.8, 57.6], [24.2, 59.6]] },
    { id: 'cesped', nombre: 'Logo en el césped', medida: 'Césped · 3 × 3 m', q: [[60, 64], [76, 64], [80.5, 82], [58, 82]], piso: true },
  ],
  'estadio-comidas': [
    { id: 'tablero-1', nombre: 'Tablero 1', medida: 'Caja de luz · 2 × 1 m', q: [[20.4, 31.1], [29.4, 30.4], [29.4, 39.4], [20.4, 40.2]] },
    { id: 'tablero-2', nombre: 'Tablero 2', medida: 'Caja de luz · 3 × 1 m', q: [[34.6, 27.6], [47.8, 26.7], [47.8, 38.5], [34.6, 39.1]] },
    { id: 'tablero-3', nombre: 'Tablero grande', medida: 'Caja de luz · 6 × 1,5 m', q: [[58.3, 24.6], [84.2, 18.6], [84.2, 32], [58.3, 35.4]] },
    { id: 'muro', nombre: 'Muro de ladrillo', medida: 'Vinilo · 8 × 1 m', q: [[19, 63], [50, 65], [50, 77], [19, 70]] },
  ],
  'estadio-pantalla': [
    { id: 'pantalla', nombre: 'Pantalla', medida: 'Pauta en video', q: [[41.8, 38.5], [55.1, 34.6], [55.2, 49.6], [41.8, 52.3]] },
  ],
  'estadio-accesos': [
    { id: 'taquillas', nombre: 'Taquillas', medida: 'Vinilo · 6 × 0,8 m', q: [[58.2, 57], [67.6, 57.2], [67.6, 60.6], [58.2, 60.4]] },
    { id: 'plaza', nombre: 'Logo en la plaza', medida: 'Piso · 8 × 4 m', q: [[43, 66], [61, 66], [65, 76], [39, 76]], piso: true },
  ],
};
const ENLACES = {
  'gimnasio-1': [{ a: 1, x: 47.5, y: 46, texto: 'Ir al fondo: zona de fuerza' }],
  'gimnasio-2': [{ a: 0, x: 62, y: 44, texto: 'Volver a la nave' }],
};
// copia: el mismo archivo con otro nombre, para que sus superficies sean espacios aparte (las tiendas del norte)
const I = (archivo, pie = '', zona = '', nombre = archivo) => ({ src: `media/interiores/${archivo}.jpg`, pie, zona, nombre, superficies: SUPERFICIES[archivo] || [], enlaces: ENLACES[archivo] || [] });

// ---------- sede
// fotos reales de dron (no IA) de los edificios, en el orden en que el dron le da la vuelta: con "vuelta" se
// arrastra para pasar de una toma a la siguiente y se acerca con la rueda o pellizcando
const F = (archivo, pie, zona) => ({ src: `media/sede/${archivo}.jpg`, pie, zona, nombre: archivo, superficies: [], enlaces: [] });
const CANCHAS_SEDE = {
  1: { texto: 'La primera cancha, justo al frente del edificio administrativo.' },
  2: { texto: 'Cancha de trabajo táctico y físico, con carpas en el fondo.' },
  3: { texto: 'Cancha de fútbol 11 para el trabajo diario.' },
  4: { texto: 'Cancha de fútbol 11 para el trabajo diario, después de la 3.' },
  5: { texto: 'La cancha más lejana de los edificios.' },
};
const sede = {
  general: {
    nombre: 'La Sede', ante: '01 — Sede deportiva', titulo: 'Donde se entrena el Inter',
    texto: 'Un solo frente de edificios —administrativo, gimnasio y gradería— y al frente las 5 canchas en fila. Cada una tiene malla detrás de los dos arcos, con 8 vallas por malla: 80 en total.',
    corto: 'Tres edificios y cinco canchas, con 8 vallas detrás de cada arco. Escoge un lugar.',
    hijos: ['administrativa', 'gimnasio', 'graderia', 'canchas'],
  },
  administrativa: {
    nombre: 'Administrativa', ante: 'Edificio del club', padre: 'general', vuelta: true,
    interior: [
      F('administrativo', 'La entrada con el escudo y el toldo verde', 'Entrada'),
      F('administrativo-2', 'La fachada completa, con el gimnasio detrás', 'Fachada'),
      F('portada', 'Desde el prado del frente', 'Frente'),
      F('administrativo-3', 'El costado del toldo, hacia el gimnasio', 'Costado'),
    ],
    ficha: {
      texto: 'La casa del club y lo primero que ve cualquier visita: recepción, oficinas y cocina del plantel. Jugadores, prensa, aliados y familias de la academia llegan por este sendero.',
      marcas: ['Marca en la fachada junto al escudo', 'Muro de patrocinadores en la recepción', 'Sala de juntas con nombre de marca', 'Alimentación o hidratación oficial del plantel'],
      datos: [['Uso', 'Diario']],
    },
  },
  gimnasio: {
    nombre: 'Gimnasio', ante: 'Nave larga · pista de césped', padre: 'general',
    interior: [I('gimnasio-1', 'Pista de césped, bicicletas y trotadoras junto al ventanal', 'La nave'), I('gimnasio-2', 'Al fondo del gimnasio: racks, máquinas y mancuernas bajo el techo de madera', 'Zona de fuerza · al fondo')],
    ficha: {
      texto: 'Preparación física del primer equipo en una nave larga: pista de césped sintético al centro, piso de madera, bicicletas y trotadoras junto al ventanal y zona de fuerza al fondo.',
      marcas: ['Naming del gimnasio', 'Equipos y suplementos de marca', 'Contenido de entrenamiento para redes'],
      datos: [['Uso', 'Diario · primer equipo']],
    },
  },
  graderia: {
    nombre: 'Gradería', ante: 'INTER BOGOTÁ · vestuarios y balcón', padre: 'general', vuelta: true,
    interior: [
      F('graderia-2', 'El edificio completo desde la canchita', 'Completa'),
      F('graderia-3', 'El rótulo INTER BOGOTÁ y el balcón', 'Rótulo'),
      F('graderia', 'Balcón y vestuarios, hacia el oriente', 'Balcón'),
    ],
    ficha: {
      texto: 'Edificio de dos pisos con el nombre del club: vestuarios abajo y balcón arriba. La franja negra con INTER BOGOTÁ sale de fondo en entrenamientos y fotos de prensa.',
      marcas: ['Marca junto al rótulo INTER BOGOTÁ', 'Lonas en la baranda del balcón', 'Branding de vestuarios y kits de recuperación'],
      datos: [['Pisos', '2']],
    },
  },
  canchas: {
    nombre: 'Canchas', ante: '5 canchas · 80 vallas', padre: 'general',
    texto: 'Cinco canchas de fútbol 11 al frente de los edificios, paralelas a ellos y en fila hacia el frente: la 1 frente al administrativo y cada una más lejos. Detrás de los dos arcos hay malla alta, con 8 vallas de marca en cada una.',
    hijos: ['cancha-1', 'cancha-2', 'cancha-3', 'cancha-4', 'cancha-5'],
  },
};
// cada cancha tiene dos mallas (una detrás de cada arco): 'a' del lado del administrativo y 'g' del lado de la gradería.
// En cada malla hay 11 lonas: 8 para marcas (4 a cada lado) y las 3 del centro, que son del club.
const LADOS = { a: ['Lado administrativo', 'del lado del administrativo'], g: ['Lado gradería', 'del lado de la gradería'] };
for (const n of [1, 2, 3, 4, 5]) {
  const c = CANCHAS_SEDE[n];
  sede['cancha-' + n] = {
    nombre: 'Cancha ' + n, ante: '16 vallas · 8 detrás de cada arco', padre: 'canchas',
    texto: `${c.texto} Tiene malla alta detrás de los dos arcos, con 8 vallas de marca en cada una.`,
    hijos: Object.keys(LADOS).map((l) => `malla-${n}-${l}`),
    ficha: { texto: c.texto, marcas: ['16 vallas: 8 detrás de cada arco', 'Carpas y banderines de marca en entrenamientos', 'Visitas de clientes a un entrenamiento'], datos: [['Tipo', 'Fútbol 11'], ['Vallas', '16 de 6 × 2,5 m'], ['Medidas', 'Por confirmar']] },
  };
  for (const [l, [lado, delLado]] of Object.entries(LADOS)) {
    sede[`malla-${n}-${l}`] = {
      nombre: lado, enLista: `Cancha ${n} · ${lado.toLowerCase()}`, ante: `Cancha ${n} · 8 vallas de 6 × 2,5 m`, padre: 'cancha-' + n, publicidad: 'valla',
      texto: `La malla detrás del arco de la cancha ${n}, ${delLado}: 8 vallas de marca, 4 a cada lado, con el nombre y el escudo del club al centro.`,
      hijos: [1, 2, 3, 4, 5, 6, 7, 8].map((k) => `valla-${n}-${l}-${k}`),
    };
    for (let k = 1; k <= 8; k++) sede[`valla-${n}-${l}-${k}`] = {
      nombre: `Valla ${n}${l.toUpperCase()}.${k}`, ante: `Cancha ${n} · ${lado.toLowerCase()} · 6 × 2,5 m`, padre: `malla-${n}-${l}`, publicidad: 'valla',
      ficha: {
        vacia: 'Espacio disponible',
        texto: `Lona de 6 × 2,5 m en lo alto de la malla, detrás del arco de la cancha ${n}, ${delLado}. Fondo blanco con el logo en negro, como todas las de la sede. Se ve en cada entrenamiento y en el contenido del club.`,
        marcas: ['Lona blanca con tu logo en negro', 'De fondo en entrenamientos, fotos y videos', 'Se puede tomar sola, por malla (8) o por cancha (16)'],
        datos: [['Medida', '6 × 2,5 m (por confirmar)'], ['Ubicación', `Cancha ${n} · ${lado.toLowerCase()} · ${k} de 8`], ['Estado', 'Disponible']],
      },
    };
  }
}

// ---------- estadio
const estadio = {
  general: {
    nombre: 'El Estadio', ante: '02 — Metropolitano de Techo', titulo: 'La casa del Inter en partido', vista: 'completo',
    texto: 'LED de 90 m frente a la cámara de TV y LED detrás de los dos arcos, vallas en la Oriental y en los fondos, tapetes junto a los arcos y dummies en las esquinas. Escoge una tribuna o un espacio.',
    corto: 'LED frente a la cámara de TV, vallas, tapetes y dummies. Escoge una tribuna o un espacio.',
    hijos: ['publicidad', 'occidental-norte', 'occidental-sur', 'oriental', 'norte', 'pantalla'],
  },
  publicidad: {
    nombre: 'Publicidad en cancha', ante: 'LED, vallas, tapetes y dummies', padre: 'general', vista: 'completo',
    texto: 'Todo lo que sale en la transmisión: la LED del costado oriental y la de cada fondo, las vallas de la Oriental y de los fondos, los tapetes junto a los arcos y los dummies de las esquinas orientales.',
    hijos: ['led', 'led-norte', 'led-sur', 'vallas-oriental', 'fondo-norte', 'fondo-sur', 'tapetes', 'dummies'],
  },
  led: {
    nombre: 'LED oriental', ante: '90 m · costado oriental', padre: 'publicidad', publicidad: 'led', vista: 'tv',
    ficha: {
      texto: 'Línea de LED a lo largo de la banda oriental, justo lo que muestra la cámara principal de TV desde la Occidental. Se vende por minutos o por rotación durante el partido.',
      marcas: ['Pauta por minutos o rotación', 'Momentos patrocinados: gol, cambio, minuto 90', 'Visible en TV, streaming y fotos de prensa'],
      datos: [['Largo', '90 m'], ['Ubicación', 'Banda oriental'], ['Estado', 'Por confirmar con el estadio']],
    },
  },
  'led-norte': {
    nombre: 'LED fondo norte', ante: '60 m · detrás del arco norte', padre: 'publicidad', publicidad: 'led',
    ficha: {
      vacia: 'Espacio disponible',
      texto: 'Línea de LED detrás del arco norte, por detrás de las vallas fijas: sale en cada jugada de ataque y en cada gol a ese arco.',
      marcas: ['Pauta por minutos o rotación', 'Mensaje en el gol', 'Se puede tomar con el fondo norte completo'],
      datos: [['Largo', '60 m (por confirmar)'], ['Ubicación', 'Detrás del arco norte'], ['Estado', 'Disponible']],
    },
  },
  'led-sur': {
    nombre: 'LED fondo sur', ante: '60 m · detrás del arco sur', padre: 'publicidad', publicidad: 'led',
    ficha: {
      vacia: 'Espacio disponible',
      texto: 'Línea de LED detrás del arco sur, por detrás de las vallas fijas y delante del muro verde.',
      marcas: ['Pauta por minutos o rotación', 'Mensaje en el gol', 'Se puede tomar con el fondo sur completo'],
      datos: [['Largo', '60 m (por confirmar)'], ['Ubicación', 'Detrás del arco sur'], ['Estado', 'Disponible']],
    },
  },
  'vallas-oriental': {
    nombre: 'Vallas Oriental', ante: '10 vallas en la malla', padre: 'publicidad', publicidad: 'valla',
    texto: 'En la malla del frente de la tribuna Oriental, al fondo de la toma principal de TV: 10 vallas de 8 × 1,2 m, de norte a sur.',
    hijos: Array.from({ length: 10 }, (_, k) => `valla-or-${k + 1}`),
  },
  'fondo-norte': {
    nombre: 'Vallas fondo norte', ante: '8 vallas de 6 × 1 m', padre: 'publicidad', publicidad: 'valla',
    texto: 'Detrás del arco norte, delante de la tribuna Norte: salen en cada jugada de ataque a ese arco.',
    hijos: Array.from({ length: 8 }, (_, k) => `valla-n-${k + 1}`),
  },
  'fondo-sur': {
    nombre: 'Vallas fondo sur', ante: '8 vallas de 6 × 1 m', padre: 'publicidad', publicidad: 'valla',
    texto: 'Detrás del arco sur, con el muro verde de fondo.',
    hijos: Array.from({ length: 8 }, (_, k) => `valla-s-${k + 1}`),
  },
  tapetes: {
    nombre: 'Tapetes', ante: '4 tapetes junto a los arcos', padre: 'publicidad', publicidad: 'tapete',
    texto: 'Tapetes con marca en el gramado, a cada lado de los dos arcos: salen en goles, tiros de esquina y saques de arco.',
    hijos: ['tapete-1', 'tapete-2', 'tapete-3', 'tapete-4'],
  },
  dummies: {
    nombre: 'Dummies', ante: '2 en las esquinas orientales', padre: 'publicidad', publicidad: 'dummy',
    texto: 'En las dos esquinas del costado oriental, donde más se ponen: girados hacia la cámara principal, desde la TV se ven como letras en pie.',
    hijos: ['dummy-1', 'dummy-2'],
  },
  'occidental-norte': {
    nombre: 'Occidental Norte', ante: 'Zona VIP y comidas', padre: 'general',
    texto: 'La tribuna local bajo el techo de concreto: arriba la zona VIP (hoy Mastercard) y abajo las tiendas de comida.',
    hijos: ['zona-vip', 'comidas-norte'],
  },
  'zona-vip': {
    nombre: 'Zona VIP', ante: 'Hoy Mastercard', padre: 'occidental-norte',
    ficha: {
      texto: 'La zona VIP del estadio, en la Occidental Norte bajo el techo de concreto. Hoy es de Mastercard.',
      marcas: ['Naming de la zona VIP', 'Hospitality para clientes en día de partido', 'Lonas en el antepecho de la bandeja'],
      datos: [['Techo', 'Sí'], ['Hoy', 'Mastercard']],
    },
  },
  'occidental-sur': {
    nombre: 'Occidental Sur', ante: 'Comidas y accesos', padre: 'general',
    texto: 'Bajo la lona blanca de la Occidental Sur no hay vallas: están las tiendas de comida y, por fuera, la fachada con las puertas.',
    hijos: ['comidas-sur', 'accesos'],
  },
  oriental: {
    nombre: 'Oriental', ante: 'De frente a la cámara de TV', padre: 'general',
    ficha: {
      texto: 'Todo el costado oriental, a cielo abierto: es el fondo de la toma principal de TV. Hoy dice IDRD con sillas rojas. En sus esquinas van los dummies y en su malla, 10 vallas.',
      marcas: ['Mensaje escrito con sillas (como hoy IDRD)', 'Vallas en la malla del frente', 'Tifo o mosaico patrocinado'],
      datos: [['Techo', 'No'], ['Visibilidad', 'Alta en TV']],
    },
  },
  norte: {
    nombre: 'Norte', ante: 'Detrás del arco norte', padre: 'general',
    ficha: {
      texto: 'La tribuna que queda detrás de cada gol al arco norte.',
      marcas: ['Lona detrás del arco (sale en cada gol)', 'Sector familiar con nombre de marca', 'Vallas del fondo norte delante'],
      datos: [['Techo', 'No']],
    },
  },
  'comidas-sur': {
    nombre: 'Zona de comidas sur', ante: 'Tiendas bajo la tribuna', padre: 'occidental-sur', vista: 'occidental-sur',
    interior: [I('estadio-comidas', 'Tiendas de comida bajo la Occidental Sur')],
    ficha: {
      texto: 'Bajo la lona blanca de la Occidental Sur no hay más espacios: lo que hay son las tiendas de comida y bebida, con sus tableros.',
      marcas: ['Tableros de las tiendas', 'Bebida o comida oficial del estadio', 'Branding de barras y neveras'],
      datos: [['Tableros', '3 y un muro']],
    },
  },
  'comidas-norte': {
    nombre: 'Zona de comidas norte', ante: 'Tiendas bajo la tribuna', padre: 'occidental-norte', vista: 'occidental-norte',
    interior: [I('estadio-comidas', 'Tiendas de comida de la Occidental Norte (imagen de referencia)', '', 'estadio-comidas-norte')],
    ficha: {
      texto: 'Las tiendas de comida bajo la Occidental Norte, con tableros para los tableritos de marca, como las del sur.',
      marcas: ['Tableros de las tiendas', 'Bebida o comida oficial del estadio', 'Sampling en filas'],
      datos: [['Tableros', 'Por confirmar']],
    },
  },
  pantalla: {
    nombre: 'Pantalla', ante: 'Torre doble · esquina nororiental', padre: 'general',
    interior: [I('estadio-pantalla', 'La pantalla en la torre doble de la esquina')],
    ficha: {
      texto: 'Marcador y repeticiones para todo el estadio. En esa esquina no hay gradas: solo la torre.',
      marcas: ['Pauta en la pantalla durante el partido', 'Gol, cambio o figura del partido patrocinados'],
      datos: [['Ubicación', 'Esquina NE']],
    },
  },
  accesos: {
    nombre: 'Accesos', ante: 'Fachada, puertas y taquillas', padre: 'occidental-sur', vista: 'occidental-sur',
    interior: [I('estadio-accesos', 'Fachada de vidrio, marquesina y puertas')],
    ficha: {
      texto: 'Por aquí llega todo el público: fachada de vidrio, marquesina y puertas sobre la Transversal 71D.',
      marcas: ['Lonas en la fachada de vidrio', 'Puerta con nombre de marca', 'Sampling en filas de ingreso'],
      datos: [['Dirección', 'Transv. 71D No. 2A-26']],
    },
  },
};
for (let k = 1; k <= 10; k++) {
  estadio[`valla-or-${k}`] = {
    nombre: `Valla OR${k}`, ante: 'Malla de la Oriental · 8 × 1,2 m', padre: 'vallas-oriental', publicidad: 'valla',
    ficha: {
      vacia: 'Espacio disponible',
      texto: `Valla en la malla del frente de la tribuna Oriental, posición ${k} de 10 (de norte a sur). Queda al fondo de la toma principal de TV.`,
      marcas: ['Sale en toda la transmisión', 'Se puede tomar sola o varias seguidas'],
      datos: [['Medida', '8 × 1,2 m (por confirmar)'], ['Ubicación', `Oriental · ${k} de 10`], ['Estado', 'Disponible']],
    },
  };
}
for (const [l, nombre, fondo] of [['n', 'norte', 'fondo-norte'], ['s', 'sur', 'fondo-sur']]) for (let k = 1; k <= 8; k++) {
  estadio[`valla-${l}-${k}`] = {
    nombre: `Valla ${l.toUpperCase()}${k}`, ante: `Fondo ${nombre} · 6 × 1 m`, padre: fondo, publicidad: 'valla',
    ficha: {
      vacia: 'Espacio disponible',
      texto: `Valla fija de 6 × 1 m detrás del arco ${nombre}, posición ${k} de 8 (de occidente a oriente).`,
      marcas: ['Sale en cada jugada de ataque a ese arco', 'Se puede tomar sola o el fondo completo'],
      datos: [['Medida', '6 × 1 m'], ['Ubicación', `Fondo ${nombre} · ${k}`], ['Estado', 'Disponible']],
    },
  };
}
for (let k = 1; k <= 4; k++) {
  const arco = k <= 2 ? 'norte' : 'sur';
  estadio[`tapete-${k}`] = {
    nombre: `Tapete ${k}`, ante: `Arco ${arco} · 9 × 3 m`, padre: 'tapetes', publicidad: 'tapete',
    ficha: {
      vacia: 'Espacio disponible',
      texto: `Tapete con marca de 9 × 3 m en el gramado, a un lado del arco ${arco}.`,
      marcas: ['Sale en goles, tiros de esquina y saques de arco', 'Se puede tomar solo o los cuatro'],
      datos: [['Medida', '9 × 3 m (por confirmar)'], ['Estado', 'Disponible']],
    },
  };
}
for (const [k, esquina] of [[1, 'nororiental'], [2, 'suroriental']]) {
  estadio[`dummy-${k}`] = {
    nombre: `Dummy ${k}`, ante: `Esquina ${esquina} · 9 × 3 m`, padre: 'dummies', publicidad: 'dummy',
    ficha: {
      vacia: 'Espacio disponible',
      texto: `Dummy (tapete 3D) de 9 × 3 m en la esquina ${esquina} de la cancha, girado hacia la cámara principal.`,
      marcas: ['Desde la TV se ve en pie', 'Las esquinas orientales son donde más se ponen'],
      datos: [['Medida', '9 × 3 m (por confirmar)'], ['Estado', 'Disponible']],
    },
  };
}

export const SECCIONES = {
  sede: {
    nombre: 'La Sede', escena: './sede-3d/escena.js', nodos: sede,
    nota: 'Sede modelada en 3D con los videos de dron. El administrativo y la gradería se ven con fotos reales de dron; el interior del gimnasio es una recreación con IA. Las vallas con marca son un ejemplo. La distribución es aproximada hasta tener el plano.',
  },
  estadio: {
    nombre: 'El Estadio', escena: './estadio/escena.js', nodos: estadio,
    nota: 'Estadio modelado en 3D desde el satélite y vestido con imágenes generadas con IA (también comidas y accesos). Ubicación y medidas de vallas, LED, tapetes y dummies: referencia comercial, por confirmar con el estadio.',
  },
};
