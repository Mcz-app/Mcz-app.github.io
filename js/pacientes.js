import { supabase } from './config.js';
import { mostrarNotificacion, abrirWhatsAppPaciente } from './utils.js';
import { agregarCita, cargarSelectPacientes, inicializarCitas } from './citas.js';
import { obtenerClinicaId } from './clinica.js';

// Vista de la tabla: false = pacientes activos, true = pacientes ocultos.
let mostrarOcultos = false;




export async function guardarPaciente(nombre, telefono, extras = {}) {
  try {
    const clinicaId = await obtenerClinicaId();
    if (!clinicaId) {
      mostrarNotificacion('Inicia sesión para registrar pacientes.', 'error');
      return null;
    }
    console.log('Guardando paciente:', { nombre, telefono });
    const { data, error } = await supabase
      .from('pacientes')
      .insert([{
        nombre,
        telefono,
        email: extras.email || 'sin-correo@dental.com',
        fecha_nacimiento: extras.fecha_nacimiento || null,
        alergias: extras.alergias || null,
        enfermedades_medicamentos: extras.enfermedades_medicamentos || null,
        motivo_visita: extras.motivo_visita || null,
        contacto_emergencia: extras.contacto_emergencia || null,
        direccion: extras.direccion || null,
        notas: extras.notas || null,
        clinica_id: clinicaId
      }])
      .select();

    if (error) {
      console.error('Error de Supabase al guardar paciente:', error);
      throw error;
    }
    
    console.log('Paciente guardado exitosamente:', data[0]);
    mostrarNotificacion(`¡Paciente ${nombre} guardado con éxito!`, 'success');
    return data[0];
  } catch (error) {
    console.error('Error al guardar paciente:', error.message || error);
    mostrarNotificacion(`Error al guardar: ${error.message || error}`, 'error');
    return null;
  }
}

// Ocultar NO borra: el paciente se queda en la base de datos,
// solo deja de verse en la tabla. Se puede reincorporar después.
export async function ocultarPaciente(id) {
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return false;
  const { error } = await supabase.from('pacientes').update({ archivado: true }).eq('id', id).eq('clinica_id', clinicaId);
  if (error) {
    mostrarNotificacion(`Error: ${error.message}`, 'error');
    return false;
  }
  mostrarNotificacion('Paciente oculto de la lista. Sus datos se quedan guardados.', 'success');
  return true;
}

export async function reincorporarPaciente(id) {
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return false;
  const { error } = await supabase.from('pacientes').update({ archivado: false }).eq('id', id).eq('clinica_id', clinicaId);
  if (error) {
    mostrarNotificacion(`Error: ${error.message}`, 'error');
    return false;
  }
  mostrarNotificacion('Paciente reincorporado a la lista.', 'success');
  return true;
}

// Al registrar, si el teléfono ya existe entre los ocultos, se ofrece
// reincorporarlo en vez de crear un duplicado.
async function buscarPacienteOcultoPorTelefono(telefono) {
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return null;
  const { data } = await supabase
    .from('pacientes')
    .select('id, nombre, telefono')
    .eq('clinica_id', clinicaId)
    .eq('archivado', true)
    .eq('telefono', telefono)
    .maybeSingle();
  return data || null;
}

