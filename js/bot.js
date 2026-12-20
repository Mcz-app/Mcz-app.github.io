// ==========================================
// bot.js — BOT WHATSAPP, versión Básica $499
// Este bot es el producto: obtiene citas. El dentista edita
// el flujo instalado por defecto bajo su propia responsabilidad.
// Pestañas: Estado | Bienvenida y palabras clave |
// Preguntas para agendar | Preguntas frecuentes.
// Sin pop-ups para administrar: se despliega hacia abajo.
// ==========================================
import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';
import { obtenerClinicaId } from './clinica.js';
import { PASOS } from './bot-preguntas.js';

const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const limpio = (v) => String(v || '').normalize('NFD')
  .replace(/[̀-ͯ]/g, '').toLowerCase().trim();



const DUPLICADAS = ['horario', 'ubicacion', 'ubicación', 'ubican', 'direccion', 'dirección',
  'pago', 'limpieza', 'precio'];

// La pestaña donde está parado el dentista en Bot WhatsApp. Se
// recuerda entre recargas del bloque: guardar en una pestaña ya
// no lo regresa a Estado.
let pestanaBotActiva = 'estado';

export async function cargarPanelFaqs() {
  const lista = document.getElementById('lista-faqs-admin');
  if (!lista) return;
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return;

  const seccion = lista.closest('.panel-section') || lista.parentElement;
  [...seccion.children].forEach((hijo) => {
    if (hijo.id !== 'bot-whatsapp-bloque') hijo.classList.add('hidden');
  });
  let bloque = document.getElementById('bot-whatsapp-bloque');
  if (!bloque) {
    bloque = document.createElement('div');
    bloque.id = 'bot-whatsapp-bloque';
    seccion.prepend(bloque);
  }
  bloque.innerHTML = '<div class="text-slate-400 text-center py-4">Cargando tu bot…</div>';

  const hace7 = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const [{ data: conf }, { data: clinica }, { data: faqs },
    { data: preguntas }, { count: agendadas }, { count: confirmadas },
    { data: servicios }, { data: ultimaCita }] = await Promise.all([
    supabase.from('configuracion_clinica')
      .select('id, mensaje_bienvenida, mensaje_bot_apagado, bot_activo, palabras_clave, nombre_clinica, direccion, nombre_doctor, horarios, agenda_max_citas, agenda_descanso_min')
      .eq('clinica_id', clinicaId).maybeSingle(),
    supabase.from('clinicas')
      .select('numero_whatsapp, evolution_instance, estado, fin_prueba_gratis, fecha_vencimiento, bot_revisado_en')
      .eq('id', clinicaId).maybeSingle(),
    supabase.from('faqs_clinica').select('*').eq('clinica_id', clinicaId),
    supabase.from('preguntas_spin').select('paso, pregunta').eq('clinica_id', clinicaId),
    supabase.from('citas').select('id', { count: 'exact', head: true })
      .eq('clinica_id', clinicaId).eq('origen', 'bot').gte('creado_en', hace7),
    supabase.from('citas').select('id', { count: 'exact', head: true })
      .eq('clinica_id', clinicaId).eq('confirmacion_origen', 'recordatorio')
      .gte('creado_en', hace7),
    supabase.from('servicios').select('id, nombre, precio, activo, orden, duracion_minutos')
      .eq('clinica_id', clinicaId).eq('activo', true).order('orden'),
    supabase.from('citas').select('paciente_id, creado_en')
      .eq('clinica_id', clinicaId).eq('origen', 'bot')
      .order('creado_en', { ascending: false }).limit(1),
  ]);

  const vencida = clinica && clinica.estado !== 'activa' &&
    ((clinica.fin_prueba_gratis && new Date(clinica.fin_prueba_gratis) < new Date()) ||
     (clinica.fecha_vencimiento && new Date(clinica.fecha_vencimiento) < new Date()));
  // Vínculo real: se pregunta a Conectar WhatsApp, no se lee el
  // número escrito en Datos. Sin respuesta, no hay vínculo.
  let conectado = false;
  let numeroConectado = '';
  try {
    const { data: estadoWa } = await supabase.functions.invoke('conectar-whatsapp', {
      body: { accion: 'estado' },
    });
    conectado = !!(estadoWa && (estadoWa.conectado || estadoWa.estado === 'open' ||
      estadoWa.state === 'open'));
    numeroConectado = String(estadoWa?.numeroCompleto || estadoWa?.numero || estadoWa?.number || '').replace(/\D/g, '');
  } catch (e) { conectado = false; }
  const numeroReal = numeroConectado || String(clinica?.numero_whatsapp || '').replace(/\D/g, '');
  const encendido = !conf || conf.bot_activo !== false;
  const mapaPreguntas = {};
  (preguntas || []).forEach((r) => { mapaPreguntas[r.paso] = r.pregunta; });
  const esDuplicada = (f) => DUPLICADAS.some((d) =>
    limpio(f.pregunta).includes(limpio(d)) || limpio(f.respuesta).includes(limpio(d)));
  const propias = (faqs || []).filter((f) => !esDuplicada(f));
  const duplicadas = (faqs || []).filter((f) => !propias.includes(f));

  const burbuja = (texto) => `
    <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 max-w-md">
      <div class="bg-white rounded-xl p-3 text-sm text-slate-800 shadow whitespace-pre-line">${esc(texto)}</div>
    </div>`;

  bloque.innerHTML = `
    <div class="tabs-deslizantes mb-4">
      ${[['estado', 'Estado'], ['conectar', 'Conectar'], ['bienvenida', 'Bienvenida y palabras clave'],
         ['agendar', 'Preguntas para agendar'], ['faq', 'Respuestas a pacientes'],
         ['conoce', 'Conoce tu bot']]
        .map(([clave, texto], i) => `
        <button type="button" data-bw-tab="${clave}"
          class="px-4 py-2 rounded-full text-sm font-semibold ${i === 0 ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600'}">${texto}</button>`).join('')}
    </div>

    <div data-bw-cuerpo="estado" class="space-y-4">
      ${vencida
        ? '<div class="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-sm text-rose-900 font-semibold">Tu bot está apagado porque tu cuenta venció. Reactiva tu cuenta para que vuelva a atender.</div>'
        : !conectado
          ? `<div class="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm text-amber-900">
               <strong>Tu bot todavía no atiende: falta conectar tu WhatsApp.</strong>
               <button type="button" class="bw-ir-conectar bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-4 py-2 rounded-lg ml-2 mt-2 sm:mt-0">Conectar mi WhatsApp</button>
             </div>`
          : encendido
            ? `<div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-sm text-emerald-900">
                 <strong>🟢 Tu bot está atendiendo</strong> en el número ${esc(numeroReal)}.
                 <div class="mt-3">
                   <button type="button" id="bw-apagar" class="bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm px-4 py-2 rounded-lg">Apagar mi bot</button>
                   <span class="text-xs text-emerald-800 ml-2">Si lo apagas, los pacientes reciben tu mensaje de ausencia y nadie agenda solo.</span>
                 </div>
               </div>`
            : `<div class="bg-slate-100 border border-slate-300 rounded-2xl p-4 text-sm text-slate-800">
                 <strong>Tu bot está apagado.</strong> Los pacientes reciben tu mensaje de ausencia y nadie agenda solo.
                 <div class="mt-3">
                   <button type="button" id="bw-encender" ${conectado ? '' : 'disabled'}
                     class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm px-4 py-2 rounded-lg ${conectado ? '' : 'opacity-50'}">Encender mi bot</button>
                   ${conectado ? '' : '<span class="text-xs text-slate-500 ml-2">Primero conecta tu WhatsApp.</span>'}
                 </div>
               </div>`}
    </div>

    <div data-bw-cuerpo="conectar" class="hidden space-y-4">
      <div id="bw-conectar-zona"></div>
    </div>

    <div data-bw-cuerpo="bienvenida" class="hidden space-y-4">
      <label class="block text-xs font-semibold text-slate-500">Palabras clave que despiertan tu bot
        <input id="bw-palabras" type="text" value="${esc(conf?.palabras_clave || 'QUIERO CITA')}"
          placeholder="Ejemplo: CITA DENTAL, QUIERO CITA"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1">
        <span class="text-slate-400">Las pones tú para tu consultorio, separadas por coma. No pueden ser PRECIOS, CITA, HORARIOS, UBICACIÓN ni CONFIRMAR/CANCELAR.</span>
        <span id="bw-palabras-error" class="block text-rose-600 font-semibold"></span></label>
      <label class="block text-xs font-semibold text-slate-500">Tu saludo
        <textarea id="bw-saludo" rows="4" class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1">${esc((conf?.mensaje_bienvenida || '')
          .split('\n').filter((linea) =>
            !/PRECIOS|HORARIOS|UBICACI|Puedes escribir/i.test(linea) &&
            !/^\s*[•\-]?\s*CITA\b/i.test(linea)).join('\n').trim())}</textarea>
        <span class="text-slate-400">El menú PRECIOS · CITA · HORARIOS · UBICACIÓN lo agrega el sistema al final, siempre.</span></label>
      <label class="block text-xs font-semibold text-slate-500">Mensaje cuando tu bot está apagado
        <textarea id="bw-apagado" rows="3" class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1">${esc(conf?.mensaje_bot_apagado || '')}</textarea></label>
      <div class="text-xs font-bold text-slate-500">Así lo lee tu paciente:</div>
      <div id="bw-previa-saludo"></div>
      <div id="bw-previa-apagado"></div>
      <button type="button" id="bw-guardar-bienvenida" disabled
        class="bg-sky-600 text-white font-bold text-sm px-5 py-2.5 rounded-lg opacity-50">Guardar</button>
    </div>

    <div data-bw-cuerpo="agendar" class="hidden space-y-4">
      <div class="text-sm text-slate-600">Este es el flujo que obtiene tus citas. Puedes cambiar cómo pregunta, no qué se guarda: el orden, el dato de cada respuesta, la confirmación y los recordatorios son del sistema.</div>
      ${PASOS.map((item) => `
      <div class="bg-white border border-slate-200 rounded-2xl p-4">
        <div class="font-bold text-sky-700 text-sm">${item.etiqueta}
          <span class="text-xs text-slate-400 font-semibold">· ${item.tipo}</span></div>
        <div class="text-xs text-slate-500 mt-1">${item.para} Esta pregunta decide si el paciente sigue o abandona. Cámbiala bajo tu responsabilidad.</div>
        <textarea data-bw-paso="${item.paso}" rows="2"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-2 text-sm">${esc(mapaPreguntas[item.paso] || item.defecto)}</textarea>
      </div>`).join('')}
      <div class="text-xs font-bold text-slate-500">Así lee tu paciente el flujo completo:</div>
      <div id="bw-previa-flujo" class="space-y-2"></div>
      <div class="flex flex-wrap gap-2 items-center">
        <button type="button" id="bw-guardar-flujo" disabled
          class="bg-sky-600 text-white font-bold text-sm px-5 py-2.5 rounded-lg opacity-50">Guardar preguntas</button>
        <button type="button" id="bw-fabrica"
          class="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm px-4 py-2.5 rounded-lg">Volver al flujo recomendado</button>
        <span id="bw-fabrica-confirmar" class="hidden text-sm text-rose-700 font-semibold">
          ¿Seguro? Regresan preguntas, opciones y palabras a las de fábrica.
          <button type="button" id="bw-fabrica-si" class="bg-rose-600 text-white font-bold text-xs px-3 py-1.5 rounded-lg ml-1">Sí, volver</button>
        </span>
      </div>
    </div>

    <div data-bw-cuerpo="faq" class="hidden space-y-3">
      <div class="text-sm text-slate-600">Solo respuestas propias de tu clínica: seguro dental, niños, estacionamiento. Horarios, ubicación, pagos y precios contestan en vivo desde Datos del consultorio y Servicios y Precios.</div>
      ${duplicadas.length ? `<div class="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-sm text-amber-900">
        Hay ${duplicadas.length} respuesta(s) duplicada(s) escritas a mano. Ya contestan en vivo desde Datos del consultorio y Servicios y Precios.
        <button type="button" id="bw-borrar-duplicadas" class="bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm px-4 py-2 rounded-lg ml-2 mt-2 sm:mt-0">Borrar las ${duplicadas.length} respuestas duplicadas</button>
        <div id="bw-borrar-confirmar" class="hidden mt-3">
          ¿Seguro? Horarios, ubicación y pagos seguirán contestando desde Datos del consultorio
          y precios desde Servicios y Precios, en vivo y actualizados.
          <button type="button" id="bw-borrar-si" class="bg-rose-600 text-white font-bold text-xs px-3 py-1.5 rounded-lg ml-1">Sí, borrarlas</button>
          <button type="button" id="bw-borrar-no" class="bg-slate-100 text-slate-700 font-bold text-xs px-3 py-1.5 rounded-lg">Cancelar</button>
        </div>
      </div>` : ''}
      <div id="bw-faq-lista" class="space-y-2"></div>
      <button type="button" id="bw-faq-agregar"
        class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-4 py-2 rounded-lg">+ Agregar respuesta</button>
      <div id="bw-faq-nueva" class="hidden bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
        <input id="bw-faq-nueva-pregunta" type="text" placeholder="Pregunta del paciente"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">
        <textarea id="bw-faq-nueva-respuesta" rows="3" placeholder="Respuesta de tu bot"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"></textarea>
        <button type="button" id="bw-faq-nueva-guardar"
          class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm px-4 py-2 rounded-lg">Guardar respuesta</button>
      </div>
    </div>`;

  // Conoce tu bot se agrega al final del bloque.
  const conoce = document.createElement('div');
  conoce.dataset.bwCuerpo = 'conoce';
  conoce.className = 'hidden space-y-4';
  const palabraClave = (conf?.palabras_clave || 'QUIERO CITA').split(',')[0].trim();
  conoce.innerHTML = `
    <div class="bg-white border border-slate-200 rounded-2xl p-4">
      <div class="font-bold text-sky-800">Simulador: así lo vive tu paciente</div>
      <div class="text-sm text-slate-500 mb-3">Escribe como paciente y tu bot te contesta aquí mismo. Es una prueba: no se guarda ninguna cita.</div>
      <div id="bw-sim-chat" class="space-y-2 mb-3"></div>
      <div class="flex gap-2">
        <input id="bw-sim-input" type="text" placeholder="Escribe como paciente…"
          class="flex-1 min-w-0 border border-slate-300 rounded-lg px-3 py-2 text-sm">
        <button type="button" id="bw-sim-enviar" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-4 py-2 rounded-lg shrink-0">Enviar</button>
      </div>
      <div class="text-right mt-2">
        <button type="button" id="bw-sim-reiniciar" class="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs px-3 py-1.5 rounded-lg">Reiniciar prueba</button>
      </div>
    </div>
    <div class="bg-sky-50 border border-sky-200 rounded-2xl p-4 text-sm text-sky-900">
      <strong>Pruébalo antes de editarlo.</strong> Tu bot ya viene configurado para obtener citas.
      Antes de cambiar preguntas, pruébalo como paciente: desde otro teléfono, manda tu palabra clave
      a tu número del consultorio y sigue el flujo completo.
    </div>
    <div class="bg-white border border-slate-200 rounded-2xl p-4 text-sm">
      Tu palabra clave: <strong class="text-sky-700">${esc(palabraClave)}</strong>
      <button type="button" id="bw-copiar-palabra" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg ml-2">Copiar</button>
      ${conectado && encendido ? `<a class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg ml-1"
        target="_blank" href="https://wa.me/${esc(clinica.numero_whatsapp)}?text=${encodeURIComponent(palabraClave)}">Abrir el chat</a>
      <div class="mt-3"><img alt="QR para probar tu bot" class="w-36 h-36"
        src="https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent('https://wa.me/' + clinica.numero_whatsapp + '?text=' + encodeURIComponent(palabraClave))}"></div>`
      : conectado
        ? '<div class="text-amber-700 font-semibold mt-2">Tu bot está apagado: enciéndelo en Estado para probarlo.</div>'
        : `<div class="text-amber-700 font-semibold mt-2">Tu WhatsApp no está conectado. Tu bot no puede atender pacientes todavía.</div>
           <button type="button" class="bw-ir-conectar bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-4 py-2 rounded-lg mt-2">Conectar mi WhatsApp</button>`}
    </div>
    <div class="text-sm text-slate-600">
      Qué revisar en la prueba: si se entiende la primera pregunta, si las opciones de número
      son claras y si termina en cita agendada. Edita y vuelve a probar, comparando el antes y el después.
    </div>
    <div class="border-t border-slate-200 pt-4">
      <button type="button" id="bw-reiniciar"
        class="bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm px-4 py-2 rounded-lg">Reiniciar mi bot a como venía</button>
      <div id="bw-reiniciar-confirmar" class="hidden mt-3 bg-rose-50 border border-rose-200 rounded-2xl p-4 text-sm text-rose-900">
        ¿Seguro? Tu bot volverá a las preguntas y respuestas con las que venía configurado.
        Se pierden tus cambios en palabras clave, saludo y preguntas.
        Tus citas, pacientes, servicios y datos del consultorio no se tocan.
        <div class="mt-3 flex gap-2">
          <button type="button" id="bw-reiniciar-si" class="bg-rose-600 text-white font-bold text-sm px-4 py-2 rounded-lg">Sí, reiniciar mi bot</button>
          <button type="button" id="bw-reiniciar-no" class="bg-slate-100 text-slate-700 font-bold text-sm px-4 py-2 rounded-lg">Cancelar</button>
        </div>
      </div>
    </div>`;
  bloque.appendChild(conoce);

  // ---- Simulador de Conoce tu bot: vive en bot-simulador.js ----
  import('./bot-simulador.js')
    .then((m) => m.iniciarSimulador({ conf, clinicaId, servicios, mapaPreguntas }))
    .catch(() => {});

  document.getElementById('bw-copiar-palabra').onclick = async () => {
    await navigator.clipboard.writeText(palabraClave);
    mostrarNotificacion('Palabra clave copiada.', 'success');
  };
  document.getElementById('bw-reiniciar').onclick = () =>
    document.getElementById('bw-reiniciar-confirmar').classList.remove('hidden');
  document.getElementById('bw-reiniciar-no').onclick = () =>
    document.getElementById('bw-reiniciar-confirmar').classList.add('hidden');
  document.getElementById('bw-reiniciar-si').onclick = async () => {
    await supabase.from('preguntas_spin').delete().eq('clinica_id', clinicaId);
    if (conf && conf.id) {
      await supabase.from('configuracion_clinica').update({
        palabras_clave: null, mensaje_bienvenida: null, mensaje_bot_apagado: null,
      }).eq('id', conf.id).eq('clinica_id', clinicaId);
    }
    mostrarNotificacion('Tu bot volvió a como venía.', 'success');
    cargarPanelFaqs();
  };

  const irA = (texto) => {
    const boton = [...document.querySelectorAll('button, a')]
      .find((b) => b.textContent.includes(texto) && b.offsetParent !== null);
    if (boton) boton.click();
  };
  bloque.querySelectorAll('.bw-ir-conectar').forEach((b) =>
    b.addEventListener('click', () =>
      bloque.querySelector('[data-bw-tab="conectar"]')?.click()));

  bloque.querySelectorAll('[data-bw-tab]').forEach((b) => {
    b.onclick = () => {
      pestanaBotActiva = b.dataset.bwTab;
      bloque.querySelectorAll('[data-bw-tab]').forEach((x) => {
        x.className = 'px-4 py-2 rounded-full text-sm font-semibold ' +
          (x === b ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600');
      });
      bloque.querySelectorAll('[data-bw-cuerpo]').forEach((cuerpo) => {
        cuerpo.classList.toggle('hidden', cuerpo.dataset.bwCuerpo !== b.dataset.bwTab);
      });
      if (b.dataset.bwTab === 'conectar') {
        const zona = document.getElementById('bw-conectar-zona');
        const contenedor = document.getElementById('evolution-qr-container');
        if (zona && contenedor && contenedor.parentElement !== zona) zona.appendChild(contenedor);
        import('./conectar-whatsapp.js')
          .then((m) => m.cargarPanelWhatsApp())
          .catch(() => {});
      }
    };
  });
  // Recién pintado el bloque, regresa solo a la pestaña donde
  // estaba el dentista (al guardar ya no cae en Estado).
  if (pestanaBotActiva !== 'estado') {
    bloque.querySelector(`[data-bw-tab="${pestanaBotActiva}"]`)?.click();
  }

  const marcarRevisado = async () => {
    await supabase.from('clinicas')
      .update({ bot_revisado_en: new Date().toISOString() }).eq('id', clinicaId);
  };
  const btnRevisado = document.getElementById('bw-revisado');
  if (btnRevisado) {
    btnRevisado.onclick = async () => {
      await marcarRevisado();
      mostrarNotificacion('✓ Bot revisado. Ya atiende con tus preguntas.', 'success');
      cargarPanelFaqs();
    };
  }

  const cambiarEncendido = async (nuevo) => {
    const cambios = { bot_activo: nuevo };
    const error = conf && conf.id
      ? (await supabase.from('configuracion_clinica').update(cambios)
          .eq('id', conf.id).eq('clinica_id', clinicaId)).error
      : (await supabase.from('configuracion_clinica')
          .insert([{ ...cambios, clinica_id: clinicaId }])).error;
    if (error) { mostrarNotificacion(`Error: ${error.message}`, 'error'); return; }
    mostrarNotificacion(nuevo ? 'Tu bot está atendiendo.' : 'Tu bot está apagado.', 'success');
    cargarPanelFaqs();
  };
  document.getElementById('bw-encender')?.addEventListener('click', () => cambiarEncendido(true));
  document.getElementById('bw-apagar')?.addEventListener('click', () => cambiarEncendido(false));

  // Bienvenida y palabras clave: vive en bot-bienvenida.js
  import('./bot-bienvenida.js')
    .then((m) => m.iniciarBienvenida({
      clinicaId, conf, burbuja, marcarRevisado, alGuardar: cargarPanelFaqs }))
    .catch(() => {});

  // Preguntas para agendar: vive en bot-preguntas.js
  import('./bot-preguntas.js')
    .then((m) => m.iniciarPreguntas({
      bloque, clinicaId, conf, servicios, burbuja,
      marcarRevisado, alGuardar: cargarPanelFaqs }))
    .catch(() => {});

  // Respuestas a pacientes: vive en bot-respuestas.js
  import('./bot-respuestas.js')
    .then((m) => m.iniciarRespuestas({
      clinicaId, propias, duplicadas, alGuardar: cargarPanelFaqs }))
    .catch(() => {});
}
