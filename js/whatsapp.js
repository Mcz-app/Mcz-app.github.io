import { registrarMensajeEnSupabase } from './mensajes.js';
import { mostrarNotificacion } from './utils.js';

export function generarMensajeRecordatorio(nombrePaciente, fechaHoraStr) {
  const fechaObj = new Date(fechaHoraStr);
  const opcionesFecha = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
  const fechaFormateada = fechaObj.toLocaleDateString('es-ES', opcionesFecha);
  const horaFormateada = fechaObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return `Hola *${nombrePaciente}*, le saludamos de su consultorio dental. Le recordamos que tiene una cita programada para el día *${fechaFormateada}* a las *${horaFormateada}*. Por favor, responda este mensaje para confirmar su asistencia. ¡Le esperamos!`;
}

export async function enviarRecordatorioWhatsApp(citaId, telefonoPaciente, nombrePaciente, fechaHoraStr) {
  try {
    if (!telefonoPaciente) {
      throw new Error('El paciente no cuenta con un número de teléfono válido.');
    }

    let telefonoLimpio = telefonoPaciente.replace(/\D/g, '');
    
    // Si el número tiene 10 dígitos (formato estándar de México sin prefijo), se antepone '52'
    if (telefonoLimpio.length === 10) {
      telefonoLimpio = '52' + telefonoLimpio;
    }

    const mensaje = generarMensajeRecordatorio(nombrePaciente, fechaHoraStr);
    const mensajeCodificado = encodeURIComponent(mensaje);
    const urlWhatsApp = `https://wa.me/${telefonoLimpio}?text=${mensajeCodificado}`;

    // 1. Abrir ventana de inmediato para evitar bloqueo de popups por await asíncrono
    window.open(urlWhatsApp, '_blank');

    // 2. Registrar en Supabase en segundo plano
    registrarMensajeEnSupabase(citaId, telefonoPaciente, 'enviado');

    mostrarNotificacion(`Recordatorio abierto para ${nombrePaciente}`, 'success');
  } catch (error) {
    console.error('Error al abrir WhatsApp:', error.message);
    mostrarNotificacion(`Error al abrir WhatsApp: ${error.message}`, 'error');
  }
}


