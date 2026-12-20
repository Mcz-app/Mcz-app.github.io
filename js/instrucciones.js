// ==========================================
// instrucciones.js — INSTRUCCIONES Y SOPORTE
// Aprende, prueba y trae pacientes. Guías rápidas,
// soporte por correo con sesión de preguntas y
// respuestas, y Mis solicitudes con la conversación.
// ==========================================
import { supabase } from './config.js';
import { obtenerClinicaId } from './clinica.js';
import { mostrarNotificacion } from './utils.js';

const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const GUIAS = [
  { titulo: '1. Conecta tu WhatsApp', pasos: ['Entra a Bot WhatsApp, pestaña Conectar.', 'Escanea el QR o escribe tu número y el código.', 'Tu bot funciona con tu WhatsApp normal: sin API ni WhatsApp Business.'],
    boton: 'Ir a Conectar', destino: 'bot whatsapp', tab: '[data-bw-tab="conectar"]' },
  { titulo: '2. Revisa tus servicios y precios', pasos: ['Entra a Servicios y Precios.', 'Edita nombre y precio en el renglón.', 'Tu bot dice esos precios en vivo.'],
    boton: 'Ir a Servicios y Precios', destino: 'servicios' },
  { titulo: '3. Completa los datos de tu consultorio', pasos: ['Entra a Datos del consultorio.', 'Horarios, dirección y formas de pago.', 'En la pestaña Números, cada número con su trabajo claro.'],
    boton: 'Ir a Datos del consultorio', destino: 'datos' },
  { titulo: '4. Prueba tu bot como paciente', pasos: ['Entra a Bot WhatsApp, pestaña Conoce tu bot.', 'Escribe como paciente en el simulador.', 'Es una prueba: no se guarda ninguna cita.'],
    boton: 'Probar mi bot', destino: 'bot whatsapp', tab: '[data-bw-tab="conoce"]' },
  { titulo: '5. Comparte tu QR y trae pacientes', pasos: ['Entra a Haz crecer tu consultorio.', 'Imprime tu letrero y comparte tu enlace.', 'Un bot sin pacientes no agenda: mándale tráfico.'],
    boton: 'Ir a Haz crecer', destino: 'haz crecer', tab: '[data-guia-tab="qr"]' },
  { titulo: '6. Mi bot no contesta', pasos: ['Revisa en Bot WhatsApp, pestaña Estado, que esté conectado y encendido.', 'Escribe desde otro teléfono: tu bot no se contesta a sí mismo.', 'Si sigue igual, escríbenos en Soporte por correo.'],
    boton: 'Revisar Estado', destino: 'bot whatsapp', tab: '[data-bw-tab="estado"]' },
];

const textoLimpio = (b) => b.textContent.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\s]/gu, '').trim().toLowerCase();

function irA(destino, tabSelector) {
  const boton = [...document.querySelectorAll('.nav-tab, .nav-movil')]
    .find((b) => textoLimpio(b).includes(destino));
  if (boton) boton.click();
  if (tabSelector) {
    let intentos = 0;
    const buscar = setInterval(() => {
      const tab = document.querySelector(tabSelector);
      if (tab) { tab.click(); clearInterval(buscar); }
      if (++intentos > 20) clearInterval(buscar);
    }, 200);
  }
}

