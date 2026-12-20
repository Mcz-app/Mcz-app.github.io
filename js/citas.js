import { supabase } from './config.js';
import { mostrarNotificacion, abrirWhatsAppPaciente } from './utils.js';
import { obtenerClinicaId } from './clinica.js';
import { enviarRecordatorioWhatsApp } from './whatsapp.js';

// 1. Cargar citas del día seleccionado (solo de ESTA clínica, filtrando por timestamp)
export async function cargarCitasDelDia(fechaSeleccionada) {
  try {
    const clinicaId = await obtenerClinicaId();
    if (!clinicaId) return [];

    // Definir inicio y fin del día seleccionado en hora de México (-06:00).
    // Sin el -06:00 Supabase lo lee como hora de Londres y el día queda corrido 6 horas.
    const inicioDia = `${fechaSeleccionada}T00:00:00-06:00`;
    const finDia = `${fechaSeleccionada}T23:59:59-06:00`;

    const { data, error } = await supabase
      .from('citas')
      .select(`
        id,
        fecha,
        estado,
        pacientes (
          id,
          nombre,
          telefono,
          email,
          fecha_nacimiento,
          alergias,
          enfermedades_medicamentos,
          motivo_visita,
          contacto_emergencia,
          notas,
          direccion
        ),
        servicios (
          id,
          nombre,
          precio
        )
      `)
      .eq('clinica_id', clinicaId)
      .gte('fecha', inicioDia)
      .lte('fecha', finDia)
      .order('fecha', { ascending: true });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error al cargar citas:', error.message);
    mostrarNotificacion(`Error al cargar agenda: ${error.message}`, 'error');
    return [];
  }
}

// 2. Agregar nueva cita (combinando fecha y hora en una sola columna timestamp)
export async function agregarCita(pacienteId, fechaStr, horaStr, servicioId) {
  try {
    if (!pacienteId || !fechaStr || !horaStr || !servicioId) {
      throw new Error('Todos los campos, incluido el servicio, son obligatorios');
    }

    const clinicaId = await obtenerClinicaId();
    if (!clinicaId) {
      throw new Error('Inicia sesión para agendar citas.');
    }

    // Combinar fecha y hora en un solo timestamp ISO en hora de México (-06:00).
    // Sin el -06:00 Supabase lo lee como hora de Londres y la cita se mueve 6 horas antes.
    const fechaHoraIso = `${fechaStr}T${horaStr}:00-06:00`;

    const { data, error } = await supabase
      .from('citas')
      .insert([{
        paciente_id: pacienteId,
        fecha: fechaHoraIso,
        estado: 'pendiente',
        servicio_id: servicioId,
        clinica_id: clinicaId,
        // Resultados: la agendó la secretaria desde el panel.
        origen: 'secretaria',
        canal: 'directo'
      }])
      .select();

    if (error) throw error;

    mostrarNotificacion('¡Cita agendada con éxito!', 'success');
    return data[0];
  } catch (error) {
    console.error('Error al agregar cita:', error.message);
    mostrarNotificacion(`Error al agendar: ${error.message}`, 'error');
    return null;
  }
}

// 3. Actualizar estado de la cita (pendiente, confirmado, cancelado, no_llegó)
export async function actualizarEstadoCita(citaId, nuevoEstado) {
  try {
    const clinicaId = await obtenerClinicaId();
    if (!clinicaId) return null;

    // Resultados: confirmar o cancelar desde el panel es manual.
    const cambios = { estado: nuevoEstado };
    if (nuevoEstado === 'confirmado') cambios.confirmacion_origen = 'manual';
    if (nuevoEstado === 'cancelado') cambios.cancelacion_origen = 'manual';
    const { data, error } = await supabase
      .from('citas')
      .update(cambios)
      .eq('id', citaId)
      .eq('clinica_id', clinicaId)
      .select();

    if (error) throw error;

    mostrarNotificacion(`Cita actualizada a: ${nuevoEstado}`, 'success');
    return data[0];
  } catch (error) {
    console.error('Error al actualizar estado:', error.message);
    mostrarNotificacion(`Error al actualizar estado: ${error.message}`, 'error');
    return null;
  }
}