// Servicios para el formulario de agendar dentro de la ficha del paciente.
async function cargarSelectServiciosDetalle() {
  try {
    const clinicaId = await obtenerClinicaId();
    const select = document.getElementById('m-servicio-id');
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


// Tabla de pacientes de ESTA clínica (estilo dashboard).
// Se muestra completa al abrir la sección; el buscador solo filtra.
// Columnas: nombre, teléfono, número de citas, última cita, estado y acciones.
async function cargarListaPacientes(filtro = '') {
  const tbody = document.getElementById('lista-pacientes');
  if (!tbody) return;

  try {
    const clinicaId = await obtenerClinicaId();
    if (!clinicaId) {
      tbody.innerHTML = '<tr><td colspan="7" class="px-4 py-4 text-slate-400 text-sm">Inicia sesión para ver tus pacientes.</td></tr>';
      return;
    }

    const { data, error } = await supabase
      .from('pacientes')
      .select('id, nombre, telefono, archivado')
      .eq('clinica_id', clinicaId)
      .eq('archivado', mostrarOcultos)
      .order('nombre', { ascending: true });

    if (error || !data) {
      tbody.innerHTML = '<tr><td colspan="7" class="px-4 py-4 text-rose-500 text-sm">Error al cargar pacientes. Recarga la página.</td></tr>';
      return;
    }

    // Citas de la clínica para contar por paciente y sacar su última cita.
    const { data: citas } = await supabase
      .from('citas')
      .select('paciente_id, fecha, estado')
      .eq('clinica_id', clinicaId);

    const resumen = {};
    (citas || []).forEach(c => {
      if (!resumen[c.paciente_id]) resumen[c.paciente_id] = { total: 0, ultima: null, proxima: false };
      resumen[c.paciente_id].total++;
      if (!resumen[c.paciente_id].ultima || c.fecha > resumen[c.paciente_id].ultima) resumen[c.paciente_id].ultima = c.fecha;
      const fechaCita = new Date(c.fecha);
      if (fechaCita >= new Date() && (c.estado === 'pendiente' || c.estado === 'confirmado')) resumen[c.paciente_id].proxima = true;
    });

    const texto = filtro.trim().toLowerCase();
    const lista = texto
      ? data.filter(p => p.nombre.toLowerCase().includes(texto) || (p.telefono || '').includes(texto))
      : data;

    if (lista.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-4 text-slate-400 text-sm">${mostrarOcultos ? 'No hay pacientes ocultos.' : 'No hay pacientes con ese nombre.'}</td></tr>`;
      return;
    }

    tbody.innerHTML = '';
    lista.forEach(p => {
      const r = resumen[p.id] || { total: 0, ultima: null, proxima: false };
      const ultimaTxt = r.ultima
        ? new Date(r.ultima).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })
        : '—';
      let badge;
      if (mostrarOcultos) {
        badge = '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-700">Oculto</span>';
      } else if (r.proxima) {
        badge = '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">Con cita</span>';
      } else {
        badge = '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-700">Sin cita</span>';
      }

      let acciones;
      if (mostrarOcultos) {
        acciones = '<button class="btn-reincorporar px-2 py-1 rounded-lg text-xs font-semibold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition">Reincorporar</button>';
      } else {
        acciones = `
          <button class="btn-wa-paciente px-2 py-1 rounded-lg text-xs font-semibold bg-green-100 text-green-700 hover:bg-green-200 transition" title="Escribir por WhatsApp">📲 WhatsApp</button>
          <button class="btn-ver-detalle px-2 py-1 rounded-lg text-xs font-semibold bg-sky-100 text-sky-700 hover:bg-sky-200 transition">Ver detalles</button>
          <button class="btn-ocultar-paciente px-2 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-600 transition">Ocultar</button>
        `;
      }

      const tr = document.createElement('tr');
      tr.className = 'paciente-row border-b border-slate-100 hover:bg-sky-50 cursor-pointer transition';
      tr.innerHTML = `
        <td class="px-4 py-3 font-semibold text-slate-800">${p.nombre}</td>
        <td class="px-4 py-3 text-slate-600">${p.telefono || '—'}</td>
        <td class="px-4 py-3 text-slate-600">${r.total}</td>
        <td class="px-4 py-3 text-slate-600 hidden sm:table-cell">${ultimaTxt}</td>
        <td class="px-4 py-3 hidden sm:table-cell">${badge}</td>
        <td class="px-4 py-3 hidden sm:table-cell"><div class="flex gap-1.5 flex-wrap">${acciones}</div></td>
        <td class="px-4 py-3 sm:hidden">
          <button class="btn-detalle-paciente px-2 py-1 rounded-lg text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700 transition">Detalles</button>
        </td>
      `;
      tr.onclick = () => {
        tbody.querySelectorAll('.paciente-row').forEach(row => row.classList.remove('bg-sky-100'));
        tr.classList.add('bg-sky-100');
        mostrarDetallePaciente(p);
      };
      const btnWa = tr.querySelector('.btn-wa-paciente');
      if (btnWa) {
        btnWa.onclick = (e) => {
          e.stopPropagation();
          abrirWhatsAppPaciente(p.telefono);
        };
      }
      const btnVer = tr.querySelector('.btn-ver-detalle');
      if (btnVer) {
        btnVer.onclick = (e) => {
          e.stopPropagation();
          mostrarDetallePaciente(p);
        };
      }
      const btnDetalle = tr.querySelector('.btn-detalle-paciente');
      if (btnDetalle) {
        btnDetalle.onclick = (e) => {
          e.stopPropagation();
          mostrarDetallePaciente(p);
        };
      }
      const btnOcultar = tr.querySelector('.btn-ocultar-paciente');
      if (btnOcultar) {
        btnOcultar.onclick = async (e) => {
          e.stopPropagation();
          if (!confirm(`¿Ocultar a ${p.nombre} de la lista? Sus datos se quedan guardados y se puede reincorporar después.`)) return;
          if (await ocultarPaciente(p.id)) {
            await cargarListaPacientes();
            await cargarSelectPacientes();
          }
        };
      }
      const btnReinc = tr.querySelector('.btn-reincorporar');
      if (btnReinc) {
        btnReinc.onclick = async (e) => {
          e.stopPropagation();
          if (await reincorporarPaciente(p.id)) {
            await cargarListaPacientes();
            await cargarSelectPacientes();
          }
        };
      }
      tbody.appendChild(tr);
    });
  } catch (error) {
    console.error('Error al cargar lista de pacientes:', error);
    tbody.innerHTML = '<tr><td colspan="7" class="px-4 py-4 text-rose-500 text-sm">Error al cargar pacientes. Recarga la página.</td></tr>';
  }
}

