// ==========================================
// servicios.js — MÓDULO SERVICIOS Y PRECIOS (solo de ESTA clínica)
// Estilo dashboard, igual que Pacientes y Citas: barra con botón
// "+ Agregar servicio", tabla primero, formulario escondido.
// ==========================================
import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';
import { obtenerClinicaId } from './clinica.js';


export async function cargarPanelServicios() {
  const container = document.getElementById('lista-servicios-admin');
  if (!container) return;

  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) {
    container.innerHTML = '<tr><td colspan="6" class="px-4 py-4 text-slate-400 text-center text-sm">Inicia sesión para ver tus servicios.</td></tr>';
    return;
  }

  container.innerHTML = '<tr><td colspan="6" class="px-4 py-4 text-slate-400 text-center text-sm">Cargando servicios...</td></tr>';
  const { data, error } = await supabase.from('servicios').select('*').eq('clinica_id', clinicaId).order('nombre');

  if (error || !data) {
    container.innerHTML = '<tr><td colspan="6" class="px-4 py-4 text-rose-500 text-center text-sm">Error al cargar servicios.</td></tr>';
    return;
  }

  if (data.length === 0) {
    container.innerHTML = '<tr><td colspan="6" class="px-4 py-4 text-slate-400 text-center text-sm">No hay servicios registrados.</td></tr>';
    return;
  }

  const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  container.innerHTML = '';
  data.forEach(s => {
    const tr = document.createElement('tr');
    tr.className = 'border-b border-slate-100 hover:bg-slate-50';
    tr.innerHTML = `
      <td class="px-4 py-3 font-semibold text-slate-800">${esc(s.nombre)}</td>
      <td class="px-4 py-3 text-slate-500 hidden sm:table-cell">${esc(s.descripcion) || 'Sin descripción'}</td>
      <td class="px-4 py-3 text-slate-800">$${s.precio}</td>
      <td class="px-4 py-3 text-slate-500 hidden sm:table-cell">${s.duracion_minutos || 30} min</td>
      <td class="px-4 py-3 whitespace-nowrap hidden sm:table-cell">
        <button data-id="${s.id}" class="btn-editar-servicio bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold px-3 py-1 rounded-lg transition">Editar</button>
        <button data-id="${s.id}" class="btn-eliminar-servicio text-rose-600 hover:text-rose-800 hover:underline text-xs font-semibold px-2 py-1 transition">Eliminar</button>
      </td>
      <td class="px-4 py-3 sm:hidden">
        <button data-id="${s.id}" class="btn-detalle-servicio bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold px-3 py-1 rounded-lg transition">Detalles</button>
      </td>
    `;
    container.appendChild(tr);
  });

  document.querySelectorAll('.btn-eliminar-servicio').forEach(btn => {
    btn.onclick = async (e) => {
      const id = e.target.getAttribute('data-id');
      if (await eliminarServicio(id, clinicaId)) cargarPanelServicios();
    };
  });

  // Botón Detalles (celular): abre el pop-up con todo el servicio.
  document.querySelectorAll('.btn-detalle-servicio').forEach(btn => {
    btn.onclick = (e) => {
      const id = e.currentTarget.getAttribute('data-id');
      const servicio = data.find(x => String(x.id) === String(id));
      if (servicio) mostrarDetalleServicio(servicio, clinicaId);
    };
  });

  document.querySelectorAll('.btn-editar-servicio').forEach(btn => {
    btn.onclick = (e) => {
      const id = e.currentTarget.getAttribute('data-id');
      const servicio = data.find(x => String(x.id) === String(id));
      if (servicio) mostrarEditarServicio(servicio, clinicaId);
    };
  });

  // Botón "+ Agregar servicio": muestra el formulario (igual que Pacientes)
  const btnAgregar = document.getElementById('btn-agregar-servicio');
  if (btnAgregar && !btnAgregar.dataset.bound) {
    btnAgregar.dataset.bound = 'true';
    btnAgregar.onclick = () => {
      document.getElementById('form-servicio-container')?.classList.remove('hidden');
      document.getElementById('serv-nombre')?.focus();
    };
  }

  // Botón Cancelar: esconde el formulario y lo limpia
  const btnCancelar = document.getElementById('btn-cancelar-servicio');
  if (btnCancelar && !btnCancelar.dataset.bound) {
    btnCancelar.dataset.bound = 'true';
    btnCancelar.onclick = () => {
      document.getElementById('form-nuevo-servicio')?.reset();
      document.getElementById('form-servicio-container')?.classList.add('hidden');
    };
  }

  const formS = document.getElementById('form-nuevo-servicio');
  if (formS && !formS.dataset.bound) {
    formS.dataset.bound = 'true';
    formS.onsubmit = async (e) => {
      e.preventDefault();
      const nombre = document.getElementById('serv-nombre').value;
      const desc = document.getElementById('serv-desc').value;
      const precio = parseFloat(document.getElementById('serv-precio').value);
      const duracion = parseInt(document.getElementById('serv-duracion').value || 30);

      const { error } = await supabase.from('servicios').insert([{ nombre, descripcion: desc, precio, duracion_minutos: duracion, clinica_id: clinicaId }]);
      if (error) {
        mostrarNotificacion(`Error: ${error.message}`, 'error');
        return;
      }
      mostrarNotificacion('¡Servicio agregado con éxito!', 'success');
      formS.reset();
      document.getElementById('form-servicio-container')?.classList.add('hidden');
      cargarPanelServicios();
    };
  }

  // Cerrar el pop-up de editar servicio (una sola vez)
  const btnCerrarModalServicio = document.getElementById('btn-cerrar-modal-servicio');
  if (btnCerrarModalServicio && !btnCerrarModalServicio.dataset.bound) {
    btnCerrarModalServicio.dataset.bound = 'true';
    btnCerrarModalServicio.onclick = () => cerrarModalServicio();
  }
  const modalServicio = document.getElementById('modal-servicio');
  if (modalServicio && !modalServicio.dataset.bound) {
    modalServicio.dataset.bound = 'true';
    modalServicio.addEventListener('click', (e) => {
      if (e.target === modalServicio) cerrarModalServicio();
    });
  }

  // Cerrar el pop-up del detalle del servicio (una sola vez)
  const btnCerrarModalDetalle = document.getElementById('btn-cerrar-modal-detalle-servicio');
  if (btnCerrarModalDetalle && !btnCerrarModalDetalle.dataset.bound) {
    btnCerrarModalDetalle.dataset.bound = 'true';
    btnCerrarModalDetalle.onclick = () => cerrarModalDetalleServicio();
  }
  const modalDetalle = document.getElementById('modal-detalle-servicio');
  if (modalDetalle && !modalDetalle.dataset.bound) {
    modalDetalle.dataset.bound = 'true';
    modalDetalle.addEventListener('click', (e) => {
      if (e.target === modalDetalle) cerrarModalDetalleServicio();
    });
  }
}

