// ==========================================
// menu-grupos.js — JERARQUÍA DEL MENÚ DEL CONSULTORIO
// El menú se agrupa por el trabajo del dentista:
// TU CONSULTORIO (lo diario), TU BOT (lo que el bot dice y
// cómo entra el paciente) y TU CUENTA (se toca una vez).
// Solo cambia el menú y su orden: ninguna sección cambia
// por dentro. Barra inferior del celular con lo diario:
// Citas, Pacientes, Resultados, Bot y Tú.
// ==========================================

import { supabase } from './config.js';
import { obtenerClinicaId } from './clinica.js';

const GRUPOS = [
  { titulo: 'Tu consultorio', secciones: ['Citas', 'Pacientes', 'Resultados'] },
  { titulo: 'Tu bot', secciones: ['Servicios y Precios', 'Datos del consultorio', 'Bot WhatsApp', 'Haz crecer tu consultorio', 'Instrucciones'] },
  { titulo: 'Tu cuenta', secciones: ['Perfil y Seguridad', 'Soporte'] },
];

function textoLimpio(boton) {
  return boton.textContent.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\s]/gu, '').trim().toLowerCase();
}

function coincide(boton, nombre) {
  const texto = textoLimpio(boton);
  const buscado = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (buscado === 'citas') return texto === 'citas';
  if (buscado === 'bot whatsapp') return texto.startsWith('bot');
  if (buscado === 'haz crecer tu consultorio') return texto.includes('haz crecer') || texto.includes('compartir mi qr') || texto.includes('guia qr');
  return texto.includes(buscado);
}

function agruparMenu(botones) {
  if (!botones.length) return;
  // Conectar WhatsApp ya no es sección: vive en Bot WhatsApp > Conectar.
  botones.forEach((b) => {
    const t = textoLimpio(b);
    if (t === 'conectar whatsapp') b.style.display = 'none';
    if (t.includes('guia qr') || t.includes('compartir mi qr')) {
      b.innerHTML = b.innerHTML.replace(/Guía QR|Guia QR|Compartir mi QR/i, '📈 Haz crecer tu consultorio');
    } else if (t.includes('haz crecer') && !b.textContent.includes('📈')) {
      b.innerHTML = '📈 ' + b.innerHTML;
    }
  });
  botones = botones.filter((b) => textoLimpio(b) !== 'conectar whatsapp');
  const padre = botones[0].parentElement;
  if (!padre) return;
  // Quitar títulos anteriores para reagrupar limpio: Guía QR y
  // Resultados se inyectan y pueden llegar después del primer intento.
  padre.querySelectorAll('.menu-grupo-titulo').forEach((t) => t.remove());

  const usados = new Set();
  GRUPOS.forEach((grupo) => {
    const titulo = document.createElement('div');
    titulo.className = 'menu-grupo-titulo';
    titulo.textContent = grupo.titulo;
    titulo.style.cssText = 'font-size:11px;font-weight:800;letter-spacing:.08em;' +
      'text-transform:uppercase;opacity:.55;padding:14px 16px 4px;';
    padre.appendChild(titulo);
    grupo.secciones.forEach((nombre) => {
      const boton = botones.find((b) => !usados.has(b) && coincide(b, nombre));
      if (boton) {
        usados.add(boton);
        padre.appendChild(boton);
      }
    });
  });
  // Lo que no entró en un grupo queda al pie, y Términos y
  // privacidad también: es enlace legal, no sección de trabajo.
  botones.filter((b) => !usados.has(b)).forEach((b) => padre.appendChild(b));
  // El enlace legal puede vivir fuera del contenedor de botones,
  // directo en el menú lateral: se busca en todo el lateral y se
  // baja al pie, después de Perfil y Seguridad.
  const lateral = padre.closest('aside') || padre.parentElement;
  if (lateral) {
    [...lateral.querySelectorAll('a, button')]
      .filter((b) => textoLimpio(b).includes('terminos'))
      .forEach((b) => padre.appendChild(b));
  }
}

function barraInferiorMovil() {
  // Barra inferior: Citas, Pacientes, Resultados, Bot y Tú.
  const candidatos = [...document.querySelectorAll('nav button, nav a, .barra-inferior button, .barra-inferior a')]
    .filter((b) => b.offsetParent !== null || b.closest('nav'));
  const porTexto = (nombre) => candidatos.find((b) => coincide(b, nombre));
  const servicios = porTexto('Servicios y Precios') ||
    candidatos.find((b) => textoLimpio(b) === 'servicios');
  const resultados = porTexto('Resultados');
  // Si la barra trae Servicios y no Resultados, se cambia la etiqueta
  // y el destino: lo diario manda en el celular.
  if (servicios && !resultados) {
    servicios.innerHTML = servicios.innerHTML.replace(/Servicios[^<]*/i, 'Resultados');
    servicios.setAttribute('data-target', 'panel-resultados');
    servicios.addEventListener('click', () => {
      const entrada = [...document.querySelectorAll('.nav-tab, .nav-movil')]
        .find((b) => b.getAttribute('data-target') === 'panel-resultados');
      if (entrada) entrada.click();
    });
  }
}

function quitarLegalDuplicado() {
  const legales = [...document.querySelectorAll('button, a')]
    .filter((b) => textoLimpio(b).includes('terminos'));
  legales.slice(1).forEach((b) => b.remove());
}

