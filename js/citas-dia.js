// ==========================================
// citas-dia.js — Citas del día que vende la agenda
// Arranque vivo para el dentista nuevo, el día en números,
// pestañas con contador y estado vacío según la causa.
// No toca la tabla ni el detalle: trabaja sobre lo ya construido.
// ==========================================
import { supabase } from './config.js';
import { obtenerClinicaId } from './clinica.js';
import { cargarCitasDelDia } from './citas.js';

const $ = (id) => document.getElementById(id);
let filtroTab = '';
let datosClinica = null;
let totalCitasHistorico = 0;
let totalServicios = 0;
let botConectado = null; // true/false real; null = no se pudo confirmar
let vistaSemana = false;
let semanaDias = []; // [{fecha, citas}] lunes a domingo

function irASeccion(texto) {
  const boton = [...document.querySelectorAll('button, a')]
    .find((b) => b.textContent.trim().includes(texto) && b.offsetParent !== null);
  if (boton) boton.click();
}

function fechaHoy() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
}

async function cargarContexto() {
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return;
  const [{ data: clinica }, { count: citas }, { count: servicios }] = await Promise.all([
    supabase.from('clinicas')
      .select('numero_whatsapp, fin_prueba_gratis, estado, fecha_vencimiento, evolution_instance, es_validacion')
      .eq('id', clinicaId).maybeSingle(),
    supabase.from('citas').select('id', { count: 'exact', head: true })
      .eq('clinica_id', clinicaId),
    supabase.from('servicios').select('id', { count: 'exact', head: true })
      .eq('clinica_id', clinicaId),
  ]);
  datosClinica = clinica;
  totalCitasHistorico = citas || 0;
  totalServicios = servicios || 0;
  // Conectado de verdad = sesión abierta en el mensajero, no solo un
  // número escrito en Datos del consultorio. Se pregunta a la misma
  // función que usa Conectar WhatsApp; si no contesta, queda sin
  // confirmar (null) y no se afirma ni que sí ni que no.
  if (!clinica?.evolution_instance) {
    botConectado = false; // nunca ha entrado a conectar: no hay sesión
  } else try {
    const { data, error } = await supabase.functions.invoke('conectar-whatsapp', {
      body: { accion: 'estado' },
    });
    botConectado = (!error && data && !data.error) ? data.state === 'open' : null;
  } catch (e) {
    botConectado = null;
  }
}

