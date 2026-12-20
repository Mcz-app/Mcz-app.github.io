// ==========================================
// guia-qr.js — HAZ CRECER TU CONSULTORIO
// El QR de cada dentista se genera solo desde su número
// conectado, con su marca de canal; no hay botón de generar.
// Los botones son para usarlo: imprimir, descargar, copiar,
// compartir. Sin vínculo real no hay QR listo.
// ==========================================
import { supabase } from './config.js';
import { obtenerClinicaId } from './clinica.js';

const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CANALES_QR = [
  { id: 'pared', etiqueta: 'Pared', frase: 'vi su letrero en la pared',
    uso: 'Imprime este QR para la pared de la calle.', accion: 'imprimir' },
  { id: 'escritorio', etiqueta: 'Escritorio', frase: 'vi el QR en su escritorio',
    uso: 'Imprime este QR para escritorio y recepción.', accion: 'imprimir' },
  { id: 'tarjetas', etiqueta: 'Tarjetas', frase: 'vi su tarjeta de presentación',
    uso: 'Este QR va atrás de tus tarjetas de presentación.', accion: 'descargar' },
  { id: 'redes', etiqueta: 'Redes sociales', frase: 'los vi en redes sociales',
    uso: 'Este enlace va en la biografía y publicaciones de tus redes.', accion: 'compartir' },
  { id: 'publicidad', etiqueta: 'Publicidad', frase: 'vi su publicidad',
    uso: 'Este enlace va en volantes y anuncios.', accion: 'compartir' },
  { id: 'directo', etiqueta: 'Directo', frase: '',
    uso: 'Enlace general, sin canal: para compartir directo por WhatsApp.', accion: 'copiar' },
];

