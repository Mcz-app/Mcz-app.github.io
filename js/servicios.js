// ==========================================
// servicios.js — SERVICIOS Y PRECIOS (solo de ESTA clínica)
// Sin pop-ups: editar y agregar despliegan hacia abajo en la
// tabla, eliminar confirma en la misma fila.
// Pestañas: Servicios | Así lo dice tu bot (respuesta exacta
// que recibe el paciente, solo activos y en el orden elegido).
// Aviso de precios de ejemplo hasta que la clínica los revise.
// ==========================================
import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';
import { obtenerClinicaId } from './clinica.js';

const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const precioTxt = (p) => '$' + Number(p || 0).toLocaleString('es-MX');

async function marcarPreciosRevisados(clinicaId) {
  await supabase.from('clinicas')
    .update({ precios_revisados_en: new Date().toISOString() })
    .eq('id', clinicaId).is('precios_revisados_en', null);
}

function validar(nombre, precio, duracion) {
  if (!nombre) return 'El nombre del servicio es obligatorio.';
  if (isNaN(precio) || precio <= 0) return 'El precio debe ser mayor a cero.';
  if (isNaN(duracion) || duracion < 5 || duracion > 480) {
    return 'La duración debe ser razonable: entre 5 y 480 minutos.';
  }
  return null;
}

function formularioServicio(s = {}) {
  return `
    <form class="form-servicio-inline grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
      <label class="text-xs font-semibold text-slate-500">Nombre del servicio
        <input name="nombre" type="text" value="${esc(s.nombre)}"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"></label>
      <label class="text-xs font-semibold text-slate-500">Precio ($)
        <input name="precio" type="number" min="1" step="1" value="${s.precio ?? ''}"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"></label>
      <label class="text-xs font-semibold text-slate-500">Descripción
        <input name="descripcion" type="text" value="${esc(s.descripcion)}"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"></label>
      <label class="text-xs font-semibold text-slate-500">Duración (minutos)
        <input name="duracion" type="number" min="5" max="480" value="${s.duracion_minutos || 30}"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"></label>
      <div class="flex gap-2 sm:col-span-2">
        <button type="submit" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm px-4 py-2 rounded-lg">Guardar</button>
        <button type="button" class="btn-cancelar-inline bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm px-4 py-2 rounded-lg">Cancelar</button>
      </div>
    </form>`;
}

