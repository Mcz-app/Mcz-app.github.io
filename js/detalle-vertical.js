// ==========================================
// detalle-vertical.js — FICHA DEL PACIENTE EN VERTICAL, SIN POP-UP
// Cuando la ficha del paciente se abre, en vez de mostrarse como
// ventanita flotante se despliega hacia abajo en la misma tabla,
// como en el super-admin. Todas sus acciones siguen funcionando.
// ==========================================

export function inicializarDetalleVertical() {
  const modal = document.getElementById('modal-paciente');
  if (!modal || modal.dataset.vertical) return;
  modal.dataset.vertical = 'true';
  const tarjeta = modal.firstElementChild;
  if (!tarjeta) return;

  let filaDetalle = null;
  let filaActual = null;
  // La fila que se despliega es la del paciente al que se dio clic,
  // no la primera ni la seleccionada antes.
  document.addEventListener('click', (e) => {
    const fila = e.target.closest('#lista-pacientes .paciente-row');
    if (fila) filaActual = fila;
  }, true);

  const cerrarDetalle = () => {
    if (filaDetalle) { filaDetalle.remove(); filaDetalle = null; }
    if (tarjeta.parentElement !== modal) modal.appendChild(tarjeta);
    modal.classList.add('hidden');
  };

  const desplegar = () => {
    const fila = filaActual || document.querySelector('#lista-pacientes .paciente-row');
    if (!fila) return;
    if (filaDetalle) filaDetalle.remove();
    filaDetalle = document.createElement('tr');
    filaDetalle.className = 'fila-detalle-paciente';
    const celda = document.createElement('td');
    celda.colSpan = fila.children.length;
    celda.className = 'bg-sky-50 p-4';
    tarjeta.classList.remove('max-h-[90vh]', 'overflow-y-auto');
    tarjeta.style.maxWidth = 'none';
    tarjeta.style.width = '100%';
    celda.appendChild(tarjeta);
    filaDetalle.appendChild(celda);
    fila.after(filaDetalle);
    modal.classList.add('hidden');
    filaDetalle.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  new MutationObserver(() => {
    if (!modal.classList.contains('hidden')) desplegar();
  }).observe(modal, { attributes: true, attributeFilter: ['class'] });

  const btnCerrar = document.getElementById('btn-cerrar-modal-paciente');
  if (btnCerrar) btnCerrar.addEventListener('click', cerrarDetalle);
}