export function inicializarGuiaQr() {
  if (document.getElementById('panel-guia-qr')) return;
  const seccion = document.createElement('section');
  seccion.id = 'panel-guia-qr';
  seccion.className = 'panel-section hidden p-4 md:p-6';
  seccion.innerHTML = `
    <div class="bg-white rounded-2xl shadow p-5 md:p-6 max-w-3xl">
      <h2 class="text-xl font-bold text-sky-800 mb-1">Haz crecer tu consultorio</h2>
      <p class="text-sm text-slate-500 mb-4">Tu bot agenda solo. Aquí aprendes a mandarle pacientes.</p>
      <div id="guia-qr-aviso"></div>
      <div class="tabs-deslizantes mb-5">
        ${[['qr', 'Mi QR y enlace'], ['mensajes', 'Mensajes listos'],
           ['plan', 'Plan de 7 días'], ['huecos', 'Llena tus huecos']].map(([id, titulo], i) => `
          <button data-guia-tab="${id}"
            class="px-4 py-2 rounded-full text-sm font-semibold ${i === 0 ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600'}">${titulo}</button>`).join('')}
      </div>
      <div data-guia-cuerpo="qr" class="text-slate-700">
        <div class="mt-4 bg-sky-50 border border-sky-200 rounded-xl p-4">
          <div class="font-bold mb-1">Tu enlace y tu QR por canal</div>
          <p class="text-sm text-slate-600 mb-3">Cada QR lleva su marca: así sabrás en <strong>Resultados</strong> de dónde llega cada paciente, sin capturar nada a mano.</p>
          <div class="tabs-deslizantes mb-3" id="guia-qr-canales"></div>
          <div id="guia-qr-enlace" class="text-sm text-slate-600">Cargando tu número…</div>
          <img id="guia-qr-imagen" alt="QR de tu consultorio" class="mt-3 w-44 h-44 bg-white p-2 rounded-lg border hidden">
          <div id="guia-qr-uso" class="text-sm text-slate-500 mt-2"></div>
          <div id="guia-qr-acciones" class="flex flex-wrap gap-2 mt-3"></div>
        </div>
      </div>
      <div data-guia-cuerpo="mensajes" class="hidden text-slate-700">
        <p class="mb-3">Textos ya escritos, con tu enlace puesto. Solo copia y pega.</p>
        <div id="crecer-mensajes" class="space-y-3">Cargando tus mensajes…</div>
      </div>
      <div data-guia-cuerpo="plan" class="hidden text-slate-700">
        <p class="mb-3">Qué hacer cada día de tu primera semana para que entren las primeras citas, sin spam.</p>
        <div id="crecer-plan" class="space-y-2"></div>
      </div>
      <div data-guia-cuerpo="huecos" class="hidden text-slate-700">
        <div id="crecer-problema" class="text-base text-slate-700">Revisando tu agenda de esta semana…</div>
        <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 mt-4">
          <div class="text-sm font-bold text-emerald-800 mb-2">Tu bot les escribe así:</div>
          <div class="bg-white rounded-xl p-3 text-sm text-slate-800 shadow max-w-md" id="crecer-mensaje-bot">
            Hola, soy de tu consultorio. Esta semana tenemos horarios libres para tu limpieza. ¿Quieres que te agende?
          </div>
          <p class="text-sm text-slate-600 mt-3">El paciente responde, elige horario y la cita aparece en tu agenda.</p>
        </div>
        <button type="button" id="crecer-ver-planes" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-5 py-2.5 rounded-lg mt-4">Ver cómo funciona</button>
        <div id="crecer-planes" class="hidden mt-6">
          <div class="text-lg font-bold text-sky-800">Elige cómo quieres crecer</div>
          <p class="text-sm text-slate-500 mb-4">Todo dentro de tu panel. Sin salir a buscar información.</p>
          <div id="crecer-tarjetas" class="grid md:grid-cols-3 gap-4 items-stretch"></div>
        </div>
      </div>
    </div>`;
  const referencia = document.querySelector('.panel-section');
  if (referencia && referencia.parentElement) referencia.parentElement.appendChild(seccion);

  seccion.querySelectorAll('[data-guia-tab]').forEach((b) => b.addEventListener('click', () => {
    seccion.querySelectorAll('[data-guia-tab]').forEach((x) => {
      x.className = 'px-4 py-2 rounded-full text-sm font-semibold bg-slate-100 text-slate-600';
    });
    b.className = 'px-4 py-2 rounded-full text-sm font-semibold bg-sky-700 text-white';
    seccion.querySelectorAll('[data-guia-cuerpo]').forEach((c) => {
      c.classList.toggle('hidden', c.dataset.guiaCuerpo !== b.dataset.guiaTab);
    });
    if (b.dataset.guiaTab === 'qr') cargarQrPropio();
    if (b.dataset.guiaTab === 'mensajes') cargarMensajes();
    if (b.dataset.guiaTab === 'plan') cargarPlan();
    if (b.dataset.guiaTab === 'huecos') cargarHuecos();
  }));

  const agregarEntrada = (ultimo) => {
    if (!ultimo) return;
    const item = ultimo.cloneNode(true);
    item.setAttribute('data-target', 'panel-guia-qr');
    item.removeAttribute('id');
    item.innerHTML = '📈 Haz crecer tu consultorio';
    item.classList.remove('bg-sky-700', 'font-bold');
    ultimo.after(item);
  };
  const menuMovil = document.getElementById('menu-movil');
  const tabsMovil = menuMovil ? menuMovil.querySelectorAll('.nav-movil') : [];
  agregarEntrada(tabsMovil[tabsMovil.length - 1]);
  const tabsPc = document.querySelectorAll('.nav-tab');
  agregarEntrada(tabsPc[tabsPc.length - 1]);

  cargarQrPropio();
  cargarAviso();
}

const irA = (texto) => {
  const boton = [...document.querySelectorAll('button, a')]
    .find((b) => b.textContent.includes(texto) && b.offsetParent !== null);
  if (boton) boton.click();
};

// Vínculo real, nunca el número escrito.
async function estadoReal() {
  try {
    const { data, error } = await supabase.functions.invoke('conectar-whatsapp', {
      body: { accion: 'estado' },
    });
    if (error || !data || data.state !== 'open') return { conectado: false, numero: '' };
    return { conectado: true, numero: String(data.numero || '').replace(/\D/g, '') };
  } catch (e) {
    return { conectado: false, numero: '' };
  }
}

