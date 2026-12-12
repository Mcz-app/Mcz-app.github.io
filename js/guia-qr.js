// ==========================================
// guia-qr.js — GUÍA QR DEL CONSULTORIO
// Sección con pestañas secundarias, sin scroll:
// 1) Cómo activar tu bot  2) Cómo traer pacientes  3) Cómo interactúa tu paciente
// Se inyecta sola en el menú y en la vista, sin tocar index.html.
// ==========================================
import { supabase } from './config.js';
import { obtenerClinicaId } from './clinica.js';

const PESTANAS = [
  {
    id: 'activar',
    titulo: '1. Cómo activar tu bot',
    cuerpo: `
      <p class="mb-3">Tu bot trabaja con el WhatsApp de tu consultorio. Activarlo toma un minuto:</p>
      <ol class="list-decimal ml-5 space-y-2">
        <li>Entra a <strong>Conectar WhatsApp</strong> en el menú.</li>
        <li>Elige cómo vincular: escanear el código QR con otro teléfono, o vincular con código desde el mismo teléfono.</li>
        <li>En WhatsApp ve a <strong>Dispositivos vinculados → Vincular un dispositivo</strong>.</li>
        <li>Cuando la pantalla diga <strong>WhatsApp conectado</strong>, tu bot ya contesta solo.</li>
      </ol>
      <p class="mt-3 text-sm text-slate-500">Antes de conectar, revisa Datos del consultorio, Servicios y Precios y las respuestas del bot: eso es lo que tu bot le dice a tus pacientes.</p>`,
  },
  {
    id: 'traer',
    titulo: '2. Cómo traer pacientes a tu bot',
    cuerpo: `
      <p class="mb-3">El QR de tu consultorio lleva directo a tu bot: el paciente lo escanea y ya está platicando para agendar. Ponlo donde tus pacientes ya están:</p>
      <ul class="list-disc ml-5 space-y-2">
        <li><strong>Pared de la calle:</strong> un letrero con el QR y la frase "Agenda tu cita por WhatsApp". Trabaja aunque el consultorio esté cerrado.</li>
        <li><strong>Escritorio y recepción:</strong> el paciente que ya vino agenda su siguiente cita antes de salir.</li>
        <li><strong>Tarjetas de presentación:</strong> el QR atrás, con "Escanea y agenda".</li>
        <li><strong>Redes sociales:</strong> el enlace de tu bot en la biografía y en tus publicaciones.</li>
        <li><strong>Publicidad:</strong> volantes y anuncios con el QR grande. Cada escaneo es un paciente hablando con tu bot.</li>
      </ul>
      <div class="mt-4 bg-sky-50 border border-sky-200 rounded-xl p-4">
        <div class="font-bold mb-1">Tu enlace y tu QR</div>
        <div id="guia-qr-enlace" class="text-sm break-all text-slate-600">Cargando tu número…</div>
        <img id="guia-qr-imagen" alt="QR de tu consultorio" class="mt-3 w-44 h-44 bg-white p-2 rounded-lg border hidden">
        <div class="text-sm text-slate-500 mt-2">Imprime este QR para tu pared, escritorio y tarjetas.</div>
      </div>`,
  },
  {
    id: 'interactua',
    titulo: '3. Cómo interactúa tu paciente',
    cuerpo: `
      <p class="mb-3">Así platica tu paciente con tu bot, sin que tú muevas un dedo:</p>
      <ol class="list-decimal ml-5 space-y-2">
        <li>Escanea tu QR o toca tu enlace y escribe <strong>Hola</strong>.</li>
        <li>El bot lo saluda con el nombre de tu consultorio y le pregunta qué necesita.</li>
        <li>Si pide precios, horarios o ubicación, el bot contesta con los datos de tu panel.</li>
        <li>Si quiere cita, el bot le pregunta qué le duele, desde cuándo y si quiere venir esta semana.</li>
        <li>El paciente elige día y hora, y la cita queda en tu panel, en <strong>Citas del Día</strong>.</li>
        <li>El bot le recuerda su cita <strong>2 días antes y 2 horas antes</strong>, y el paciente confirma con un toque.</li>
      </ol>
      <p class="mt-3 text-sm text-slate-500">Si el bot no sabe una respuesta, le da tu teléfono de oficina para que te llame. Tú solo revisas tu agenda.</p>`,
  },
];