export function inicializarInstrucciones() {
  if (document.getElementById('panel-instrucciones')) return;
  const seccion = document.createElement('section');
  seccion.id = 'panel-instrucciones';
  seccion.className = 'panel-section hidden p-4 md:p-6';
  seccion.innerHTML = `
    <div class="bg-white rounded-2xl shadow p-5 md:p-6 max-w-3xl">
      <h2 class="text-xl font-bold text-sky-800 mb-1">Instrucciones</h2>
      <p class="text-sm text-slate-500 mb-4">Aprende a usar tu panel y pide ayuda cuando la necesites.</p>
      <div data-ins-cuerpo="guias" class="space-y-3">
        ${GUIAS.map((g, i) => `
          <div class="border border-slate-200 rounded-2xl">
            <button type="button" data-guia-abrir="${i}" class="w-full text-left font-bold text-sky-800 px-4 py-3">${g.titulo}</button>
            <div data-guia-detalle="${i}" class="hidden px-4 pb-4">
              <ol class="list-decimal ml-5 text-sm text-slate-700 space-y-1">
                ${g.pasos.map((p) => `<li>${p}</li>`).join('')}
              </ol>
              <button type="button" data-guia-ir="${i}" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-5 py-2.5 rounded-lg mt-3">${g.boton}</button>
            </div>
          </div>`).join('')}
      </div>
    </div>
  </section>`;
  const seccionSoporte = document.createElement('section');
  seccionSoporte.id = 'panel-soporte';
  seccionSoporte.className = 'panel-section hidden p-4 md:p-6';
  seccionSoporte.innerHTML = `
    <div class="bg-white rounded-2xl shadow p-5 md:p-6 max-w-3xl">
      <h2 class="text-xl font-bold text-sky-800 mb-1">Soporte</h2>
      <p class="text-sm text-slate-500 mb-4">Escríbenos y te respondemos por correo.</p>
      <div class="flex flex-wrap gap-2 mb-5">
        ${[['soporte', 'Soporte por correo'], ['solicitudes', 'Mis solicitudes']]
          .map(([id, titulo], i) => `
          <button data-ins-tab="${id}" class="px-4 py-2 rounded-full text-sm font-semibold ${i === 0 ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600'}">${titulo}</button>`).join('')}
      </div>
      <div data-ins-cuerpo="soporte" class="space-y-4">
        <div class="bg-sky-50 border border-sky-200 rounded-2xl p-4 text-sm text-sky-900">
          Cuéntanos qué necesitas. Te respondemos por correo en menos de <strong>48 horas hábiles</strong>.</div>
        <div id="ins-datos" class="text-sm text-slate-600">Cargando tus datos…</div>
        <label class="block text-xs font-semibold text-slate-500">Tema
          <select id="ins-tema" class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1 bg-white">
            <option>Mi bot no contesta</option><option>Conectar WhatsApp</option>
            <option>Citas y pacientes</option><option>Mi plan y pagos</option>
            <option>Otro tema</option></select></label>
        <label class="block text-xs font-semibold text-slate-500">Tu pregunta
          <textarea id="ins-mensaje" rows="4" class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"
            placeholder="Cuéntanos qué pasó, paso a paso."></textarea></label>
        <label class="block text-xs font-semibold text-slate-500">Captura (opcional)
          <input id="ins-captura" type="file" accept="image/*" class="block mt-1 text-sm"></label>
        <button type="button" id="ins-enviar" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-5 py-2.5 rounded-lg">Enviar pregunta</button>
        <div id="ins-confirmacion"></div>
      </div>
      <div data-ins-cuerpo="solicitudes" class="hidden space-y-3">
        <div id="ins-lista" class="text-sm text-slate-600">Cargando tus solicitudes…</div>
      </div>
    </div>`;
  const referencia = document.querySelector('.panel-section');
  if (referencia && referencia.parentElement) { referencia.parentElement.appendChild(seccion); referencia.parentElement.appendChild(seccionSoporte); }

  const abrirTab = (id) => {
    seccionSoporte.querySelectorAll('[data-ins-tab]').forEach((x) => {
      x.className = 'px-4 py-2 rounded-full text-sm font-semibold ' +
        (x.dataset.insTab === id ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600');
    });
    seccionSoporte.querySelectorAll('[data-ins-cuerpo]').forEach((c) => {
      c.classList.toggle('hidden', c.dataset.insCuerpo !== id);
    });
    if (id === 'soporte') cargarDatos();
    if (id === 'solicitudes') cargarSolicitudes();
  };
  seccionSoporte.querySelectorAll('[data-ins-tab]').forEach((b) =>
    b.addEventListener('click', () => abrirTab(b.dataset.insTab)));
  seccion.querySelectorAll('[data-guia-abrir]').forEach((b) =>
    b.addEventListener('click', () => {
      seccion.querySelector(`[data-guia-detalle="${b.dataset.guiaAbrir}"]`)
        .classList.toggle('hidden');
    }));
  seccion.querySelectorAll('[data-guia-ir]').forEach((b) =>
    b.addEventListener('click', () => {
      const g = GUIAS[Number(b.dataset.guiaIr)];
      irA(g.destino, g.tab);
    }));

  const agregarEntrada = (ultimo) => {
    if (!ultimo) return;
    const item = ultimo.cloneNode(true);
    item.setAttribute('data-target', 'panel-instrucciones');
    item.removeAttribute('id');
    item.innerHTML = '📖 Instrucciones';
    item.classList.remove('bg-sky-700', 'font-bold');
    ultimo.after(item);
  };
  const menuMovil = document.getElementById('menu-movil');
  const tabsMovil = menuMovil ? menuMovil.querySelectorAll('.nav-movil') : [];
  agregarEntrada(tabsMovil[tabsMovil.length - 1]);
  const tabsPc = document.querySelectorAll('.nav-tab');
  agregarEntrada(tabsPc[tabsPc.length - 1]);
  // Soporte visible en Tu cuenta: abre directo Soporte por correo.
  const agregarSoporte = (ultimo) => {
    if (!ultimo || document.querySelector('[data-soporte-entrada]')) return;
    const item = ultimo.cloneNode(true);
    item.setAttribute('data-target', 'panel-soporte');
    item.setAttribute('data-soporte-entrada', '1');
    item.removeAttribute('id');
    item.innerHTML = '✉️ Soporte';
    item.classList.remove('bg-sky-700', 'font-bold');
    item.addEventListener('click', () => setTimeout(() => abrirTab('soporte'), 150));
    ultimo.after(item);
  };
  agregarSoporte(tabsPc[tabsPc.length - 1]);

  document.getElementById('ins-enviar').onclick = enviarPregunta;
}

async function datosClinica() {
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return null;
  const { data } = await supabase.from('clinicas')
    .select('id, nombre_clinica, plan, email').eq('id', clinicaId).maybeSingle();
  return data;
}

async function cargarDatos() {
  const caja = document.getElementById('ins-datos');
  const d = await datosClinica();
  if (!caja || !d) return;
  caja.innerHTML = `Consultorio: <strong>${esc(d.nombre_clinica)}</strong> ·
    Plan: <strong>${esc((d.plan || 'basica').replace(/^./, (c) => c.toUpperCase()))}</strong> ·
    Correo: <strong>${esc(d.email)}</strong>`;
}

async function enviarPregunta() {
  const mensaje = document.getElementById('ins-mensaje').value.trim();
  if (!mensaje) { mostrarNotificacion('Escribe tu pregunta.', 'error'); return; }
  const d = await datosClinica();
  if (!d) { mostrarNotificacion('No encontramos tu consultorio.', 'error'); return; }
  let captura = '';
  const archivo = document.getElementById('ins-captura').files[0];
  if (archivo) {
    if (archivo.size > 1500000) {
      mostrarNotificacion('La captura pesa mucho. Mándala más ligera.', 'error'); return;
    }
    captura = await new Promise((res) => {
      const lector = new FileReader();
      lector.onload = () => res(String(lector.result || ''));
      lector.readAsDataURL(archivo);
    });
  }
  const { data: solicitud, error } = await supabase.from('solicitudes_soporte')
    .insert({ clinica_id: d.id, tema: document.getElementById('ins-tema').value })
    .select('id').single();
  if (error) { mostrarNotificacion(`Error: ${error.message}`, 'error'); return; }
  const { error: errorMensaje } = await supabase.from('mensajes_soporte')
    .insert({ solicitud_id: solicitud.id, autor: 'dentista', mensaje, captura });
  if (errorMensaje) { mostrarNotificacion(`Error: ${errorMensaje.message}`, 'error'); return; }
  // El correo sale del servidor; la solicitud ya quedó guardada.
  supabase.functions.invoke('enviar-soporte', { body: { solicitud_id: solicitud.id } })
    .catch(() => {});
  document.getElementById('ins-mensaje').value = '';
  document.getElementById('ins-confirmacion').innerHTML =
    '<div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-sm text-emerald-800 font-semibold">' +
    'Tu pregunta quedó registrada. Te respondemos a tu correo en menos de 48 horas hábiles. ' +
    'También la verás en Mis solicitudes.</div>';
}

async function cargarSolicitudes() {
  const caja = document.getElementById('ins-lista');
  const d = await datosClinica();
  if (!caja || !d) return;
  const { data: solicitudes } = await supabase.from('solicitudes_soporte')
    .select('id, tema, estado, creado_en').eq('clinica_id', d.id)
    .order('creado_en', { ascending: false });
  if (!solicitudes || !solicitudes.length) {
    caja.innerHTML = `<p class="mb-3">Todavía no tienes solicitudes.</p>
      <button type="button" id="ins-ir-soporte" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-5 py-2.5 rounded-lg">Escribir a soporte</button>`;
    document.getElementById('ins-ir-soporte').onclick = () =>
      document.querySelector('[data-ins-tab="soporte"]')?.click();
    return;
  }
  const estados = { recibida: 'Recibida', respondida: 'Respondida', en_revision: 'En revisión', resuelta: 'Resuelta' };
  caja.innerHTML = solicitudes.map((s) => `
    <div class="border border-slate-200 rounded-2xl">
      <button type="button" data-sol-abrir="${s.id}" class="w-full text-left px-4 py-3">
        <span class="font-bold text-sky-800">${esc(s.tema)}</span>
        <span class="text-slate-500"> · ${new Date(s.creado_en).toLocaleDateString('es-MX')} · ${estados[s.estado] || s.estado}</span>
      </button>
      <div data-sol-detalle="${s.id}" class="hidden px-4 pb-4 space-y-3"></div>
    </div>`).join('');
  caja.querySelectorAll('[data-sol-abrir]').forEach((b) =>
    b.addEventListener('click', () => abrirSolicitud(b.dataset.solAbrir)));
}

async function abrirSolicitud(id) {
  const caja = document.querySelector(`[data-sol-detalle="${id}"]`);
  if (!caja) return;
  caja.classList.toggle('hidden');
  if (caja.classList.contains('hidden')) return;
  const { data: mensajes } = await supabase.from('mensajes_soporte')
    .select('autor, mensaje, captura, creado_en').eq('solicitud_id', id)
    .order('creado_en', { ascending: true });
  caja.innerHTML = (mensajes || []).map((m) => `
    <div class="${m.autor === 'soporte' ? 'bg-emerald-50 border-emerald-200' : 'bg-sky-50 border-sky-200'} border rounded-2xl p-3">
      <div class="text-xs font-bold ${m.autor === 'soporte' ? 'text-emerald-800' : 'text-sky-800'}">
        ${m.autor === 'soporte' ? 'Soporte DentaBook' : 'Tú'} · ${new Date(m.creado_en).toLocaleString('es-MX')}</div>
      <div class="text-sm text-slate-800 whitespace-pre-wrap">${esc(m.mensaje)}</div>
      ${m.captura ? `<img src="${m.captura}" alt="Captura" class="mt-2 max-w-full rounded-lg border">` : ''}
    </div>`).join('') + `
    <textarea data-sol-respuesta="${id}" rows="3" placeholder="Seguir preguntando…"
      class="w-full border border-slate-300 rounded-lg px-3 py-2"></textarea>
    <label class="text-sm text-slate-600">Captura (opcional)
      <input type="file" accept="image/*" data-sol-captura="${id}" class="block mt-1 text-sm"></label>
    <button type="button" data-sol-enviar="${id}"
      class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-5 py-2.5 rounded-lg">Enviar</button>`;
  caja.querySelector(`[data-sol-enviar="${id}"]`).onclick = async () => {
    const texto = caja.querySelector(`[data-sol-respuesta="${id}"]`).value.trim();
    if (!texto) return;
    let captura = '';
    const archivo = caja.querySelector(`[data-sol-captura="${id}"]`).files[0];
    if (archivo) {
      if (archivo.size > 1500000) {
        mostrarNotificacion('La captura pesa mucho. Mándala más ligera.', 'error'); return;
      }
      captura = await new Promise((res) => {
        const lector = new FileReader();
        lector.onload = () => res(lector.result);
        lector.readAsDataURL(archivo);
      });
    }
    const { error } = await supabase.from('mensajes_soporte')
      .insert({ solicitud_id: id, autor: 'dentista', mensaje: texto, captura });
    if (error) { mostrarNotificacion(`Error: ${error.message}`, 'error'); return; }
    await supabase.from('solicitudes_soporte')
      .update({ estado: 'recibida' }).eq('id', id);
    supabase.functions.invoke('enviar-soporte', { body: { solicitud_id: id } })
      .catch(() => {});
    caja.classList.add('hidden');
    abrirSolicitud(id);
  };
}