// 4. Pacientes para el formulario de agendar (solo activos, de ESTA clínica).
// Pacientes lo usa también para refrescar este selector cuando se registra,
// se oculta o se reincorpora un paciente.
export async function cargarSelectPacientes() {
  try {
    const clinicaId = await obtenerClinicaId();
    const select = document.getElementById('cita-paciente-id');
    if (!select) return;
    select.innerHTML = '<option value="">-- Seleccione paciente --</option>';
    if (!clinicaId) return;

    const { data, error } = await supabase
      .from('pacientes')
      .select('id, nombre, telefono')
      .eq('clinica_id', clinicaId)
      .eq('archivado', false)
      .order('nombre', { ascending: true });

    if (error) throw error;

    (data || []).forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.nombre} (${p.telefono})`;
      select.appendChild(opt);
    });
  } catch (error) {
    console.error('Error al cargar pacientes:', error.message);
  }
}

// 5. Servicios para el formulario de agendar (solo de ESTA clínica).
export async function cargarSelectServicios() {
  try {
    const clinicaId = await obtenerClinicaId();
    const select = document.getElementById('cita-servicio-id');
    if (!select) return;
    select.innerHTML = '<option value="">-- Seleccione servicio --</option>';
    if (!clinicaId) return;

    const { data, error } = await supabase
      .from('servicios')
      .select('id, nombre, precio')
      .eq('clinica_id', clinicaId)
      .order('nombre', { ascending: true });

    if (error) throw error;

    (data || []).forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.nombre} ($${s.precio})`;
      select.appendChild(opt);
    });
  } catch (error) {
    console.error('Error al cargar servicios:', error.message);
  }
}

// 6. Tabla de citas del día (estilo dashboard): la dentista ve su día de un
// vistazo — hora, paciente, servicio, estado — y el resumen arriba dice
// cuántas citas tiene y cuántas faltan por confirmar.
export async function renderizarCitas(fechaStr) {
  const tbody = document.getElementById('lista-citas-cuerpo');
  const resumen = document.getElementById('resumen-agenda');
  if (!tbody) return;

  tbody.innerHTML = '<tr><td colspan="6" class="px-4 py-4 text-slate-400 text-sm">Cargando agenda...</td></tr>';

  const citas = await cargarCitasDelDia(fechaStr);

  const total = citas.length;
  const pendientes = citas.filter(c => c.estado === 'pendiente').length;
  const confirmadas = citas.filter(c => c.estado === 'confirmado').length;
  const fechaTxt = fechaStr === new Date().toISOString().split('T')[0]
    ? 'Hoy'
    : 'El ' + new Date(fechaStr + 'T00:00:00').toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
  if (resumen) {
    resumen.textContent = total === 0
      ? `${fechaTxt} no tienes citas programadas.`
      : `${fechaTxt} tienes ${total} ${total === 1 ? 'cita' : 'citas'}: ${pendientes} ${pendientes === 1 ? 'pendiente' : 'pendientes'}, ${confirmadas} ${confirmadas === 1 ? 'confirmada' : 'confirmadas'}.`;
  }

  const filtroEstado = document.getElementById('filtro-estado');
  const estadoFiltro = filtroEstado ? filtroEstado.value : '';
  const lista = estadoFiltro ? citas.filter(c => c.estado === estadoFiltro) : citas;

  if (lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="px-4 py-4 text-slate-400 text-sm">No hay citas programadas para esta fecha.</td></tr>';
    return;
  }

  tbody.innerHTML = '';
  lista.forEach(cita => {
    const fechaObj = new Date(cita.fecha);
    const horaFormateada = fechaObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const paciente = cita.pacientes || { nombre: 'Desconocido', telefono: '' };
    const servicio = cita.servicios || { nombre: 'Consulta General' };

    let badgeClass = 'bg-amber-100 text-amber-800';
    if (cita.estado === 'confirmado') badgeClass = 'bg-emerald-100 text-emerald-800';
    else if (cita.estado === 'cancelado') badgeClass = 'bg-rose-100 text-rose-800';
    else if (cita.estado === 'no_llegó') badgeClass = 'bg-slate-200 text-slate-700';

    const tr = document.createElement('tr');
    tr.className = 'border-b border-slate-100 hover:bg-sky-50 cursor-pointer transition';
    tr.innerHTML = `
      <td class="px-4 py-3"><span class="bg-sky-100 text-sky-800 font-bold px-2.5 py-1 rounded-lg text-xs">${horaFormateada}</span></td>
      <td class="px-4 py-3 font-semibold text-slate-800">${paciente.nombre}</td>
      <td class="px-4 py-3 text-sky-700 font-medium">${servicio.nombre}</td>
      <td class="px-4 py-3"><span class="px-2 py-0.5 rounded-full text-xs font-semibold ${badgeClass}">${cita.estado}</span></td>
      <td class="px-4 py-3 hidden sm:table-cell"><div class="flex gap-1.5 flex-wrap">
        <button class="btn-wa-cita px-2 py-1 rounded-lg text-xs font-semibold bg-green-100 text-green-700 hover:bg-green-200 transition" title="Escribir por WhatsApp">📲 WhatsApp</button>
        <button class="btn-ver-cita px-2 py-1 rounded-lg text-xs font-semibold bg-sky-100 text-sky-700 hover:bg-sky-200 transition">Ver detalles</button>
        <button class="btn-editar-cita px-2 py-1 rounded-lg text-xs font-semibold bg-sky-100 text-sky-700 hover:bg-sky-200 transition">Editar</button>
        <button class="btn-eliminar-cita px-2 py-1 text-xs font-semibold text-rose-600 hover:text-rose-800 hover:underline transition">Eliminar</button>
      </div></td>
      <td class="px-4 py-3 sm:hidden">
        <button class="btn-detalle-cita px-2 py-1 rounded-lg text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700 transition">Detalles</button>
      </td>
    `;
    tr.onclick = () => mostrarDetalleCita(cita);
    const btnWa = tr.querySelector('.btn-wa-cita');
    if (btnWa) {
      btnWa.onclick = (e) => {
        e.stopPropagation();
        abrirWhatsAppPaciente(paciente.telefono);
      };
    }
    const btnVer = tr.querySelector('.btn-ver-cita');
    if (btnVer) {
      btnVer.onclick = (e) => {
        e.stopPropagation();
        mostrarDetalleCita(cita);
      };
    }
    const btnDetalle = tr.querySelector('.btn-detalle-cita');
    if (btnDetalle) {
      btnDetalle.onclick = (e) => {
        e.stopPropagation();
        mostrarDetalleCita(cita);
      };
    }
    const btnEditar = tr.querySelector('.btn-editar-cita');
    if (btnEditar) {
      btnEditar.onclick = (e) => {
        e.stopPropagation();
        mostrarEditarCita(cita);
      };
    }
    const btnEliminar = tr.querySelector('.btn-eliminar-cita');
    if (btnEliminar) {
      btnEliminar.onclick = async (e) => {
        e.stopPropagation();
        const ok = await eliminarCita(cita.id);
        if (ok) {
          const fechaActual = document.getElementById('filtro-fecha').value;
          await renderizarCitas(fechaActual);
        }
      };
    }
    tbody.appendChild(tr);
  });
}

