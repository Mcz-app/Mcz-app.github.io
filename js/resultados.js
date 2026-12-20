// ==========================================
// resultados.js — RESULTADOS DEL CONSULTORIO
// De dónde llegan las citas y si la herramienta funciona,
// con los números reales de la clínica. Se inyecta sola en
// el menú (después de Pacientes) y en la vista.
// Los datos vienen de la captura de origen: citas.origen,
// citas.canal, confirmacion_origen, cancelacion_origen y
// pacientes.origen_registro. Lo viejo sin origen no se cuenta
// como bot ni como secretaria: no se inventa.
// ==========================================
import { supabase } from './config.js';
import { obtenerClinicaId } from './clinica.js';

let periodoActual = 'mes';

const CANALES = [
  { id: 'pared', etiqueta: '🧱 Pared de la calle' },
  { id: 'redes', etiqueta: '📱 Redes sociales' },
  { id: 'tarjetas', etiqueta: '🪪 Tarjetas' },
  { id: 'escritorio', etiqueta: '🖥️ Escritorio' },
  { id: 'publicidad', etiqueta: '📣 Publicidad' },
  { id: 'directo', etiqueta: '💬 Directo' },
];

// Rangos en hora de México (-06:00), periodo actual y anterior.
function rangos(periodo) {
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  const [a, m, d] = hoy.split('-').map(Number);
  const iso = (fecha) => fecha.toISOString().slice(0, 10) + 'T00:00:00-06:00';
  if (periodo === 'semana') {
    const base = new Date(Date.UTC(a, m - 1, d));
    const lunes = new Date(base);
    lunes.setUTCDate(base.getUTCDate() - ((base.getUTCDay() + 6) % 7));
    const lunesAnterior = new Date(lunes); lunesAnterior.setUTCDate(lunes.getUTCDate() - 7);
    const lunesSiguiente = new Date(lunes); lunesSiguiente.setUTCDate(lunes.getUTCDate() + 7);
    return { desde: iso(lunes), hasta: iso(lunesSiguiente),
             desdeAnterior: iso(lunesAnterior), hastaAnterior: iso(lunes),
             nombre: 'esta semana', nombreAnterior: 'la semana pasada' };
  }
  const mes = periodo === 'mes-anterior' ? m - 2 : m - 1;
  const inicio = new Date(Date.UTC(a, mes, 1));
  const fin = new Date(Date.UTC(a, mes + 1, 1));
  const inicioAnterior = new Date(Date.UTC(a, mes - 1, 1));
  return { desde: iso(inicio), hasta: iso(fin),
           desdeAnterior: iso(inicioAnterior), hastaAnterior: iso(inicio),
           nombre: periodo === 'mes-anterior' ? 'el mes anterior' : 'este mes',
           nombreAnterior: 'el mes pasado' };
}

async function contar(clinicaId, r) {
  const [{ data: citas }, { data: pacientes }] = await Promise.all([
    supabase.from('citas')
      .select('origen, canal, confirmacion_origen, cancelacion_origen, estado, created_at')
      .eq('clinica_id', clinicaId)
      .gte('created_at', r.desdeAnterior).lt('created_at', r.hasta),
    supabase.from('pacientes')
      .select('origen_registro, canal, created_at')
      .eq('clinica_id', clinicaId)
      .gte('created_at', r.desdeAnterior).lt('created_at', r.hasta),
  ]);
  const enPeriodo = (fila, desde, hasta) => fila.created_at >= desde && fila.created_at < hasta;
  const resumen = (desde, hasta) => {
    const c = (citas || []).filter((x) => enPeriodo(x, desde, hasta));
    const p = (pacientes || []).filter((x) => enPeriodo(x, desde, hasta));
    return {
      bot: c.filter((x) => x.origen === 'bot').length,
      secretaria: c.filter((x) => x.origen === 'secretaria').length,
      confirmadas: c.filter((x) => x.confirmacion_origen === 'recordatorio').length,
      nuevosBot: p.filter((x) => x.origen_registro === 'bot').length,
      huecos: c.filter((x) => x.estado === 'cancelado' &&
        ['recordatorio', 'bot'].includes(x.cancelacion_origen)).length,
      canales: CANALES.map((canal) => ({
        ...canal,
        total: p.filter((x) => x.canal === canal.id).length,
      })),
      sinRegistro: c.filter((x) => !x.origen).length,
      conOrigen: c.filter((x) => x.origen).length +
        p.filter((x) => x.origen_registro).length,
      total: c.length + p.length,
    };
  };
  return {
    actual: resumen(r.desde, r.hasta),
    anterior: resumen(r.desdeAnterior, r.hastaAnterior),
  };
}

function comparacion(actual, anterior, nombreAnterior, anteriorConDatos) {
  if (!anteriorConDatos) return '';
  const diferencia = actual - anterior;
  if (diferencia > 0) return `<div class="text-xs font-bold text-emerald-600 mt-1">▲ ${diferencia} más que ${nombreAnterior}</div>`;
  if (diferencia < 0) return `<div class="text-xs font-bold text-slate-400 mt-1">▼ ${Math.abs(diferencia)} menos que ${nombreAnterior}</div>`;
  return `<div class="text-xs font-semibold text-slate-400 mt-1">Igual que ${nombreAnterior}</div>`;
}

