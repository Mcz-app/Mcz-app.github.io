// ==========================================
// conectar-whatsapp.js — CONECTAR WHATSAPP
// Las DOS opciones visibles, sin forzar un solo camino:
// vincular con QR (computadora u otro teléfono) y vincular
// con número/código (solo su teléfono). El navegador nunca
// habla con el gateway: todo pasa por la función
// conectar-whatsapp, que lee el vínculo real.
// ==========================================
import { supabase } from './config.js';

const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function cargarPanelWhatsApp() {
  const containerQR = document.getElementById('evolution-qr-container');
  if (!containerQR) return;
  // La caja nació angosta (ancho de un código QR) y con el texto centrado;
  // hoy carga todo el panel de Conectar — título, aviso y las dos
  // opciones — y se veía apretada. Se abre al ancho completo y el texto
  // vuelve a la izquierda, como el resto del panel.
  containerQR.classList.remove('max-w-sm', 'text-center');
  containerQR.classList.add('w-full', 'text-left');
  // Conectar vive dentro de Bot WhatsApp > Conectar: solo se pinta
  // en su zona, nunca esconde las pestañas ni el resto del panel.
  let bloque = document.getElementById('conectar-wa-bloque');
  if (!bloque) {
    bloque = document.createElement('div');
    bloque.id = 'conectar-wa-bloque';
    containerQR.appendChild(bloque);
  } else if (bloque.parentElement !== containerQR) {
    containerQR.appendChild(bloque);
  }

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
      } catch (e) { /* mensaje general */ }
      throw new Error(mensaje);
    }
    if (data && data.error) throw new Error(data.error);
    return data;
  };

  const pasos = (lista) => `<ol class="list-decimal ml-5 text-sm text-slate-600 space-y-1">
    ${lista.map((p) => `<li>${p}</li>`).join('')}</ol>`;

  const pintar = (info) => {
    pararEspera();
    const conectado = info && info.state === 'open';
    bloque.innerHTML = `
      <h2 class="text-xl font-black text-slate-900">Conecta el WhatsApp de tu consultorio</h2>
      <p class="text-sm text-slate-500 mt-1 mb-4">Al conectarlo, tu bot empieza a atender pacientes y agendar citas solo.</p>
      ${conectado ? `
      <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-sm text-emerald-900">
        <div class="text-lg font-black">🟢 Tu WhatsApp está conectado</div>
        <div class="mt-1">${info.numero ? 'Número conectado: ' + esc(info.numero) : ''}</div>
        <div class="font-semibold mt-1">✓ Este número ya quedó guardado en Datos del consultorio.</div>

      </div>
      <div class="border-t border-slate-200 mt-6 pt-4">
        <button type="button" id="cw-desvincular"
          class="bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm px-4 py-2 rounded-lg">Desvincular WhatsApp</button>
        <div id="cw-desvincular-confirmar" class="hidden mt-3 bg-rose-50 border border-rose-200 rounded-2xl p-4 text-sm text-rose-900">
          ¿Seguro? Tu bot dejará de atender pacientes hasta volver a conectar.
          <div class="mt-3 flex gap-2">
            <button type="button" id="cw-desvincular-si" class="bg-rose-600 text-white font-bold text-sm px-4 py-2 rounded-lg">Sí, desvincular</button>
            <button type="button" id="cw-desvincular-no" class="bg-slate-100 text-slate-700 font-bold text-sm px-4 py-2 rounded-lg">Cancelar</button>
          </div>
        </div>
      </div>`
      : `
      <div class="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm text-amber-900 mb-4">
        <strong>Usa el número del consultorio, no tu número personal</strong>, porque tu bot
        contestará a quien escriba a ese número. El número conectado debe ser el mismo escrito
        en Datos del consultorio al conectar. Conectar no borra chats ni contactos: es como abrir tu
        WhatsApp en otro dispositivo.
      </div>
      <div class="grid md:grid-cols-2 gap-4">
        <div class="bg-white border border-slate-200 rounded-2xl p-5">
          <div class="font-black text-slate-900">Opción A · Vincular con QR</div>
          <div class="text-xs text-slate-500 mb-3">Para quien tiene la computadora u otro teléfono.</div>
          ${pasos([
            'En el teléfono del consultorio abre WhatsApp.',
            'Toca <strong>Dispositivos vinculados</strong>.',
            'Toca <strong>Vincular un dispositivo</strong>.',
            'Escanea el código de esta pantalla, no con la cámara.',
          ])}
          <button type="button" id="cw-qr"
            class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm px-5 py-2.5 rounded-lg mt-4">Mostrar mi código QR</button>
          <div id="cw-qr-zona" class="mt-3"></div>
        </div>
        <div class="bg-white border border-slate-200 rounded-2xl p-5">
          <div class="font-black text-slate-900">Opción B · Vincular con número</div>
          <div class="text-xs text-slate-500 mb-3">Para quien solo tiene su teléfono.</div>
          <div class="flex flex-wrap gap-2">
            <select id="cw-lada" class="border border-slate-300 rounded-lg px-2 py-2 text-sm bg-white">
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
            <input id="cw-numero" type="tel" inputmode="numeric" maxlength="15"
              placeholder="Tu número sin lada"
              class="border border-slate-300 rounded-lg px-3 py-2 text-sm w-52">
            <button type="button" id="cw-codigo"
              class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm px-4 py-2 rounded-lg">Generar código</button>
          </div>
          <div id="cw-codigo-zona" class="mt-3"></div>
        </div>
      </div>`}`;

    const btnDesvincular = document.getElementById('cw-desvincular');
    if (btnDesvincular) {
      btnDesvincular.onclick = () =>
        document.getElementById('cw-desvincular-confirmar').classList.remove('hidden');
      document.getElementById('cw-desvincular-no').onclick = () =>
        document.getElementById('cw-desvincular-confirmar').classList.add('hidden');
      document.getElementById('cw-desvincular-si').onclick = async () => {
        pararEspera();
        try {
          await llamar('desvincular');
          pintar(await llamar('estado'));
        } catch (err) {
          bloque.insertAdjacentHTML('beforeend',
            `<p class="text-sm text-rose-600 mt-3">No se pudo desvincular: ${esc(err.message)}</p>`);
        }
      };
    }

    const esperarConexion = (zona) => {
      pararEspera();
      let intentos = 0;
      timerEspera = setInterval(async () => {
        intentos++;
        try {
          const st = await llamar('estado');
          if (st.state === 'open') pintar(st);
          else if (intentos >= 36) {
            pararEspera();
            if (zona) zona.innerHTML =
              '<p class="text-sm text-rose-600">No se detectó la conexión. Genera uno nuevo.</p>';
          }
        } catch (e) { pararEspera(); }
      }, 5000);
    };

    const btnQr = document.getElementById('cw-qr');
    if (btnQr) {
      btnQr.onclick = async () => {
        const zona = document.getElementById('cw-qr-zona');
        zona.innerHTML = '<p class="text-sm text-slate-500">Generando tu código QR…</p>';
        try {
          const infoEstado = await llamar('estado');
          if (infoEstado.state === 'open') { pintar(infoEstado); return; }
          const res = await llamar('qr');
          const src = res.qr
            ? (String(res.qr).startsWith('data:') ? res.qr : `data:image/png;base64,${res.qr}`)
            : null;
          if (src) {
            zona.innerHTML = `
              <img src="${src}" alt="Código QR para vincular WhatsApp" class="w-56 h-56 border rounded-lg shadow-sm">
              <p class="text-xs text-slate-400 mt-2">Esperando que escanees… Si vence, genera uno nuevo.</p>`;
            btnQr.textContent = 'Generar uno nuevo';
            esperarConexion(zona);
          } else {
            zona.innerHTML = '<p class="text-sm text-emerald-700 font-semibold">Tu WhatsApp ya está listo.</p>';
          }
        } catch (err) {
          zona.innerHTML = `<p class="text-sm text-rose-600">No se pudo generar el QR: ${esc(err.message)}</p>`;
        }
      };
    }

    const btnCodigo = document.getElementById('cw-codigo');
    if (btnCodigo) {
      btnCodigo.onclick = async () => {
        const zona = document.getElementById('cw-codigo-zona');
        const lada = document.getElementById('cw-lada').value;
        const numero = document.getElementById('cw-numero').value.replace(/\D/g, '');
        if (numero.length < 7) {
          zona.innerHTML = '<p class="text-sm text-rose-600">Escribe tu número de WhatsApp sin la lada.</p>';
          return;
        }
        zona.innerHTML = '<p class="text-sm text-slate-500">Generando tu código…</p>';
        try {
          const infoEstado = await llamar('estado');
          if (infoEstado.state === 'open') { pintar(infoEstado); return; }
          const res = await llamar('codigo', { lada, numero });
          zona.innerHTML = `
            <p class="text-3xl font-black tracking-widest text-slate-900">${esc(res.pairingCode)}</p>
            <div class="mt-2">${pasos([
              'En WhatsApp toca <strong>Dispositivos vinculados</strong>.',
              'Toca <strong>Vincular un dispositivo</strong>.',
              'Toca <strong>Vincular con número de teléfono</strong>.',
              'Teclea este código de 8 letras. Vence en unos minutos.',
            ])}</div>
            <p class="text-xs text-slate-400 mt-2">Esperando que lo teclees… Si vence, genera uno nuevo.</p>`;
          btnCodigo.textContent = 'Generar uno nuevo';
          esperarConexion(zona);
        } catch (err) {
          zona.innerHTML = `<p class="text-sm text-rose-600">No se pudo generar el código: ${esc(err.message)}</p>`;
        }
      };
    }
  };

  bloque.innerHTML = '<div class="text-slate-400 text-center py-4">Revisando tu conexión…</div>';
  try {
    pintar(await llamar('estado'));
  } catch (err) {
    bloque.innerHTML = `<div class="text-rose-600 text-sm">No se pudo revisar la conexión: ${esc(err.message)}</div>`;
  }
}
