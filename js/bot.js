// ==========================================
// bot.js — MÓDULO RESPUESTAS DEL BOT (solo de ESTA clínica)
// FAQs, mensaje de bienvenida, mensaje de apagado, botón de
// encendido/apagado y las 5 preguntas SPIN cuando alguien quiere cita.
// Esto es el PANEL: la secretaria escribe aquí. El bot que habla con el
// paciente vive en Supabase (whatsapp-webhook) y lee estos datos.
// ==========================================
import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';
import { obtenerClinicaId } from './clinica.js';


// Cada respuesta tiene su botón Editar (pop-up) y arriba hay un botón
// grande + Agregar respuesta con el formulario escondido detrás.
export async function cargarPanelFaqs() {
  const container = document.getElementById('lista-faqs-admin');
  if (!container) return;

  // Pestañas de flujos: Bienvenida / Consultorio / Cita (SPIN).
  // Solo cambia lo que se ve; el bot sigue leyendo los mismos datos.
  const cambiarTabBot = (nombre) => {
    ['bienvenida', 'consultorio', 'cita'].forEach(n => {
      document.getElementById('tab-bot-' + n)?.classList.toggle('hidden', n !== nombre);
    });
    document.querySelectorAll('.tab-bot').forEach(b => {
      const activo = b.dataset.tab === nombre;
      b.className = 'tab-bot px-4 py-2 rounded-lg text-sm transition ' + (activo ? 'bg-white text-sky-700 font-semibold shadow-sm border border-slate-200' : 'bg-slate-200 text-slate-500 hover:bg-slate-100');
    });
  };
  document.querySelectorAll('.tab-bot').forEach(b => {
    if (!b.dataset.bound) {
      b.dataset.bound = 'true';
      b.onclick = () => cambiarTabBot(b.dataset.tab);
    }
  });
  // "+ Agregar flujo" es solo vista (no se puede dar clic): muestra que
  // hay lugar para más flujos, que llegan con la versión Pro.

  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) {
    container.innerHTML = '<div class="text-slate-400 text-center py-4">Inicia sesión para ver las respuestas del bot.</div>';
    return;
  }

  container.innerHTML = '<div class="text-slate-400 text-center py-4">Cargando respuestas del bot...</div>';

  // Botón independiente de encendido/apagado: se guarda al dar clic, sin Guardar aparte
  const actualizarBotonBot = (activo) => {
    const btn = document.getElementById('btn-bot-toggle');
    if (!btn) return;
    btn.textContent = activo ? 'Encendido' : 'Apagado';
    btn.className = 'shrink-0 text-white font-semibold py-2 px-6 rounded-lg text-sm transition ' + (activo ? 'bg-green-600 hover:bg-green-700' : 'bg-rose-600 hover:bg-rose-700');
  };
  const btnToggle = document.getElementById('btn-bot-toggle');
  if (btnToggle && !btnToggle.dataset.bound) {
    btnToggle.dataset.bound = 'true';
    btnToggle.onclick = async () => {
      const nuevo = btnToggle.textContent.trim() !== 'Encendido';
      const { data: existing } = await supabase.from('configuracion_clinica').select('id').eq('clinica_id', clinicaId).maybeSingle();
      let error;
      if (existing) {
        const res = await supabase.from('configuracion_clinica').update({ bot_activo: nuevo }).eq('id', existing.id).eq('clinica_id', clinicaId);
        error = res.error;
      } else {
        const res = await supabase.from('configuracion_clinica').insert([{ bot_activo: nuevo, clinica_id: clinicaId }]);
        error = res.error;
      }
      if (error) {
        mostrarNotificacion(`Error: ${error.message}`, 'error');
        return;
      }
      actualizarBotonBot(nuevo);
      mostrarNotificacion(nuevo ? 'Bot encendido.' : 'Bot apagado.', 'success');
    };
  }

  // Mensajes del bot: bienvenida y mensaje de apagado (se guardan con su propio botón)
  const campoBienvenida = document.getElementById('faq-bienvenida');
  const campoBotApagado = document.getElementById('faq-bot-apagado');
  const { data: confBot } = await supabase.from('configuracion_clinica').select('mensaje_bienvenida, bot_activo, mensaje_bot_apagado').eq('clinica_id', clinicaId).maybeSingle();
  if (confBot) {
    if (campoBienvenida && confBot.mensaje_bienvenida) campoBienvenida.value = confBot.mensaje_bienvenida;
    if (campoBotApagado && confBot.mensaje_bot_apagado) campoBotApagado.value = confBot.mensaje_bot_apagado;
    actualizarBotonBot(confBot.bot_activo !== false);
  }
  const formBotConfig = document.getElementById('form-bot-config');
  if (formBotConfig && !formBotConfig.dataset.bound) {
    formBotConfig.dataset.bound = 'true';
    formBotConfig.onsubmit = async (e) => {
      e.preventDefault();
      const mensaje_bienvenida = document.getElementById('faq-bienvenida').value.trim();
      const mensaje_bot_apagado = document.getElementById('faq-bot-apagado').value.trim();
      const { data: existing } = await supabase.from('configuracion_clinica').select('id').eq('clinica_id', clinicaId).maybeSingle();
      let error;
      if (existing) {
        const res = await supabase.from('configuracion_clinica').update({ mensaje_bienvenida, mensaje_bot_apagado }).eq('id', existing.id).eq('clinica_id', clinicaId);
        error = res.error;
      } else {
        const res = await supabase.from('configuracion_clinica').insert([{ mensaje_bienvenida, mensaje_bot_apagado, clinica_id: clinicaId }]);
        error = res.error;
      }
      if (error) {
        mostrarNotificacion(`Error: ${error.message}`, 'error');
        return;
      }
      mostrarNotificacion('¡Mensajes guardados!', 'success');
    };
  }

  const { data, error } = await supabase.from('faqs_clinica').select('*').eq('clinica_id', clinicaId);

  if (error) {
    container.innerHTML = '<div class="text-rose-500 text-center py-4">Error al cargar respuestas.</div>';
    return;
  }

  if (!data || data.length === 0) {
    container.innerHTML = '<div class="text-slate-400 text-center py-4">No hay respuestas configuradas.</div>';
    return;
  }

  container.innerHTML = '';
  data.forEach(f => {
    const div = document.createElement('div');
    div.className = 'p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm flex flex-col gap-1';
    div.innerHTML = `
      <div class="flex justify-between items-start gap-2">
        <div class="font-bold text-sky-700">Q: ${f.pregunta}</div>
        <div class="flex gap-1 shrink-0">
          <button data-id="${f.id}" class="btn-editar-faq bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold px-3 py-1 rounded-lg transition">Editar</button>
          <button data-id="${f.id}" class="btn-eliminar-faq text-rose-600 hover:text-rose-800 hover:underline text-xs font-semibold px-2 py-1 transition">Eliminar</button>
        </div>
      </div>
      <div class="text-slate-600 text-xs">R: ${f.respuesta}</div>
    `;
    container.appendChild(div);
  });

  document.querySelectorAll('.btn-editar-faq').forEach(btn => {
    btn.onclick = (e) => {
      const id = e.currentTarget.getAttribute('data-id');
      const faq = data.find(x => String(x.id) === String(id));
      if (faq) mostrarEditarFaq(faq, clinicaId);
    };
  });

  document.querySelectorAll('.btn-eliminar-faq').forEach(btn => {
    btn.onclick = async (e) => {
      const id = e.currentTarget.getAttribute('data-id');
      const { error: errDelete } = await supabase.from('faqs_clinica').delete().eq('id', id).eq('clinica_id', clinicaId);
      if (errDelete) {
        mostrarNotificacion(`Error: ${errDelete.message}`, 'error');
        return;
      }
      mostrarNotificacion('Respuesta eliminada.', 'success');
      cargarPanelFaqs();
    };
  });

  // Botón + Agregar respuesta y su formulario escondido (una sola vez)
  const btnAgregar = document.getElementById('btn-agregar-faq');
  if (btnAgregar && !btnAgregar.dataset.bound) {
    btnAgregar.dataset.bound = 'true';
    btnAgregar.onclick = () => {
      const formWrap = document.getElementById('form-nueva-faq-contenedor');
      if (formWrap) formWrap.classList.toggle('hidden');
    };
  }

  const formNueva = document.getElementById('form-nueva-faq');
  if (formNueva && !formNueva.dataset.bound) {
    formNueva.dataset.bound = 'true';
    formNueva.onsubmit = async (e) => {
      e.preventDefault();
      const pregunta = document.getElementById('faq-nueva-pregunta').value.trim();
      const respuesta = document.getElementById('faq-nueva-respuesta').value.trim();
      if (!pregunta || !respuesta) {
        mostrarNotificacion('Escribe la pregunta y la respuesta.', 'error');
        return;
      }
      const { error: errInsert } = await supabase.from('faqs_clinica').insert([{ pregunta, respuesta, clinica_id: clinicaId }]);
      if (errInsert) {
        mostrarNotificacion(`Error: ${errInsert.message}`, 'error');
        return;
      }
      mostrarNotificacion('¡Respuesta agregada con éxito!', 'success');
      formNueva.reset();
      document.getElementById('form-nueva-faq-contenedor').classList.add('hidden');
      cargarPanelFaqs();
    };
  }

  const btnCancelarNueva = document.getElementById('btn-cancelar-nueva-faq');
  if (btnCancelarNueva && !btnCancelarNueva.dataset.bound) {
    btnCancelarNueva.dataset.bound = 'true';
    btnCancelarNueva.onclick = () => {
      const formWrap = document.getElementById('form-nueva-faq-contenedor');
      if (formWrap) formWrap.classList.add('hidden');
      if (formNueva) formNueva.reset();
    };
  }

  // Cerrar el pop-up de editar (una sola vez)
  const btnCerrarModalFaq = document.getElementById('btn-cerrar-modal-faq');
  if (btnCerrarModalFaq && !btnCerrarModalFaq.dataset.bound) {
    btnCerrarModalFaq.dataset.bound = 'true';
    btnCerrarModalFaq.onclick = () => cerrarModalFaq();
  }
  const modalFaq = document.getElementById('modal-faq');
  if (modalFaq && !modalFaq.dataset.bound) {
    modalFaq.dataset.bound = 'true';
    modalFaq.addEventListener('click', (e) => {
      if (e.target === modalFaq) cerrarModalFaq();
    });
  }

  // Cerrar el pop-up de editar SPIN (una sola vez)
  const btnCerrarModalSpin = document.getElementById('btn-cerrar-modal-spin');
  if (btnCerrarModalSpin && !btnCerrarModalSpin.dataset.bound) {
    btnCerrarModalSpin.dataset.bound = 'true';
    btnCerrarModalSpin.onclick = () => cerrarModalSpin();
  }
  const btnCancelarModalSpin = document.getElementById('btn-cancelar-modal-spin');
  if (btnCancelarModalSpin && !btnCancelarModalSpin.dataset.bound) {
    btnCancelarModalSpin.dataset.bound = 'true';
    btnCancelarModalSpin.onclick = () => cerrarModalSpin();
  }
  const modalSpin = document.getElementById('modal-spin');
  if (modalSpin && !modalSpin.dataset.bound) {
    modalSpin.dataset.bound = 'true';
    modalSpin.addEventListener('click', (e) => {
      if (e.target === modalSpin) cerrarModalSpin();
    });
  }
  const formEditarSpin = document.getElementById('form-editar-spin');
  if (formEditarSpin && !formEditarSpin.dataset.bound) {
    formEditarSpin.dataset.bound = 'true';
    formEditarSpin.onsubmit = async (e) => {
      e.preventDefault();
      const paso = document.getElementById('spin-editar-paso').value;
      const pregunta = document.getElementById('spin-editar-pregunta').value.trim();
      if (!pregunta) {
        mostrarNotificacion('Escribe la pregunta.', 'error');
        return;
      }
      const { error } = await supabase.from('preguntas_spin').upsert(
        [{ paso, pregunta, clinica_id: clinicaId }],
        { onConflict: 'clinica_id,paso' }
      );
      if (error) {
        mostrarNotificacion(`Error: ${error.message}`, 'error');
        return;
      }
      mostrarNotificacion('¡Pregunta actualizada con éxito!', 'success');
      cerrarModalSpin();
      cargarPanelSpin(clinicaId);
    };
  }

  cargarPanelSpin(clinicaId);
}

