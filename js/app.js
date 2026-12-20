// ==========================================
// app.js — ENTRADA DEL PANEL (chiquito)
// Solo: menú de navegación + arranque.
// Cada sección vive en su propio archivo.
// ==========================================
import { supabase } from './config.js';
import { obtenerClinicaId } from './clinica.js';
import { inicializarAutenticacion, verificarSesionActual } from './auth.js';
import { inicializarCitas } from './citas.js';
import { inicializarPanelPacientes } from './pacientes.js';
import { cargarPanelServicios } from './servicios.js';
import { cargarPanelConfiguracion } from './configuracion.js';
import { cargarPanelFaqs } from './bot.js';
import { cargarPanelWhatsApp } from './conectar-whatsapp.js';
import { cargarPanelPerfil } from './perfil.js';
import { mostrarAvisoVencimiento } from './aviso-vencimiento.js';
import { inicializarGuiaQr } from './guia-qr.js';
import { inicializarDetalleVertical } from './detalle-vertical.js';
import { inicializarCitasDia } from './citas-dia.js';
import { inicializarResultados } from './resultados.js';
import { inicializarMenuGrupos } from './menu-grupos.js';
import { inicializarInstrucciones } from './instrucciones.js';

// Pone el nombre de LA clínica en el encabezado del panel.
export async function aplicarNombreClinica() {
  const clinicaId = await obtenerClinicaId();
  let nombre = 'Consultorio Dental';
  if (clinicaId) {
    const { data } = await supabase.from('configuracion_clinica').select('nombre_clinica').eq('clinica_id', clinicaId).maybeSingle();
    if (data && data.nombre_clinica) {
      nombre = data.nombre_clinica;
    } else {
      const { data: clinica } = await supabase.from('clinicas').select('nombre_clinica').eq('id', clinicaId).maybeSingle();
      if (clinica && clinica.nombre_clinica) nombre = clinica.nombre_clinica;
    }
  }
  const sidebar = document.getElementById('nombre-clinica-sidebar');
  if (sidebar) sidebar.textContent = '🦷 ' + nombre;
  const barra = document.getElementById('nombre-clinica-barra');
  if (barra) barra.textContent = '🦷 ' + nombre;
  const menu = document.getElementById('nombre-clinica-menu');
  if (menu) menu.textContent = '🦷 ' + nombre;
  document.title = nombre + ' - PWA';
}

// Cierra la hoja Tú y el menú hamburguesa (solo existen en celular).
export function cerrarMenusMovil() {
  const tu = document.getElementById('menu-tu');
  if (tu) tu.classList.add('hidden');
  const fondoTu = document.getElementById('fondo-menu-tu');
  if (fondoTu) fondoTu.classList.add('hidden');
  const menu = document.getElementById('menu-movil');
  if (menu) menu.classList.add('hidden');
  const fondoMenu = document.getElementById('fondo-menu-movil');
  if (fondoMenu) fondoMenu.classList.add('hidden');
}

// Muestra una sección y marca cuál botón de abajo está activo.
export function mostrarSeccion(targetId) {
  const panels = document.querySelectorAll('.panel-section');
  panels.forEach(p => p.classList.add('hidden'));
  const activePanel = document.getElementById(targetId);
  if (activePanel) activePanel.classList.remove('hidden');
  if (targetId === 'panel-citas') { inicializarCitas(); inicializarCitasDia(); }
  if (targetId === 'panel-pacientes') inicializarPanelPacientes();
  if (targetId === 'panel-servicios') cargarPanelServicios();
  if (targetId === 'panel-config') cargarPanelConfiguracion();
  if (targetId === 'panel-faqs') cargarPanelFaqs();
  if (targetId === 'panel-whatsapp') cargarPanelWhatsApp();
  if (targetId === 'panel-perfil') cargarPanelPerfil();
  document.querySelectorAll('#nav-movil .nav-movil').forEach(b => {
    const activo = b.getAttribute('data-target') === targetId;
    b.classList.toggle('text-sky-600', activo);
    b.classList.toggle('font-bold', activo);
    b.classList.toggle('text-slate-500', !activo);
  });
  cerrarMenusMovil();
}

export function inicializarNavegacionPaneles() {
  const tabs = document.querySelectorAll('.nav-tab');
  tabs.forEach(tab => {
    tab.onclick = (e) => {
      e.preventDefault();
      const targetId = tab.getAttribute('data-target');
      tabs.forEach(t => t.classList.remove('bg-sky-700', 'font-bold'));
      tab.classList.add('bg-sky-700', 'font-bold');
      mostrarSeccion(targetId);
    };
  });
  document.querySelectorAll('.nav-movil').forEach(btn => {
    btn.onclick = (e) => {
      e.preventDefault();
      mostrarSeccion(btn.getAttribute('data-target'));
    };
  });
}

// Botones que abren y cierran los menús del celular.
export function inicializarMenusMovil() {
  const btnTu = document.getElementById('btn-menu-tu');
  if (btnTu) btnTu.onclick = () => {
    document.getElementById('menu-tu')?.classList.remove('hidden');
    document.getElementById('fondo-menu-tu')?.classList.remove('hidden');
  };
  const btnCerrarTu = document.getElementById('btn-cerrar-menu-tu');
  if (btnCerrarTu) btnCerrarTu.onclick = cerrarMenusMovil;
  const fondoTu = document.getElementById('fondo-menu-tu');
  if (fondoTu) fondoTu.onclick = cerrarMenusMovil;
  const btnMenu = document.getElementById('btn-menu-movil');
  if (btnMenu) btnMenu.onclick = () => {
    document.getElementById('menu-movil')?.classList.remove('hidden');
    document.getElementById('fondo-menu-movil')?.classList.remove('hidden');
  };
  const btnCerrarMenu = document.getElementById('btn-cerrar-menu-movil');
  if (btnCerrarMenu) btnCerrarMenu.onclick = cerrarMenusMovil;
  const fondoMenu = document.getElementById('fondo-menu-movil');
  if (fondoMenu) fondoMenu.onclick = cerrarMenusMovil;
  const salir = () => document.getElementById('btn-logout')?.click();
  const btnLogoutTu = document.getElementById('btn-logout-tu');
  if (btnLogoutTu) btnLogoutTu.onclick = salir;
  const btnLogoutMenu = document.getElementById('btn-logout-menu');
  if (btnLogoutMenu) btnLogoutMenu.onclick = salir;
}

// Inicialización general al cargar la PWA
document.addEventListener('DOMContentLoaded', () => {
  const viewAuth = document.getElementById('view-auth');
  const viewApp = document.getElementById('view-app');
  inicializarMenusMovil();
  verificarSesionActual((user) => {
    if (viewAuth) viewAuth.classList.add('hidden');
    if (viewApp) viewApp.classList.remove('hidden');
    inicializarGuiaQr();
    inicializarInstrucciones();
    inicializarResultados();
    inicializarMenuGrupos();
    inicializarDetalleVertical();
    inicializarNavegacionPaneles();
    inicializarCitas();
    inicializarCitasDia();
    aplicarNombreClinica();
    mostrarAvisoVencimiento();
  });
  inicializarAutenticacion((user) => {
    if (viewAuth) viewAuth.classList.add('hidden');
    if (viewApp) viewApp.classList.remove('hidden');
    inicializarGuiaQr();
    inicializarInstrucciones();
    inicializarResultados();
    inicializarMenuGrupos();
    inicializarDetalleVertical();
    inicializarNavegacionPaneles();
    inicializarCitas();
    inicializarCitasDia();
    aplicarNombreClinica();
    mostrarAvisoVencimiento();
  });
});