export function inicializarGuiaQr() {
  if (document.getElementById('panel-guia-qr')) return;

  // Sección principal con pestañas secundarias.
  const seccion = document.createElement('section');
  seccion.id = 'panel-guia-qr';
  seccion.className = 'panel-section hidden p-4 md:p-6';
  seccion.innerHTML = `
    <div class="bg-white rounded-2xl shadow p-5 md:p-6 max-w-3xl">
      <h2 class="text-xl font-bold text-sky-800 mb-1">📷 Guía QR de tu consultorio</h2>
      <p class="text-sm text-slate-500 mb-4">Cómo activar tu bot y cómo traer pacientes con tu QR.</p>
      <div class="flex flex-wrap gap-2 mb-5">
        ${PESTANAS.map((p, i) => `
          <button data-guia-tab="${p.id}"
            class="px-4 py-2 rounded-full text-sm font-semibold ${i === 0 ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600'}">
            ${p.titulo}
          </button>`).join('')}
      </div>
      ${PESTANAS.map((p, i) => `
        <div data-guia-cuerpo="${p.id}" class="${i === 0 ? '' : 'hidden'} text-slate-700">${p.cuerpo}</div>`).join('')}
    </div>`;
  // Va junto a las demás secciones, dentro del área de trabajo,
  // no al final de la página.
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
    if (b.dataset.guiaTab === 'traer') cargarQrPropio();
  }));

  // Entrada en los dos menús (PC y celular), debajo de Perfil y Seguridad,
  // con el mismo estilo de cada menú. Antes solo se agregaba al menú de PC
  // y en la PWA no se veía.
  const agregarEntrada = (ultimo) => {
    if (!ultimo) return;
    const item = ultimo.cloneNode(true);
    item.setAttribute('data-target', 'panel-guia-qr');
    item.removeAttribute('id');
    item.innerHTML = '📷 Guía QR';
    item.classList.remove('bg-sky-700', 'font-bold');
    ultimo.after(item);
  };
  const menuMovil = document.getElementById('menu-movil');
  const tabsMovil = menuMovil ? menuMovil.querySelectorAll('.nav-tab') : [];
  agregarEntrada(tabsMovil[tabsMovil.length - 1]);
  const tabsPc = [...document.querySelectorAll('.nav-tab')]
    .filter((t) => !menuMovil || !menuMovil.contains(t));
  agregarEntrada(tabsPc[tabsPc.length - 1]);
}

async function cargarQrPropio() {
  const clinicaId = await obtenerClinicaId();
  const caja = document.getElementById('guia-qr-enlace');
  const img = document.getElementById('guia-qr-imagen');
  if (!clinicaId || !caja) return;
  const { data } = await supabase
    .from('clinicas')
    .select('numero_whatsapp')
    .eq('id', clinicaId)
    .maybeSingle();
  const digitos = String(data?.numero_whatsapp ?? '').replace(/\D/g, '');
  if (!digitos) {
    caja.textContent = 'Pon el WhatsApp de tu consultorio en Datos del consultorio y aquí aparece tu enlace y tu QR.';
    return;
  }
  const numero = digitos.length === 10 ? '52' + digitos : digitos;
  const enlace = `https://wa.me/${numero}?text=${encodeURIComponent('Hola, quiero agendar una cita')}`;
  caja.innerHTML = `<a href="${enlace}" target="_blank" rel="noopener" class="text-sky-700 font-semibold">${enlace}</a>`;
  if (img) {
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=352x352&data=${encodeURIComponent(enlace)}`;
    img.classList.remove('hidden');
  }
}