function cerrarModalFaq() {
  const modal = document.getElementById('modal-faq');
  if (modal) modal.classList.add('hidden');
}

// Pop-up para cambiar la pregunta y la respuesta de una FAQ
async function mostrarEditarFaq(faq, clinicaId) {
  const modal = document.getElementById('modal-faq');
  const contenido = document.getElementById('modal-faq-contenido');
  if (!modal || !contenido) return;

  contenido.innerHTML = `
    <form id="form-editar-faq" class="space-y-4">
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Pregunta</label>
        <textarea id="faq-editar-pregunta" rows="2" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">${faq.pregunta}</textarea>
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Respuesta</label>
        <textarea id="faq-editar-respuesta" rows="4" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">${faq.respuesta}</textarea>
      </div>
      <div class="flex gap-2">
        <button type="submit" class="bg-sky-600 hover:bg-sky-700 text-white font-medium py-2 px-6 rounded-lg text-sm transition">Guardar cambios</button>
        <button type="button" id="btn-cancelar-editar-faq" class="bg-slate-200 hover:bg-slate-300 text-slate-700 font-medium py-2 px-4 rounded-lg text-sm transition">Cancelar</button>
      </div>
    </form>
  `;
  modal.classList.remove('hidden');

  document.getElementById('btn-cancelar-editar-faq').onclick = () => cerrarModalFaq();

  document.getElementById('form-editar-faq').onsubmit = async (e) => {
    e.preventDefault();
    const pregunta = document.getElementById('faq-editar-pregunta').value.trim();
    const respuesta = document.getElementById('faq-editar-respuesta').value.trim();
    if (!pregunta || !respuesta) {
      mostrarNotificacion('Escribe la pregunta y la respuesta.', 'error');
      return;
    }
    const { error } = await supabase.from('faqs_clinica').update({ pregunta, respuesta }).eq('id', faq.id).eq('clinica_id', clinicaId);
    if (error) {
      mostrarNotificacion(`Error: ${error.message}`, 'error');
      return;
    }
    mostrarNotificacion('¡Respuesta actualizada con éxito!', 'success');
    cerrarModalFaq();
    cargarPanelFaqs();
  };
}