function pintarArranque() {
  const caja = $('citas-arranque');
  if (!caja || !datosClinica) return;
  const conectado = botConectado === true;
  if (conectado && totalCitasHistorico > 0) { caja.classList.add('hidden'); return; }
  caja.classList.remove('hidden');

  const pasos = [
    { hecho: conectado, titulo: 'Conecta tu WhatsApp',
      detalle: conectado ? 'Tu bot ya está atendiendo pacientes.'
        : botConectado === null ? 'No pudimos confirmar si tu bot está conectado. Revísalo aquí.'
        : 'Sin bot no entran citas.',
      boton: 'Conectar mi WhatsApp', seccion: 'Bot WhatsApp' },
    { hecho: totalServicios > 0, titulo: 'Revisa tus servicios y precios',
      detalle: 'Tu bot contesta con estos precios, en vivo.',
      boton: 'Servicios y Precios', seccion: 'Servicios y Precios' },
    { hecho: totalCitasHistorico > 0, titulo: 'Comparte tu QR con tus pacientes',
      detalle: 'Ellos escanean y agendan solos, sin llamarte.',
      boton: null },
    { hecho: totalCitasHistorico > 0, titulo: 'Tu primera cita agendada por el bot',
      detalle: 'Comparte tu QR y tu bot hace la agenda.', boton: null },
  ];
  const actual = pasos.findIndex((p) => !p.hecho);

  let prueba = '';
  // Cuenta de validación: ninguna línea de prueba ni de días en su panel.
  if (datosClinica.estado === 'prueba_gratis' && datosClinica.fin_prueba_gratis && !datosClinica.es_validacion) {
    const dias = Math.ceil((new Date(datosClinica.fin_prueba_gratis) - Date.now()) / 86400000);
    if (dias > 0) {
      // Oferta pública: 14 días. Si a esta clínica se le extendió la
      // prueba, no se anuncia otro término: solo los días que quedan.
      const texto = dias <= 14
        ? `🎁 Estás en tus 14 días gratis: te quedan ${dias} ${dias === 1 ? 'día' : 'días'} para llenar tu agenda.`
        : `🎁 Tu prueba gratis sigue activa: te quedan ${dias} días para llenar tu agenda.`;
      prueba = `<p class="text-sm font-semibold text-sky-700 mb-3">${texto}</p>`;
    }
  }

  caja.innerHTML = `<h3 class="font-bold text-sm mb-1">Tu arranque, paso a paso</h3>${prueba}` +
    pasos.map((p, i) => `
    <div class="flex items-start gap-3 py-2.5 border-b border-slate-100 last:border-0 ${p.hecho || i === actual ? '' : 'opacity-50'}">
      <span class="text-lg">${p.hecho ? '✅' : i === actual ? '👉' : '⬜'}</span>
      <div class="flex-1">
        <div class="font-bold text-sm ${p.hecho ? 'text-emerald-700' : i === actual ? 'text-sky-700' : ''}">${i + 1}. ${p.titulo}</div>
        <div class="text-xs text-slate-500">${p.detalle}</div>
      </div>
      ${!p.hecho && i === actual && p.boton
        ? `<button data-arranque-seccion="${p.seccion}" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-4 py-2 rounded-lg">${p.boton}</button>` : ''}
    </div>`).join('');
  caja.querySelectorAll('[data-arranque-seccion]').forEach((b) => {
    b.onclick = () => irASeccion(b.dataset.arranqueSeccion);
  });
}


function isoFecha(d) {
  return d.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
}
function lunesDeEstaSemana() {
  const hoy = new Date(fechaHoy() + 'T12:00:00-06:00');
  const dia = hoy.getDay(); // 0 domingo
  hoy.setDate(hoy.getDate() - (dia === 0 ? 6 : dia - 1));
  return hoy;
}
async function cargarSemana() {
  const lunes = lunesDeEstaSemana();
  semanaDias = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(lunes); d.setDate(d.getDate() + i);
    const fecha = isoFecha(d);
    semanaDias.push({ fecha, citas: await cargarCitasDelDia(fecha) });
  }
  return semanaDias;
}
function pintarSemana() {
  const caja = $('citas-semana');
  if (!caja) return;
  caja.classList.toggle('hidden', !vistaSemana);
  const tabla = $('lista-citas-cuerpo')?.closest('table');
  if (tabla) tabla.style.display = vistaSemana ? 'none' : '';
  if (!vistaSemana || !semanaDias.length) return;
  const nombres = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
  const meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const lunes = semanaDias[0].fecha, sabado = semanaDias[5].fecha;
  const fmt = (f) => { const d = new Date(f + 'T12:00:00-06:00'); return `${d.getDate()} de ${meses[d.getMonth()]}`; };
  const visibles = semanaDias.filter((d, i) =>
    i < 6 || d.citas.length > 0 || (datosClinica && datosClinica.abre_domingo));
  const total = visibles.reduce((n, d) => n + d.citas.length, 0);
  const pasaFiltro = (c) => !filtroTab ||
    (filtroTab === 'canceladas' ? ['cancelado','no_llegó'].includes(c.estado) : c.estado === filtroTab);
  caja.innerHTML = `
    <div class="font-bold text-sky-800 mb-1">Lunes ${fmt(lunes)} al sábado ${fmt(sabado)}</div>
    <div class="text-sm text-slate-500 mb-3">${total} ${total === 1 ? 'cita' : 'citas'} esta semana</div>` +
    visibles.map((d, i) => {
      const lista = d.citas.filter(pasaFiltro);
      const esHoy = d.fecha === fechaHoy();
      return `<div class="border-b border-slate-100 py-2.5">
        <button data-semana-dia="${d.fecha}" class="font-bold text-sm ${esHoy ? 'text-sky-700' : 'text-slate-700'}">
          ${nombres[i]} ${Number(d.fecha.slice(8))}${esHoy ? ' · Hoy' : ''} <span class="text-slate-400 font-semibold">(${d.citas.length})</span>
        </button>
        ${lista.length ? lista.map((c) => `
          <div class="flex flex-wrap gap-x-4 gap-y-1 text-sm py-1 pl-3">
            <span class="font-semibold text-sky-700">${new Date(c.fecha).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Mexico_City' })}</span>
            <span class="font-semibold">${c.pacientes?.nombre || 'Paciente'}</span>
            <span class="text-slate-500">${c.servicios?.nombre || ''}</span>
            <span class="text-slate-500">${c.estado}</span>
            <button data-semana-detalle="${c.id}" class="ml-auto bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-3 py-1 rounded-lg text-xs">Ver detalles</button>
            <div id="semana-detalle-${c.id}" class="hidden w-full bg-slate-50 rounded-lg p-3 mt-1 text-slate-600">
              <div><strong>Servicio:</strong> ${c.servicios?.nombre || 'Sin servicio'}${c.servicios?.precio ? ' · $' + c.servicios.precio : ''}</div>
              <div><strong>Motivo:</strong> ${c.pacientes?.motivo_visita || 'No lo dijo al agendar'}</div>
              ${c.pacientes?.notas ? `<div><strong>Notas:</strong> ${c.pacientes.notas}</div>` : ''}
              ${c.pacientes?.alergias ? `<div><strong>Alergias:</strong> ${c.pacientes.alergias}</div>` : ''}
              ${c.pacientes?.enfermedades_medicamentos ? `<div><strong>Salud y medicamentos:</strong> ${c.pacientes.enfermedades_medicamentos}</div>` : ''}
              <div><strong>Teléfono:</strong> ${c.pacientes?.telefono || 'Sin teléfono'}</div>
              <div><strong>Estado:</strong> ${c.estado === 'pendiente' ? 'Por confirmar' : c.estado}</div>
            </div>
          </div>`).join('') : '<div class="text-sm text-slate-400 pl-3 py-1">Sin citas</div>'}
      </div>`;
    }).join('');
  caja.querySelectorAll('[data-semana-detalle]').forEach((b) => {
    b.onclick = () => {
      const detalle = document.getElementById('semana-detalle-' + b.dataset.semanaDetalle);
      if (!detalle) return;
      const abierto = !detalle.classList.contains('hidden');
      detalle.classList.toggle('hidden', abierto);
      b.textContent = abierto ? 'Ver detalles' : 'Ocultar detalles';
    };
  });
  caja.querySelectorAll('[data-semana-dia]').forEach((b) => {
    b.onclick = () => {
      vistaSemana = false;
      const input = $('filtro-fecha');
      if (input) { input.value = b.dataset.semanaDia; input.dispatchEvent(new Event('change')); }
      pintarSemana();
      setTimeout(pintarDia, 700);
    };
  });
}

async function pintarDia() {
  const fecha = $('filtro-fecha')?.value || fechaHoy();
  let citas;
  if (vistaSemana) {
    await cargarSemana();
    citas = semanaDias.flatMap((d) => d.citas);
  } else {
    citas = await cargarCitasDelDia(fecha);
  }
  const confirmadas = citas.filter((c) => c.estado === 'confirmado');
  const porConfirmar = citas.filter((c) => c.estado === 'pendiente');
  const canceladas = citas.filter((c) => ['cancelado', 'no_llegó'].includes(c.estado));
  const proxima = citas
    .filter((c) => ['pendiente', 'confirmado'].includes(c.estado) && new Date(c.fecha) >= new Date())
    .sort((a, b) => new Date(a.fecha) - new Date(b.fecha))[0];

  const tarjeta = (valor, etiqueta, tab) => `
    <button data-citas-tarjeta="${tab}" class="bg-white rounded-2xl shadow p-4 text-left">
      <div class="text-2xl font-extrabold text-sky-700">${valor}</div>
      <div class="text-xs font-semibold text-slate-500 mt-1">${etiqueta}</div>
    </button>`;
  $('citas-numeros').innerHTML =
    tarjeta(citas.length, vistaSemana ? 'Citas de la semana' : 'Citas del día', '') +
    tarjeta(confirmadas.length, 'Confirmadas', 'confirmado') +
    tarjeta(porConfirmar.length, 'Por confirmar', 'pendiente') +
    `<div class="bg-white rounded-2xl shadow p-4">
       <div class="text-2xl font-extrabold text-sky-700">${proxima
         ? new Date(proxima.fecha).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : (fecha === fechaHoy() ? 'Sin citas hoy' : 'Sin citas ese día')}</div>
       <div class="text-xs font-semibold text-slate-500 mt-1">Próxima cita${proxima ? ': ' + (proxima.pacientes?.nombre || '') : ''}</div>
     </div>`;
  document.querySelectorAll('[data-citas-tarjeta]').forEach((b) => {
    b.onclick = () => aplicarTab(b.dataset.citasTarjeta);
  });

  const contadores = { '': citas.length, confirmado: confirmadas.length,
    pendiente: porConfirmar.length, canceladas: canceladas.length };
  document.querySelectorAll('[data-citas-tab]').forEach((b) => {
    const tab = b.dataset.citasTab;
    b.textContent = `${b.dataset.etiqueta} (${contadores[tab] ?? 0})`;
    b.className = 'px-4 py-2 rounded-full text-sm font-semibold ' +
      (tab === filtroTab ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600');
  });

  // Una sola línea de resumen, sin duplicar el vacío.
  const resumen = $('resumen-agenda');
  if (resumen) {
    resumen.textContent = citas.length
      ? `${citas.length} ${citas.length === 1 ? 'cita' : 'citas'}: ${confirmadas.length} confirmadas, ${porConfirmar.length} por confirmar.`
      : '';
  }

  // Estado vacío según la causa.
  const tbody = $('lista-citas-cuerpo');
  if (tbody && citas.length === 0 && datosClinica && !vistaSemana) {
    const conectado = botConectado === true;
    const pasada = fecha < fechaHoy();
    const futura = fecha > fechaHoy();
    let mensaje;
    if (pasada) {
      mensaje = '<span class="text-slate-400">Ese día no hubo citas.</span>';
    } else if (botConectado === null) {
      mensaje = `<strong>No pudimos confirmar si tu bot está conectado.</strong>
        <button data-vacio-seccion="Bot WhatsApp" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-4 py-2 rounded-lg ml-2">Revisar mi bot</button>`;
    } else if (!conectado) {
      mensaje = `<strong>Tu bot aún no está conectado: sin bot no entran citas.</strong>
        <button data-vacio-seccion="Bot WhatsApp" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-4 py-2 rounded-lg ml-2">Conectar mi WhatsApp</button>`;
    } else if (futura) {
      mensaje = `<strong>Ese día aún no hay citas. Comparte tu QR y tus pacientes agendan solos.</strong>
`;
    } else {
      mensaje = `<strong>Tu bot está listo. Comparte tu QR y tus pacientes agendan solos.</strong>
`;
    }
    tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-6 text-sm text-slate-600">${mensaje}</td></tr>`;
    tbody.querySelectorAll('[data-vacio-seccion]').forEach((b) => {
      b.onclick = () => irASeccion(b.dataset.vacioSeccion);
    });
  }
  pintarSemana();
}