function cerrarModalPaciente() {
  const modal = document.getElementById('modal-paciente');
  if (modal) modal.classList.add('hidden');
}

function calcularEdad(fechaNacimiento) {
  if (!fechaNacimiento) return null;
  const nac = new Date(fechaNacimiento + 'T00:00:00');
  const hoy = new Date();
  let edad = hoy.getFullYear() - nac.getFullYear();
  const mes = hoy.getMonth() - nac.getMonth();
  if (mes < 0 || (mes === 0 && hoy.getDate() < nac.getDate())) edad--;
  return edad;
}

// Ficha completa del paciente en un pop-up: todos los datos del registro
// (no solo nombre y teléfono), sus citas, y desde ahí se le agenda,
// se le oculta o se le reincorpora.
async function mostrarDetallePaciente(p) {
  const modal = document.getElementById('modal-paciente');
  const contenido = document.getElementById('modal-paciente-contenido');
  if (!modal || !contenido) return;

  contenido.innerHTML = '<div class="text-slate-400 text-sm py-8 text-center">Cargando ficha...</div>';
  modal.classList.remove('hidden');

  const clinicaId = await obtenerClinicaId();
  const { data: completo } = await supabase
    .from('pacientes')
    .select('*')
    .eq('clinica_id', clinicaId)
    .eq('id', p.id)
    .maybeSingle();
  const pac = completo || p;

  const fechaNacTxt = pac.fecha_nacimiento
    ? new Date(pac.fecha_nacimiento + 'T00:00:00').toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : 'No registrado';
  const edad = calcularEdad(pac.fecha_nacimiento);
  const valor = (v) => (v ? v : 'No registrado');

  contenido.innerHTML = `
    <div class="space-y-4 text-sm">
      <div>
        <div class="text-lg font-bold text-slate-800">${pac.nombre}</div>
        <div class="text-slate-500">${pac.telefono || 'Sin teléfono'}</div>
      </div>

      <div>
        <h4 class="text-xs uppercase font-bold text-slate-400 mb-2">Datos personales</h4>
        <div class="grid grid-cols-2 gap-2">
          <div><div class="text-xs text-slate-400">Fecha de nacimiento</div><div class="font-medium text-slate-700">${fechaNacTxt}${edad !== null ? ' (' + edad + ' años)' : ''}</div></div>
          <div><div class="text-xs text-slate-400">Correo</div><div class="font-medium text-slate-700">${valor(pac.email === 'sin-correo@dental.com' ? null : pac.email)}</div></div>
        </div>
        <div class="mt-2"><div class="text-xs text-slate-400">Dirección</div><div class="font-medium text-slate-700">${valor(pac.direccion)}</div></div>
      </div>

      <div>
        <h4 class="text-xs uppercase font-bold text-slate-400 mb-2">Salud</h4>
        <div class="space-y-1">
          <div><span class="text-xs text-slate-400">Alergias: </span><span class="font-medium text-slate-700">${valor(pac.alergias)}</span></div>
          <div><span class="text-xs text-slate-400">Enfermedades o medicamentos: </span><span class="font-medium text-slate-700">${valor(pac.enfermedades_medicamentos)}</span></div>
        </div>
      </div>

      <div>
        <h4 class="text-xs uppercase font-bold text-slate-400 mb-2">Visita</h4>
        <div class="space-y-1">
          <div><span class="text-xs text-slate-400">Motivo: </span><span class="font-medium text-slate-700">${valor(pac.motivo_visita)}</span></div>
          <div><span class="text-xs text-slate-400">Contacto de emergencia: </span><span class="font-medium text-slate-700">${valor(pac.contacto_emergencia)}</span></div>
          <div><span class="text-xs text-slate-400">Notas: </span><span class="font-medium text-slate-700">${valor(pac.notas)}</span></div>
        </div>
      </div>

      <div>
        <h4 class="text-xs uppercase font-bold text-slate-400 mb-2">Sus citas</h4>
        <div id="m-pac-citas" class="space-y-2"><div class="text-slate-400 text-sm">Cargando citas...</div></div>
      </div>

      <button id="m-btn-agendar" class="w-full bg-sky-600 hover:bg-sky-700 text-white font-medium py-2 px-4 rounded-lg text-sm transition">Agendar Cita</button>
      <button id="m-btn-whatsapp" class="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg text-sm transition">📲 Escribir por WhatsApp</button>
      <button id="m-btn-reincorporar" class="hidden w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2 px-4 rounded-lg text-sm transition">Reincorporar paciente</button>
      <div id="m-agendar-form" class="hidden space-y-2 border-t border-slate-200 pt-3">
        <select id="m-servicio-id" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white">
          <option value="">-- Seleccione servicio --</option>
        </select>
        <input type="date" id="m-fecha" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
        <input type="time" id="m-hora" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
        <button id="m-btn-guardar-cita" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2 px-4 rounded-lg text-sm transition">Guardar Cita</button>
      </div>
      <button id="m-btn-ocultar" class="w-full text-slate-500 hover:text-rose-600 text-xs font-medium py-1 transition">Ocultar paciente de la lista</button>
    </div>
  `;

  // Citas del paciente dentro de la ficha.
  const citasDiv = document.getElementById('m-pac-citas');
  try {
    const { data, error } = await supabase
      .from('citas')
      .select('id, fecha, estado, servicios(nombre)')
      .eq('clinica_id', clinicaId)
      .eq('paciente_id', pac.id)
      .order('fecha', { ascending: false })
      .limit(5);

    if (error || !data || data.length === 0) {
      citasDiv.innerHTML = '<div class="text-slate-400 text-sm">Este paciente no tiene citas todavía.</div>';
    } else {
      citasDiv.innerHTML = '';
      data.forEach(c => {
        const f = new Date(c.fecha);
        const fechaTxt = f.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + f.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const div = document.createElement('div');
        div.className = 'p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs';
        div.innerHTML = `<div class="font-semibold text-slate-800">${c.servicios ? c.servicios.nombre : 'Consulta'}</div><div class="text-slate-500">${fechaTxt} • ${c.estado}</div>`;
        citasDiv.appendChild(div);
      });
    }
  } catch (error) {
    console.error('Error al cargar citas del paciente:', error);
    citasDiv.innerHTML = '<div class="text-rose-500 text-sm">Error al cargar las citas.</div>';
  }

  const btnAgendar = document.getElementById('m-btn-agendar');
  const btnReincorporar = document.getElementById('m-btn-reincorporar');
  const btnOcultar = document.getElementById('m-btn-ocultar');
  const formAgendar = document.getElementById('m-agendar-form');

  const btnWaDetalle = document.getElementById('m-btn-whatsapp');
  if (btnWaDetalle) {
    btnWaDetalle.onclick = () => abrirWhatsAppPaciente(pac.telefono);
  }

  if (pac.archivado) {
    if (btnAgendar) btnAgendar.classList.add('hidden');
    if (btnReincorporar) btnReincorporar.classList.remove('hidden');
    if (btnOcultar) btnOcultar.classList.add('hidden');
  }

  if (btnAgendar) {
    btnAgendar.onclick = async () => {
      if (formAgendar) {
        formAgendar.classList.toggle('hidden');
        await cargarSelectServiciosDetalle();
        const inputFecha = document.getElementById('m-fecha');
        if (inputFecha && !inputFecha.value) inputFecha.value = new Date().toISOString().split('T')[0];
      }
    };
  }

  if (btnReincorporar) {
    btnReincorporar.onclick = async () => {
      if (await reincorporarPaciente(pac.id)) {
        cerrarModalPaciente();
        await cargarListaPacientes();
        await cargarSelectPacientes();
      }
    };
  }

  if (btnOcultar) {
    btnOcultar.onclick = async () => {
      if (!confirm(`¿Ocultar a ${pac.nombre} de la lista? Sus datos se quedan guardados y se puede reincorporar después.`)) return;
      if (await ocultarPaciente(pac.id)) {
        cerrarModalPaciente();
        await cargarListaPacientes();
        await cargarSelectPacientes();
      }
    };
  }

  const btnGuardar = document.getElementById('m-btn-guardar-cita');
  if (btnGuardar) {
    btnGuardar.onclick = async () => {
      const servicioId = document.getElementById('m-servicio-id').value;
      const fecha = document.getElementById('m-fecha').value;
      const hora = document.getElementById('m-hora').value;
      if (!servicioId || !fecha || !hora) {
        mostrarNotificacion('Elige servicio, fecha y hora.', 'error');
        return;
      }
      const nuevaC = await agregarCita(pac.id, fecha, hora, servicioId);
      if (nuevaC) {
        await cargarListaPacientes();
        await mostrarDetallePaciente(pac);
      }
    };
  }
}

