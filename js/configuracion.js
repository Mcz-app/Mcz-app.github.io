// ==========================================
// configuracion.js — MÓDULO CONFIGURACIÓN CLÍNICA (solo de ESTA clínica)
// Datos públicos de la clínica: nombre, dirección, horarios, formas de
// pago y el WhatsApp de la clínica (se guarda en la tabla clinicas).
// ==========================================
import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';
import { obtenerClinicaId } from './clinica.js';


export async function cargarPanelConfiguracion() {
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return;

  const { data } = await supabase.from('configuracion_clinica').select('*').eq('clinica_id', clinicaId).maybeSingle();
  if (data) {
    document.getElementById('conf-nombre').value = data.nombre_clinica || '';
    document.getElementById('conf-direccion').value = data.direccion || '';
    document.getElementById('conf-horarios').value = data.horarios || '';
    document.getElementById('conf-pagos').value = data.formas_pago || '';
  }

  // El WhatsApp de la clínica se guarda en la tabla clinicas, pero se edita
  // aquí en Configuración porque es dato público de la clínica.
  const { data: clinica } = await supabase.from('clinicas').select('numero_whatsapp').eq('id', clinicaId).maybeSingle();
  if (clinica) {
    document.getElementById('conf-whatsapp').value = clinica.numero_whatsapp || '';
  }

  const formC = document.getElementById('form-config-clinica');
  if (formC && !formC.dataset.bound) {
    formC.dataset.bound = 'true';
    formC.onsubmit = async (e) => {
      e.preventDefault();
      const nombre_clinica = document.getElementById('conf-nombre').value;
      const direccion = document.getElementById('conf-direccion').value;
      const horarios = document.getElementById('conf-horarios').value;
      const formas_pago = document.getElementById('conf-pagos').value;
      const numero_whatsapp = document.getElementById('conf-whatsapp').value.trim();

      const { data: existing } = await supabase.from('configuracion_clinica').select('id').eq('clinica_id', clinicaId).maybeSingle();
      let error;
      if (existing) {
        const res = await supabase.from('configuracion_clinica').update({ nombre_clinica, direccion, horarios, formas_pago }).eq('id', existing.id).eq('clinica_id', clinicaId);
        error = res.error;
      } else {
        const res = await supabase.from('configuracion_clinica').insert([{ nombre_clinica, direccion, horarios, formas_pago, clinica_id: clinicaId }]);
        error = res.error;
      }
      if (error) {
        mostrarNotificacion(`Error: ${error.message}`, 'error');
        return;
      }

      const resW = await supabase.from('clinicas').update({ numero_whatsapp }).eq('id', clinicaId);
      if (resW.error) {
        mostrarNotificacion(`Error: ${resW.error.message}`, 'error');
        return;
      }
      mostrarNotificacion('¡Datos guardados con éxito!', 'success');
      // El nombre nuevo se refleja de inmediato en el encabezado del panel.
      const nombreHeader = nombre_clinica || 'Consultorio Dental';
      const sidebar = document.getElementById('nombre-clinica-sidebar');
      if (sidebar) sidebar.textContent = '🦷 ' + nombreHeader;
      const barra = document.getElementById('nombre-clinica-barra');
      if (barra) barra.textContent = '🦷 ' + nombreHeader;
      const menu = document.getElementById('nombre-clinica-menu');
      if (menu) menu.textContent = '🦷 ' + nombreHeader;
      document.title = nombreHeader + ' - PWA';
    };
  }
}