function aplicarTab(tab) {
  filtroTab = tab;
  const select = $('filtro-estado');
  if (select) {
    select.value = tab === 'canceladas' ? '' : tab;
    select.dispatchEvent(new Event('change'));
  }
  if (tab === 'canceladas') {
    setTimeout(() => {
      document.querySelectorAll('#lista-citas-cuerpo tr').forEach((tr) => {
        const texto = tr.textContent;
        if (!texto.includes('cancelado') && !texto.includes('no_llegó')) tr.style.display = 'none';
      });
    }, 600);
  }
  setTimeout(pintarDia, 700);
}

export async function inicializarCitasDia() {
  const panel = $('panel-citas');
  if (!panel) return;
  if ($('citas-arranque')) {
    await cargarContexto();
    pintarArranque();
    await pintarDia();
    return;
  }

  // Jerarquía: agendar manual y cerrar sesión, secundarios.
  const btnAgendar = $('btn-agendar-cita');
  if (btnAgendar) btnAgendar.className =
    'bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2 px-4 rounded-lg text-sm transition';
  const btnLogout = $('btn-logout');
  if (btnLogout) btnLogout.className =
    'bg-white/20 hover:bg-white/30 text-white px-3 py-1.5 rounded-lg text-xs transition';
  document.querySelectorAll('button, a').forEach((b) => {
    if (b.textContent.includes('Bot WhatsApp (FAQs)')) {
      b.textContent = b.textContent.replace('Bot WhatsApp (FAQs)', 'Bot WhatsApp');
    }
  });

  const select = $('filtro-estado');
  if (select) select.classList.add('hidden');

  const resumen = $('resumen-agenda');
  const bloque = document.createElement('div');
  bloque.innerHTML = `
    <div class="flex flex-wrap gap-2 mb-3">
      <button data-fecha-nav="-1" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-slate-100 text-slate-600">Ayer</button>
      <button data-fecha-nav="0" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-sky-600 text-white">Hoy</button>
      <button data-fecha-nav="1" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-slate-100 text-slate-600">Mañana</button>
      <button data-fecha-semana="1" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-slate-100 text-slate-600">Esta semana</button>
    </div>
    <div id="citas-arranque" class="bg-white rounded-2xl shadow p-5 mb-4 hidden"></div>
    <div id="citas-semana" class="bg-white rounded-2xl shadow p-5 mb-4 hidden"></div>
    <div id="citas-numeros" class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4"></div>
    <div class="tabs-deslizantes mb-3">
      <button data-citas-tab="" data-etiqueta="Todas" class="px-4 py-2 rounded-full text-sm font-semibold bg-sky-600 text-white">Todas</button>
      <button data-citas-tab="confirmado" data-etiqueta="Confirmadas" class="px-4 py-2 rounded-full text-sm font-semibold bg-slate-100 text-slate-600">Confirmadas</button>
      <button data-citas-tab="pendiente" data-etiqueta="Por confirmar" class="px-4 py-2 rounded-full text-sm font-semibold bg-slate-100 text-slate-600">Por confirmar</button>
      <button data-citas-tab="canceladas" data-etiqueta="Canceladas/No llegó" class="px-4 py-2 rounded-full text-sm font-semibold bg-slate-100 text-slate-600">Canceladas/No llegó</button>
    </div>`;
  resumen.parentElement.insertBefore(bloque, resumen.nextSibling);

  const sincronizarNavFecha = () => {
    const input = $('filtro-fecha');
    const hoy = fechaHoy();
    const ayer = new Date(hoy + 'T12:00:00-06:00'); ayer.setDate(ayer.getDate() - 1);
    const manana = new Date(hoy + 'T12:00:00-06:00'); manana.setDate(manana.getDate() + 1);
    const fechas = {
      '-1': ayer.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }),
      '0': hoy,
      '1': manana.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }),
    };
    bloque.querySelectorAll('[data-fecha-nav]').forEach((b) => {
      const activo = !vistaSemana && input.value === fechas[b.dataset.fechaNav];
      b.className = 'px-3 py-1.5 rounded-lg text-sm font-semibold ' +
        (activo ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600');
    });
  };
  const btnSemana = bloque.querySelector('[data-fecha-semana]');
  if (btnSemana) btnSemana.onclick = () => {
    vistaSemana = true;
    btnSemana.className = 'px-3 py-1.5 rounded-lg text-sm font-semibold bg-sky-600 text-white';
    bloque.querySelectorAll('[data-fecha-nav]').forEach((b) => {
      b.className = 'px-3 py-1.5 rounded-lg text-sm font-semibold bg-slate-100 text-slate-600';
    });
    pintarDia();
  };
  bloque.querySelectorAll('[data-fecha-nav]').forEach((b) => {
    b.onclick = () => {
      vistaSemana = false;
      if (btnSemana) btnSemana.className = 'px-3 py-1.5 rounded-lg text-sm font-semibold bg-slate-100 text-slate-600';
      const input = $('filtro-fecha');
      const hoy = new Date(fechaHoy() + 'T12:00:00-06:00');
      hoy.setDate(hoy.getDate() + Number(b.dataset.fechaNav));
      input.value = hoy.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
      input.dispatchEvent(new Event('change'));
      sincronizarNavFecha();
      setTimeout(pintarDia, 700);
    };
  });
  bloque.querySelectorAll('[data-citas-tab]').forEach((b) => {
    b.onclick = () => aplicarTab(b.dataset.citasTab);
  });
  $('filtro-fecha')?.addEventListener('change', () => {
    sincronizarNavFecha();
    setTimeout(pintarDia, 700);
  });

  // Al entrar, la fecha inicial es hoy en hora de México.
  const inputFecha = $('filtro-fecha');
  if (inputFecha && inputFecha.value !== fechaHoy()) {
    inputFecha.value = fechaHoy();
    inputFecha.dispatchEvent(new Event('change'));
  }
  sincronizarNavFecha();

  await cargarContexto();
  pintarArranque();
  await pintarDia();

  // La agenda se dibuja después de nosotros y puede pisar el vacío:
  // si vuelve el mensaje genérico, se reaplica el de la causa.
  let reaplicando = false;
  const observador = new MutationObserver(() => {
    if (reaplicando) return;
    const tbody = $('lista-citas-cuerpo');
    const resumen = $('resumen-agenda');
    const generico = tbody && tbody.textContent.includes('No hay citas programadas para esta fecha');
    const duplicado = resumen && resumen.textContent.includes('no tienes citas programadas');
    if (generico || duplicado) {
      reaplicando = true;
      pintarDia().finally(() => { reaplicando = false; });
    }
  });
  const cuerpoTabla = $('lista-citas-cuerpo');
  if (cuerpoTabla) observador.observe(cuerpoTabla, { childList: true });
  const lineaResumen = $('resumen-agenda');
  if (lineaResumen) observador.observe(lineaResumen, { childList: true, characterData: true, subtree: true });
}