async function cargarAviso() {
  const aviso = document.getElementById('guia-qr-aviso');
  if (!aviso) return;
  const { conectado } = await estadoReal();
  aviso.innerHTML = conectado ? '' : `
    <div class="bg-amber-50 border border-amber-300 rounded-2xl p-4 mb-4 text-sm text-amber-900">
      <strong>Primero conecta tu WhatsApp para compartir tu QR.</strong>
      <button type="button" id="guia-ir-conectar"
        class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-4 py-2 rounded-lg ml-2 mt-2 sm:mt-0">Conectar mi WhatsApp</button>
    </div>`;
  document.getElementById('guia-ir-conectar')?.addEventListener('click', () => {
    irA('Bot WhatsApp');
    let intentos = 0;
    const abrir = setInterval(() => {
      const tab = document.querySelector('[data-bw-tab="conectar"]');
      if (tab) { tab.click(); clearInterval(abrir); }
      if (++intentos > 20) clearInterval(abrir);
    }, 300);
  });
}

async function datosClinica() {
  const clinicaId = await obtenerClinicaId();
  const [{ conectado, numero }, { data: conf }] = await Promise.all([
    estadoReal(),
    clinicaId ? supabase.from('configuracion_clinica')
      .select('nombre_clinica, horarios').eq('clinica_id', clinicaId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  return { clinicaId, conectado, numero,
    nombre: conf?.nombre_clinica || 'tu consultorio', horarios: conf?.horarios || '' };
}
const enlaceDirecto = (numero) =>
  `https://wa.me/${numero}?text=${encodeURIComponent('QUIERO CITA')}`;

async function cargarMensajes() {
  const caja = document.getElementById('crecer-mensajes');
  if (!caja) return;
  const { conectado, numero, nombre } = await datosClinica();
  if (!conectado || !numero) {
    caja.innerHTML = '<p class="text-sm text-slate-500">Conecta tu WhatsApp y tus mensajes quedan listos con tu enlace.</p>';
    return;
  }
  const enlace = enlaceDirecto(numero);
  const mensajes = [
    ['Estado de WhatsApp', `¿Necesitas cita dental? Agenda por WhatsApp en un minuto, sin llamadas: ${enlace}`],
    ['Redes sociales', `En ${nombre} ya agendas tu cita por WhatsApp, a cualquier hora y sin esperar en el teléfono. Toca aquí y elige tu horario: ${enlace}`],
    ['Pacientes conocidos', `Hola, soy de ${nombre}. Ya puedes agendar tu próxima cita por WhatsApp cuando quieras, sin llamar: ${enlace}`],
  ];
  caja.innerHTML = mensajes.map(([t, m], i) => `
    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-4">
      <div class="font-bold text-sky-800">${t}</div>
      <p class="text-sm text-slate-600 mt-1">${esc(m)}</p>
      <button type="button" data-copiar-mensaje="${i}" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-4 py-2 rounded-lg mt-3">Copiar</button>
    </div>`).join('');
  caja.querySelectorAll('[data-copiar-mensaje]').forEach((b) => {
    b.onclick = async () => {
      await navigator.clipboard.writeText(mensajes[Number(b.dataset.copiarMensaje)][1]);
      b.textContent = 'Copiado ✓';
      setTimeout(() => { b.textContent = 'Copiar'; }, 2000);
    };
  });
}

function cargarPlan() {
  const caja = document.getElementById('crecer-plan');
  if (!caja || caja.dataset.listo) return;
  caja.dataset.listo = '1';
  const dias = [
    ['Día 1', 'Pon tu QR en la pared y el escritorio del consultorio.', 'Imprimir mi letrero', 'qr'],
    ['Día 2', 'Sube el mensaje a tu estado de WhatsApp.', 'Copiar mensaje de estado', 'mensajes'],
    ['Día 3', 'Publica en tus redes sociales.', 'Copiar mensaje de redes', 'mensajes'],
    ['Día 4', 'Manda el enlace a 10 pacientes conocidos, uno por uno.', 'Copiar mensaje para pacientes', 'mensajes'],
    ['Día 5', 'Pon el enlace en la biografía de tus redes.', null, null],
    ['Día 6', 'Reparte tarjetas con tu QR a quien salga del consultorio.', null, null],
    ['Día 7', 'Revisa en Resultados qué canal te trajo citas y repite el que funcionó.', 'Ver Resultados', 'resultados'],
  ];
  caja.innerHTML = dias.map(([d, t, boton, destino]) => `
    <div class="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-3">
      <span class="font-bold text-sky-800 whitespace-nowrap">${d}</span>
      <span class="flex-1 text-sm">${t}</span>
      ${boton ? `<button type="button" data-plan-destino="${destino}" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-4 py-2 rounded-lg">${boton}</button>` : ''}
    </div>`).join('');
  caja.querySelectorAll('[data-plan-destino]').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.planDestino === 'resultados') irA('Resultados');
      else document.querySelector(`[data-guia-tab="${b.dataset.planDestino}"]`)?.click();
    };
  });
}

async function cargarHuecos() {
  const { clinicaId, nombre } = await datosClinica();
  const cajaMensaje = document.getElementById('crecer-mensaje-bot');
  if (cajaMensaje) cajaMensaje.textContent =
    `Hola, soy de ${nombre}. Esta semana tenemos horarios libres para tu limpieza. ¿Quieres que te agende?`;
  const problema = document.getElementById('crecer-problema');
  let planActual = 'basica';
  let validacionActiva = false;
  if (clinicaId) {
    const hoy = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }) + 'T12:00:00-06:00');
    const lunes = new Date(hoy);
    lunes.setDate(hoy.getDate() - (hoy.getDay() === 0 ? 6 : hoy.getDay() - 1));
    const sabado = new Date(lunes); sabado.setDate(lunes.getDate() + 5);
    const iso = (d) => d.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
    const [{ data: citas }, { data: clinica }] = await Promise.all([
      supabase.from('citas').select('fecha, estado').eq('clinica_id', clinicaId)
        .gte('fecha', `${iso(lunes)}T00:00:00-06:00`)
        .lte('fecha', `${iso(sabado)}T23:59:59-06:00`),
      supabase.from('clinicas').select('plan, es_validacion, fin_prueba_gratis').eq('id', clinicaId).maybeSingle(),
    ]);
    planActual = String(clinica?.plan || 'basica').toLowerCase();
    // Cuenta de validación con su mes corriendo: en su panel no existen
    // planes ni precios; solo el aviso de sus huecos y su mensaje listo.
    validacionActiva = clinica?.es_validacion === true && clinica?.fin_prueba_gratis
      && new Date(clinica.fin_prueba_gratis) > new Date();
    const activas = (citas || []).filter((c) => ['pendiente', 'confirmado'].includes(c.estado));
    const diasConCita = new Set(activas.map((c) =>
      new Date(c.fecha).toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' })));
    if (problema) {
      problema.textContent = diasConCita.size >= 6
        ? 'Tu agenda de esta semana está llena. Cuando tengas huecos, tu bot puede avisar a pacientes que no han vuelto y ofrecerles esos horarios.'
        : 'Tu agenda tiene huecos esta semana y hay pacientes que no han vuelto en meses. Esos pacientes ya te conocen: no necesitas publicidad, necesitas avisarles.';
    }
  }
  const planes = [
    { id: 'basica', nombre: 'Básica', promesa: 'Tu bot agenda citas mientras atiendes pacientes.',
      precio: '$499', detalle: 'MXN al mes', boton: null,
      tituloLista: 'Tu plan incluye:',
      beneficios: ['Funciona con tu WhatsApp normal, sin API ni WhatsApp Business','Bot que agenda solo y manda recordatorios','Simulador para conocer tu bot','Edita respuestas, preguntas y precios en vivo','Haz crecer tu consultorio: QR, mensajes y plan de 7 días','Resultados por canal y agenda de la semana'] },
    { id: 'pro', nombre: 'Pro', promesa: 'Llena tus huecos y haz crecer tu agenda.',
      precio: '$799', detalle: 'MXN al mes', boton: 'Probar Pro gratis', recomendado: true,
      tituloLista: 'Todo Básica, más:',
      beneficios: ['Avisar a pacientes que no volvieron','Campañas por servicio','Flujos nuevos a tu manera','Estrategias para calificar pacientes'] },
    { id: 'premium', nombre: 'Premium', promesa: 'Protege tu agenda de pacientes que faltan.',
      precio: 'Próximamente', detalle: 'precio por definir', boton: 'Quiero enterarme',
      tituloLista: 'Todo Pro, más:',
      beneficios: ['Cobro por adelantado','Menos faltas sin avisar','Agenda protegida'] },
  ];
  const tarjetas = document.getElementById('crecer-tarjetas');
  if (tarjetas && !validacionActiva) {
    tarjetas.innerHTML = planes.map((plan) => {
      const actual = planActual.includes(plan.id);
      return `<div class="relative flex flex-col rounded-3xl p-6 transition-transform duration-200 hover:scale-[1.03] focus-within:scale-[1.03] ${plan.recomendado
        ? 'bg-sky-50 border-2 border-sky-600 shadow-lg' : 'bg-white border border-slate-200 shadow'}">
        ${plan.recomendado ? '<div class="absolute -top-3 left-1/2 -translate-x-1/2 bg-sky-600 text-white text-xs font-extrabold tracking-widest px-3 py-1 rounded-full">RECOMENDADO</div>' : ''}
        <div class="text-2xl font-extrabold text-sky-800">${plan.nombre}</div>
        <p class="text-sm text-slate-600 mt-1 min-h-10">${plan.promesa}</p>
        <div class="mt-4"><span class="${plan.precio.length > 6 ? 'text-2xl' : 'text-4xl'} font-extrabold text-slate-900 break-words">${plan.precio}</span>
        <span class="text-sm text-slate-500"> ${plan.detalle}</span></div>
        ${actual
          ? '<button type="button" disabled class="w-full bg-slate-100 text-slate-500 font-bold text-sm px-4 py-2.5 rounded-lg mt-4">Tu plan actual</button>'
          : `<button type="button" data-plan-boton="${plan.id}" class="w-full ${plan.recomendado
              ? 'bg-sky-600 hover:bg-sky-700 text-white' : 'bg-white border border-sky-300 text-sky-700'}
              font-bold text-sm px-4 py-2.5 rounded-lg mt-4">${plan.boton}</button>`}
        <div class="font-bold text-sm text-slate-700 mt-5">${plan.tituloLista}</div>
        <ul class="mt-2 space-y-2 text-sm text-slate-600">
          ${plan.beneficios.map((b) => `<li class="flex gap-2"><span class="text-emerald-600 font-bold">✓</span><span>${b}</span></li>`).join('')}
        </ul>
      </div>`;
    }).join('');
    tarjetas.querySelectorAll('[data-plan-boton]').forEach((b) => {
      b.onclick = () => {
        const mensaje = b.dataset.planBoton === 'pro'
          ? 'Quiero probar Pro gratis' : 'Quiero enterarme de Premium';
        window.open(`https://wa.me/523325110628?text=${encodeURIComponent(mensaje)}`, '_blank');
      };
    });
  }
  const btnVer = document.getElementById('crecer-ver-planes');
  const cajaPlanes = document.getElementById('crecer-planes');
  if (validacionActiva) {
    if (btnVer) btnVer.classList.add('hidden');
    if (cajaPlanes) cajaPlanes.classList.add('hidden');
  }
  if (btnVer && cajaPlanes && !validacionActiva && !btnVer.dataset.listo) {
    btnVer.dataset.listo = '1';
    btnVer.onclick = () => {
      const abierto = !cajaPlanes.classList.contains('hidden');
      cajaPlanes.classList.toggle('hidden', abierto);
      btnVer.textContent = abierto ? 'Ver cómo funciona' : 'Ocultar planes';
    };
  }
}

