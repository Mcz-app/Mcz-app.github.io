// ==========================================
// aviso-vencimiento.js — AVISO DE BOT APAGADO
// Estrategia DentaBook: si venció la prueba o el mes pagado, el bot
// se apaga pero el dentista sigue entrando a su panel. Aquí ve el
// aviso persuasivo con lo que pierde y cómo reactivar.
// ==========================================
import { supabase } from './config.js';
import { obtenerClinicaId } from './clinica.js';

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
  const vencida = vencimiento && new Date(vencimiento).getTime() < Date.now();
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
    Tus pacientes y tus citas siguen aquí, pero ya no se agendan citas
    ni salen recordatorios automáticos. Reactiva tu cuenta pagando tu
    mensualidad y tu bot vuelve a trabajar hoy mismo.`;
}
