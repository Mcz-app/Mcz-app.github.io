// ==========================================
// bot-bienvenida.js — BIENVENIDA Y PALABRAS CLAVE
// Las palabras que despiertan al bot de esta clínica, su
// saludo y su mensaje cuando está apagado, con su vista
// previa tal como la lee el paciente.
// Recibe de bot.js: clinicaId, conf, burbuja, marcarRevisado
// y alGuardar (volver a pintar el bloque al terminar).
// ==========================================
import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';

const limpio = (v) => String(v || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Palabras del menú y de confirmar/cancelar: ninguna palabra
// clave de la clínica puede ser una de estas (chocaría).
const PALABRAS_MENU = ['precios', 'precio', 'cita', 'horarios', 'horario',
  'ubicacion', 'confirmar', 'cancelar', 'confirmo', 'cancelo'];

export function iniciarBienvenida({ clinicaId, conf, burbuja, marcarRevisado, alGuardar }) {
  // Bienvenida y palabras clave
  const leerBienvenida = () => ({
    palabras: document.getElementById('bw-palabras').value.trim(),
    saludo: document.getElementById('bw-saludo').value.trim(),
    apagado: document.getElementById('bw-apagado').value.trim(),
  });
  const bienvenidaInicial = JSON.stringify(leerBienvenida());
  const pintarBienvenida = () => {
    const d = leerBienvenida();
    document.getElementById('bw-previa-saludo').innerHTML = burbuja(
      (d.saludo || 'Tu saludo…') +
      '\n\nEscribe una palabra:\nPRECIOS · CITA · HORARIOS · UBICACIÓN');
    document.getElementById('bw-previa-apagado').innerHTML = burbuja(d.apagado || 'Tu mensaje de ausencia…');
    const btn = document.getElementById('bw-guardar-bienvenida');
    const cambio = JSON.stringify(d) !== bienvenidaInicial;
    btn.disabled = !cambio;
    btn.classList.toggle('opacity-50', !cambio);
  };
  ['bw-palabras', 'bw-saludo', 'bw-apagado'].forEach((id) =>
    document.getElementById(id).addEventListener('input', pintarBienvenida));
  pintarBienvenida();
  document.getElementById('bw-guardar-bienvenida').onclick = async () => {
    const d = leerBienvenida();
    const errorPalabras = document.getElementById('bw-palabras-error');
    const listaPalabras = d.palabras.split(',').map((p) => p.trim()).filter(Boolean);
    if (!listaPalabras.length) {
      errorPalabras.textContent = 'Pon al menos una palabra clave.';
      return;
    }
    const choca = listaPalabras.find((p) => PALABRAS_MENU.includes(limpio(p)));
    if (choca) {
      errorPalabras.textContent = `"${choca}" choca con las palabras del menú o con CONFIRMAR/CANCELAR. Elige otra.`;
      return;
    }
    errorPalabras.textContent = '';
    const cambios = {
      palabras_clave: listaPalabras.join(', '),
      mensaje_bienvenida: d.saludo,
      mensaje_bot_apagado: d.apagado,
    };
    const error = conf && conf.id
      ? (await supabase.from('configuracion_clinica').update(cambios)
          .eq('id', conf.id).eq('clinica_id', clinicaId)).error
      : (await supabase.from('configuracion_clinica')
          .insert([{ ...cambios, clinica_id: clinicaId }])).error;
    if (error) { mostrarNotificacion(`Error: ${error.message}`, 'error'); return; }
    await marcarRevisado();
    mostrarNotificacion('Guardado. Tu bot ya saluda con tus palabras.', 'success');
    alGuardar();
  };
}
