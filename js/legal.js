// ==========================================
// legal.js — Enlace a la página legal de DentaBook
// El mismo archivo va en las tres carpetas:
// App_dentista/js/legal.js
// DentaBook_SuperAdmin/js/legal.js
// DentaBook_Afiliados/js/legal.js
// Agrega: enlace en el menú, enlace al pie del ingreso y
// casilla de aceptación en los formularios de registro.
// ==========================================
(function () {
  var URL_LEGAL = 'https://dentabook.clicmena.com/legal.html';
  var TEXTO = '⚖️ Términos y privacidad';

  function enlace(clases) {
    var a = document.createElement('a');
    a.href = URL_LEGAL;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = TEXTO;
    a.className = clases;
    return a;
  }

  document.addEventListener('DOMContentLoaded', function () {
    // 1) Enlace en los menús laterales y cajones móviles
    document.querySelectorAll('aside').forEach(function (menu) {
      if (menu.querySelector('a[href="' + URL_LEGAL + '"]')) return;
      var destino = menu.querySelector('nav') || menu;
      destino.appendChild(enlace('block text-left text-slate-500 hover:text-slate-700 rounded-lg px-3 py-2 text-sm font-semibold'));
    });

    // 2) Enlace al pie de la pantalla de ingreso
    var vistaAuth = document.getElementById('view-auth');
    if (vistaAuth) {
      var pie = document.createElement('p');
      pie.className = 'text-center text-xs text-slate-400 mt-4';
      pie.appendChild(enlace('underline'));
      var tarjeta = vistaAuth.querySelector('div');
      if (tarjeta) tarjeta.appendChild(pie);
    }

    // 3) Casilla de aceptación en formularios de registro
    document.querySelectorAll('form').forEach(function (form) {
      var id = (form.id || '').toLowerCase();
      if (id.indexOf('registro') === -1 && id.indexOf('completar') === -1) return;
      if (form.querySelector('.acepta-legal')) return;
      var etiqueta = document.createElement('label');
      etiqueta.className = 'flex items-start gap-2 text-sm text-slate-600';
      etiqueta.innerHTML =
        '<input type="checkbox" required class="acepta-legal mt-1">' +
        '<span>Acepto los <a href="' + URL_LEGAL + '#terminos" target="_blank" rel="noopener" class="underline font-semibold">términos y condiciones</a> ' +
        'y el <a href="' + URL_LEGAL + '#privacidad" target="_blank" rel="noopener" class="underline font-semibold">aviso de privacidad</a> de DentaBook.</span>';
      var boton = form.querySelector('button[type="submit"]');
      if (boton) form.insertBefore(etiqueta, boton);
      else form.appendChild(etiqueta);
    });
  });
})();
