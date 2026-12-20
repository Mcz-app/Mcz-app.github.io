import { supabase } from './config.js';
import { mostrarNotificacion } from './utils.js';
import { limpiarClinicaId } from './clinica.js';

// Aviso seguro: si la notificación falla, usa alert para que nada falle en silencio
function avisar(mensaje, tipo) {
  try {
    mostrarNotificacion(mensaje, tipo);
  } catch (e) {
    alert(mensaje);
  }
}

// Paquete inicial para cada clínica nueva: 6 servicios y 4 respuestas de ejemplo.
// Cada clínica recibe SUS copias, con su clinica_id, para editarlas sin afectar a nadie.
const SERVICIOS_INICIALES = [
  { nombre: 'Limpieza Dental (Profilaxis)', descripcion: 'Eliminación de sarro, placa bacteriana y pulido dental.', precio: 500, duracion_minutos: 45 },
  { nombre: 'Valoración General', descripcion: 'Revisión completa de salud bucal y diagnóstico.', precio: 300, duracion_minutos: 30 },
  { nombre: 'Blanqueamiento Dental', descripcion: 'Tratamiento estético para aclarar el tono de los dientes.', precio: 1200, duracion_minutos: 60 },
  { nombre: 'Extracción Simple', descripcion: 'Retirada de pieza dental dañada o muela del juicio simple.', precio: 800, duracion_minutos: 45 },
  { nombre: 'Resina / Calza Estética', descripcion: 'Restauración de pieza dental por caries.', precio: 600, duracion_minutos: 45 },
  { nombre: 'Ortodoncia (Ajuste mensual)', descripcion: 'Control y ajuste de brackets.', precio: 850, duracion_minutos: 30 }
];

const FAQS_INICIALES = [
  { pregunta: '¿Cuáles son sus horarios?', respuesta: 'Nuestros horarios de atención son de Lunes a Viernes de 9:00 AM a 7:00 PM y Sábados de 9:00 AM a 2:00 PM.' },
  { pregunta: '¿Dónde se ubican?', respuesta: 'Nos encontramos en Av. Vallarta 1234, Col. Americana, Guadalajara, Jal. ¡Te esperamos!' },
  { pregunta: '¿Cuánto cuesta una limpieza?', respuesta: 'La limpieza dental cuesta $500. También tenemos Valoración $300, Blanqueamiento $1200, Extracción $800 y Resinas $600.' },
  { pregunta: '¿Qué formas de pago aceptan?', respuesta: 'Aceptamos efectivo, tarjetas de débito/crédito y transferencias bancarias.' }
];

// Preguntas SPIN de ejemplo: las palabras que el bot usa cuando alguien quiere cita.
// La clínica las puede cambiar desde el panel; los pasos siguen iguales.
const PREGUNTAS_SPIN_INICIALES = [
  { paso: 'registro_nombre', pregunta: '¡Hola! Para agendarte, ¿me dices tu nombre completo?' },
  { paso: 'registro_motivo', pregunta: '¿Qué necesitas: te duele algo o es una revisión?' },
  { paso: 'registro_tiempo', pregunta: '¿Desde cuándo te molesta?' },
  { paso: 'registro_preocupacion', pregunta: '¿Te preocupa que empeore o que después te salga más caro?' },
  { paso: 'registro_cita', pregunta: '¿Te agendo una cita esta semana?' }
];