function bajarCerrarSesion() {
  const cerrar = [...document.querySelectorAll('button, a')]
    .find((b) => textoLimpio(b) === 'cerrar sesion');
  const terminos = [...document.querySelectorAll('button, a')]
    .find((b) => textoLimpio(b).includes('terminos'));
  if (cerrar && terminos && terminos.parentElement &&
      cerrar.previousElementSibling !== terminos) {
    terminos.after(cerrar);
  }
}

function bajarEnlaceLegal() {
  document.querySelectorAll('a, button').forEach((b) => {
    if (!textoLimpio(b).includes('terminos')) return;
    const botones = document.querySelectorAll('.nav-tab');
    const ultimo = botones[botones.length - 1];
    if (ultimo && ultimo.parentElement &&
        b.parentElement.lastElementChild !== b) {
      ultimo.parentElement.appendChild(b);
    }
  });
}

function irASeccion(texto, tabSelector) {
  const destino = [...document.querySelectorAll('.nav-tab, .nav-movil')]
    .find((b) => textoLimpio(b).includes(texto));
  if (destino) destino.click();
  if (tabSelector) {
    let intentos = 0;
    const buscar = setInterval(() => {
      const tab = document.querySelector(tabSelector);
      if (tab) { tab.click(); clearInterval(buscar); }
      if (++intentos > 20) clearInterval(buscar);
    }, 200);
  }
}

let barraEnCurso = false;
async function barraSuperior() {
  if (barraEnCurso) return;
  barraEnCurso = true;
  try { await barraSuperiorReal(); } finally { barraEnCurso = false; }
}
async function barraSuperiorReal() {
  const cerrar = [...document.querySelectorAll('button, a')]
    .find((b) => textoLimpio(b) === 'cerrar sesion');
  if (!cerrar || document.getElementById('barra-acciones')) return;
  // Cerrar sesión baja al menú lateral, discreto, al pie.
  const botones = document.querySelectorAll('.nav-tab');
  const ultimo = botones[botones.length - 1];
  if (ultimo && ultimo.parentElement) {
    cerrar.style.cssText = 'display:block;width:100%;text-align:left;background:transparent;' +
      'border:0;color:inherit;opacity:.65;font-size:13px;padding:10px 16px;cursor:pointer;';
    ultimo.parentElement.appendChild(cerrar);
  }
  const barra = document.createElement('div');
  barra.id = 'barra-acciones';
  barra.style.cssText = 'display:flex;gap:8px;align-items:center;margin-left:auto;';
  const crear = (id, texto, corto, accion) => {
    const b = document.createElement('button');
    b.id = id; b.type = 'button';
    b.innerHTML = `<span class="hidden md:inline">${texto}</span><span class="md:hidden">${corto}</span>`;
    b.style.cssText = 'background:#ffffff;color:#075985;font-weight:800;font-size:13px;' +
      'padding:8px 12px;border-radius:10px;border:0;cursor:pointer;white-space:nowrap;';
    b.onclick = accion;
    barra.appendChild(b);
    return b;
  };
  crear('btn-instrucciones', '📖 Instrucciones', '📖 Instrucciones',
    () => irASeccion('instrucciones'));
  crear('btn-conoce-bot', '🤖 Conoce tu bot', '🤖 Mi bot',
    () => irASeccion('bot whatsapp', '[data-bw-tab="conoce"]'));
  let mostrarQr = false;
  try {
    const clinicaId = await obtenerClinicaId();
    const [{ data: info }, { data: conf }] = await Promise.all([
      supabase.functions.invoke('conectar-whatsapp', { body: { accion: 'estado' } }),
      clinicaId ? supabase.from('configuracion_clinica').select('bot_activo')
        .eq('clinica_id', clinicaId).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    mostrarQr = !!(info && info.state === 'open' && (!conf || conf.bot_activo !== false));
  } catch (e) { mostrarQr = false; }
  if (mostrarQr) {
    crear('btn-compartir-qr-fijo', 'Compartir mi QR', 'Mi QR',
      () => irASeccion('haz crecer', '[data-guia-tab="qr"]'));
  }
  const header = document.querySelector('header');
  if (header) {
    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.gap = '12px';
    header.style.flexWrap = 'wrap';
    barra.style.marginLeft = 'auto';
    barra.style.marginRight = '16px';
    header.appendChild(barra);
  }
}

export function inicializarMenuGrupos() {
  // Esperar a que Guía QR y Resultados ya estén en el menú.
  // El enlace legal lo inyecta legal.js y puede llegar después:
  // se baja al pie en cada intento y ante cualquier cambio.
  setTimeout(() => {
    const agruparTodo = () => {
      agruparMenu([...document.querySelectorAll('.nav-tab')]);
      const menuMovil = document.getElementById('menu-movil');
      if (menuMovil) agruparMenu([...menuMovil.querySelectorAll('.nav-movil')]);
      bajarEnlaceLegal();
      quitarLegalDuplicado();
      bajarCerrarSesion();
    };
    agruparTodo();
    [600, 1200, 2500].forEach((ms) => setTimeout(agruparTodo, ms));
    barraInferiorMovil();
    barraSuperior();
    [600, 1200, 2500, 5000].forEach((ms) => setTimeout(barraSuperior, ms));
    bajarEnlaceLegal();
    [600, 1200, 2500, 5000].forEach((ms) => setTimeout(() => { bajarEnlaceLegal(); quitarLegalDuplicado(); bajarCerrarSesion(); }, ms));
    // Barra superior del celular fija al bajar, como en afiliados.
    const headerSuperior = document.querySelector('header');
    if (headerSuperior) {
      headerSuperior.style.position = 'sticky';
      headerSuperior.style.top = '0';
      headerSuperior.style.zIndex = '40';
    }
  }, 300);
}
