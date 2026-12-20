// ==========================================
// perfil.js — PERFIL Y SEGURIDAD
// Al nivel de Mi cuenta de afiliados: pestañas Mi cuenta |
// Mi plan | Facturación | Seguridad. Mi plan es la casa de
// la suscripción: Básica $499 visible desde el día uno,
// días de prueba reales y un solo botón para seguir.
// Pago honesto: sin prometer Stripe si no está conectado.
// ==========================================
import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';
import { obtenerClinicaId } from './clinica.js';

const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const LADAS = [
  ['52', 'México +52'], ['57', 'Colombia +57'], ['54', 'Argentina +54'],
  ['56', 'Chile +56'], ['51', 'Perú +51'], ['58', 'Venezuela +58'],
  ['593', 'Ecuador +593'], ['502', 'Guatemala +502'], ['34', 'España +34'],
  ['1', 'Estados Unidos +1'],
];

const REGIMENES = [
  'Régimen Simplificado de Confianza (RESICO)',
  'Régimen de Actividad Empresarial y Profesional',
  'Régimen General de Ley Personas Morales',
  'Régimen de Incorporación Fiscal',
  'Otro',
];

function fechaBonita(fecha) {
  if (!fecha) return '';
  return new Date(fecha).toLocaleDateString('es-MX', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Mexico_City',
  });
}