export function inicializarAutenticacion(onLoginSuccess) {
  const viewAuth = document.getElementById('view-auth');
  const viewApp = document.getElementById('view-app');
  const formLogin = document.getElementById('form-login');
  const formRegister = document.getElementById('form-register') || document.querySelector('#card-register form');
  const formRecuperar = document.getElementById('form-recuperar');
  const btnShowRegister = document.getElementById('btn-show-register');
  const btnShowLogin = document.getElementById('btn-show-login');
  const btnShowRecuperar = document.getElementById('btn-show-recuperar');
  const btnLogout = document.getElementById('btn-logout');

  // Alternar vistas de Auth
  if (btnShowRegister) {
    btnShowRegister.onclick = (e) => {
      e.preventDefault();
      document.getElementById('card-login').classList.add('hidden');
      document.getElementById('card-register').classList.remove('hidden');
      document.getElementById('card-recuperar').classList.add('hidden');
    };
  }

  if (btnShowLogin) {
    btnShowLogin.onclick = (e) => {
      e.preventDefault();
      document.getElementById('card-login').classList.remove('hidden');
      document.getElementById('card-register').classList.add('hidden');
      document.getElementById('card-recuperar').classList.add('hidden');
    };
  }

  if (btnShowRecuperar) {
    btnShowRecuperar.onclick = (e) => {
      e.preventDefault();
      document.getElementById('card-login').classList.add('hidden');
      document.getElementById('card-register').classList.add('hidden');
      document.getElementById('card-recuperar').classList.remove('hidden');
    };
  }

  // 1. Iniciar Sesión
  if (formLogin) {
    formLogin.onsubmit = async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value;
      const pass = document.getElementById('login-password').value;

      const { data, error } = await supabase.auth.signInWithPassword({ email, password: pass });
      if (error) {
        console.error('Error al iniciar sesión:', error);
        const detalle = (error.message || '').toLowerCase();
        if (detalle.includes('banned')) {
          avisar('Tu cuenta está suspendida. Contáctanos para reactivarla.', 'error');
        } else if (detalle.includes('invalid login credentials')) {
          avisar('Correo o contraseña incorrectos.', 'error');
        } else if (detalle.includes('email not confirmed')) {
          avisar('Primero confirma tu cuenta desde el correo que te enviamos.', 'error');
        } else {
          avisar('No se pudo iniciar sesión. Inténtalo de nuevo.', 'error');
        }
        return;
      }
      avisar('¡Bienvenido al consultorio!', 'success');
      onLoginSuccess(data.user);
    };
  }

  // 2. Registrar Cuenta (Crea usuario en Auth y fila en clinicas con 14 días de prueba gratis.
  // El mes de validación de los primeros 20 lo extiende FEGA en el super-admin, no aquí.
  // También crea el paquete inicial de la clínica: servicios, respuestas del bot y configuración.)
  async function registrarDentista() {
    try {
      const inputEmail = document.getElementById('reg-email') || document.querySelector('#card-register input[type="email"]');
      const inputPass = document.getElementById('reg-password') || document.querySelector('#card-register input[type="password"]');
      if (!inputEmail || !inputPass) {
        avisar('No encontré los campos de correo y contraseña del registro.', 'error');
        return;
      }
      const email = inputEmail.value.trim();
      const pass = inputPass.value;
      if (!email || !pass) {
        avisar('Escribe tu correo y tu contraseña.', 'error');
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password: pass,
        options: {
          emailRedirectTo: window.location.origin
        }
      });
      if (error) {
        avisar(`Error al registrarse: ${error.message}`, 'error');
        return;
      }

      // Crear fila en tabla clinicas asociada (si se creó el usuario)
      const user = data.user;
      if (user) {
        const fechaActual = new Date();
        const finPrueba = new Date();
        finPrueba.setDate(finPrueba.getDate() + 14);

        // Enlace especial de validación: si el registro llegó con
        // invitación, viaja en la fila y la base decide (30 días y marca
        // si el código es correcto y aún no van 20; si no, 14 días normal).
        const invitacion = new URLSearchParams(window.location.search).get('invitacion');

        const { data: clinica, error: insertError } = await supabase.from('clinicas').insert([{
          auth_user_id: user.id,
          email: email,
          nombre_clinica: 'Mi Consultorio Dental',
          estado: 'prueba_gratis',
          fecha_registro: fechaActual.toISOString(),
          fin_prueba_gratis: finPrueba.toISOString(),
          invitacion: invitacion || null
        }]).select().single();

        if (insertError) {
          avisar(`Error al registrar clínica en base de datos: ${insertError.message}`, 'error');
          return;
        }

        // Paquete inicial de ESTA clínica (sus propias copias, no compartidas)
        const clinicaId = clinica.id;
        const servicios = SERVICIOS_INICIALES.map(s => ({ ...s, clinica_id: clinicaId }));
        const faqs = FAQS_INICIALES.map(f => ({ ...f, clinica_id: clinicaId }));
        const spin = PREGUNTAS_SPIN_INICIALES.map(s => ({ ...s, clinica_id: clinicaId }));
        const { error: errServ } = await supabase.from('servicios').insert(servicios);
        const { error: errFaqs } = await supabase.from('faqs_clinica').insert(faqs);
        const { error: errSpin } = await supabase.from('preguntas_spin').insert(spin);
        const { error: errConf } = await supabase.from('configuracion_clinica').insert([{
          clinica_id: clinicaId,
          nombre_clinica: 'Mi Consultorio Dental',
          direccion: '',
          horarios: '',
          formas_pago: ''
        }]);
        if (errServ || errFaqs || errConf || errSpin) {
          console.error('Error en paquete inicial:', errServ || errFaqs || errConf || errSpin);
          avisar('Cuenta creada, pero el paquete inicial no se cargó completo. Avísanos.', 'error');
        }
      } else {
        avisar('No se pudo crear la cuenta. Si ya te registraste con ese correo, inicia sesión.', 'error');
        return;
      }

      avisar('¡Cuenta creada con éxito! Ahora inicia sesión con tu correo y contraseña.', 'success');
      document.getElementById('card-login').classList.remove('hidden');
      document.getElementById('card-register').classList.add('hidden');
    } catch (err) {
      console.error('Error en registro:', err);
      avisar(`Error inesperado: ${err.message}`, 'error');
    }
  }

  if (formRegister) {
    formRegister.addEventListener('submit', (e) => {
      e.preventDefault();
      registrarDentista();
    });
    // Por si el botón no es de tipo submit, el clic también dispara el registro
    const btnCrear = formRegister.querySelector('button');
    if (btnCrear && btnCrear.type !== 'submit') {
      btnCrear.addEventListener('click', (e) => {
        e.preventDefault();
        registrarDentista();
      });
    }
  } else {
    console.warn('No se encontró el formulario de registro (form-register).');
  }

  // 3. Recuperar Contraseña
  if (formRecuperar) {
    formRecuperar.onsubmit = async (e) => {
      e.preventDefault();
      const email = document.getElementById('rec-email').value;
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) {
        avisar(`Error: ${error.message}`, 'error');
        return;
      }
      avisar('Correo de recuperación enviado. Revisa tu bandeja.', 'success');
      document.getElementById('card-login').classList.remove('hidden');
      document.getElementById('card-recuperar').classList.add('hidden');
    };
  }

  // 4. Cerrar Sesión
  if (btnLogout) {
    btnLogout.onclick = async () => {
      await supabase.auth.signOut();
      limpiarClinicaId();
      viewApp.classList.add('hidden');
      viewAuth.classList.remove('hidden');
      avisar('Sesión cerrada', 'success');
    };
  }
}

export async function verificarSesionActual(onSuccess) {
  const { data: { session } } = await supabase.auth.getSession();
  if (session && session.user) {
    onSuccess(session.user);
  }
}