// ==========================================
// Preguntas SPIN: las 5 preguntas del bot cuando alguien quiere cita.
// La clínica cambia las palabras; los pasos siguen iguales.
// ==========================================
const PASOS_SPIN = [
  { paso: 'registro_nombre', etiqueta: '1. Pregunta el nombre', defecto: '¡Hola! Para agendarte, ¿me dices tu nombre completo?' },
  { paso: 'registro_motivo', etiqueta: '2. Pregunta qué necesita', defecto: '¿Qué necesitas: te duele algo o es una revisión?' },
  { paso: 'registro_tiempo', etiqueta: '3. Pregunta desde cuándo le molesta', defecto: '¿Desde cuándo te molesta?' },
  { paso: 'registro_preocupacion', etiqueta: '4. Pregunta si le preocupa que empeore', defecto: '¿Te preocupa que empeore o que después te salga más caro?' },
  { paso: 'registro_cita', etiqueta: '5. Ofrece agendar la cita esta semana', defecto: '¿Te agendo una cita esta semana?' }
];

async function cargarPanelSpin(clinicaId) {
  const container = document.getElementById('spin-list');
  if (!container) return;
  const { data } = await supabase.from('preguntas_spin').select('paso, pregunta').eq('clinica_id', clinicaId);
  const mapa = {};
  (data || []).forEach(r => { mapa[r.paso] = r.pregunta; });
  container.innerHTML = '';
  PASOS_SPIN.forEach(item => {
    const pregunta = mapa[item.paso] || item.defecto;
    const div = document.createElement('div');
    div.className = 'p-4 bg-slate-50 border border-slate-200 rounded-lg';
    div.innerHTML = `
      <div class="flex justify-between items-start gap-2">
        <div class="font-bold text-sky-700 text-sm">${item.etiqueta}</div>
        <div class="flex gap-1 shrink-0">
          <button data-paso="${item.paso}" class="btn-editar-spin bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold px-3 py-1 rounded-lg transition">Editar</button>
          <button data-paso="${item.paso}" class="btn-eliminar-spin text-rose-600 hover:text-rose-800 hover:underline text-xs font-semibold px-2 py-1 transition">Eliminar</button>
        </div>
      </div>
      <div class="text-slate-600 text-xs mt-1">${pregunta}</div>
    `;
    container.appendChild(div);
  });
  document.querySelectorAll('.btn-editar-spin').forEach(btn => {
    btn.onclick = (e) => {
      const paso = e.currentTarget.getAttribute('data-paso');
      const item = PASOS_SPIN.find(x => x.paso === paso);
      if (item) mostrarEditarSpin(item, mapa[paso] || item.defecto);
    };
  });
  document.querySelectorAll('.btn-eliminar-spin').forEach(btn => {
    btn.onclick = async (e) => {
      const paso = e.currentTarget.getAttribute('data-paso');
      const { error: errDelete } = await supabase.from('preguntas_spin').delete().eq('paso', paso).eq('clinica_id', clinicaId);
      if (errDelete) {
        mostrarNotificacion(`Error: ${errDelete.message}`, 'error');
        return;
      }
      mostrarNotificacion('Pregunta eliminada. El bot usará el texto de siempre.', 'success');
      cargarPanelSpin(clinicaId);
    };
  });
}

function cerrarModalSpin() {
  const modal = document.getElementById('modal-spin');
  if (modal) modal.classList.add('hidden');
}

function mostrarEditarSpin(item, preguntaActual) {
  const modal = document.getElementById('modal-spin');
  if (!modal) return;
  document.getElementById('spin-editar-paso').value = item.paso;
  document.getElementById('spin-editar-label').textContent = item.etiqueta;
  document.getElementById('spin-editar-pregunta').value = preguntaActual;
  modal.classList.remove('hidden');
}