// 7. Eliminar cita: borra la fila (sus recordatorios se borran solos por la llave foránea).
export async function eliminarCita(citaId) {
  try {
    const clinicaId = await obtenerClinicaId();
    if (!clinicaId) return false;

    const { error } = await supabase
      .from('citas')
      .delete()
      .eq('id', citaId)
      .eq('clinica_id', clinicaId);

    if (error) throw error;

    mostrarNotificacion('Cita eliminada.', 'success');
    return true;
  } catch (error) {
    console.error('Error al eliminar cita:', error.message);
    mostrarNotificacion(`Error al eliminar: ${error.message}`, 'error');
    return false;
  }
}

// 8. Editar cita: cambia fecha, hora y servicio. Borra los recordatorios ya
// mandados para que vuelvan a salir con la hora nueva.
export async function actualizarCita(citaId, fechaStr, horaStr, servicioId) {
  try {
    const clinicaId = await obtenerClinicaId();
    if (!clinicaId) return null;

    const fechaHoraIso = `${fechaStr}T${horaStr}:00-06:00`;

    const { data, error } = await supabase
      .from('citas')
      .update({ fecha: fechaHoraIso, servicio_id: servicioId })
      .eq('id', citaId)
      .eq('clinica_id', clinicaId)
      .select();

    if (error) throw error;

    // Los recordatorios de la hora vieja ya no sirven: se borran para que salgan de nuevo.
    await supabase.from('mensajes').delete().eq('cita_id', citaId);

    mostrarNotificacion('¡Cita actualizada con éxito!', 'success');
    return data[0];
  } catch (error) {
    console.error('Error al actualizar cita:', error.message);
    mostrarNotificacion(`Error al actualizar: ${error.message}`, 'error');
    return null;
  }
}

