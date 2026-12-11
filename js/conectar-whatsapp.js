// ==========================================
// conectar-whatsapp.js — MÓDULO CONECTAR WHATSAPP (QR POR SUPABASE)
// El navegador NUNCA habla con el gateway y NUNCA ve la llave.
// El panel le pide el QR a Supabase (Edge Function conectar-whatsapp)
// y Supabase habla con Evolution con la llave guardada en secretos.
// La secretaria solo ve el botón y el QR. Sin F12, sin llaves.
// Al abrir la sección se muestra si ya está conectado y si el número
// coincide con el de Configuración. Al generar el QR, el panel espera
// a que escaneen y avisa solo cuando queda conectado.
// ==========================================
import { supabase } from './config.js';

export async function cargarPanelWhatsApp() {
  const btnGenQR = document.getElementById('btn-generar-qr-evo');
  const containerQR = document.getElementById('evolution-qr-container');
  if (!containerQR) return;

  let timerEspera = null;
  const pararEspera = () => {
    if (timerEspera) {
      clearInterval(timerEspera);
      timerEspera = null;
    }
  };

  const llamar = async (accion) => {
    const { data, error } = await supabase.functions.invoke('conectar-whatsapp', {
      body: { accion },
    });
    if (error) throw new Error(error.message || 'No se pudo hablar con el servidor.');
    if (data && data.error) throw new Error(data.error);
    return data;
  };

  const mostrarEstado = (info) => {
    pararEspera();
    if (!info) return;
    if (info.state === 'open') {
      const num = info.numero
        ? `Número conectado: ${info.numero}`
        : 'Número conectado no disponible.';
      let match = '';
      if (info.coincide === true) {
        match = '<p class="text-sm font-semibold text-emerald-600">✓ Coincide con el número de Configuración.</p>';
      } else if (info.coincide === false) {
        match = `<p class="text-sm font-semibold text-rose-600">✗ No coincide con el número de Configuración (${info.numeroConfigurado || 'sin número'}). Revisa el número en Configuración o escanea con el celular correcto.</p>`;
      } else if (info.numeroConfigurado) {
        match = '<p class="text-xs text-slate-500">Escribe el número de la clínica en Configuración para verificar que coincida.</p>';
      }
      containerQR.innerHTML = `
        <div class="flex flex-col gap-2 py-2">
          <p class="text-sm font-semibold text-emerald-600">✓ WhatsApp conectado</p>
          <p class="text-sm text-slate-600">${num}</p>
          ${match}
        </div>`;
    } else {
      containerQR.innerHTML = `
        <div class="flex flex-col gap-2 py-2">
          <p class="text-sm text-slate-600">WhatsApp no está conectado (${info.state}).</p>
          <p class="text-xs text-slate-500">Dale a Generar QR y escanéalo con el celular de la clínica en WhatsApp (Dispositivos vinculados).</p>
        </div>`;
    }
  };

  // Al abrir la sección, muestra si ya está conectado.
  try {
    const info = await llamar('estado');
    mostrarEstado(info);
  } catch (err) {
    containerQR.innerHTML = `<div class="text-rose-600 text-xs">No se pudo revisar la conexión: ${err.message}</div>`;
  }

  if (btnGenQR && !btnGenQR.dataset.bound) {
    btnGenQR.dataset.bound = 'true';
    btnGenQR.onclick = async () => {
      pararEspera();
      containerQR.innerHTML = '<div class="text-slate-500 text-sm py-4">Generando código QR...</div>';
      try {
        const info = await llamar('estado');
        if (info.state === 'open') {
          mostrarEstado(info);
          return;
        }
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
        } else if (res.code) {
          containerQR.innerHTML = `<div class="text-sm font-semibold text-sky-700">Código de vinculación: ${res.code}</div>`;
        } else {
          containerQR.innerHTML = '<div class="text-sm text-emerald-600 font-medium">¡Instancia ya conectada o lista!</div>';
          return;
        }
        // Espera a que escaneen: revisa el estado cada 5 segundos, hasta 2 minutos.
        let intentos = 0;
        timerEspera = setInterval(async () => {
          intentos++;
          try {
            const st = await llamar('estado');
            if (st.state === 'open') {
              mostrarEstado(st);
            } else if (intentos >= 24) {
              pararEspera();
              containerQR.innerHTML += '<p class="text-xs text-rose-600">No se detectó la conexión. Vuelve a generar el QR.</p>';
            }
          } catch (e) {
            pararEspera();
          }
        }, 5000);
      } catch (err) {
        containerQR.innerHTML = `<div class="text-rose-600 text-xs">Error generando el QR: ${err.message}</div>`;
      }
    };
  }
}
