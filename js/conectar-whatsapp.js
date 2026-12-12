// ==========================================
// conectar-whatsapp.js — MÓDULO CONECTAR WHATSAPP
// Tres caminos: QR, código por número (para quien solo tiene su
// teléfono) y desvincular. El navegador nunca habla con el gateway
// ni ve la llave: todo pasa por la función conectar-whatsapp.
// ==========================================
import { supabase } from './config.js';

export async function cargarPanelWhatsApp() {
  const btnGenQR = document.getElementById('btn-generar-qr-evo');
  const containerQR = document.getElementById('evolution-qr-container');
  if (!containerQR) return;

  let timerEspera = null;
  const pararEspera = () => {
    if (timerEspera) { clearInterval(timerEspera); timerEspera = null; }
  };

  const llamar = async (accion, extra = {}) => {
    const { data, error } = await supabase.functions.invoke('conectar-whatsapp', {
      body: { accion, ...extra },
    });
    if (error) {
      let mensaje = error.message || 'No se pudo hablar con el servidor.';
      try {
        const detalle = await error.context.json();
        if (detalle && detalle.error) mensaje = detalle.error;
      } catch (e) { /* se queda el mensaje general */ }
      throw new Error(mensaje);
    }
    if (data && data.error) throw new Error(data.error);
    return data;
  };

  // Controles de código y desvincular, creados una sola vez.
  let zona = document.getElementById('wa-codigo-zona');
  if (!zona) {
    zona = document.createElement('div');
    zona.id = 'wa-codigo-zona';
    zona.className = 'mt-4 flex flex-col gap-3';
    zona.innerHTML = `
      <div class="border-t pt-4">
        <p class="text-sm font-semibold text-slate-700">¿Solo tienes tu teléfono?</p>
        <p class="text-xs text-slate-500 mb-2">Vincula con código: escribe tu número de WhatsApp y te damos un código de 8 letras para teclear en WhatsApp.</p>
        <div class="flex flex-wrap gap-2">
          <select id="wa-lada-codigo" class="border rounded-lg px-2 py-2 text-sm">
            <option value="52" selected>México +52</option>
            <option value="57">Colombia +57</option>
            <option value="54">Argentina +54</option>
            <option value="56">Chile +56</option>
            <option value="51">Perú +51</option>
            <option value="593">Ecuador +593</option>
            <option value="502">Guatemala +502</option>
            <option value="34">España +34</option>
            <option value="1">Estados Unidos +1</option>
          </select>
          <input id="wa-numero-codigo" type="tel" inputmode="numeric" maxlength="15"
            placeholder="Tu número sin lada"
            class="border rounded-lg px-3 py-2 text-sm w-52">
          <button id="btn-generar-codigo" class="bg-emerald-600 text-white font-semibold text-sm px-4 py-2 rounded-lg">Generar código</button>
        </div>
        <div id="wa-codigo-resultado" class="mt-2"></div>
      </div>
      <div id="wa-desvincular-zona" class="border-t pt-4" style="display:none">
        <button id="btn-desvincular-wa" class="bg-rose-600 text-white font-semibold text-sm px-4 py-2 rounded-lg">Desvincular WhatsApp</button>
        <p class="text-xs text-slate-500 mt-1">Cierra la sesión vinculada. El bot deja de contestar hasta volver a vincular.</p>
      </div>`;
    containerQR.parentElement.appendChild(zona);
  }
  const resultado = document.getElementById('wa-codigo-resultado');

  const esperarConexion = () => {
    pararEspera();
    let intentos = 0;
    timerEspera = setInterval(async () => {
      intentos++;
      try {
        const st = await llamar('estado');
        if (st.state === 'open') mostrarEstado(st);
        else if (intentos >= 36) {
          pararEspera();
          resultado.innerHTML = '<p class="text-xs text-rose-600">No se detectó la conexión. Genera un código nuevo.</p>';
        }
      } catch (e) { pararEspera(); }
    }, 5000);
  };

  const mostrarEstado = (info) => {
    pararEspera();
    if (!info) return;
    const zonaDesvincular = document.getElementById('wa-desvincular-zona');
    if (zonaDesvincular) zonaDesvincular.style.display = info.state === 'open' ? '' : 'none';
    if (info.state === 'open') {
      const num = info.numero ? `Número conectado: ${info.numero}` : 'Número conectado no disponible.';
      let match = '';
      if (info.coincide === true) {
        match = '<p class="text-sm font-semibold text-emerald-600">✓ Coincide con el número de Datos del consultorio.</p>';
      } else if (info.coincide === false) {
        match = `<p class="text-sm font-semibold text-rose-600">✗ No coincide con el número de Datos del consultorio (${info.numeroConfigurado || 'sin número'}).</p>`;
      }
      containerQR.innerHTML = `
        <div class="flex flex-col gap-2 py-2">
          <p class="text-sm font-semibold text-emerald-600">✓ WhatsApp conectado</p>
          <p class="text-sm text-slate-600">${num}</p>
          ${match}
        </div>`;
      resultado.innerHTML = '';
    } else {
      containerQR.innerHTML = `
        <div class="flex flex-col gap-2 py-2">
          <p class="text-sm text-slate-600">WhatsApp no está conectado (${info.state}).</p>
          <p class="text-xs text-slate-500">Genera el QR y escanéalo, o vincula con código si solo tienes tu teléfono.</p>
        </div>`;
    }
  };

  try {
    mostrarEstado(await llamar('estado'));
  } catch (err) {
    containerQR.innerHTML = `<div class="text-rose-600 text-xs">No se pudo revisar la conexión: ${err.message}</div>`;
  }

  const btnCodigo = document.getElementById('btn-generar-codigo');
  if (btnCodigo && !btnCodigo.dataset.bound) {
    btnCodigo.dataset.bound = 'true';
    btnCodigo.onclick = async () => {
      const lada = document.getElementById('wa-lada-codigo').value;
      const numero = document.getElementById('wa-numero-codigo').value.replace(/\D/g, '');
      if (numero.length < 7) {
        resultado.innerHTML = '<p class="text-xs text-rose-600">Escribe tu número de WhatsApp sin la lada.</p>';
        return;
      }
      resultado.innerHTML = '<p class="text-sm text-slate-500">Generando código...</p>';
      try {
        const info = await llamar('estado');
        if (info.state === 'open') { mostrarEstado(info); return; }
        const res = await llamar('codigo', { lada, numero });
        resultado.innerHTML = `
          <div class="flex flex-col gap-2 py-2">
            <p class="text-3xl font-bold tracking-widest text-slate-800">${res.pairingCode}</p>
            <p class="text-xs text-slate-500">En tu WhatsApp: Dispositivos vinculados → Vincular un dispositivo → Vincular con número de teléfono, y escribe este código. Vence en unos minutos.</p>
            <p class="text-xs text-slate-400">Esperando que lo escribas...</p>
          </div>`;
        esperarConexion();
      } catch (err) {
        resultado.innerHTML = `<p class="text-xs text-rose-600">Error generando el código: ${err.message}</p>`;
      }
    };
  }

  const btnDesvincular = document.getElementById('btn-desvincular-wa');
  if (btnDesvincular && !btnDesvincular.dataset.bound) {
    btnDesvincular.dataset.bound = 'true';
    btnDesvincular.onclick = async () => {
      if (!confirm('¿Desvincular WhatsApp? El bot dejará de contestar hasta volver a vincular.')) return;
      pararEspera();
      try {
        await llamar('desvincular');
        resultado.innerHTML = '<p class="text-sm font-semibold text-slate-700">WhatsApp desvinculado.</p>';
        mostrarEstado(await llamar('estado'));
      } catch (err) {
        resultado.innerHTML = `<p class="text-xs text-rose-600">Error al desvincular: ${err.message}</p>`;
      }
    };
  }

  if (btnGenQR && !btnGenQR.dataset.bound) {
    btnGenQR.dataset.bound = 'true';
    btnGenQR.onclick = async () => {
      pararEspera();
      containerQR.innerHTML = '<div class="text-slate-500 text-sm py-4">Generando código QR...</div>';
      try {
        const info = await llamar('estado');
        if (info.state === 'open') { mostrarEstado(info); return; }
        const res = await llamar('qr');
        const src = res.qr
          ? (String(res.qr).startsWith('data:') ? res.qr : `data:image/png;base64,${res.qr}`)
          : null;
        if (src) {
          containerQR.innerHTML = `
            <div class="flex flex-col items-center gap-3">
              <img src="${src}" alt="QR WhatsApp" class="w-64 h-64 border rounded-lg shadow-sm">
              <p class="text-xs text-slate-500 text-center">Escanea este código QR con el celular de la clínica en WhatsApp (Dispositivos vinculados &gt; Vincular dispositivo).</p>
              <p class="text-xs text-slate-400">Esperando que escanees...</p>
            </div>`;
          esperarConexion();
        } else {
          containerQR.innerHTML = '<div class="text-sm text-emerald-600 font-medium">¡Instancia ya conectada o lista!</div>';
        }
      } catch (err) {
        containerQR.innerHTML = `<div class="text-rose-600 text-xs">Error generando el QR: ${err.message}</div>`;
      }
    };
  }
}