// 9. Pop-up para editar la cita: fecha, hora y servicio con los datos de hoy.
async function mostrarEditarCita(cita) {
  const modal = document.getElementById('modal-cita');
  const contenido = document.getElementById('modal-cita-contenido');
  if (!modal || !contenido) return;

  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return;

  const d = new Date(cita.fecha);
  const fechaStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const horaStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const paciente = cita.pacientes || { nombre: 'Desconocido' };

  const { data: servicios } = await supabase
    .from('servicios')
    .select('id, nombre, precio')
    .eq('clinica_id', clinicaId)
    .order('nombre', { ascending: true });

  const opciones = (servicios || []).map(s =>
    `<option value="${s.id}" ${String(s.id) === String(cita.servicios?.id) ? 'selected' : ''}>${s.nombre} ($${s.precio})</option>`
  ).join('');

  contenido.innerHTML = `
    <form id="form-editar-cita" class="space-y-4 text-sm">
      <div>
        <div class="text-lg font-bold text-slate-800">${paciente.nombre}</div>
        <div class="text-slate-500">Editar cita</div>
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Fecha</label>
        <input type="date" id="editar-cita-fecha" required value="${fechaStr}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Hora</label>
        <input type="time" id="editar-cita-hora" required value="${horaStr}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Servicio</label>
        <select id="editar-cita-servicio" required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">${opciones}</select>
      </div>
      <div class="flex gap-2">
        <button type="submit" class="bg-sky-600 hover:bg-sky-700 text-white font-medium py-2 px-6 rounded-lg text-sm transition">Guardar cambios</button>
        <button type="button" id="btn-cancelar-editar-cita" class="bg-slate-200 hover:bg-slate-300 text-slate-700 font-medium py-2 px-4 rounded-lg text-sm transition">Cancelar</button>
      </div>
    </form>
  `;
  modal.classList.remove('hidden');

  document.getElementById('btn-cancelar-editar-cita').onclick = () => cerrarModalCita();

  document.getElementById('form-editar-cita').onsubmit = async (e) => {
    e.preventDefault();
    const fecha = document.getElementById('editar-cita-fecha').value;
    const hora = document.getElementById('editar-cita-hora').value;
    const servicioId = document.getElementById('editar-cita-servicio').value;
    const actualizado = await actualizarCita(cita.id, fecha, hora, servicioId);
    if (actualizado) {
      cerrarModalCita();
      const fechaActual = document.getElementById('filtro-fecha').value;
      await renderizarCitas(fechaActual);
    }
  };
}

function cerrarModalCita() {
  const modal = document.getElementById('modal-cita');
  if (modal) modal.classList.add('hidden');
}

