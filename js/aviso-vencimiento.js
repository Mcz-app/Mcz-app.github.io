// ==========================================
// aviso-vencimiento.js — CLÍNICA VENCIDA: SOLO VER + POP-UP DE MARKETING
// Estrategia DentaBook: si venció la prueba o el mes pagado, el bot
// se apaga pero la dentista sigue entrando a ver lo suyo. No puede
// agregar, modificar, borrar ni ver detalles: al intentar cualquier
// acción salta el pop-up de reactivación.
// ==========================================
import { supabase } from './config.js';
import { obtenerClinicaId } from './clinica.js';

let vencida = false;

function mostrarPopupReactivar() {
  if (document.getElementById('popup-reactivar')) return;
  const fondo = document.createElement('div');
  fondo.id = 'popup-reactivar';
  fondo.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4';
  fondo.innerHTML = `
    <div class="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl relative">
      <button id="popup-reactivar-x" class="absolute top-3 right-4 text-white/80 text-xl leading-none">×</button>
      <div class="bg-red-700 text-white px-6 py-5">
        <div class="text-xl font-bold">Tu bot está apagado… y tus pacientes se están yendo</div>
        <div class="text-sm text-red-100 mt-1">Cada paciente que te escribe y no recibe respuesta, agenda con otro dentista.</div>
      </div>
      <div class="px-6 py-5 text-slate-700">
        <p class="mb-3">Un paciente que no llega es <strong>dinero perdido en tu sillón</strong>. Sin tu bot no hay citas automáticas ni recordatorios: vuelves a perseguir pacientes por teléfono.</p>
        <p class="mb-4 text-sm">Tus pacientes y tus citas siguen aquí, esperándote. Reactiva hoy y tu bot vuelve a trabajar en minutos.</p>
        <a href="https://wa.me/523325110628?text=${encodeURIComponent('Quiero reactivar mi cuenta de DentaBook')}"
           target="_blank" rel="noopener"
           class="block text-center w-full bg-emerald-600 text-white font-bold py-3 rounded-xl">
          Quiero reactivar mi cuenta
        </a>
      </div>
    </div>`;
  document.body.appendChild(fondo);
  const cerrar = () => fondo.remove();
  fondo.querySelector('#popup-reactivar-x').addEventListener('click', cerrar);
  fondo.addEventListener('click', (e) => { if (e.target === fondo) cerrar(); });
}

// Botón del bot: apagado y deshabilitado mientras esté vencida.
function apagarInterruptorBot() {
  document.querySelectorAll('button').forEach((b) => {
    if (b.textContent.trim() === 'Encendido') {
      b.textContent = 'Apagado';
      b.disabled = true;
      b.classList.remove('bg-emerald-600', 'bg-green-600');
      b.classList.add('bg-slate-400', 'cursor-not-allowed');
    }
  });
}

export async function mostrarAvisoVencimiento() {
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return;
  const { data: clinica } = await supabase
    .from('clinicas')
    .select('estado, fin_prueba_gratis, fecha_vencimiento')
    .eq('id', clinicaId)
    .maybeSingle();
  if (!clinica) return;
  const vencimiento = clinica.estado === 'activa' ? clinica.fecha_vencimiento : clinica.fin_prueba_gratis;
  vencida = !!(vencimiento && new Date(vencimiento).getTime() < Date.now());
  let aviso = document.getElementById('aviso-vencimiento');
  if (!vencida) { if (aviso) aviso.remove(); return; }
  if (!aviso) {
    aviso = document.createElement('div');
    aviso.id = 'aviso-vencimiento';
    aviso.className = 'bg-amber-100 border-b-2 border-amber-400 text-amber-900 px-4 py-3 text-sm';
    const vista = document.getElementById('view-app');
    if (vista) vista.prepend(aviso);
  }
  aviso.innerHTML = `<strong>Tu bot de WhatsApp está apagado.</strong>
    Puedes ver tus pacientes y tus citas. Para volver a trabajar,
    reactiva tu cuenta pagando tu mensualidad.`;

  apagarInterruptorBot();
  setInterval(apagarInterruptorBot, 1500);

  // Cualquier acción (agregar, editar, eliminar, ver detalles, guardar,
  // encender el bot) salta el pop-up. Navegar y cerrar sesión sí se puede.
  document.addEventListener('click', (e) => {
    if (!vencida) return;
    const boton = e.target.closest('button, a');
    if (!boton) return;
    if (boton.closest('#popup-reactivar')) return;
    const texto = boton.textContent.trim().toLowerCase();
    const permitido = ['cerrar sesión', 'citas', 'pacientes', 'servicios y precios',
      'datos del consultorio', 'bot whatsapp (faqs)', 'conectar whatsapp',
      'perfil y seguridad', 'bienvenida', 'preguntas frecuentes', 'cita (spin)',
      '📷 guía qr', '1. cómo activar tu bot', '2. cómo traer pacientes a tu bot',
      '3. cómo interactúa tu paciente'];
    if (permitido.some((p) => texto === p)) return;
    if (boton.classList.contains('nav-tab') || boton.classList.contains('nav-movil')) return;
    e.preventDefault();
    e.stopPropagation();
    mostrarPopupReactivar();
  }, true);
}

