// ==========================================
// bot-preguntas.js — PREGUNTAS PARA AGENDAR
// El editor del flujo que obtiene las citas: los pasos, la
// vista previa tal como la lee el paciente, guardar y volver
// al flujo recomendado. Sin cambiar comportamiento: es el
// mismo código que vivía en bot.js, en su casa propia.
// Recibe de bot.js: bloque, clinicaId, conf, servicios,
// burbuja, marcarRevisado y alGuardar.
// ==========================================
import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';

export const PASOS = [
  { paso: 'registro_nombre', etiqueta: '1. Pregunta el nombre',
    para: 'Guarda el nombre del paciente.', tipo: 'texto libre',
    defecto: '¡Hola! Te saludamos de tu consultorio. Te ayudo a agendar tu cita en unos pocos mensajes. Para empezar, ¿me dices tu nombre completo?' },
  { paso: 'registro_motivo', etiqueta: '2. Pregunta qué necesita (solo si no hay catálogo)',
    para: 'Con servicios cargados, el paso 2 es tu lista de servicios con precios y el paciente elige. Esta pregunta solo se usa si tu clínica no tiene servicios en Servicios y Precios.', tipo: 'texto libre',
    defecto: '¿Qué necesitas: te duele algo o es una revisión?' },
  { paso: 'registro_tiempo', etiqueta: '3. Pregunta desde cuándo le molesta',
    para: 'Guarda desde cuándo trae la molestia.', tipo: 'texto libre',
    defecto: '¿Desde cuándo te molesta?' },
  { paso: 'registro_preocupacion', etiqueta: '4. Pregunta si le preocupa que empeore',
    para: 'Mide qué tan urgente lo siente.', tipo: 'texto libre',
    defecto: '¿Te preocupa que empeore o que después te salga más caro?' },
];

export function iniciarPreguntas({ bloque, clinicaId, conf, servicios, burbuja, marcarRevisado, alGuardar }) {
  const leerFlujo = () => [...bloque.querySelectorAll('[data-bw-paso]')]
    .map((t) => t.value.trim());
  const flujoInicial = JSON.stringify(leerFlujo());
  const pintarFlujo = () => {
    const porPagina = 4;
    const totalServ = (servicios || []).length;
    const listaServicios = (servicios || []).slice(0, porPagina).map((sv, i) =>
      `${i + 1}. ${sv.nombre} — $${Number(sv.precio).toLocaleString('es-MX')}`).join('\n');
    const cierreLista = totalServ > porPagina
      ? `\n${porPagina + 1}. Ver más servicios` : `\n${totalServ + 1}. Otro motivo`;
    document.getElementById('bw-previa-flujo').innerHTML =
      burbuja('¿Qué servicio necesitas? Responde con el número:\n' + listaServicios + cierreLista) +
      leerFlujo().map((texto, i) => burbuja(`${i + 1}. ${texto}`)).join('') +
      burbuja('Confirmación con resumen: servicio o síntoma, día, hora y consultorio.\n1. Así está bien\n2. Corregir un dato');
    const btn = document.getElementById('bw-guardar-flujo');
    const cambio = JSON.stringify(leerFlujo()) !== flujoInicial;
    btn.disabled = !cambio;
    btn.classList.toggle('opacity-50', !cambio);
  };
  bloque.querySelectorAll('[data-bw-paso]').forEach((t) =>
    t.addEventListener('input', pintarFlujo));
  pintarFlujo();
  document.getElementById('bw-guardar-flujo').onclick = async () => {
    const textos = leerFlujo();
    if (textos.some((t) => !t)) {
      mostrarNotificacion('Ninguna pregunta puede quedar vacía.', 'error');
      return;
    }
    const filas = PASOS.map((item, i) => ({
      paso: item.paso, pregunta: textos[i], clinica_id: clinicaId,
    }));
    const { error } = await supabase.from('preguntas_spin')
      .upsert(filas, { onConflict: 'clinica_id,paso' });
    if (error) { mostrarNotificacion(`Error: ${error.message}`, 'error'); return; }
    await marcarRevisado();
    mostrarNotificacion('Guardado. Tu bot ya agenda con tus preguntas.', 'success');
    alGuardar();
  };
  document.getElementById('bw-fabrica').onclick = () => {
    document.getElementById('bw-fabrica-confirmar').classList.remove('hidden');
  };
  document.getElementById('bw-fabrica-si').onclick = async () => {
    await supabase.from('preguntas_spin').delete().eq('clinica_id', clinicaId);
    if (conf && conf.id) {
      await supabase.from('configuracion_clinica')
        .update({ palabras_clave: null }).eq('id', conf.id).eq('clinica_id', clinicaId);
    }
    mostrarNotificacion('Flujo recomendado de vuelta.', 'success');
    alGuardar();
  };
}