// 7. Detalle de la cita en un pop-up: datos del paciente y de la cita, y las
// acciones de la secretaria (recordatorio, confirmar, cancelar, no llegó).
function mostrarDetalleCita(cita) {
  const modal = document.getElementById('modal-cita');
  const contenido = document.getElementById('modal-cita-contenido');
  if (!modal || !contenido) return;

  const fechaObj = new Date(cita.fecha);
  const horaFormateada = fechaObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const fechaTxt = fechaObj.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const paciente = cita.pacientes || { nombre: 'Desconocido', telefono: '' };
  const servicio = cita.servicios || { nombre: 'Consulta General' };

  let badgeClass = 'bg-amber-100 text-amber-800';
  if (cita.estado === 'confirmado') badgeClass = 'bg-emerald-100 text-emerald-800';
  else if (cita.estado === 'cancelado') badgeClass = 'bg-rose-100 text-rose-800';
  else if (cita.estado === 'no_llegó') badgeClass = 'bg-slate-200 text-slate-700';

  // Cita cerrada (cancelada o no llegó): ya no se confirma, cancela ni recuerda.
  const cerrada = cita.estado === 'cancelado' || cita.estado === 'no_llegó';

  contenido.innerHTML = `
    <div class="space-y-4 text-sm">
      <div>
        <div class="text-lg font-bold text-slate-800">${paciente.nombre}</div>
        <div class="text-slate-500">${paciente.telefono || 'Sin teléfono'}</div>
      </div>
      <div class="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
        <span class="text-xs uppercase font-bold text-slate-400">Datos del paciente</span>
        <div class="text-slate-700"><span class="font-medium">Correo:</span> ${paciente.email || 'No registrado'}</div>
        <div class="text-slate-700"><span class="font-medium">Dirección:</span> ${paciente.direccion || 'No registrada'}</div>
        <div class="text-slate-700"><span class="font-medium">Fecha de nacimiento:</span> ${paciente.fecha_nacimiento ? new Date(paciente.fecha_nacimiento + 'T00:00:00').toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'No registrada'}</div>
        <div class="text-slate-700"><span class="font-medium">Alergias:</span> ${paciente.alergias || 'Ninguna registrada'}</div>
        <div class="text-slate-700"><span class="font-medium">Enfermedades / medicamentos:</span> ${paciente.enfermedades_medicamentos || 'Ninguna registrada'}</div>
        <div class="text-slate-700"><span class="font-medium">Motivo de la visita:</span> ${paciente.motivo_visita || 'No registrado'}</div>
        <div class="text-slate-700"><span class="font-medium">Contacto de emergencia:</span> ${paciente.contacto_emergencia || 'No registrado'}</div>
        <div class="text-slate-700"><span class="font-medium">Notas:</span> ${paciente.notas || 'Sin notas'}</div>
      </div>
      <div>
        <span class="text-xs uppercase font-bold text-slate-400">Servicio / Tratamiento</span>
        <div class="font-semibold text-sky-700">${servicio.nombre}</div>
      </div>
      <div>
        <span class="text-xs uppercase font-bold text-slate-400">Fecha y hora</span>
        <div class="font-medium text-slate-700">${fechaTxt} a las ${horaFormateada}</div>
      </div>
      <div>
        <span class="text-xs uppercase font-bold text-slate-400">Estado actual</span>
        <div><span class="px-2.5 py-1 rounded-full text-xs font-semibold inline-block mt-1 ${badgeClass}">${cita.estado}</span></div>
      </div>
      ${cerrada ? `
      <div class="border-t border-slate-200 pt-3">
        <p class="text-xs text-slate-500">Esta cita ya está ${cita.estado}. Puedes editarla para reagendarla o eliminarla.</p>
        <div class="flex gap-2 mt-2">
          <button id="m-cita-editar" class="flex-1 px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium rounded-lg transition">Editar</button>
          <button id="m-cita-eliminar" class="px-3 py-2 text-rose-600 hover:text-rose-800 hover:underline text-xs font-semibold transition">Eliminar</button>
        </div>
      </div>
      ` : `
      <div class="border-t border-slate-200 pt-3 flex flex-col gap-2">
        <span class="text-xs font-medium text-slate-500">Acciones de la Secretaria:</span>
        <button id="m-cita-whatsapp" class="w-full px-3 py-2 bg-green-600 hover:bg-green-700 text-white text-xs font-medium rounded-lg transition">📲 Enviar recordatorio por WhatsApp</button>
        <div class="grid grid-cols-3 gap-1.5">
          <button data-estado="confirmado" class="m-cita-estado px-2 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition">Confirmar</button>
          <button data-estado="cancelado" class="m-cita-estado px-2 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium rounded-lg transition">Cancelar</button>
          <button data-estado="no_llegó" class="m-cita-estado px-2 py-2 bg-slate-500 hover:bg-slate-600 text-white text-xs font-medium rounded-lg transition">No llegó</button>
        </div>
        <div class="flex gap-2">
          <button id="m-cita-editar" class="flex-1 px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium rounded-lg transition">Editar</button>
          <button id="m-cita-eliminar" class="px-3 py-2 text-rose-600 hover:text-rose-800 hover:underline text-xs font-semibold transition">Eliminar</button>
        </div>
      </div>
      `}
    </div>
  `;
  modal.classList.remove('hidden');

  const btnWa = document.getElementById('m-cita-whatsapp');
  if (btnWa) {
    btnWa.onclick = async () => {
      await enviarRecordatorioWhatsApp(cita.id, paciente.telefono, paciente.nombre, cita.fecha);
    };
  }

  document.querySelectorAll('.m-cita-estado').forEach(bState => {
    bState.onclick = async (e) => {
      const nuevoEst = e.target.getAttribute('data-estado');
      const fechaActual = document.getElementById('filtro-fecha').value;
      const actualizado = await actualizarEstadoCita(cita.id, nuevoEst);
      if (actualizado) {
        cita.estado = nuevoEst;
        await renderizarCitas(fechaActual);
        mostrarDetalleCita(cita);
      }
    };
  });

  const btnEditarDetalle = document.getElementById('m-cita-editar');
  if (btnEditarDetalle) {
    btnEditarDetalle.onclick = () => {
      modal.classList.add('hidden');
      mostrarEditarCita(cita);
    };
  }
  const btnEliminarDetalle = document.getElementById('m-cita-eliminar');
  if (btnEliminarDetalle) {
    btnEliminarDetalle.onclick = async () => {
      const ok = await eliminarCita(cita.id);
      if (ok) {
        modal.classList.add('hidden');
        const fechaActual = document.getElementById('filtro-fecha').value;
        await renderizarCitas(fechaActual);
      }
    };
  }
}

