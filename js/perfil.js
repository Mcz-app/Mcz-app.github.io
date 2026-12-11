// ==========================================
// perfil.js — MÓDULO PERFIL DEL DENTISTA
// Datos de la cuenta (nombre, correo, teléfono de la oficina), datos para
// facturación y método de pago. El correo solo se muestra: es el correo
// con el que se entra, no se cambia aquí. La contraseña se cambia aparte
// porque cambia el acceso, no los datos.
// ==========================================
import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';
import { obtenerClinicaId } from './clinica.js';


export async function cargarPanelPerfil() {
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return;

  const { data: { session } } = await supabase.auth.getSession();
  const user = session && session.user;

  const { data } = await supabase.from('clinicas').select('nombre_dentista, email, telefono, razon_social, rfc, regimen_fiscal, cp_fiscal, correo_facturacion, metodo_pago').eq('id', clinicaId).maybeSingle();
  if (data) {
    document.getElementById('perfil-nombre').value = data.nombre_dentista || '';
    document.getElementById('perfil-email').value = data.email || (user && user.email) || '';
    document.getElementById('perfil-telefono').value = data.telefono || '';
    document.getElementById('fac-razon-social').value = data.razon_social || '';
    document.getElementById('fac-rfc').value = data.rfc || '';
    document.getElementById('fac-regimen').value = data.regimen_fiscal || '';
    document.getElementById('fac-cp').value = data.cp_fiscal || '';
    document.getElementById('fac-correo').value = data.correo_facturacion || '';
    document.getElementById('metodo-pago').value = data.metodo_pago || '';
  } else if (user) {
    document.getElementById('perfil-email').value = user.email || '';
  }

  // Un solo botón "Guardar todo" guarda los datos del dentista, la
  // facturación y el método de pago en una sola escritura. La contraseña
  // sigue aparte porque cambia el acceso, no los datos.
  const formMetodo = document.getElementById('form-metodo-pago');
  if (formMetodo && !formMetodo.dataset.bound) {
    formMetodo.dataset.bound = 'true';
    formMetodo.onsubmit = async (e) => {
      e.preventDefault();
      const nombre_dentista = document.getElementById('perfil-nombre').value;
      const telefono = document.getElementById('perfil-telefono').value.trim();
      const razon_social = document.getElementById('fac-razon-social').value.trim();
      const rfc = document.getElementById('fac-rfc').value.trim().toUpperCase();
      const regimen_fiscal = document.getElementById('fac-regimen').value;
      const cp_fiscal = document.getElementById('fac-cp').value.trim();
      const correo_facturacion = document.getElementById('fac-correo').value.trim();
      const metodo_pago = document.getElementById('metodo-pago').value;
      const { error } = await supabase.from('clinicas').update({ nombre_dentista, telefono, razon_social, rfc, regimen_fiscal, cp_fiscal, correo_facturacion, metodo_pago }).eq('id', clinicaId);
      if (error) {
        mostrarNotificacion(`Error: ${error.message}`, 'error');
        return;
      }
      mostrarNotificacion('¡Perfil guardado con éxito!', 'success');
    };
  }

  const formP = document.getElementById('form-cambiar-password');
  if (formP && !formP.dataset.bound) {
    formP.dataset.bound = 'true';
    formP.onsubmit = async (e) => {
      e.preventDefault();
      const nuevaPass = document.getElementById('nuevo-password').value;
      const { error } = await supabase.auth.updateUser({ password: nuevaPass });
      if (error) {
        mostrarNotificacion(`Error: ${error.message}`, 'error');
        return;
      }
      mostrarNotificacion('¡Contraseña actualizada con éxito!', 'success');
      formP.reset();
    };
  }
}