// Borra un servicio y dice si de verdad se borró.
// Se pide el id borrado para comprobarlo: antes el código no revisaba
// nada y decía "eliminado" aunque la base de datos no lo borrara.
async function eliminarServicio(id, clinicaId) {
  const { data, error } = await supabase.from('servicios').delete().eq('id', id).eq('clinica_id', clinicaId).select('id');
  if (error) {
    mostrarNotificacion(`No se pudo eliminar: ${error.message}`, 'error');
    return false;
  }
  if (!data || data.length === 0) {
    mostrarNotificacion('No se pudo eliminar el servicio. Falta permiso de borrado en la base de datos.', 'error');
    return false;
  }
  mostrarNotificacion('Servicio eliminado', 'success');
  return true;
}

function cerrarModalServicio() {
  const modal = document.getElementById('modal-servicio');
  if (modal) modal.classList.add('hidden');
}

function cerrarModalDetalleServicio() {
  const modal = document.getElementById('modal-detalle-servicio');
  if (modal) modal.classList.add('hidden');
}

// Pop-up con todo el servicio: descripción, precio y duración,
// con Editar y Eliminar organizados. Igual que "Ver detalles" en Pacientes.
function mostrarDetalleServicio(servicio, clinicaId) {
  const modal = document.getElementById('modal-detalle-servicio');
  const contenido = document.getElementById('modal-detalle-servicio-contenido');
  if (!modal || !contenido) return;

  const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  contenido.innerHTML = `
    <div class="space-y-3 text-sm">
      <div>
        <p class="text-xs font-medium text-slate-500">Nombre</p>
        <p class="font-semibold text-slate-800">${esc(servicio.nombre)}</p>
      </div>
      <div>
        <p class="text-xs font-medium text-slate-500">Descripción</p>
        <p class="text-slate-700">${esc(servicio.descripcion) || 'Sin descripción'}</p>
      </div>
      <div class="flex gap-6">
        <div>
          <p class="text-xs font-medium text-slate-500">Precio</p>
          <p class="font-semibold text-slate-800">$${servicio.precio}</p>
        </div>
        <div>
          <p class="text-xs font-medium text-slate-500">Duración</p>
          <p class="font-semibold text-slate-800">${servicio.duracion_minutos || 30} min</p>
        </div>
      </div>
      <div class="flex gap-2 pt-2">
        <button id="btn-detalle-editar-servicio" class="bg-sky-600 hover:bg-sky-700 text-white font-medium py-2 px-6 rounded-lg text-sm transition">Editar</button>
        <button id="btn-detalle-eliminar-servicio" class="text-rose-600 hover:text-rose-800 hover:underline font-semibold py-2 px-2 text-sm transition">Eliminar</button>
      </div>
    </div>
  `;
  modal.classList.remove('hidden');

  document.getElementById('btn-detalle-editar-servicio').onclick = () => {
    cerrarModalDetalleServicio();
    mostrarEditarServicio(servicio, clinicaId);
  };
  document.getElementById('btn-detalle-eliminar-servicio').onclick = async () => {
    if (await eliminarServicio(servicio.id, clinicaId)) {
      cerrarModalDetalleServicio();
      cargarPanelServicios();
    }
  };
}