// 9. Cambios en vivo: el panel escucha la base de datos y refresca la tabla
// solo cuando una cita de ESTA clínica cambia (el bot la confirma, la cancela
// o agenda una nueva). Solo actualiza la tabla, no cierra ningún pop-up abierto.
let canalCitas = null;
let canalCitasClinicaId = null;

export async function suscribirCambiosCitas() {
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return;
  if (canalCitas && canalCitasClinicaId === clinicaId) return;

  if (canalCitas) {
    await supabase.removeChannel(canalCitas);
    canalCitas = null;
  }
  canalCitasClinicaId = clinicaId;

  canalCitas = supabase
    .channel('citas-cambios')
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'citas',
      filter: `clinica_id=eq.${clinicaId}`
    }, async () => {
      const filtroFecha = document.getElementById('filtro-fecha');
      const fechaActual = filtroFecha ? filtroFecha.value : new Date().toISOString().split('T')[0];
      await renderizarCitas(fechaActual);
    })
    .subscribe();
}

// 10. Inicializa Citas: se llama al cargar la página y también al iniciar sesión,
// para que los selectores se llenen con los datos de LA clínica que entró.
export async function inicializarCitas() {
  const hoyStr = new Date().toISOString().split('T')[0];
  const filtroFecha = document.getElementById('filtro-fecha');
  const inputFechaCita = document.getElementById('cita-fecha');

  if (filtroFecha) filtroFecha.value = hoyStr;
  if (inputFechaCita) inputFechaCita.value = hoyStr;

  await cargarSelectPacientes();
  await cargarSelectServicios();
  await renderizarCitas(hoyStr);
  await suscribirCambiosCitas();

  if (filtroFecha && !filtroFecha.dataset.bound) {
    filtroFecha.dataset.bound = 'true';
    filtroFecha.addEventListener('change', (e) => {
      if (inputFechaCita) inputFechaCita.value = e.target.value;
      renderizarCitas(e.target.value);
    });
  }

  const filtroEstado = document.getElementById('filtro-estado');
  if (filtroEstado && !filtroEstado.dataset.bound) {
    filtroEstado.dataset.bound = 'true';
    filtroEstado.addEventListener('change', () => {
      const fechaActual = document.getElementById('filtro-fecha').value;
      renderizarCitas(fechaActual);
    });
  }

  const formCitaContainer = document.getElementById('form-cita-container');
  const btnAgendarCita = document.getElementById('btn-agendar-cita');
  if (btnAgendarCita && formCitaContainer && !btnAgendarCita.dataset.bound) {
    btnAgendarCita.dataset.bound = 'true';
    btnAgendarCita.onclick = () => formCitaContainer.classList.toggle('hidden');
  }

  const btnCancelarCita = document.getElementById('btn-cancelar-cita');
  if (btnCancelarCita && formCitaContainer && !btnCancelarCita.dataset.bound) {
    btnCancelarCita.dataset.bound = 'true';
    btnCancelarCita.onclick = () => formCitaContainer.classList.add('hidden');
  }

  const btnCerrarModalCita = document.getElementById('btn-cerrar-modal-cita');
  if (btnCerrarModalCita && !btnCerrarModalCita.dataset.bound) {
    btnCerrarModalCita.dataset.bound = 'true';
    btnCerrarModalCita.onclick = () => cerrarModalCita();
  }

  const modalCita = document.getElementById('modal-cita');
  if (modalCita && !modalCita.dataset.bound) {
    modalCita.dataset.bound = 'true';
    modalCita.addEventListener('click', (e) => {
      if (e.target === modalCita) cerrarModalCita();
    });
  }

  const formCita = document.getElementById('form-cita');
  if (formCita && !formCita.dataset.bound) {
    formCita.dataset.bound = 'true';
    formCita.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pacienteId = document.getElementById('cita-paciente-id').value;
      const servicioId = document.getElementById('cita-servicio-id').value;
      const fecha = document.getElementById('cita-fecha').value;
      const hora = document.getElementById('cita-hora').value;

      const nuevaC = await agregarCita(pacienteId, fecha, hora, servicioId);
      if (nuevaC) {
        document.getElementById('cita-hora').value = '';
        document.getElementById('cita-servicio-id').value = '';
        if (formCitaContainer) formCitaContainer.classList.add('hidden');
        await renderizarCitas(fecha);
      }
    });
  }
}