export async function cargarPanelPerfil() {
  const clinicaId = await obtenerClinicaId();
  if (!clinicaId) return;
  const ancla = document.getElementById('perfil-nombre') ||
    document.getElementById('form-metodo-pago');
  if (!ancla) return;
  const seccion = ancla.closest('.panel-section') || ancla.parentElement;
  [...seccion.children].forEach((hijo) => {
    if (hijo.id !== 'perfil-bloque') hijo.classList.add('hidden');
  });
  let bloque = document.getElementById('perfil-bloque');
  if (!bloque) {
    bloque = document.createElement('div');
    bloque.id = 'perfil-bloque';
    seccion.prepend(bloque);
  }

  const [{ data: { session } }, { data }] = await Promise.all([
    supabase.auth.getSession(),
    supabase.from('clinicas')
      .select('nombre_dentista, email, telefono, razon_social, rfc, regimen_fiscal, cp_fiscal, correo_facturacion, metodo_pago, estado, fin_prueba_gratis, fecha_vencimiento, es_validacion')
      .eq('id', clinicaId).maybeSingle(),
  ]);
  const user = session && session.user;
  const d = data || {};
  const correo = d.email || (user && user.email) || '';
  const tel = String(d.telefono || '').replace(/\D/g, '');
  const ladaTel = LADAS.map(([l]) => l).sort((a, b) => b.length - a.length)
    .find((l) => tel.startsWith(l) && tel.length > 10) || '52';
  const telSinLada = tel.length > 10 ? tel.slice(ladaTel.length) : tel;

  const ahora = new Date();
  const finPrueba = d.fin_prueba_gratis ? new Date(d.fin_prueba_gratis) : null;
  const vencimiento = d.fecha_vencimiento ? new Date(d.fecha_vencimiento) : null;
  const enPrueba = finPrueba && finPrueba > ahora && d.estado !== 'activa';
  const activa = d.estado === 'activa' && vencimiento && vencimiento > ahora;
  const vencida = !enPrueba && !activa;
  const diasPrueba = enPrueba
    ? Math.max(0, Math.ceil((finPrueba - ahora) / 86400000)) : 0;
  // Cuenta de validación (los 20 de FEGA): mientras su mes corre, su
  // panel no muestra prueba, días, precio ni botón de pago. Para ella es
  // simplemente su cuenta. Al vencer, aparece el pago normal.
  const esValidacion = d.es_validacion === true;
  const validacionActiva = esValidacion && !!enPrueba;

  const campo = (id, etiqueta, valor, extra = '') => `
    <label class="block text-xs font-semibold text-slate-500">${etiqueta}
      <input id="${id}" type="text" value="${esc(valor)}" ${extra}
        class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1">
      <span class="pf-error block text-rose-600 font-semibold"></span></label>`;

  bloque.innerHTML = `
    <div class="flex flex-wrap gap-2 mb-4">
      ${[['cuenta', 'Mi perfil y facturación'], ['plan', 'Mi plan'],
         ['seguridad', 'Seguridad']]
        .map(([clave, texto], i) => `
        <button type="button" data-pf-tab="${clave}"
          class="px-4 py-2 rounded-full text-sm font-semibold ${i === 0 ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600'}">${texto}</button>`).join('')}
    </div>

    <div data-pf-cuerpo="cuenta" class="space-y-4">
      <div id="pf-estado"></div>
      <div><div class="font-bold text-sky-800">Tus datos</div>
      <p class="text-sm text-slate-500">Quién eres y cómo entras a tu panel.</p></div>
      ${campo('pf-nombre', 'Tu nombre completo, con apellidos', d.nombre_dentista)}
      <label class="block text-xs font-semibold text-slate-500">Tu correo de acceso
        <input type="text" value="${esc(correo)}" readonly
          class="w-full border border-slate-200 bg-slate-50 rounded-lg px-3 py-2 mt-1 text-slate-500">
        <span class="text-slate-400">Tu correo es tu acceso.</span></label>
      <div class="font-bold text-sky-800 pt-2">Datos para tu factura</div>
      <p class="text-sm text-slate-500">Con estos datos se emite la factura de tu plan.</p>
      ${campo('pf-razon', 'Razón social', d.razon_social)}
      ${campo('pf-rfc', 'RFC', d.rfc)}
      <label class="block text-xs font-semibold text-slate-500">Régimen fiscal
        <select id="pf-regimen" class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1 bg-white">
          <option value="">Elige tu régimen fiscal</option>
          ${REGIMENES.map((r) =>
            `<option value="${esc(r)}" ${d.regimen_fiscal === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
          ${d.regimen_fiscal && !REGIMENES.includes(d.regimen_fiscal)
            ? `<option value="${esc(d.regimen_fiscal)}" selected>${esc(d.regimen_fiscal)}</option>` : ''}
        </select>
        <span class="pf-error block text-rose-600 font-semibold"></span></label>
      ${campo('pf-cp', 'Código postal fiscal', d.cp_fiscal)}
      ${campo('pf-correo-facturas', 'Correo para facturas', d.correo_facturacion)}
      <button type="button" id="pf-guardar-factura" disabled
        class="bg-sky-600 text-white font-bold text-sm px-5 py-2.5 rounded-lg opacity-50">Guardar cambios</button>
        </div>

    <div data-pf-cuerpo="plan" class="hidden space-y-4">
      <div class="rounded-2xl p-5 ${vencida
        ? 'bg-rose-50 border border-rose-200 text-rose-900'
        : 'bg-sky-50 border border-sky-200 text-sky-900'}">
        ${validacionActiva ? `
          <div class="text-lg font-black">Tu cuenta está activa.</div>
          <div class="text-sm mt-1">Tu bot está trabajando para tu consultorio.</div>`
        : enPrueba ? `
          <div class="text-lg font-black">Estás en tu prueba gratis. Te quedan ${diasPrueba} día${diasPrueba === 1 ? '' : 's'}.</div>
          <div class="text-sm mt-1">Tu prueba termina el <strong>${fechaBonita(finPrueba)}</strong>.
          Al terminar, tu plan <strong>Básica es $499 al mes</strong>, sin sorpresa.</div>`
        : activa ? `
          <div class="text-lg font-black">Tu plan Básica está activo: $499 al mes.</div>
          <div class="text-sm mt-1">Tu próximo vencimiento es el <strong>${fechaBonita(vencimiento)}</strong>.</div>`
        : `
          <div class="text-lg font-black">Tu cuenta venció y tu bot está apagado.</div>
          <div class="text-sm mt-1">Reactiva tu plan <strong>Básica por $499 al mes</strong> y tu bot vuelve a atender.</div>`}
        <div class="text-sm mt-3">Tu plan incluye: bot que agenda citas solo, recordatorios automáticos
        con confirmación, tu panel con Citas, Pacientes y Resultados, y tu QR para traer pacientes.</div>
        ${validacionActiva ? ''
        : activa ? `<div class="text-sm font-bold mt-4">Se renueva solo el ${fechaBonita(vencimiento)}. No tienes que hacer nada.</div>`
        : `<button type="button" id="pf-seguir"
          class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm px-5 py-2.5 rounded-lg mt-4">
          ${vencida ? 'Reactivar mi bot' : 'Quiero seguir con mi bot'}</button>`}
      </div>
      ${validacionActiva ? '' : `<p class="text-xs text-slate-500">Pago seguro con Stripe con tu tarjeta. Se cobra solo cada mes y puedes cancelarlo cuando quieras.
      Tu tarjeta nunca se escribe ni se guarda en este panel.</p>`}
      <div><div class="font-bold text-sky-800">Historial de pagos</div>
      <div id="pf-historial" class="text-sm text-slate-600 mt-2">Cargando…</div></div>
    </div>

    <div data-pf-cuerpo="seguridad" class="hidden space-y-4">
      <label class="block text-xs font-semibold text-slate-500">Tu contraseña actual
        <input id="pf-pass-actual" type="password"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"></label>
      <label class="block text-xs font-semibold text-slate-500">Contraseña nueva
        <span class="flex gap-2 mt-1">
          <input id="pf-pass-nueva" type="password"
            class="flex-1 border border-slate-300 rounded-lg px-3 py-2">
          <button type="button" id="pf-pass-ver"
            class="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs px-3 rounded-lg">Mostrar</button>
        </span>
        <span class="text-slate-400">Al menos 8 letras o números. Una frase que recuerdes es más fuerte que una palabra corta.</span>
        <span id="pf-pass-fuerza" class="block font-semibold"></span></label>
      <label class="block text-xs font-semibold text-slate-500">Repite la contraseña nueva
        <input id="pf-pass-repetir" type="password"
          class="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1">
        <span class="pf-error block text-rose-600 font-semibold"></span></label>
      <button type="button" id="pf-cambiar-pass" disabled
        class="bg-sky-600 text-white font-bold text-sm px-5 py-2.5 rounded-lg opacity-50">Cambiar mi contraseña</button>
    </div>`;

  bloque.querySelectorAll('[data-pf-tab]').forEach((b) => {
    b.onclick = () => {
      bloque.querySelectorAll('[data-pf-tab]').forEach((x) => {
        x.className = 'px-4 py-2 rounded-full text-sm font-semibold ' +
          (x === b ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600');
      });
      bloque.querySelectorAll('[data-pf-cuerpo]').forEach((cuerpo) => {
        cuerpo.classList.toggle('hidden', cuerpo.dataset.pfCuerpo !== b.dataset.pfTab);
      });
    };
  });

  const guardar = async (cambios, mensaje) => {
    const { error } = await supabase.from('clinicas').update(cambios).eq('id', clinicaId);
    if (error) { mostrarNotificacion(`Error: ${error.message}`, 'error'); return false; }
    mostrarNotificacion(mensaje, 'success');
    cargarPanelPerfil();
    return true;
  };
  const vigilar = (ids, btnId, leer) => {
    const inicial = JSON.stringify(leer());
    const revisar = () => {
      const btn = document.getElementById(btnId);
      const cambio = JSON.stringify(leer()) !== inicial;
      btn.disabled = !cambio;
      btn.classList.toggle('opacity-50', !cambio);
    };
    ids.forEach((id) => document.getElementById(id)
      .addEventListener('input', revisar));
    ids.forEach((id) => document.getElementById(id)
      .addEventListener('change', revisar));
  };

  const leerCuenta = () => ({
    nombre: document.getElementById('pf-nombre').value.trim(),
  });


  const btnSeguir0 = document.getElementById('pf-seguir');
  if (btnSeguir0) btnSeguir0.onclick = async () => {
    const btn = document.getElementById('pf-seguir');
    btn.disabled = true; btn.textContent = 'Abriendo Stripe…';
    const { data, error } = await supabase.functions.invoke('crear-cobro', { body: {} });
    if (error || !data?.url) {
      mostrarNotificacion(data?.error || 'No se pudo abrir el cobro. Inténtalo otra vez.', 'error');
      btn.disabled = false; btn.textContent = 'Quiero seguir con mi bot'; return;
    }
    window.location.href = data.url;
  };
  supabase.from('pagos').select('monto, metodo, estado, creado_en')
    .eq('clinica_id', clinicaId).order('creado_en', { ascending: false })
    .then(({ data: pagos, error }) => {
      const caja = document.getElementById('pf-historial');
      if (!caja) return;
      caja.innerHTML = !error && pagos?.length ? pagos.map((pg) =>
        `<div class="flex justify-between border-b border-slate-100 py-2">
          <span>${new Date(pg.creado_en).toLocaleDateString('es-MX')} · Básica · ${pg.metodo || 'Mercado Pago'}</span>
          <span><strong>$${Number(pg.monto).toLocaleString('es-MX')}</strong> · ${pg.estado}</span></div>`).join('')
        : 'Todavía no hay pagos. Tu primer pago aparece aquí.';
    });

  const leerFactura = () => ({
    razon_social: document.getElementById('pf-razon').value.trim(),
    rfc: document.getElementById('pf-rfc').value.trim().toUpperCase(),
    regimen_fiscal: document.getElementById('pf-regimen').value,
    cp_fiscal: document.getElementById('pf-cp').value.trim(),
    correo_facturacion: document.getElementById('pf-correo-facturas').value.trim(),
  });
  const pintarFacturaEstado = () => {
    const f = leerFactura();
    const faltan = [];
    if (!f.razon_social) faltan.push('razón social');
    if (!f.rfc) faltan.push('RFC');
    if (!f.regimen_fiscal) faltan.push('régimen fiscal');
    if (!f.cp_fiscal) faltan.push('código postal');
    if (!f.correo_facturacion) faltan.push('correo para facturas');
    const estado = document.getElementById('pf-estado');
    if (estado) {
      estado.innerHTML = faltan.length
        ? `<div class="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-sm text-amber-900">Para facturar te falta: <strong>${faltan.join(', ')}</strong>.</div>`
        : '<div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-sm text-emerald-800 font-semibold">✓ Listo para facturar.</div>';
    }
  };
  vigilar(['pf-nombre', 'pf-razon', 'pf-rfc', 'pf-regimen', 'pf-cp', 'pf-correo-facturas'],
    'pf-guardar-factura', () => ({ ...leerCuenta(), ...leerFactura() }));
  ['pf-razon', 'pf-rfc', 'pf-regimen', 'pf-cp', 'pf-correo-facturas'].forEach((id) =>
    document.getElementById(id).addEventListener('input', pintarFacturaEstado));
  pintarFacturaEstado();
  document.getElementById('pf-guardar-factura').onclick = () => {
    const f = leerFactura();
    const c = leerCuenta();
    const errores = bloque.querySelectorAll('[data-pf-cuerpo="cuenta"] .pf-error');
    if (c.nombre.split(/\s+/).length < 2) {
      errores[0].textContent = 'Escribe tu nombre completo, con apellidos.';
      return;
    }
    errores.forEach((e) => { e.textContent = ''; });
    if (f.rfc && !/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(f.rfc)) {
      errores[2].textContent = 'Ese RFC no se ve completo. Revisa las letras y números.';
      return;
    }
    if (f.cp_fiscal && !/^\d{5}$/.test(f.cp_fiscal)) {
      errores[4].textContent = 'El código postal son 5 números.';
      return;
    }
    if (f.correo_facturacion && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.correo_facturacion)) {
      errores[5].textContent = 'Ese correo no se ve completo.';
      return;
    }
    guardar({ nombre_dentista: c.nombre, ...f }, 'Cambios guardados.');
  };

  const estadoGeneral = () => {
    const f = leerFactura();
    const faltaFactura = !f.razon_social || !f.rfc || !f.regimen_fiscal ||
      !f.cp_fiscal || !f.correo_facturacion;
    const faltaCuenta = !d.nombre_dentista;
    document.getElementById('pf-estado').innerHTML =
      faltaCuenta || faltaFactura
        ? `<div class="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-sm text-amber-900">
             Tu cuenta está casi lista${faltaFactura ? ': completa tus datos de facturación' : ''}${faltaCuenta ? ' y revisa tu nombre' : ''}.</div>`
        : '<div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-sm text-emerald-800 font-semibold">✓ Tu cuenta está completa.</div>';
  };
  pintarFacturaEstado();

  // Seguridad
  const passActual = document.getElementById('pf-pass-actual');
  const passNueva = document.getElementById('pf-pass-nueva');
  const passRepetir = document.getElementById('pf-pass-repetir');
  const btnPass = document.getElementById('pf-cambiar-pass');
  const revisarPass = () => {
    const fuerza = document.getElementById('pf-pass-fuerza');
    const n = passNueva.value;
    fuerza.textContent = !n ? ''
      : n.length < 8 ? 'Muy corta: al menos 8 letras o números.'
      : n.length < 12 ? 'Bien. Más larga, más fuerte.'
      : 'Fuerte. Esa sí protege tu cuenta.';
    fuerza.className = 'block font-semibold ' +
      (n.length < 8 ? 'text-rose-600' : 'text-emerald-700');
    const valido = passActual.value && n.length >= 8 && n === passRepetir.value;
    btnPass.disabled = !valido;
    btnPass.classList.toggle('opacity-50', !valido);
  };
  [passActual, passNueva, passRepetir].forEach((campoPass) =>
    campoPass.addEventListener('input', revisarPass));
  document.getElementById('pf-pass-ver').onclick = (e) => {
    const ver = passNueva.type === 'password';
    passNueva.type = ver ? 'text' : 'password';
    e.currentTarget.textContent = ver ? 'Ocultar' : 'Mostrar';
  };
  btnPass.onclick = async () => {
    const { error: errorLogin } = await supabase.auth.signInWithPassword({
      email: correo, password: passActual.value,
    });
    if (errorLogin) {
      mostrarNotificacion('Tu contraseña actual no coincide.', 'error');
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: passNueva.value });
    if (error) { mostrarNotificacion(`Error: ${error.message}`, 'error'); return; }
    mostrarNotificacion('Contraseña cambiada. Ya entras con la nueva.', 'success');
    passActual.value = ''; passNueva.value = ''; passRepetir.value = '';
    revisarPass();
  };
}
