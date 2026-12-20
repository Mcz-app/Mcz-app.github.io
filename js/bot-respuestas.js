// ==========================================
// bot-respuestas.js — RESPUESTAS A PACIENTES
// Las preguntas frecuentes propias de cada clínica: verlas,
// agregar, editar, eliminar y borrar las duplicadas que ya
// contestan en vivo desde Datos y Servicios.
// Recibe de bot.js: clinicaId, propias, duplicadas y alGuardar
// (volver a pintar el bloque al terminar).
// ==========================================
import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';

const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/\"/g, '&quot;');
const limpio = (v) => String(v || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function iniciarRespuestas({ clinicaId, propias, duplicadas, alGuardar }) {
  // Respuestas a pacientes propias, sin pop-ups
  const listaFaq = document.getElementById('bw-faq-lista');
  const pintarFaq = () => {
    const todas = [...propias, ...duplicadas];
    listaFaq.innerHTML = todas.length ? '' :
      '<div class="text-slate-400 text-sm py-2">Todavía no hay respuestas propias. Agrega la primera: seguro dental, niños, estacionamiento…</div>';
    todas.forEach((f) => {
      const esDuplicada = duplicadas.includes(f);
      const div = document.createElement('div');
      div.className = 'bg-white border border-slate-200 rounded-2xl p-4 text-sm';
      div.innerHTML = `
        <div class="flex justify-between items-start gap-2">
          <div class="font-bold text-sky-700">${esc(f.pregunta)}
            ${esDuplicada ? `<span class="text-xs bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full ml-1">${/limpieza|precio/i.test(limpio(f.pregunta) + limpio(f.respuesta)) ? 'Ya contesta desde Servicios' : 'Ya contesta desde Datos'}</span>` : ''}</div>
          <div class="flex gap-1 shrink-0">
            <button type="button" class="bw-faq-editar bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold px-3 py-1 rounded-lg">Editar</button>
            <button type="button" class="bw-faq-eliminar text-rose-600 hover:underline text-xs font-semibold px-2 py-1">Eliminar</button>
          </div>
        </div>
        <div class="text-slate-600 text-xs mt-1">${esc(f.respuesta)}</div>
        <div class="bw-faq-forma hidden mt-3 space-y-2">
          <input type="text" value="${esc(f.pregunta)}" class="bw-faq-pregunta w-full border border-slate-300 rounded-lg px-3 py-2">
          <textarea rows="3" class="bw-faq-respuesta w-full border border-slate-300 rounded-lg px-3 py-2">${esc(f.respuesta)}</textarea>
          <button type="button" class="bw-faq-guardar bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2 rounded-lg">Guardar</button>
          <button type="button" class="bw-faq-cancelar bg-slate-100 text-slate-700 font-bold text-xs px-4 py-2 rounded-lg">Cancelar</button>
        </div>
        <div class="bw-faq-confirmar hidden mt-3 text-rose-700 font-semibold text-xs">
          ¿Eliminar esta respuesta?
          <button type="button" class="bw-faq-eliminar-si bg-rose-600 text-white font-bold px-3 py-1 rounded-lg ml-1">Sí, eliminar</button>
        </div>`;
      div.querySelector('.bw-faq-editar').onclick = () =>
        div.querySelector('.bw-faq-forma').classList.toggle('hidden');
      div.querySelector('.bw-faq-cancelar').onclick = () =>
        div.querySelector('.bw-faq-forma').classList.add('hidden');
      div.querySelector('.bw-faq-guardar').onclick = async () => {
        const pregunta = div.querySelector('.bw-faq-pregunta').value.trim();
        const respuesta = div.querySelector('.bw-faq-respuesta').value.trim();
        if (!pregunta || !respuesta) {
          mostrarNotificacion('Escribe la pregunta y la respuesta.', 'error');
          return;
        }
        const { error } = await supabase.from('faqs_clinica')
          .update({ pregunta, respuesta }).eq('id', f.id).eq('clinica_id', clinicaId);
        if (error) { mostrarNotificacion(`Error: ${error.message}`, 'error'); return; }
        mostrarNotificacion('Respuesta guardada.', 'success');
        alGuardar();
      };
      div.querySelector('.bw-faq-eliminar').onclick = () =>
        div.querySelector('.bw-faq-confirmar').classList.remove('hidden');
      div.querySelector('.bw-faq-eliminar-si').onclick = async () => {
        const { error } = await supabase.from('faqs_clinica')
          .delete().eq('id', f.id).eq('clinica_id', clinicaId);
        if (error) { mostrarNotificacion(`Error: ${error.message}`, 'error'); return; }
        mostrarNotificacion('Respuesta eliminada.', 'success');
        alGuardar();
      };
      listaFaq.appendChild(div);
    });
  };
  pintarFaq();
  const btnBorrarDup = document.getElementById('bw-borrar-duplicadas');
  if (btnBorrarDup) {
    btnBorrarDup.onclick = () =>
      document.getElementById('bw-borrar-confirmar').classList.remove('hidden');
    document.getElementById('bw-borrar-no').onclick = () =>
      document.getElementById('bw-borrar-confirmar').classList.add('hidden');
    document.getElementById('bw-borrar-si').onclick = async () => {
      const { error } = await supabase.from('faqs_clinica').delete()
        .in('id', duplicadas.map((f) => f.id)).eq('clinica_id', clinicaId);
      if (error) { mostrarNotificacion(`Error: ${error.message}`, 'error'); return; }
      mostrarNotificacion('Duplicadas borradas. Tu bot contesta en vivo desde Datos y Servicios.', 'success');
      alGuardar();
    };
  }
  document.getElementById('bw-faq-agregar').onclick = () =>
    document.getElementById('bw-faq-nueva').classList.toggle('hidden');
  document.getElementById('bw-faq-nueva-guardar').onclick = async () => {
    const pregunta = document.getElementById('bw-faq-nueva-pregunta').value.trim();
    const respuesta = document.getElementById('bw-faq-nueva-respuesta').value.trim();
    if (!pregunta || !respuesta) {
      mostrarNotificacion('Escribe la pregunta y la respuesta.', 'error');
      return;
    }
    const { error } = await supabase.from('faqs_clinica')
      .insert([{ pregunta, respuesta, clinica_id: clinicaId }]);
    if (error) { mostrarNotificacion(`Error: ${error.message}`, 'error'); return; }
    mostrarNotificacion('Respuesta agregada.', 'success');
    alGuardar();
  };
}
