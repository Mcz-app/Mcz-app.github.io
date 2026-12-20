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
        clinica_id: clinicaId,
        // Resultados: lo registró la secretaria desde el panel.
        origen_registro: 'secretaria',
        canal: 'directo'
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


// ==========================================
// Pacientes: mesa de trabajo de la secretaria.
// Tarjetas y pestañas con contador, cada fila con su siguiente
// acción y mensaje de WhatsApp según el caso.
// Categorías sin traslape: con cita próxima, para reactivar
// (ya vino y no tiene próxima: no llegó/canceló sin reagendar
// o última visita hace 6 meses o más) y sin cita (el resto).
// ==========================================
let filtroTabPacientes = 'todos';
let nombreClinicaCache = 'tu consultorio';

async function obtenerNombreClinica(clinicaId) {
  const { data } = await supabase.from('configuracion_clinica')
    .select('nombre_clinica').eq('clinica_id', clinicaId).maybeSingle();
  if (data && data.nombre_clinica) nombreClinicaCache = data.nombre_clinica;
  return nombreClinicaCache;
}

function clasificarPaciente(citasPaciente) {
  const ahora = new Date();
  const ordenadas = [...citasPaciente].sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
  const proxima = ordenadas.find(c =>
    new Date(c.fecha) >= ahora && (c.estado === 'pendiente' || c.estado === 'confirmado'));
  const pasadas = ordenadas.filter(c => new Date(c.fecha) < ahora);
  const ultima = pasadas[pasadas.length - 1] || null;
  if (proxima) return { categoria: 'proxima', proxima, ultima };
  if (ultima) {
    const meses = (ahora - new Date(ultima.fecha)) / (30.44 * 86400000);
    if (['no_llegó', 'cancelado'].includes(ultima.estado) || meses >= 6) {
      return { categoria: 'reactivar', proxima: null, ultima, meses };
    }
  }
  return { categoria: 'sin', proxima: null, ultima };
}

function haceCuanto(fecha) {
  const dias = Math.floor((Date.now() - new Date(fecha)) / 86400000);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias < 30) return `hace ${dias} días`;
  const meses = Math.floor(dias / 30.44);
  return meses === 1 ? 'hace 1 mes' : `hace ${meses} meses`;
}

function mensajeWhatsApp(paciente, info) {
  const nombre = (paciente.nombre || '').split(' ')[0];
  const clinica = nombreClinicaCache;
  let texto;
  if (info.categoria === 'proxima' && info.proxima) {
    const f = new Date(info.proxima.fecha);
    const dia = f.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
    const hora = f.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    texto = `Hola ${nombre}, soy de ${clinica}. Le confirmo su cita el ${dia} a las ${hora}. ¿Me confirma que sí viene?`;
  } else if (info.ultima && ['no_llegó', 'cancelado'].includes(info.ultima.estado)) {
    texto = `Hola ${nombre}, soy de ${clinica}. Su cita quedó pendiente. ¿Quiere que la reagendemos? Dígame qué día le queda bien.`;
  } else if (info.ultima && (info.meses || 0) >= 6) {
    texto = `Hola ${nombre}, soy de ${clinica}. Ya toca su revisión. ¿Quiere que le agende su cita? Dígame qué día le queda bien.`;
  } else {
    texto = `Hola ${nombre}, soy de ${clinica}. ¿Quiere que le agende su cita por aquí? Dígame qué día le queda bien.`;
  }
  const numero = String(paciente.telefono || '').replace(/\D/g, '');
  const completo = numero.length === 10 ? '52' + numero : numero;
  window.open(`https://wa.me/${completo}?text=${encodeURIComponent(texto)}`, '_blank');
}

