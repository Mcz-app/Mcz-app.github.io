// Utilidades generales
export function mostrarNotificacion(mensaje, tipo = 'success') {
  const noti = document.getElementById('notificacion');
  if (!noti) return;
  noti.textContent = mensaje;
  noti.className = `p-3 rounded mb-4 text-white text-center ${tipo === 'success' ? 'bg-green-600' : 'bg-red-600'}`;
  noti.classList.remove('hidden');
  setTimeout(() => {
    noti.classList.add('hidden');
  }, 4000);
}

// Contacto por WhatsApp: abre el chat con el paciente, sin mensaje escrito,
// para que la secretaria escriba lo que necesite. No es un recordatorio.
// Vive aquí para que Pacientes y Citas lo usen sin enredarse.
export function abrirWhatsAppPaciente(telefono) {
  const digitos = (telefono || '').replace(/\D/g, '');
  if (!digitos) {
    mostrarNotificacion('Este paciente no tiene teléfono.', 'error');
    return;
  }
  const numero = digitos.length === 10 ? '52' + digitos : digitos;
  window.open('https://wa.me/' + numero, '_blank');
}
