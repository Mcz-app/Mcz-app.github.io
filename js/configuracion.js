// ==========================================
// configuracion.js — DATOS DEL CONSULTORIO
// Estos datos son la voz del bot: nombre, dirección, horarios,
// formas de pago y WhatsApp. Pestañas Datos | Así lo dice tu
// bot, estado de los datos arriba, horarios por día y pagos
// con casillas (sin texto libre), WhatsApp con lada y estado
// real de conexión. El bot arma la frase limpia siempre igual:
// se guarda el texto ya armado en horarios y formas_pago.
// ==========================================
import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';
import { obtenerClinicaId } from './clinica.js';

const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const LADAS = [
  ['52', 'México +52'], ['57', 'Colombia +57'], ['54', 'Argentina +54'],
  ['56', 'Chile +56'], ['51', 'Perú +51'], ['58', 'Venezuela +58'],
  ['593', 'Ecuador +593'], ['502', 'Guatemala +502'], ['34', 'España +34'],
  ['1', 'Estados Unidos +1'],
];

const PAGOS = [
  ['efectivo', 'Efectivo'],
  ['tarjeta de crédito/débito', 'Tarjeta de crédito/débito'],
  ['transferencia SPEI', 'Transferencia SPEI'],
  ['OXXO', 'OXXO'],
];