function pintarTarjetasYPestanas(conteos) {
  const tbody = document.getElementById('lista-pacientes');
  const tabla = tbody ? tbody.closest('table') : null;
  if (!tabla) return;
  let bloque = document.getElementById('pacientes-trabajo');
  if (!bloque) {
    bloque = document.createElement('div');
    bloque.id = 'pacientes-trabajo';
    tabla.parentElement.insertBefore(bloque, tabla);
  }
  const tarjeta = (valor, etiqueta, tab) => `
    <button data-pac-tarjeta="${tab}" class="bg-white rounded-2xl shadow p-4 text-left">
      <div class="text-2xl font-extrabold text-sky-700">${valor}</div>
      <div class="text-xs font-semibold text-slate-500 mt-1">${etiqueta}</div>
    </button>`;
  const pestana = (tab, etiqueta) => `
    <button data-pac-tab="${tab}" class="px-4 py-2 rounded-full text-sm font-semibold ${filtroTabPacientes === tab ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'}">${etiqueta} (${conteos[tab]})</button>`;
  bloque.innerHTML = `
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
      ${tarjeta(conteos.todos, 'Pacientes totales', 'todos')}
      ${tarjeta(conteos.proxima, 'Con cita próxima', 'proxima')}
      ${tarjeta(conteos.sin, 'Sin cita', 'sin')}
      ${tarjeta(conteos.reactivar, 'Para reactivar', 'reactivar')}
    </div>
    <div class="tabs-deslizantes mb-3">
      ${pestana('todos', 'Todos')}
      ${pestana('proxima', 'Con cita próxima')}
      ${pestana('sin', 'Sin cita')}
      ${pestana('reactivar', 'Para reactivar')}
    </div>`;
  bloque.querySelectorAll('[data-pac-tab], [data-pac-tarjeta]').forEach(b => {
    b.onclick = () => {
      filtroTabPacientes = b.dataset.pacTab || b.dataset.pacTarjeta;
      const buscador = document.getElementById('buscar-paciente');
      cargarListaPacientes(buscador ? buscador.value : '');
    };
  });
  const btnAgregar = document.getElementById('btn-agregar-paciente');
  if (btnAgregar) btnAgregar.className =
    'bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2 px-4 rounded-lg text-sm transition';
}