// Pop-up para cambiar el nombre, la descripción, el precio y la duración de un servicio.
// El precio que se guarda aquí es el mismo que el bot contesta: si cambia, el bot se actualiza solo.
async function mostrarEditarServicio(servicio, clinicaId) {
  const modal = document.getElementById('modal-servicio');
  const contenido = document.getElementById('modal-servicio-contenido');
  if (!modal || !contenido) return;

  const esc = (v) => String(v || '').replace(/"/g, '&quot;');

  contenido.innerHTML = `
    <form id="form-editar-servicio" class="space-y-4">
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Nombre del Servicio</label>
        <input type="text" id="servicio-editar-nombre" required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" value="${esc(servicio.nombre)}">
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Descripción</label>
        <input type="text" id="servicio-editar-descripcion" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" value="${esc(servicio.descripcion)}">
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Precio ($)</label>
        <input type="number" id="servicio-editar-precio" required min="0" step="0.01" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" value="${servicio.precio}">
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">Duración (minutos)</label>
        <input type="number" id="servicio-editar-duracion" min="1" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" value="${servicio.duracion_minutos || 30}">
      </div>
      <div class="flex gap-2">
        <button type="submit" class="bg-sky-600 hover:bg-sky-700 text-white font-medium py-2 px-6 rounded-lg text-sm transition">Guardar cambios</button>
        <button type="button" id="btn-cancelar-editar-servicio" class="bg-slate-200 hover:bg-slate-300 text-slate-700 font-medium py-2 px-4 rounded-lg text-sm transition">Cancelar</button>
      </div>
    </form>
  `;
  modal.classList.remove('hidden');

  document.getElementById('btn-cancelar-editar-servicio').onclick = () => cerrarModalServicio();

  document.getElementById('form-editar-servicio').onsubmit = async (e) => {
    e.preventDefault();
    const nombre = document.getElementById('servicio-editar-nombre').value.trim();
    const descripcion = document.getElementById('servicio-editar-descripcion').value.trim();
    const precio = parseFloat(document.getElementById('servicio-editar-precio').value);
    const duracion = parseInt(document.getElementById('servicio-editar-duracion').value || 30);
    if (!nombre || isNaN(precio) || precio < 0) {
      mostrarNotificacion('Escribe el nombre y un precio válido.', 'error');
      return;
    }
    const { error } = await supabase.from('servicios').update({ nombre, descripcion, precio, duracion_minutos: duracion }).eq('id', servicio.id).eq('clinica_id', clinicaId);
    if (error) {
      mostrarNotificacion(`Error: ${error.message}`, 'error');
      return;
    }
    mostrarNotificacion('¡Servicio actualizado con éxito!', 'success');
    cerrarModalServicio();
    cargarPanelServicios();
  };
}