async function pintarResultados() {
  const cuerpo = document.getElementById('resultados-cuerpo');
  if (!cuerpo) return;
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return;
  const r = rangos(periodoActual);
  const { actual, anterior } = await contar(clinicaId, r);

  if (actual.conOrigen === 0) {
    cuerpo.innerHTML = `
      <div class="bg-sky-50 border border-sky-200 rounded-2xl p-5 text-center">
        <div class="font-bold text-sky-800 mb-1">Aquí vas a ver lo que tu bot hace por ti</div>
        <p class="text-sm text-slate-600 mb-3">Comparte tu QR y, en cuanto entren pacientes y citas, esta pantalla te dice de dónde vinieron y cuántos confirmaron solos.</p>
      </div>`;
    return;
  }

  const tarjeta = (valor, etiqueta, antes) => `
    <div class="bg-white rounded-2xl shadow p-4">
      <div class="text-3xl font-extrabold text-sky-700">${valor}</div>
      <div class="text-xs font-semibold text-slate-500 mt-1">${etiqueta}</div>
      ${comparacion(valor, antes, r.nombreAnterior, anterior.conOrigen > 0)}
    </div>`;

  cuerpo.innerHTML = `
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
      ${tarjeta(actual.bot, 'Citas agendadas por tu bot', anterior.bot)}
      ${tarjeta(actual.confirmadas, 'Confirmadas por recordatorio', anterior.confirmadas)}
      ${tarjeta(actual.nuevosBot, 'Pacientes nuevos por el bot', anterior.nuevosBot)}
      ${tarjeta(actual.huecos, 'Huecos liberados a tiempo', anterior.huecos)}
    </div>
    <div class="bg-white rounded-2xl shadow p-4 mb-4">
      <div class="font-bold text-sky-800 mb-2">¿De dónde vinieron tus pacientes?</div>
      ${(() => {
        const ordenados = [...actual.canales].sort((x, y) => y.total - x.total);
        const totalCanales = ordenados.reduce((suma, c) => suma + c.total, 0);
        const mayor = ordenados[0] ? ordenados[0].total : 0;
        return ordenados.map((c) => `
        <div class="py-1 text-sm text-slate-700">
          <div class="flex justify-between">
            <span>${c.etiqueta}</span>
            <strong>${c.total}${totalCanales ? ' · ' + Math.round((c.total / totalCanales) * 100) + '%' : ''}</strong>
          </div>
          <div class="h-2 bg-slate-100 rounded-full mt-1">
            <div class="h-2 bg-sky-600 rounded-full" style="width:${mayor ? Math.round((c.total / mayor) * 100) : 0}%"></div>
          </div>
        </div>`).join('');
      })()}
      ${actual.sinRegistro ? `<div class="text-xs text-slate-400 mt-2">${actual.sinRegistro} citas anteriores no tienen origen registrado.</div>` : ''}
    </div>
    <div class="bg-white rounded-2xl shadow p-4 mb-4 text-sm text-slate-700">
      🤖 Tu bot agendó <strong>${actual.bot} citas</strong> · 👩‍💼 Tu secretaria agendó <strong>${actual.secretaria}</strong>
    </div>
    <div class="bg-sky-700 text-white rounded-2xl p-5 text-center font-bold">
      ${r.nombre === 'este mes' ? 'Este mes' : r.nombre === 'esta semana' ? 'Esta semana' : 'El mes anterior'}
      tu bot agendó ${actual.bot} citas y ${actual.confirmadas} confirmaron solas.
      Eso es DentaBook trabajando por ti.
    </div>`;
}

export function inicializarResultados() {
  if (document.getElementById('panel-resultados')) return;
  const seccion = document.createElement('section');
  seccion.id = 'panel-resultados';
  seccion.className = 'panel-section hidden p-4 md:p-6';
  seccion.innerHTML = `
    <div class="max-w-4xl">
      <h2 class="text-xl font-bold text-sky-800 mb-1">📈 Resultados</h2>
      <p class="text-sm text-slate-500 mb-4">Lo que tu bot está haciendo por tu consultorio, con tus propios números.</p>
      <div class="flex flex-wrap gap-2 mb-4">
        <button data-resultados-periodo="semana" class="px-4 py-2 rounded-full text-sm font-semibold bg-slate-100 text-slate-600">Esta semana</button>
        <button data-resultados-periodo="mes" class="px-4 py-2 rounded-full text-sm font-semibold bg-sky-700 text-white">Este mes</button>
        <button data-resultados-periodo="mes-anterior" class="px-4 py-2 rounded-full text-sm font-semibold bg-slate-100 text-slate-600">Mes anterior</button>
      </div>
      <div id="resultados-cuerpo"></div>
    </div>`;
  const referencia = document.querySelector('.panel-section');
  if (referencia && referencia.parentElement) referencia.parentElement.appendChild(seccion);

  seccion.querySelectorAll('[data-resultados-periodo]').forEach((b) => {
    b.onclick = () => {
      periodoActual = b.dataset.resultadosPeriodo;
      seccion.querySelectorAll('[data-resultados-periodo]').forEach((x) => {
        x.className = 'px-4 py-2 rounded-full text-sm font-semibold ' +
          (x === b ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600');
      });
      pintarResultados();
    };
  });

  // Entrada en los dos menús, después de Pacientes.
  const agregarEntrada = (botones) => {
    const pacientes = [...botones].find((b) => b.textContent.includes('Pacientes'));
    if (!pacientes) return;
    const item = pacientes.cloneNode(true);
    item.setAttribute('data-target', 'panel-resultados');
    item.removeAttribute('id');
    item.innerHTML = '📈 Resultados';
    item.classList.remove('bg-sky-700', 'font-bold');
    pacientes.after(item);
    item.addEventListener('click', () => setTimeout(pintarResultados, 50));
  };
  const menuMovil = document.getElementById('menu-movil');
  agregarEntrada(menuMovil ? menuMovil.querySelectorAll('.nav-movil') : []);
  agregarEntrada(document.querySelectorAll('.nav-tab'));
}