async function cargarListaPacientes(filtro = '') {
  const tbody = document.getElementById('lista-pacientes');
  if (!tbody) return;
  try {
    const clinicaId = await obtenerClinicaId();
    if (!clinicaId) {
      tbody.innerHTML = '<tr><td colspan="7" class="px-4 py-4 text-slate-400 text-sm">Inicia sesión para ver tus pacientes.</td></tr>';
      return;
    }
    await obtenerNombreClinica(clinicaId);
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
    const { data: citas } = await supabase
      .from('citas').select('paciente_id, fecha, estado').eq('clinica_id', clinicaId);
    const citasPorPaciente = {};
    (citas || []).forEach(c => {
      (citasPorPaciente[c.paciente_id] = citasPorPaciente[c.paciente_id] || []).push(c);
    });

    const enriquecidos = data.map(p => ({
      ...p,
      info: clasificarPaciente(citasPorPaciente[p.id] || []),
      total: (citasPorPaciente[p.id] || []).length,
    }));
    const conteos = {
      todos: enriquecidos.length,
      proxima: enriquecidos.filter(p => p.info.categoria === 'proxima').length,
      sin: enriquecidos.filter(p => p.info.categoria === 'sin').length,
      reactivar: enriquecidos.filter(p => p.info.categoria === 'reactivar').length,
    };
    if (!mostrarOcultos) pintarTarjetasYPestanas(conteos);

    const texto = filtro.trim().toLowerCase();
    let lista = enriquecidos.filter(p =>
      (!texto || p.nombre.toLowerCase().includes(texto) || (p.telefono || '').includes(texto)) &&
      (mostrarOcultos || filtroTabPacientes === 'todos' || p.info.categoria === filtroTabPacientes));

    // Orden de trabajo según la pestaña.
    if (filtroTabPacientes === 'proxima') {
      lista.sort((a, b) => new Date(a.info.proxima.fecha) - new Date(b.info.proxima.fecha));
    } else if (filtroTabPacientes === 'reactivar') {
      lista.sort((a, b) => new Date(b.info.ultima.fecha) - new Date(a.info.ultima.fecha));
    }

    if (lista.length === 0) {
      let mensaje;
      if (mostrarOcultos) mensaje = 'No hay pacientes ocultos.';
      else if (conteos.todos === 0) {
        mensaje = `<strong>Tu bot registra a tus pacientes solo.</strong> Comparte tu QR y aquí van a aparecer.
          <button id="pac-vacio-guia" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-4 py-2 rounded-lg ml-2">Compartir mi QR</button>`;
      } else if (texto) mensaje = 'No hay pacientes con ese nombre.';
      else mensaje = 'Nadie en esta pestaña por ahora. Buena señal.';
      tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-6 text-sm text-slate-600">${mensaje}</td></tr>`;
      const btnGuia = document.getElementById('pac-vacio-guia');
      if (btnGuia) btnGuia.onclick = () => {
        const boton = [...document.querySelectorAll('button, a')]
          .find(b => b.textContent.trim().includes('Guía QR') && b.offsetParent !== null);
        if (boton) boton.click();
      };
      return;
    }

    const badges = {
      proxima: '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">Con cita próxima</span>',
      reactivar: '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">Para reactivar</span>',
      sin: '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-700">Sin cita</span>',
    };

    tbody.innerHTML = '';
    lista.forEach(p => {
      const info = p.info;
      let cuando;
      if (info.proxima) {
        const f = new Date(info.proxima.fecha);
        cuando = f.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }) + ' ' +
          f.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
      } else if (info.ultima) {
        cuando = 'Última: ' + haceCuanto(info.ultima.fecha);
      } else {
        cuando = 'Nunca ha venido';
      }
      const badge = mostrarOcultos
        ? '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-700">Oculto</span>'
        : badges[info.categoria];
      const acciones = mostrarOcultos
        ? '<button class="btn-reincorporar px-2 py-1 rounded-lg text-xs font-semibold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition">Reincorporar</button>'
        : `
          <button class="btn-wa-paciente px-2 py-1 rounded-lg text-xs font-semibold bg-green-100 text-green-700 hover:bg-green-200 transition">📲 WhatsApp</button>
          <button class="btn-agendar-paciente px-2 py-1 rounded-lg text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700 transition">Agendar</button>
          <button class="btn-ver-detalle px-2 py-1 rounded-lg text-xs font-semibold bg-sky-100 text-sky-700 hover:bg-sky-200 transition">Ver detalles</button>`;
      const tr = document.createElement('tr');
      tr.className = 'paciente-row border-b border-slate-100 hover:bg-sky-50 cursor-pointer transition';
      tr.innerHTML = `
        <td class="px-4 py-3 font-semibold text-slate-800">${p.nombre}</td>
        <td class="px-4 py-3 text-slate-600">${p.telefono || '—'}</td>
        <td class="px-4 py-3 text-slate-600">${p.total}</td>
        <td class="px-4 py-3 text-slate-600 hidden sm:table-cell">${cuando}</td>
        <td class="px-4 py-3 hidden sm:table-cell">${badge}</td>
        <td class="px-4 py-3 hidden sm:table-cell"><div class="flex gap-1.5 flex-wrap">${acciones}</div></td>
        <td class="px-4 py-3 sm:hidden">
          <button class="btn-detalle-paciente px-2 py-1 rounded-lg text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700 transition">Detalles</button>
        </td>`;
      tr.onclick = () => {
        tbody.querySelectorAll('.paciente-row').forEach(row => row.classList.remove('bg-sky-100'));
        tr.classList.add('bg-sky-100');
        mostrarDetallePaciente(p);
      };
      const detener = (selector, fn) => {
        const b = tr.querySelector(selector);
        if (b) b.onclick = (e) => { e.stopPropagation(); fn(); };
      };
      detener('.btn-wa-paciente', () => mensajeWhatsApp(p, info));
      detener('.btn-ver-detalle', () => mostrarDetallePaciente(p));
      detener('.btn-detalle-paciente', () => mostrarDetallePaciente(p));
      detener('.btn-agendar-paciente', async () => {
        await mostrarDetallePaciente(p);
        document.getElementById('m-btn-agendar')?.click();
      });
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

// Ficha compacta con pestañas: Resumen | Salud y datos | Sus citas.
// Acciones chicas una sola vez arriba y Editar para corregir datos.
async function mostrarDetallePaciente(p) {
  const modal = document.getElementById('modal-paciente');
  const contenido = document.getElementById('modal-paciente-contenido');
  if (!modal || !contenido) return;
  contenido.innerHTML = '<div class="text-slate-400 text-sm py-8 text-center">Cargando ficha...</div>';
  modal.classList.remove('hidden');

  const clinicaId = await obtenerClinicaId();
  await obtenerNombreClinica(clinicaId);
  const [{ data: completo }, { data: citasPaciente }] = await Promise.all([
    supabase.from('pacientes').select('*').eq('clinica_id', clinicaId).eq('id', p.id).maybeSingle(),
    supabase.from('citas').select('id, fecha, estado, servicios(nombre)')
      .eq('clinica_id', clinicaId).eq('paciente_id', p.id).order('fecha', { ascending: false }),
  ]);
  const pac = completo || p;
  const citas = citasPaciente || [];
  const info = clasificarPaciente(citas);
  const valor = (v) => (v ? v : 'No registrado');
  const edad = calcularEdad(pac.fecha_nacimiento);
  const fechaNacTxt = pac.fecha_nacimiento
    ? new Date(pac.fecha_nacimiento + 'T00:00:00').toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : 'No registrado';
  const estadoPalabra = {
    confirmado: 'Confirmada', pendiente: 'Por confirmar',
    cancelado: 'Canceló', 'no_llegó': 'No llegó',
  };
  const proximaTxt = info.proxima
    ? new Date(info.proxima.fecha).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }) +
      ' ' + new Date(info.proxima.fecha).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
    : 'Sin cita próxima';
  const ultimaTxt = info.ultima ? haceCuanto(info.ultima.fecha) : 'Nunca ha venido';
  const alertaSalud = (pac.alergias || pac.enfermedades_medicamentos)
    ? `<div class="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-3 py-2 text-sm">
         ⚠️ <strong>Salud:</strong> ${[pac.alergias && 'Alergias: ' + pac.alergias,
           pac.enfermedades_medicamentos && 'Enfermedades o medicamentos: ' + pac.enfermedades_medicamentos]
           .filter(Boolean).join(' · ')}
       </div>` : '';

  const dato = (etiqueta, texto) =>
    `<div><div class="text-xs text-slate-400">${etiqueta}</div><div class="font-medium text-slate-700">${texto}</div></div>`;

  contenido.innerHTML = `
    <div class="space-y-3 text-sm">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div class="text-lg font-bold text-slate-800">${pac.nombre}</div>
          <div class="text-slate-500">${pac.telefono || 'Sin teléfono'}</div>
        </div>
        <div class="flex gap-1.5 flex-wrap">
          <button id="m-btn-agendar" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 text-white hover:bg-sky-700">Agendar</button>
          <button id="m-btn-whatsapp" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-green-100 text-green-700 hover:bg-green-200">📲 WhatsApp</button>
          <button id="m-btn-editar" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200">Editar</button>
          <button id="m-btn-reincorporar" class="hidden px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-800 hover:bg-emerald-200">Reincorporar</button>
        </div>
      </div>

      <div class="tabs-deslizantes">
        <button data-ficha-tab="resumen" class="px-4 py-2 rounded-full text-sm font-semibold bg-sky-600 text-white">Resumen</button>
        <button data-ficha-tab="salud" class="px-4 py-2 rounded-full text-sm font-semibold bg-slate-100 text-slate-600">Salud y datos</button>
        <button data-ficha-tab="citas" class="px-4 py-2 rounded-full text-sm font-semibold bg-slate-100 text-slate-600">Sus citas (${citas.length})</button>
      </div>

      <div data-ficha-cuerpo="resumen" class="space-y-3">
        ${alertaSalud}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${dato('Próxima cita', proximaTxt)}
          ${dato('Última visita', ultimaTxt)}
          ${dato('Motivo de visita', valor(pac.motivo_visita))}
          ${dato('Teléfono', valor(pac.telefono))}
          ${dato('Correo', valor(pac.email === 'sin-correo@dental.com' ? null : pac.email))}
        </div>
      </div>

      <div data-ficha-cuerpo="salud" class="hidden">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${dato('Fecha de nacimiento', fechaNacTxt + (edad !== null ? ` (${edad} años)` : ''))}
          ${dato('Dirección', valor(pac.direccion))}
          ${dato('Alergias', valor(pac.alergias))}
          ${dato('Enfermedades o medicamentos', valor(pac.enfermedades_medicamentos))}
          ${dato('Contacto de emergencia', valor(pac.contacto_emergencia))}
          ${dato('Notas', valor(pac.notas))}
        </div>
      </div>

      <div data-ficha-cuerpo="citas" class="hidden space-y-2">
        ${citas.length ? citas.map(c => {
          const f = new Date(c.fecha);
          const pasada = f < new Date();
          const estado = pasada && c.estado === 'confirmado' ? 'Llegó' : (estadoPalabra[c.estado] || c.estado);
          return `<div class="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs flex justify-between gap-2">
            <span class="font-semibold text-slate-800">${c.servicios ? c.servicios.nombre : 'Consulta'}</span>
            <span class="text-slate-500">${f.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${f.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })} · ${estado}</span>
          </div>`;
        }).join('')
        : `<div class="text-slate-500 text-sm">Este paciente no tiene citas todavía.
             <button id="m-citas-agendar" class="bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm px-4 py-2 rounded-lg ml-2">Agendar</button></div>`}
      </div>

      <form id="m-editar-form" class="hidden space-y-2 border-t border-slate-200 pt-3">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label class="text-xs font-semibold text-slate-500">Nombre completo
            <input id="e-nombre" type="text" value="${pac.nombre || ''}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1"></label>
          <label class="text-xs font-semibold text-slate-500">Teléfono
            <input id="e-telefono" type="tel" value="${pac.telefono || ''}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1"></label>
          <label class="text-xs font-semibold text-slate-500">Correo
            <input id="e-email" type="email" value="${pac.email === 'sin-correo@dental.com' ? '' : (pac.email || '')}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1"></label>
          <label class="text-xs font-semibold text-slate-500">Fecha de nacimiento
            <input id="e-nacimiento" type="date" value="${pac.fecha_nacimiento || ''}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1"></label>
          <label class="text-xs font-semibold text-slate-500">Dirección
            <input id="e-direccion" type="text" value="${pac.direccion || ''}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1"></label>
          <label class="text-xs font-semibold text-slate-500">Motivo de visita
            <input id="e-motivo" type="text" value="${pac.motivo_visita || ''}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1"></label>
          <label class="text-xs font-semibold text-slate-500">Alergias
            <input id="e-alergias" type="text" value="${pac.alergias || ''}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1"></label>
          <label class="text-xs font-semibold text-slate-500">Enfermedades o medicamentos
            <input id="e-enfermedades" type="text" value="${pac.enfermedades_medicamentos || ''}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1"></label>
          <label class="text-xs font-semibold text-slate-500">Contacto de emergencia
            <input id="e-emergencia" type="text" value="${pac.contacto_emergencia || ''}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1"></label>
          <label class="text-xs font-semibold text-slate-500">Notas
            <input id="e-notas" type="text" value="${pac.notas || ''}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1"></label>
        </div>
        <button type="submit" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm px-4 py-2 rounded-lg">Guardar cambios</button>
      </form>

      <div id="m-agendar-form" class="hidden space-y-2 border-t border-slate-200 pt-3">
        <select id="m-servicio-id" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white">
          <option value="">-- Seleccione servicio --</option>
        </select>
        <input type="date" id="m-fecha" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
        <input type="time" id="m-hora" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
        <button id="m-btn-guardar-cita" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm px-4 py-2 rounded-lg">Guardar Cita</button>
      </div>

      <button id="m-btn-ocultar" class="text-slate-400 hover:text-rose-600 text-xs font-medium py-1 transition">Ocultar paciente de la lista</button>
    </div>`;

  contenido.querySelectorAll('[data-ficha-tab]').forEach(b => {
    b.onclick = () => {
      contenido.querySelectorAll('[data-ficha-tab]').forEach(x => {
        x.className = 'px-4 py-2 rounded-full text-sm font-semibold ' +
          (x === b ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600');
      });
      contenido.querySelectorAll('[data-ficha-cuerpo]').forEach(c => {
        c.classList.toggle('hidden', c.dataset.fichaCuerpo !== b.dataset.fichaTab);
      });
    };
  });

  const formAgendar = document.getElementById('m-agendar-form');
  const abrirAgendar = async () => {
    formAgendar.classList.toggle('hidden');
    await cargarSelectServiciosDetalle();
    const inputFecha = document.getElementById('m-fecha');
    if (inputFecha && !inputFecha.value) {
      inputFecha.value = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
    }
  };
  document.getElementById('m-btn-agendar').onclick = abrirAgendar;
  const btnCitasAgendar = document.getElementById('m-citas-agendar');
  if (btnCitasAgendar) btnCitasAgendar.onclick = abrirAgendar;
  document.getElementById('m-btn-whatsapp').onclick = () => mensajeWhatsApp(pac, info);

  const formEditar = document.getElementById('m-editar-form');
  document.getElementById('m-btn-editar').onclick = () => formEditar.classList.toggle('hidden');
  formEditar.onsubmit = async (e) => {
    e.preventDefault();
    const telefono = document.getElementById('e-telefono').value.replace(/\D/g, '');
    const nacimiento = document.getElementById('e-nacimiento').value;
    if (telefono.length < 10) {
      mostrarNotificacion('Revisa el teléfono: debe tener 10 dígitos.', 'error');
      return;
    }
    if (nacimiento && nacimiento > new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' })) {
      mostrarNotificacion('La fecha de nacimiento no puede ser futura.', 'error');
      return;
    }
    const cambios = {
      nombre: document.getElementById('e-nombre').value.trim(),
      telefono,
      email: document.getElementById('e-email').value.trim() || 'sin-correo@dental.com',
      fecha_nacimiento: nacimiento || null,
      direccion: document.getElementById('e-direccion').value.trim() || null,
      motivo_visita: document.getElementById('e-motivo').value.trim() || null,
      alergias: document.getElementById('e-alergias').value.trim() || null,
      enfermedades_medicamentos: document.getElementById('e-enfermedades').value.trim() || null,
      contacto_emergencia: document.getElementById('e-emergencia').value.trim() || null,
      notas: document.getElementById('e-notas').value.trim() || null,
    };
    if (!cambios.nombre) {
      mostrarNotificacion('El nombre no puede quedar vacío.', 'error');
      return;
    }
    const { error } = await supabase.from('pacientes').update(cambios)
      .eq('id', pac.id).eq('clinica_id', clinicaId);
    if (error) {
      mostrarNotificacion('No se pudieron guardar los cambios. Intenta otra vez.', 'error');
      return;
    }
    mostrarNotificacion('✓ Datos guardados.', 'success');
    await cargarListaPacientes();
    await cargarSelectPacientes();
    await mostrarDetallePaciente({ ...pac, ...cambios });
  };

  const btnReincorporar = document.getElementById('m-btn-reincorporar');
  const btnOcultar = document.getElementById('m-btn-ocultar');
  if (pac.archivado) {
    document.getElementById('m-btn-agendar').classList.add('hidden');
    btnReincorporar.classList.remove('hidden');
    btnOcultar.classList.add('hidden');
  }
  btnReincorporar.onclick = async () => {
    if (await reincorporarPaciente(pac.id)) {
      cerrarModalPaciente();
      await cargarListaPacientes();
      await cargarSelectPacientes();
    }
  };
  btnOcultar.onclick = async () => {
    if (!confirm(`¿Ocultar a ${pac.nombre} de la lista? Sus datos se quedan guardados y se puede reincorporar después.`)) return;
    if (await ocultarPaciente(pac.id)) {
      cerrarModalPaciente();
      await cargarListaPacientes();
      await cargarSelectPacientes();
    }
  };
  document.getElementById('m-btn-guardar-cita').onclick = async () => {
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