async function cargarQrPropio() {
  const clinicaId = await obtenerClinicaId();
  const caja = document.getElementById('guia-qr-enlace');
  const img = document.getElementById('guia-qr-imagen');
  const cajaCanales = document.getElementById('guia-qr-canales');
  const uso = document.getElementById('guia-qr-uso');
  const acciones = document.getElementById('guia-qr-acciones');
  if (!clinicaId || !caja) return;
  const [{ conectado, numero }, { data: conf }] = await Promise.all([
    estadoReal(),
    supabase.from('configuracion_clinica').select('nombre_clinica')
      .eq('clinica_id', clinicaId).maybeSingle(),
  ]);
  const nombreClinica = conf?.nombre_clinica || 'tu consultorio';
  if (!conectado || !numero) {
    caja.textContent = 'Primero conecta tu WhatsApp para que tu QR funcione.';
    if (img) img.classList.add('hidden');
    if (uso) uso.textContent = 'Sin conexión, compartir el QR manda pacientes a un bot que no contesta.';
    if (acciones) {
      acciones.innerHTML = `
        <button type="button" disabled class="bg-slate-200 text-slate-500 font-bold text-sm px-4 py-2 rounded-lg opacity-60">Compartir mi QR</button>`;
    }
    return;
  }
  const mostrarCanal = (canal) => {
    const mensaje = 'Hola, quiero agendar una cita' + (canal.frase ? ` (${canal.frase})` : '');
    const enlace = `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=480x480&data=${encodeURIComponent(enlace)}`;
    caja.innerHTML = `<span class="font-semibold text-sky-700">wa.me/${numero}</span>`;
    if (img) { img.src = qrUrl; img.classList.remove('hidden'); }
    if (uso) uso.textContent = canal.uso;
    cajaCanales.querySelectorAll('[data-canal]').forEach((b) => {
      b.className = 'px-3 py-1.5 rounded-full text-sm font-semibold ' +
        (b.dataset.canal === canal.id
          ? 'bg-sky-700 text-white'
          : 'bg-white text-slate-600 border border-sky-200');
    });
    const btn = (id, texto, principal) =>
      `<button type="button" id="${id}" class="${principal
        ? 'bg-sky-600 hover:bg-sky-700 text-white'
        : 'bg-white border border-sky-300 text-sky-700'} font-bold text-sm px-4 py-2 rounded-lg">${texto}</button>`;
    acciones.innerHTML =
      (canal.accion === 'imprimir' ? btn('guia-accion-imprimir', 'Imprimir letrero', true) : '') +
      (canal.accion === 'descargar' ? btn('guia-accion-descargar', 'Descargar mi QR', true) : '') +
      btn('guia-accion-copiar', 'Copiar enlace', canal.accion === 'copiar') +
      (canal.accion === 'compartir' ? btn('guia-accion-compartir', 'Compartir', true) : '');

    document.getElementById('guia-accion-copiar').onclick = async (e) => {
      await navigator.clipboard.writeText(enlace);
      e.currentTarget.textContent = 'Copiado ✓';
      setTimeout(() => { e.currentTarget.textContent = 'Copiar enlace'; }, 2000);
    };
    const btnDescargar = document.getElementById('guia-accion-descargar');
    if (btnDescargar) {
      btnDescargar.onclick = async () => {
        const respuesta = await fetch(qrUrl);
        const blob = await respuesta.blob();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `mi-qr-${canal.id}.png`;
        a.click();
        URL.revokeObjectURL(a.href);
      };
    }
    const btnCompartir = document.getElementById('guia-accion-compartir');
    if (btnCompartir) {
      btnCompartir.onclick = async () => {
        if (navigator.share) {
          await navigator.share({ title: nombreClinica, text: 'Agenda tu cita por WhatsApp', url: enlace });
        } else {
          await navigator.clipboard.writeText(enlace);
          btnCompartir.textContent = 'Copiado ✓';
        }
      };
    }
    const btnImprimir = document.getElementById('guia-accion-imprimir');
    if (btnImprimir) {
      btnImprimir.onclick = () => {
        const ventana = window.open('', '_blank');
        ventana.document.write(`<html><head><title>Letrero ${esc(nombreClinica)}</title></head>
          <body style="font-family:sans-serif;text-align:center;padding:40px">
          <h1 style="font-size:42px">Agenda tu cita por WhatsApp</h1>
          <h2 style="color:#0369a1">${esc(nombreClinica)}</h2>
          <img src="${qrUrl}" style="width:420px;height:420px">
          <p style="font-size:20px">Escanea el código y agenda solo, a cualquier hora.</p>
          <script>window.onload=()=>window.print()<\/script></body></html>`);
        ventana.document.close();
      };
    }
  };
  cajaCanales.innerHTML = CANALES_QR.map((c) =>
    `<button data-canal="${c.id}" class="px-3 py-1.5 rounded-full text-sm font-semibold bg-white text-slate-600 border border-sky-200">${c.etiqueta}</button>`).join('');
  cajaCanales.querySelectorAll('[data-canal]').forEach((b) => {
    b.onclick = () => mostrarCanal(CANALES_QR.find((c) => c.id === b.dataset.canal));
  });
  mostrarCanal(CANALES_QR[0]);
}