// Panel Pacientes: tabla + buscador + ficha en pop-up. El formulario de registro
// está escondido detrás del botón "+ Agregar paciente".
// Se inicia al cargar la página (no solo al dar clic en la pestaña),
// para que el formulario y la lista siempre funcionen.
export async function inicializarPanelPacientes() {
  const btnAgregar = document.getElementById('btn-agregar-paciente');
  const formContainer = document.getElementById('form-paciente-container');
  if (btnAgregar && formContainer && !btnAgregar.dataset.bound) {
    btnAgregar.dataset.bound = 'true';
    btnAgregar.onclick = () => formContainer.classList.toggle('hidden');
  }

  const btnCancelar = document.getElementById('btn-cancelar-paciente');
  if (btnCancelar && formContainer && !btnCancelar.dataset.bound) {
    btnCancelar.dataset.bound = 'true';
    btnCancelar.onclick = () => formContainer.classList.add('hidden');
  }

  const btnOcultos = document.getElementById('btn-ver-ocultos');
  if (btnOcultos && !btnOcultos.dataset.bound) {
    btnOcultos.dataset.bound = 'true';
    btnOcultos.onclick = async () => {
      mostrarOcultos = !mostrarOcultos;
      btnOcultos.textContent = mostrarOcultos ? 'Ver activos' : 'Ver ocultos';
      await cargarListaPacientes();
    };
  }

  const btnCerrarModal = document.getElementById('btn-cerrar-modal-paciente');
  if (btnCerrarModal && !btnCerrarModal.dataset.bound) {
    btnCerrarModal.dataset.bound = 'true';
    btnCerrarModal.onclick = () => cerrarModalPaciente();
  }

  const modal = document.getElementById('modal-paciente');
  if (modal && !modal.dataset.bound) {
    modal.dataset.bound = 'true';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) cerrarModalPaciente();
    });
  }

  const formPaciente = document.getElementById('form-paciente');
  if (formPaciente && !formPaciente.dataset.bound) {
    formPaciente.dataset.bound = 'true';
    formPaciente.addEventListener('submit', async (e) => {
      e.preventDefault();
      console.log('Evento submit de paciente interceptado');
      const nombre = document.getElementById('paciente-nombre').value;
      const telefono = document.getElementById('paciente-telefono').value;

      // Si el teléfono ya existe entre los ocultos, se ofrece reincorporarlo.
      const oculto = await buscarPacienteOcultoPorTelefono(telefono);
      if (oculto) {
        if (confirm(`Este paciente ya existe pero está oculto (${oculto.nombre}). ¿Quieres reincorporarlo en vez de crear uno nuevo?`)) {
          if (await reincorporarPaciente(oculto.id)) {
            formPaciente.reset();
            if (formContainer) formContainer.classList.add('hidden');
            mostrarOcultos = false;
            const btnOc = document.getElementById('btn-ver-ocultos');
            if (btnOc) btnOc.textContent = 'Ver ocultos';
            await cargarSelectPacientes();
            await cargarListaPacientes();
            mostrarDetallePaciente({ ...oculto, archivado: false });
          }
          return;
        }
      }

      const extras = {
        email: document.getElementById('paciente-email').value,
        fecha_nacimiento: document.getElementById('paciente-fecha-nacimiento').value,
        alergias: document.getElementById('paciente-alergias').value,
        enfermedades_medicamentos: document.getElementById('paciente-enfermedades').value,
        motivo_visita: document.getElementById('paciente-motivo').value,
        contacto_emergencia: document.getElementById('paciente-emergencia').value,
        direccion: document.getElementById('paciente-direccion').value,
        notas: document.getElementById('paciente-notas').value
      };
      const nuevoP = await guardarPaciente(nombre, telefono, extras);
      if (nuevoP) {
        formPaciente.reset();
        if (formContainer) formContainer.classList.add('hidden');
        await cargarSelectPacientes();
        await cargarListaPacientes();
        mostrarDetallePaciente(nuevoP);
      }
    });
  } else if (!formPaciente) {
    console.error('No se encontró el elemento form-paciente en el DOM');
  }

  const buscador = document.getElementById('buscar-paciente');
  if (buscador && !buscador.dataset.bound) {
    buscador.dataset.bound = 'true';
    buscador.addEventListener('input', () => cargarListaPacientes(buscador.value));
  }

  await cargarListaPacientes();
}


document.addEventListener('DOMContentLoaded', () => {
  inicializarCitas();
  inicializarPanelPacientes();
});