function horaBonita(hora) {
  if (!hora) return '';
  const [h, m] = hora.split(':').map(Number);
  const sufijo = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${sufijo}`;
}

function fraseHorarios(h) {
  // Un bloque puede tener segundo turno (turno partido: cierra a
  // comer y abre en la tarde). La frase lo dice completo y el bot
  // calcula espacios en los dos bloques, nunca en la comida.
  const bloque = (abre, cierra, abre2, cierra2) => {
    if (!abre || !cierra) return '';
    let t = `de ${horaBonita(abre)} a ${horaBonita(cierra)}`;
    if (abre2 && cierra2) t += ` y de ${horaBonita(abre2)} a ${horaBonita(cierra2)}`;
    return t;
  };
  const partes = [];
  const lv = bloque(h.lv_abre, h.lv_cierra, h.lv2_abre, h.lv2_cierra);
  if (lv) partes.push(`lunes a viernes ${lv}`);
  const sab = bloque(h.sab_abre, h.sab_cierra, h.sab2_abre, h.sab2_cierra);
  if (sab) partes.push(`sábados ${sab}`);
  const dom = bloque(h.dom_abre, h.dom_cierra);
  if (dom) partes.push(`domingos ${dom}`);
  return partes.join(', ');
}

function hora24(texto) {
  const m = String(texto || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return '';
  let h = Number(m[1]) % 12;
  if (/pm/i.test(m[3])) h += 12;
  return String(h).padStart(2, '0') + ':' + m[2];
}

function horariosGuardados(frase) {
  const texto = String(frase || '');
  const buscar = (patron) => {
    const m = texto.match(patron);
    return m ? { abre: hora24(m[1]), cierra: hora24(m[2]) } : { abre: '', cierra: '' };
  };
  const buscar2 = (patron) => {
    const m = texto.match(patron);
    return m ? {
      abre: hora24(m[1]), cierra: hora24(m[2]),
      abre2: m[3] ? hora24(m[3]) : '', cierra2: m[4] ? hora24(m[4]) : '',
    } : { abre: '', cierra: '', abre2: '', cierra2: '' };
  };
  return {
    lv: buscar2(/lunes a viernes de\s+([0-9:]+\s*[AP]M)\s+a\s+([0-9:]+\s*[AP]M)(?:\s+y de\s+([0-9:]+\s*[AP]M)\s+a\s+([0-9:]+\s*[AP]M))?/i),
    sab: buscar2(/s[aá]bados de\s+([0-9:]+\s*[AP]M)\s+a\s+([0-9:]+\s*[AP]M)(?:\s+y de\s+([0-9:]+\s*[AP]M)\s+a\s+([0-9:]+\s*[AP]M))?/i),
    dom: buscar(/domingos de\s+([0-9:]+\s*[AP]M)\s+a\s+([0-9:]+\s*[AP]M)/i),
  };
}

function frasePagos(seleccionados, otra) {
  const lista = [...seleccionados];
  if (otra) lista.push(otra);
  if (!lista.length) return '';
  if (lista.length === 1) return lista[0];
  return lista.slice(0, -1).join(', ') + ' y ' + lista[lista.length - 1];
}

export async function cargarPanelConfiguracion() {
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return;
  const formC = document.getElementById('form-config-clinica');
  if (!formC) return;

  const [{ data }, { data: clinica }] = await Promise.all([
    supabase.from('configuracion_clinica').select('*').eq('clinica_id', clinicaId).maybeSingle(),
    supabase.from('clinicas')
      .select('numero_whatsapp, telefono, evolution_instance, datos_revisados_en')
      .eq('id', clinicaId).maybeSingle(),
  ]);
  const datos = data || {};
  // El número conectado manda: se lee el vínculo real y, si está
  // conectado, ese número llena Datos aunque antes estuviera vacío.
  let numeroConectado = '';
  try {
    const { data: infoWa } = await supabase.functions.invoke('conectar-whatsapp', {
      body: { accion: 'estado' },
    });
    if (infoWa && infoWa.state === 'open') {
      numeroConectado = String(infoWa.numeroCompleto || infoWa.numero || '').replace(/\D/g, '');
    }
  } catch (e) { /* si no se puede revisar, se usa lo guardado */ }
  const numeroGuardado = numeroConectado ||
    String(clinica?.numero_whatsapp || '').replace(/\D/g, '');
  const ladaGuardada = LADAS.map(([l]) => l)
    .sort((a, b) => b.length - a.length)
    .find((l) => numeroGuardado.startsWith(l) && numeroGuardado.length > 10) || '52';
  const numeroSinLada = numeroGuardado.length > 10
    ? numeroGuardado.slice(ladaGuardada.length) : numeroGuardado;

  // Esconder los campos viejos de texto libre: la interfaz nueva
  // vive en su propio bloque dentro del mismo formulario.
  [...formC.children].forEach((hijo) => {
    if (hijo.id !== 'datos-consultorio-bloque') hijo.classList.add('hidden');
  });
  let bloque = document.getElementById('datos-consultorio-bloque');
  if (!bloque) {
    bloque = document.createElement('div');
    bloque.id = 'datos-consultorio-bloque';
    formC.prepend(bloque);
  }

  const horarios = horariosGuardados(datos.horarios);
  const pagosTexto = (datos.formas_pago || '').toLowerCase();
  const pagoMarcado = (valor) => pagosTexto.includes(valor.toLowerCase().split(' ')[0]);
  const campoHora = (id, etiqueta, valor) => `
    <label class="text-xs font-semibold text-slate-500">${etiqueta}
      <input id="${id}" type="time" value="${valor || ''}"
        class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"></label>`;

  bloque.innerHTML = `
    <div id="datos-estado" class="mb-4"></div>
    <div class="tabs-deslizantes mb-4">
      <button type="button" data-datos-tab="datos" class="px-4 py-2 rounded-full text-sm font-semibold bg-sky-700 text-white">Datos</button>
      <button type="button" data-datos-tab="numeros" class="px-4 py-2 rounded-full text-sm font-semibold bg-slate-100 text-slate-600">Números de tu consultorio</button>
      <button type="button" data-datos-tab="bot" class="px-4 py-2 rounded-full text-sm font-semibold bg-slate-100 text-slate-600">Así lo dice tu bot</button>
    </div>
    <div data-datos-cuerpo="bot" class="hidden mb-4 space-y-3"></div>
    <div data-datos-cuerpo="datos" class="space-y-4">
      <label class="block text-xs font-semibold text-slate-500">Nombre del consultorio
        <input id="dc-nombre" type="text" value="${esc(datos.nombre_clinica)}"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1">
        <span class="dc-error text-rose-600 font-semibold"></span></label>
      <label class="block text-xs font-semibold text-slate-500">Dirección
        <input id="dc-direccion" type="text" value="${esc(datos.direccion)}"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1">
        <span class="dc-error text-rose-600 font-semibold"></span></label>
      <label class="block text-xs font-semibold text-slate-500">¿Quién atiende a tus pacientes?
        <input id="dc-doctor" type="text" value="${esc(datos.nombre_doctor)}"
          placeholder="Ej.: Dra. Silvia Prado"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1">
        <span class="text-xs text-slate-400 font-normal">Así lo nombra tu bot a tus pacientes: “te espera la Dra. Silvia Prado”. No es el nombre de tu cuenta ni el de tu factura: es quien atiende en tu consultorio.</span></label>
      <fieldset>
        <legend class="text-xs font-semibold text-slate-500 mb-2">Horarios de atención</legend>
        <div class="text-xs font-bold text-slate-600 mb-1">Lunes a viernes</div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
          ${campoHora('dc-lv-abre', 'Abre', horarios.lv.abre || '09:00')}
          ${campoHora('dc-lv-cierra', 'Cierra', horarios.lv.cierra || '19:00')}
          ${campoHora('dc-lv2-abre', '2º turno abre (opcional)', horarios.lv.abre2)}
          ${campoHora('dc-lv2-cierra', '2º turno cierra', horarios.lv.cierra2)}
        </div>
        <div class="text-xs font-bold text-slate-600 mb-1">Sábado</div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
          ${campoHora('dc-sab-abre', 'Abre (opcional)', horarios.sab.abre)}
          ${campoHora('dc-sab-cierra', 'Cierra', horarios.sab.cierra)}
          ${campoHora('dc-sab2-abre', '2º turno abre (opcional)', horarios.sab.abre2)}
          ${campoHora('dc-sab2-cierra', '2º turno cierra', horarios.sab.cierra2)}
        </div>
        <div class="text-xs font-bold text-slate-600 mb-1">Domingo</div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          ${campoHora('dc-dom-abre', 'Abre (opcional)', horarios.dom.abre)}
          ${campoHora('dc-dom-cierra', 'Cierra', horarios.dom.cierra)}
        </div>
        <div class="text-xs text-slate-400 mt-2">Un solo bloque: cada día con su horario junto. Si cierras a mediodía, llena el 2º turno del mismo día (abres 9, cierras 2, abres 4, cierras 6) y tu bot no ofrece citas en la comida. 2º turno vacío = horario corrido. Sábado y domingo vacíos = cerrado.</div>
        <span class="dc-error text-rose-600 font-semibold text-xs"></span>
      </fieldset>
      <fieldset>
        <legend class="text-xs font-semibold text-slate-500 mb-2">Tu agenda de citas</legend>
        <div class="grid grid-cols-2 gap-2">
          <label class="text-xs font-semibold text-slate-500">Máximo de citas por día (opcional)
            <input id="dc-agenda-max" type="number" min="1" max="40"
              value="${datos.agenda_max_citas ?? 8}" placeholder="8"
              class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"></label>
          <label class="text-xs font-semibold text-slate-500">Descanso entre citas (minutos)
            <input id="dc-agenda-descanso" type="number" min="0" max="120"
              value="${datos.agenda_descanso_min ?? 0}"
              class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"></label>
        </div>
        <div class="text-xs text-slate-400 mt-1">Con esta agenda y la duración de cada servicio, tu bot revisa las citas del día y solo ofrece espacios libres: nunca entrega una hora ya ocupada. Si dejas el máximo vacío, tu bot acepta 8 citas al día.</div>
        <div id="dc-agenda-ejemplo" class="text-xs text-slate-500 mt-1"></div>
      </fieldset>
      <fieldset>
        <legend class="text-xs font-semibold text-slate-500 mb-2">Cómo pagan los pacientes</legend>
        <div class="flex flex-wrap gap-3">
          ${PAGOS.map(([valor, etiqueta]) => `
            <label class="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" class="dc-pago" value="${valor}" ${pagoMarcado(valor) ? 'checked' : ''}> ${etiqueta}
            </label>`).join('')}
        </div>
        <input id="dc-pago-otra" type="text" placeholder="Otra forma de pago (opcional)"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-2">
        <span class="dc-error text-rose-600 font-semibold text-xs"></span>
      </fieldset>
    </div>
    <div data-datos-cuerpo="numeros" class="hidden space-y-4">
      <fieldset class="border border-slate-200 rounded-2xl p-4 space-y-4">
        <legend class="text-sm font-bold text-sky-800 px-1">Números de tu consultorio</legend>
        <p class="text-xs text-slate-500">Cada número con su trabajo claro. Tu bot funciona con tu WhatsApp normal: sin API de WhatsApp y sin WhatsApp Business.</p>
        <div>
          <label class="block text-xs font-semibold text-slate-500">WhatsApp de tu bot</label>
          <div class="text-xs text-slate-400 mt-1">El paciente escribe aquí. Tu bot agenda y manda recordatorios desde este número.</div>
          <div class="flex gap-2 mt-1">
            <select id="dc-lada" disabled class="border border-slate-300 rounded-lg px-2 py-2 bg-white">
              ${LADAS.map(([l, etiqueta]) =>
                `<option value="${l}" ${l === ladaGuardada ? 'selected' : ''}>${etiqueta}</option>`).join('')}
            </select>
            <input id="dc-whatsapp" type="tel" value="${esc(numeroSinLada)}" readonly
              class="flex-1 border border-slate-300 rounded-lg px-3 py-2 bg-slate-50 text-slate-600">
          </div>
          <div class="text-xs text-slate-400 mt-1">Se guarda solo al conectar. Para cambiarlo, ve a Bot WhatsApp → Conectar.</div>
          <div id="dc-whatsapp-estado" class="text-sm font-semibold mt-2"></div>
          <span class="dc-error text-rose-600 font-semibold text-xs"></span>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-500">Teléfono de oficina, solo llamadas (opcional)</label>
          <div class="text-xs text-slate-400 mt-1">El número que tu bot da al paciente cuando no sabe una respuesta.</div>
          <input id="dc-oficina" type="tel" value="${esc(String(clinica?.telefono || '').replace(/^52(?=\d{10}$)/, ''))}"
            class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1">
          <label class="flex items-center gap-2 text-sm text-slate-700 mt-2">
            <input type="checkbox" id="dc-sin-oficina" ${clinica?.telefono ? '' : 'checked'}> No tengo teléfono de oficina
          </label>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-500">WhatsApp de atención humana (opcional)</label>
          <div class="text-xs text-slate-400 mt-1">Donde una persona atiende al paciente cuando el bot no puede.</div>
          <label class="flex items-center gap-2 text-sm text-slate-700 mt-2">
            <input type="checkbox" id="dc-humano-mismo" ${datos.whatsapp_atencion_humana ? '' : 'checked'}> Es el mismo número de mi bot
          </label>
          <div id="dc-humano-campo" class="flex gap-2 mt-2 ${datos.whatsapp_atencion_humana ? '' : 'hidden'}">
            <select id="dc-humano-lada" class="border border-slate-300 rounded-lg px-2 py-2 bg-white">
              ${LADAS.map(([l, etiqueta]) => `<option value="${l}" ${l === '52' ? 'selected' : ''}>${etiqueta}</option>`).join('')}
            </select>
            <input id="dc-humano" type="tel" value="${esc(String(datos.whatsapp_atencion_humana || '').replace(/^52/, ''))}"
              class="flex-1 border border-slate-300 rounded-lg px-3 py-2">
          </div>
          <div id="dc-humano-mismo-texto" class="text-sm text-slate-500 mt-2 ${datos.whatsapp_atencion_humana ? 'hidden' : ''}">Mismo número del bot</div>
        </div>
        <p class="text-xs text-slate-400">Si solo tienes un número, no pasa nada. Tu WhatsApp de siempre puede ser el de tu bot y el de tu consultorio.</p>
      </fieldset>
    </div>
      <button type="button" id="dc-guardar"
        class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-5 py-2.5 rounded-lg">Guardar datos</button>
      <div id="dc-guardar-ayuda" class="text-xs text-slate-400"></div>
    </div>`;

  const leer = () => ({
    nombre: document.getElementById('dc-nombre').value.trim(),
    direccion: document.getElementById('dc-direccion').value.trim(),
    doctor: document.getElementById('dc-doctor').value.trim(),
    horarios: fraseHorarios({
      lv_abre: document.getElementById('dc-lv-abre').value,
      lv_cierra: document.getElementById('dc-lv-cierra').value,
      sab_abre: document.getElementById('dc-sab-abre').value,
      sab_cierra: document.getElementById('dc-sab-cierra').value,
      dom_abre: document.getElementById('dc-dom-abre').value,
      dom_cierra: document.getElementById('dc-dom-cierra').value,
      lv2_abre: document.getElementById('dc-lv2-abre').value,
      lv2_cierra: document.getElementById('dc-lv2-cierra').value,
      sab2_abre: document.getElementById('dc-sab2-abre').value,
      sab2_cierra: document.getElementById('dc-sab2-cierra').value,
    }),
    pagos: frasePagos(
      [...bloque.querySelectorAll('.dc-pago:checked')].map((c) => c.value),
      document.getElementById('dc-pago-otra').value.trim()),
    agendaMax: document.getElementById('dc-agenda-max').value.trim(),
    agendaDescanso: document.getElementById('dc-agenda-descanso').value.trim(),
    whatsapp: document.getElementById('dc-lada').value +
      document.getElementById('dc-whatsapp').value.replace(/\D/g, ''),
    oficina: document.getElementById('dc-sin-oficina').checked
      ? '' : document.getElementById('dc-oficina').value.trim().replace(/^52(?=\d{10}$)/, ''),
    humano: document.getElementById('dc-humano-mismo').checked
      ? '' : document.getElementById('dc-humano-lada').value +
        document.getElementById('dc-humano').value.replace(/\D/g, ''),
  });
  const inicial = JSON.stringify(leer());

  const pintarEstado = () => {
    const d = leer();
    const faltan = [];
    if (!d.nombre) faltan.push('nombre del consultorio');
    if (!d.direccion) faltan.push('dirección');
    if (!d.doctor) faltan.push('nombre de quien atiende');
    if (!d.horarios) faltan.push('horarios');
    if (!d.pagos) faltan.push('formas de pago');
    if (!numeroConectado && document.getElementById('dc-whatsapp').value.replace(/\D/g, '') && d.whatsapp.length < 12) faltan.push('WhatsApp completo');
    const caja = document.getElementById('datos-estado');
    if (faltan.length) {
      caja.innerHTML = `<div class="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-sm text-amber-900">Te falta completar: <strong>${faltan.join(', ')}</strong>. Sin eso, tu bot no puede contestarlo.</div>`;
    } else if (clinica && !clinica.datos_revisados_en) {
      caja.innerHTML = `
      <div class="bg-amber-50 border border-amber-300 rounded-2xl p-4 text-sm text-amber-900">
        <strong>Revisa estos datos: tu bot los está diciendo a tus pacientes.</strong>
        <button type="button" id="dc-revisados" class="bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm px-4 py-2 rounded-lg ml-2 mt-2 sm:mt-0">Ya revisé mis datos</button>
      </div>`;
    } else {
      caja.innerHTML = '<div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-sm text-emerald-800 font-semibold">✓ Datos completos: tu bot puede contestar horarios, ubicación y pagos.</div>';
    }
    const btnRevisados = document.getElementById('dc-revisados');
    if (btnRevisados) {
      btnRevisados.onclick = async () => {
        await supabase.from('clinicas')
          .update({ datos_revisados_en: new Date().toISOString() }).eq('id', clinicaId);
        mostrarNotificacion('✓ Datos revisados. Tu bot dice tus datos reales.', 'success');
        cargarPanelConfiguracion();
      };
    }
    // Estado real del WhatsApp contra el número conectado.
    const estadoWa = document.getElementById('dc-whatsapp-estado');
    const conectado = numeroConectado;
    if (conectado) {
      estadoWa.innerHTML = '<span class="text-emerald-700">🟢 Este número está conectado.</span>';
    } else {
      estadoWa.innerHTML = `<span class="text-amber-700">⚠️ Este número aún no está conectado.</span>
        <button type="button" class="dc-ir-conectar bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg ml-2">Ir a Conectar WhatsApp</button>`;
    }
    const btnConectar = estadoWa.querySelector('.dc-ir-conectar');
    if (btnConectar) {
      btnConectar.onclick = () => {
        const boton = [...document.querySelectorAll('button, a')]
          .find((b) => b.textContent.includes('Bot WhatsApp') && b.offsetParent !== null);
        if (boton) boton.click();
      };
    }
    // Así lo dice tu bot: las tres respuestas exactas.
    const burbuja = (titulo, texto) => `
      <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 max-w-md">
        <div class="text-xs font-bold text-emerald-700 mb-2">${titulo}</div>
        <div class="bg-white rounded-xl p-3 text-sm text-slate-800 shadow">${esc(texto)}</div>
      </div>`;
    bloque.querySelector('[data-datos-cuerpo="bot"]').innerHTML =
      burbuja('Cuando un paciente pregunta horarios, tu bot contesta:',
        d.horarios ? `Nuestros horarios de atención son ${d.horarios}.` : 'Todavía no hay horarios: tu bot no puede contestar esto.') +
      burbuja('Cuando un paciente pregunta ubicación, tu bot contesta:',
        d.direccion ? `Nos encontramos en ${d.direccion}. ¡Te esperamos!` : 'Todavía no hay dirección: tu bot no puede contestar esto.') +
      burbuja('Cuando un paciente pregunta cómo pagar, tu bot contesta:',
        d.pagos ? `Aceptamos ${d.pagos}.` : 'Todavía no hay formas de pago: tu bot no puede contestar esto.') +
      burbuja('El día de su cita, tu bot le da la bienvenida:',
        d.doctor ? `¡Buenos días! Hoy es el día de tu cita. En ${d.nombre || 'tu consultorio'} ya te estamos esperando: ${d.doctor} tiene apartado tu espacio.` : 'Todavía no hay nombre de quien atiende: la bienvenida no puede nombrar a tu doctor.');
    // Ejemplo vivo de la agenda: cuántas citas de 60 minutos caben
    // en el horario de lunes a viernes con el descanso elegido.
    const ejAgenda = document.getElementById('dc-agenda-ejemplo');
    if (ejAgenda) {
      const hL = horariosGuardados(d.horarios).lv;
      if (hL.abre && hL.cierra) {
        const aMin = (x) => { const [h, m] = x.split(':').map(Number); return h * 60 + m; };
        const jornada = (aMin(hL.cierra) - aMin(hL.abre)) +
          (hL.abre2 && hL.cierra2 ? aMin(hL.cierra2) - aMin(hL.abre2) : 0);
        const descanso = Math.max(0, parseInt(d.agendaDescanso, 10) || 0);
        const caben = Math.max(0, Math.floor((jornada + descanso) / (60 + descanso)));
        const max = parseInt(d.agendaMax, 10) || 8;
        ejAgenda.textContent = `Ejemplo: de ${horaBonita(hL.abre)} a ${horaBonita(hL.cierra)}${hL.abre2 && hL.cierra2 ? ` y de ${horaBonita(hL.abre2)} a ${horaBonita(hL.cierra2)}` : ''}, con citas de 60 minutos` +
          (descanso ? ` y ${descanso} de descanso` : '') +
          `, caben ${caben} citas al día.` +
          ` Tu bot ofrecerá máximo ${Math.min(max, caben)}.`;
      } else {
        ejAgenda.textContent = '';
      }
    }
    const btnGuardar = document.getElementById('dc-guardar');
    const cambio = JSON.stringify(d) !== inicial;
    btnGuardar.disabled = !cambio;
    btnGuardar.classList.toggle('opacity-50', !cambio);
    const ayuda = document.getElementById('dc-guardar-ayuda');
    if (ayuda) {
      ayuda.textContent = faltan.length
        ? 'Para guardar falta: ' + faltan.join(', ') + '.'
        : (cambio ? 'Tienes cambios sin guardar.' : 'Sin cambios por guardar.');
    }
  };

  bloque.querySelectorAll('[data-datos-tab]').forEach((b) => {
    b.onclick = () => {
      bloque.querySelectorAll('[data-datos-tab]').forEach((x) => {
        x.className = 'px-4 py-2 rounded-full text-sm font-semibold ' +
          (x === b ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600');
      });
      bloque.querySelectorAll('[data-datos-cuerpo]').forEach((c) => {
        c.classList.toggle('hidden', c.dataset.datosCuerpo !== b.dataset.datosTab);
      });
    };
  });
  const sincronizarNumeros = () => {
    const sinOficina = document.getElementById('dc-sin-oficina');
    const oficina = document.getElementById('dc-oficina');
    if (sinOficina && oficina) oficina.disabled = sinOficina.checked;
    const mismo = document.getElementById('dc-humano-mismo');
    const campo = document.getElementById('dc-humano-campo');
    const texto = document.getElementById('dc-humano-mismo-texto');
    if (mismo && campo && texto) {
      campo.classList.toggle('hidden', mismo.checked);
      texto.classList.toggle('hidden', !mismo.checked);
    }
  };
  bloque.addEventListener('change', sincronizarNumeros);
  sincronizarNumeros();
  bloque.addEventListener('input', pintarEstado);
  bloque.addEventListener('change', pintarEstado);
  pintarEstado();

  const guardarDatos = async (e) => {
    if (e) e.preventDefault();
    const btnGuardar = document.getElementById('dc-guardar');
    if (btnGuardar) { btnGuardar.disabled = true; btnGuardar.textContent = 'Guardando…'; }
    try {
    const d = leer();
    const errores = bloque.querySelectorAll('.dc-error');
    errores.forEach((x) => { x.textContent = ''; });
    if (!d.nombre) { errores[0].textContent = 'El nombre del consultorio es obligatorio.'; return; }
    if (!d.direccion) { errores[1].textContent = 'La dirección es obligatoria.'; return; }
    if (!d.horarios) { errores[2].textContent = 'Pon al menos el horario de lunes a viernes.'; return; }
    if (!d.pagos) { errores[3].textContent = 'Marca al menos una forma de pago.'; return; }
    if (!numeroConectado && document.getElementById('dc-whatsapp').value.replace(/\D/g, '') && d.whatsapp.length < 12) { errores[4].textContent = 'Revisa el número de WhatsApp.'; return; }

    const cambios = {
      nombre_clinica: d.nombre, direccion: d.direccion,
      nombre_doctor: d.doctor || null,
      horarios: d.horarios, formas_pago: d.pagos,
      whatsapp_atencion_humana: d.humano || null,
      agenda_max_citas: parseInt(d.agendaMax, 10) || 8,
      agenda_descanso_min: Math.max(0, parseInt(d.agendaDescanso, 10) || 0),
    };
    let error;
    if (data && data.id) {
      error = (await supabase.from('configuracion_clinica').update(cambios)
        .eq('id', data.id).eq('clinica_id', clinicaId)).error;
    } else {
      error = (await supabase.from('configuracion_clinica')
        .insert([{ ...cambios, clinica_id: clinicaId }])).error;
    }
    if (error) { mostrarNotificacion(`Error: ${error.message}`, 'error'); return; }
    const cambiosClinica = { datos_revisados_en: new Date().toISOString(), telefono: d.oficina || null };
    if (numeroConectado) cambiosClinica.numero_whatsapp = numeroConectado;
    const resW = await supabase.from('clinicas').update(cambiosClinica).eq('id', clinicaId);
    if (resW.error) { mostrarNotificacion(`Error: ${resW.error.message}`, 'error'); return; }
    mostrarNotificacion('Datos guardados. Tu bot ya contesta con estos datos.', 'success');
    ['nombre-clinica-sidebar', 'nombre-clinica-barra', 'nombre-clinica-menu'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = '🦷 ' + d.nombre;
    });
    document.title = d.nombre + ' - PWA';
    cargarPanelConfiguracion();
    } catch (err) {
      mostrarNotificacion('No se pudo guardar: ' + (err && err.message ? err.message : err), 'error');
      const ayuda = document.getElementById('dc-guardar-ayuda');
      if (ayuda) ayuda.textContent = 'No se pudo guardar: ' + (err && err.message ? err.message : err);
    } finally {
      const b = document.getElementById('dc-guardar');
      if (b) { b.disabled = false; b.textContent = 'Guardar datos'; }
    }
  };
  formC.onsubmit = guardarDatos;
  document.getElementById('dc-guardar')?.addEventListener('click', guardarDatos);
}
