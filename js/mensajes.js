import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';

// Registrar un mensaje enviado en la tabla mensajes de Supabase
export async function registrarMensajeEnSupabase(citaId, telefono, estadoWhatsapp = 'enviado') {
  try {
    const { data, error } = await supabase
      .from('mensajes')
      .insert([{
        cita_id: citaId,
        telefono: telefono,
        estado_whatsapp: estadoWhatsapp
      }])
      .select();

    if (error) throw error;
    console.log('Mensaje registrado en Supabase:', data[0]);
    return data[0];
  } catch (error) {
    console.error('Error al registrar mensaje en Supabase:', error.message);
    return null;
  }
}