export async function cargarPanelServicios() {
  const container = document.getElementById('lista-servicios-admin');
  if (!container) return;
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) {
    container.innerHTML = '<tr><td colspan="6" class="px-4 py-4 text-slate-400 text-center text-sm">Inicia sesión para ver tus servicios.</td></tr>';
    return;
  }

  const [{ data, error }, { data: clinica }] = await Promise.all([
    supabase.from('servicios').select('*').eq('clinica_id', clinicaId)
      .order('orden', { ascending: true }).order('nombre', { ascending: true }),
    supabase.from('clinicas').select('precios_revisados_en').eq('id', clinicaId).maybeSingle(),
  ]);
  if (error || !data) {
    container.innerHTML = '<tr><td colspan="6" class="px-4 py-4 text-rose-500 text-center text-sm">Error al cargar servicios.</td></tr>';
    return;
  }

  // Aviso de precios de ejemplo + pestañas, arriba de la tabla.
  const tabla = container.closest('table');
  let bloque = document.getElementById('servicios-bloque');
  if (!bloque && tabla) {
    bloque = document.createElement('div');
    bloque.id = 'servicios-bloque';
    tabla.parentElement.insertBefore(bloque, tabla);
  }
  const activos = data.filter((s) => s.activo !== false);
  const respuestaBot = activos.length
    ? 'Nuestros precios:\n\n' +
      activos.map((s) => `• ${s.nombre}: ${precioTxt(s.precio)}`).join('\n') +
      '\n\nSi te interesa alguno, escribe CITA y te agendo.'
    : 'Contamos con valoración general y diversos tratamientos dentales.';
  if (bloque) {
    bloque.innerHTML = `
      ${clinica && !clinica.precios_revisados_en ? `
      <div class="bg-amber-50 border border-amber-300 rounded-2xl p-4 mb-4 text-sm text-amber-900">
        <strong>Estos precios son de ejemplo.</strong> Tu bot los está diciendo a tus pacientes.
        Ajústalos a tus precios reales.
        <button id="btn-precios-revisados" class="bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm px-4 py-2 rounded-lg ml-2 mt-2 sm:mt-0">Ya revisé mis precios</button>
      </div>` : ''}
      <div class="tabs-deslizantes mb-3">
        <button data-serv-tab="servicios" class="px-4 py-2 rounded-full text-sm font-semibold bg-sky-700 text-white">Servicios</button>
        <button data-serv-tab="bot" class="px-4 py-2 rounded-full text-sm font-semibold bg-slate-100 text-slate-600">Así lo dice tu bot</button>
      </div>
      <div data-serv-cuerpo="bot" class="hidden mb-4">
        <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 max-w-md">
          <div class="text-xs font-bold text-emerald-700 mb-2">Cuando un paciente pregunta precios, tu bot contesta esto:</div>
          <div class="bg-white rounded-xl p-3 text-sm text-slate-800 whitespace-pre-line shadow">${esc(respuestaBot)}</div>
        </div>
      </div>`;
    bloque.querySelectorAll('[data-serv-tab]').forEach((b) => {
      b.onclick = () => {
        bloque.querySelectorAll('[data-serv-tab]').forEach((x) => {
          x.className = 'px-4 py-2 rounded-full text-sm font-semibold ' +
            (x === b ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600');
        });
        bloque.querySelector('[data-serv-cuerpo="bot"]')
          .classList.toggle('hidden', b.dataset.servTab !== 'bot');
        if (tabla) tabla.classList.toggle('hidden', b.dataset.servTab === 'bot');
      };
    });
    const btnRevisados = document.getElementById('btn-precios-revisados');
    if (btnRevisados) {
      btnRevisados.onclick = async () => {
        await marcarPreciosRevisados(clinicaId);
        mostrarNotificacion('✓ Precios revisados. Tu bot dice tus precios reales.', 'success');
        cargarPanelServicios();
      };
    }
  }

  container.innerHTML = '';
  if (data.length === 0) {
    container.innerHTML = '<tr><td colspan="6" class="px-4 py-4 text-slate-400 text-center text-sm">No hay servicios registrados. Agrega el primero con el botón de arriba.</td></tr>';
  }

  data.forEach((s, indice) => {
    const pausado = s.activo === false;
    const tr = document.createElement('tr');
    tr.className = 'border-b border-slate-100 hover:bg-slate-50' + (pausado ? ' opacity-50' : '');
    tr.innerHTML = `
      <td class="px-4 py-3 font-semibold text-slate-800">${esc(s.nombre)}
        ${pausado ? '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-600 ml-1">Pausado</span>' : ''}</td>
      <td class="px-4 py-3 text-slate-500 hidden sm:table-cell">${esc(s.descripcion) || 'Sin descripción'}</td>
      <td class="px-4 py-3 text-slate-800 font-semibold">${precioTxt(s.precio)}</td>
      <td class="px-4 py-3 text-slate-500 hidden sm:table-cell">${s.duracion_minutos || 30} min</td>
      <td class="px-4 py-3 whitespace-nowrap" colspan="2">
        <div class="flex gap-1.5 flex-wrap items-center">
          <button class="btn-subir px-2 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200" title="Subir en la respuesta del bot" ${indice === 0 ? 'disabled style="opacity:.3"' : ''}>↑</button>
          <button class="btn-bajar px-2 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200" title="Bajar en la respuesta del bot" ${indice === data.length - 1 ? 'disabled style="opacity:.3"' : ''}>↓</button>
          <button class="btn-activo px-2 py-1 rounded-lg text-xs font-bold ${pausado ? 'bg-slate-200 text-slate-600' : 'bg-emerald-100 text-emerald-800'}">${pausado ? 'Pausado' : 'Activo'}</button>
          <button class="btn-editar-servicio bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold px-3 py-1 rounded-lg">Editar</button>
          <button class="btn-eliminar-servicio text-slate-400 hover:text-rose-600 text-xs font-semibold px-2 py-1">Eliminar</button>
        </div>
      </td>`;
    container.appendChild(tr);

    const filaFormulario = (contenidoHtml) => {
      container.querySelectorAll('.fila-form-servicio').forEach((f) => f.remove());
      const fila = document.createElement('tr');
      fila.className = 'fila-form-servicio bg-sky-50';
      fila.innerHTML = `<td colspan="6" class="px-4 py-3">${contenidoHtml}</td>`;
      tr.after(fila);
      return fila;
    };

    tr.querySelector('.btn-editar-servicio').onclick = () => {
      const fila = filaFormulario(formularioServicio(s));
      fila.querySelector('.btn-cancelar-inline').onclick = () => fila.remove();
      fila.querySelector('form').onsubmit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const nombre = String(f.get('nombre')).trim();
        const precio = parseFloat(f.get('precio'));
        const duracion = parseInt(f.get('duracion') || 30);
        const problema = validar(nombre, precio, duracion);
        if (problema) { mostrarNotificacion(problema, 'error'); return; }
        const { error: err } = await supabase.from('servicios').update({
          nombre, descripcion: String(f.get('descripcion')).trim() || null,
          precio, duracion_minutos: duracion,
        }).eq('id', s.id).eq('clinica_id', clinicaId);
        if (err) { mostrarNotificacion(`Error: ${err.message}`, 'error'); return; }
        await marcarPreciosRevisados(clinicaId);
        mostrarNotificacion('Precio actualizado. Tu bot ya dice el nuevo precio.', 'success');
        cargarPanelServicios();
      };
    };

    tr.querySelector('.btn-eliminar-servicio').onclick = () => {
      const fila = filaFormulario(`
        <div class="text-sm text-slate-700">¿Eliminar <strong>${esc(s.nombre)}</strong>? Tu bot dejará de ofrecerlo.
          <button class="btn-confirmar-eliminar bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm px-4 py-2 rounded-lg ml-2">Sí, eliminar</button>
          <button class="btn-cancelar-inline bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm px-4 py-2 rounded-lg">Cancelar</button>
        </div>`);
      fila.querySelector('.btn-cancelar-inline').onclick = () => fila.remove();
      fila.querySelector('.btn-confirmar-eliminar').onclick = async () => {
        if (await eliminarServicio(s.id, clinicaId)) cargarPanelServicios();
      };
    };

    tr.querySelector('.btn-activo').onclick = async () => {
      const { error: err } = await supabase.from('servicios')
        .update({ activo: pausado }).eq('id', s.id).eq('clinica_id', clinicaId);
      if (err) { mostrarNotificacion(`Error: ${err.message}`, 'error'); return; }
      mostrarNotificacion(pausado
        ? 'Servicio activo. Tu bot ya lo ofrece.'
        : 'Servicio pausado. Tu bot dejó de ofrecerlo.', 'success');
      cargarPanelServicios();
    };

    const mover = async (direccion) => {
      const otro = data[indice + direccion];
      if (!otro) return;
      await Promise.all([
        supabase.from('servicios').update({ orden: indice + direccion })
          .eq('id', s.id).eq('clinica_id', clinicaId),
        supabase.from('servicios').update({ orden: indice })
          .eq('id', otro.id).eq('clinica_id', clinicaId),
      ]);
      // Normalizar el orden de todos para que no se empalme.
      await Promise.all(data.map((x, i) => {
        const nuevoOrden = i === indice ? indice + direccion
          : i === indice + direccion ? indice : i;
        return supabase.from('servicios').update({ orden: nuevoOrden })
          .eq('id', x.id).eq('clinica_id', clinicaId);
      }));
      cargarPanelServicios();
    };
    tr.querySelector('.btn-subir').onclick = () => mover(-1);
    tr.querySelector('.btn-bajar').onclick = () => mover(1);
  });

  // "+ Agregar servicio": fila nueva arriba de la tabla, sin pop-up.
  const btnAgregar = document.getElementById('btn-agregar-servicio');
  if (btnAgregar) {
    btnAgregar.onclick = () => {
      container.querySelectorAll('.fila-form-servicio').forEach((f) => f.remove());
      const fila = document.createElement('tr');
      fila.className = 'fila-form-servicio bg-sky-50';
      fila.innerHTML = `<td colspan="6" class="px-4 py-3">${formularioServicio()}</td>`;
      container.prepend(fila);
      fila.querySelector('[name="nombre"]').focus();
      fila.querySelector('.btn-cancelar-inline').onclick = () => fila.remove();
      fila.querySelector('form').onsubmit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const nombre = String(f.get('nombre')).trim();
        const precio = parseFloat(f.get('precio'));
        const duracion = parseInt(f.get('duracion') || 30);
        const problema = validar(nombre, precio, duracion);
        if (problema) { mostrarNotificacion(problema, 'error'); return; }
        const { error: err } = await supabase.from('servicios').insert([{
          nombre, descripcion: String(f.get('descripcion')).trim() || null,
          precio, duracion_minutos: duracion, clinica_id: clinicaId,
          activo: true, orden: data.length,
        }]);
        if (err) { mostrarNotificacion(`Error: ${err.message}`, 'error'); return; }
        await marcarPreciosRevisados(clinicaId);
        mostrarNotificacion('Servicio agregado. Tu bot ya lo ofrece.', 'success');
        cargarPanelServicios();
      };
    };
  }
}

// Borra un servicio y dice si de verdad se borró.
async function eliminarServicio(id, clinicaId) {
  const { data, error } = await supabase.from('servicios').delete()
    .eq('id', id).eq('clinica_id', clinicaId).select('id');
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
