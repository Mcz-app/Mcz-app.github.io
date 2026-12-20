// ==========================================
// bot-simulador.js — CONOCE TU BOT (simulador)
// El espejo del bot real dentro del panel: el dentista escribe
// como paciente y el flujo le contesta aquí mismo, sin guardar
// ninguna cita. Vive en su propio archivo porque es la parte
// que más crece con cada corrección del bot.
// Recibe de bot.js: conf (configuración de la clínica),
// clinicaId y servicios (el catálogo real).
// ==========================================
import { supabase } from './config.js';

const limpio = (v) => String(v || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function iniciarSimulador({ conf, clinicaId, servicios, mapaPreguntas }) {
    // La palabra clave se calcula aquí mismo, de la configuración:
    // el simulador la usa en su saludo, su despedida y su cierre.
    const palabraClave = (conf?.palabras_clave || 'QUIERO CITA').split(',')[0].trim();
    const chat = document.getElementById('bw-sim-chat');
    const input = document.getElementById('bw-sim-input');
    if (!chat || !input) return;
    let paso = 'inicio';
    const datos = {};
    // Citas hechas dentro de ESTA prueba: no se guardan en la base,
    // pero ocupan su espacio mientras dura la prueba, para que la
    // clínica pueda comprobar el choque de horarios sin ensuciar
    // su agenda real. Reiniciar prueba las borra.
    const citasPrueba = [];
    const burbujaSim = (texto, mio) => {
      const div = document.createElement('div');
      div.className = mio ? 'flex justify-end' : 'flex justify-start';
      div.innerHTML = `<div class="${mio
        ? 'bg-sky-600 text-white' : 'bg-emerald-50 border border-emerald-200 text-slate-800'}
        rounded-2xl px-3 py-2 text-sm max-w-md whitespace-pre-line"></div>`;
      div.firstChild.textContent = texto;
      chat.appendChild(div);
    };
    const reiniciar = () => {
      chat.innerHTML = ''; paso = 'inicio';
      citasPrueba.length = 0;
      Object.keys(datos).forEach((k) => delete datos[k]);
      burbujaSim('Escribe ' + palabraClave + ' para empezar, como lo haría tu paciente.', false);
    };
    let datosLlamarSim = null;
    const mensajeLlamarSim = async () => {
      if (!datosLlamarSim) {
        const { data } = await supabase.from('clinicas')
          .select('telefono, numero_whatsapp').eq('id', clinicaId).maybeSingle();
        datosLlamarSim = data || {};
      }
      const numeroBot = String(datosLlamarSim.numero_whatsapp || '').replace(/\D/g, '');
      const humano = String(conf?.whatsapp_atencion_humana || '').replace(/\D/g, '');
      if (humano && humano !== numeroBot) return `Claro. Escríbenos por WhatsApp al ${humano} y una persona te atiende.`;
      const oficinaTexto = String(datosLlamarSim.telefono || '').trim();
      const oficina = oficinaTexto.replace(/\D/g, '');
      if (oficina && oficina !== numeroBot) return `Claro. Si necesitas más detalles, llámanos a la oficina al ${oficinaTexto} y con gusto te atendemos.`;
      return 'Claro. Llámanos a este mismo número y te atendemos por llamada.';
    };
    const pideHumanoSim = (t) => {
      const n = limpio(t);
      return ['secretaria', 'recepcionista', 'humano', 'encargada'].some((w) => n.split(' ').includes(w)) ||
        ['hablar con una persona', 'hablar con alguien', 'una persona real', 'persona real', 'atencion humana', 'quiero llamar', 'puedo llamar', 'numero para llamar', 'numero de telefono', 'me das un numero', 'dame un numero', 'me das tu numero', 'pasame un numero', 'pasame el numero', 'que me llamen', 'me pueden llamar', 'llamar a la oficina', 'llamarlos', 'llamarles'].some((fr) => n.includes(fr));
    };
    const nombreConsultorio = conf?.nombre_clinica || 'tu consultorio';
    const direccionConsultorio = String(conf?.direccion || '').trim().replace(/[,;]+$/, '');
    const horariosConsultorio = String(conf?.horarios || '').trim().replace(/[.]+$/, '');
    const listaServicios = (servicios || []).filter((sv) => sv.activo !== false);
    const POR_PAGINA = 4;
    const catalogo = (pagina) => {
      const total = listaServicios.length;
      const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
      const p = Math.min(Math.max(1, pagina), paginas);
      const desde = (p - 1) * POR_PAGINA;
      const visibles = listaServicios.slice(desde, desde + POR_PAGINA);
      const lineas = visibles.map((sv, i) => `${desde + i + 1}. ${sv.nombre} — $${Number(sv.precio).toLocaleString('es-MX')}`);
      const hayMas = p < paginas;
      if (hayMas) lineas.push(`${desde + visibles.length + 1}. Ver más servicios`);
      else lineas.push(`${total + 1}. Otro motivo`);
      return { texto: lineas.join('\n'), hayMas, total, pagina: p, desde, visibles: visibles.length };
    };
    // ---- Agenda del simulador: mismos cálculos que el bot real ----
    const hora24Sim = (txt) => {
      const m = String(txt || '').match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
      if (!m) return '';
      let h = Number(m[1]) % 12;
      if (/pm/i.test(m[3])) h += 12;
      return String(h).padStart(2, '0') + ':' + m[2];
    };
    const bloquesSim = (() => {
      const t = conf?.horarios || '';
      const buscar = (re) => {
        const m = t.match(re);
        if (!m) return [];
        const arr = [{ abre: hora24Sim(m[1]), cierra: hora24Sim(m[2]) }];
        if (m[3] && m[4]) arr.push({ abre: hora24Sim(m[3]), cierra: hora24Sim(m[4]) });
        return arr;
      };
      return {
        lv: buscar(/lunes a viernes de\s+([0-9:]+\s*[AP]M)\s+a\s+([0-9:]+\s*[AP]M)(?:\s+y de\s+([0-9:]+\s*[AP]M)\s+a\s+([0-9:]+\s*[AP]M))?/i),
        sab: buscar(/s[aá]bados de\s+([0-9:]+\s*[AP]M)\s+a\s+([0-9:]+\s*[AP]M)(?:\s+y de\s+([0-9:]+\s*[AP]M)\s+a\s+([0-9:]+\s*[AP]M))?/i),
        dom: buscar(/domingos de\s+([0-9:]+\s*[AP]M)\s+a\s+([0-9:]+\s*[AP]M)/i),
      };
    })();
    const hayAgendaSim = bloquesSim.lv.length > 0 || bloquesSim.sab.length > 0 || bloquesSim.dom.length > 0;
    const maxSim = conf?.agenda_max_citas ? Number(conf.agenda_max_citas) : 8;
    const descansoSim = Number(conf?.agenda_descanso_min || 0) || 0;
    const aMinSim = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
    const aHHMMSim = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
    const hora12Sim = (hhmm) => {
      const [h, m] = hhmm.split(':').map(Number);
      const suf = h >= 12 ? 'PM' : 'AM';
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${h12}:${String(m).padStart(2, '0')} ${suf}`;
    };
    const bloquesDelDiaSim = (fechaISO) => {
      const [y, mo, d] = fechaISO.split('-').map(Number);
      const dow = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
      return dow === 0 ? bloquesSim.dom : dow === 6 ? bloquesSim.sab : bloquesSim.lv;
    };
    const fechaBonitaSim = (fechaISO) => {
      const [y, mo, d] = fechaISO.split('-').map(Number);
      const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
      const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
      return `${dias[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()]} ${d} de ${meses[mo - 1]}`;
    };
    const fechaDesdeTextoSim = (texto) => {
      const n = limpio(texto);
      const hoy = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Mexico_City' }));
      const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (n.includes('hoy')) return iso(hoy);
      if (n.includes('manana')) { const d = new Date(hoy); d.setDate(d.getDate() + 1); return iso(d); }
      const dias = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
      for (let i = 0; i < dias.length; i++) {
        if (n.includes(dias[i])) {
          const d = new Date(hoy);
          let diff = (i - d.getDay() + 7) % 7;
          if (diff === 0) diff = 7;
          d.setDate(d.getDate() + diff);
          return iso(d);
        }
      }
      const mesesSim = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
      const mm = n.match(/(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/);
      if (mm) {
        const dia = parseInt(mm[1], 10); const mes = mesesSim[mm[2]];
        if (dia >= 1 && dia <= 31) {
          let anio = hoy.getFullYear();
          const candidata = `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
          if (candidata < iso(hoy)) anio += 1;
          return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
        }
      }
      const m = n.match(/(\d{1,2})[/-](\d{1,2})/);
      if (m) {
        const dia = Number(m[1]); const mes = Number(m[2]);
        if (dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12) {
          return `${hoy.getFullYear()}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
        }
      }
      return null;
    };
    const horaDesdeTextoSim = (texto) => {
      const n = limpio(texto);
      const m = n.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
      if (!m) return null;
      let h = Number(m[1]);
      const min = m[2] ? Number(m[2]) : 0;
      if (m[3] === 'pm' && h < 12) h += 12;
      if (m[3] === 'am' && h === 12) h = 0;
      if ((n.includes('tarde') || n.includes('noche')) && h < 12) h += 12;
      if (h < 0 || h > 23 || min < 0 || min > 59) return null;
      return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    };
    const espaciosSim = async (fechaISO, duracion) => {
      const bloques = bloquesDelDiaSim(fechaISO);
      if (!bloques.length) return [];
      const [y, mo, d] = fechaISO.split('-').map(Number);
      const siguiente = new Date(Date.UTC(y, mo - 1, d) + 86400000).toISOString().slice(0, 10);
      const { data: citasDia } = await supabase.from('citas')
        .select('fecha, servicio_id')
        .eq('clinica_id', clinicaId)
        .in('estado', ['pendiente', 'confirmado'])
        .gte('fecha', `${fechaISO}T00:00:00-06:00`)
        .lt('fecha', `${siguiente}T00:00:00-06:00`);
      const citas = citasDia || [];
      const prueba = citasPrueba.filter((c) => c.fecha === fechaISO);
      if (citas.length + prueba.length >= maxSim) return [];
      const durDe = (id) => {
        const sv = listaServicios.find((x) => x.id === id);
        return sv ? (sv.duracion_minutos || 30) : 30;
      };
      const rangos = citas.map((c) => {
        const partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(c.fecha));
        const ini = (Number(partes.find((p) => p.type === 'hour')?.value || 0) % 24) * 60 +
          Number(partes.find((p) => p.type === 'minute')?.value || 0);
        return { ini, fin: ini + durDe(c.servicio_id) };
      }).concat(prueba.map((c) => ({ ini: c.ini, fin: c.fin })));
      const hoyISO = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
      const ahoraMin = (() => {
        const partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
        return (Number(partes.find((p) => p.type === 'hour')?.value || 0) % 24) * 60 +
          Number(partes.find((p) => p.type === 'minute')?.value || 0);
      })();
      const libres = [];
      for (const bloque of bloques) {
        const delBloque = [];
        for (let ini = aMinSim(bloque.abre); ini + duracion <= aMinSim(bloque.cierra); ini += 30) {
          if (fechaISO === hoyISO && ini <= ahoraMin) continue;
          const choca = rangos.some((o) => ini < o.fin + descansoSim && ini + duracion + descansoSim > o.ini);
          if (!choca) delBloque.push(aHHMMSim(ini));
        }
        libres.push(...delBloque.slice(0, 4));
      }
      return libres.sort();
    };
    const textoEspaciosSim = async (fechaISO, duracion) => {
      const bloques = bloquesDelDiaSim(fechaISO);
      if (bloques.length < 2) {
        const espacios = await espaciosSim(fechaISO, duracion);
        return espacios.map(hora12Sim).join(', ');
      }
      // Con dos turnos se agrupa: Mañana / Tarde, 4 por turno.
      const partes = [];
      for (let i = 0; i < bloques.length; i++) {
        const todos = await espaciosSim(fechaISO, duracion);
        const enBloque = todos.filter((h) => {
          const ini = aMinSim(h);
          return ini >= aMinSim(bloques[i].abre) && ini < aMinSim(bloques[i].cierra);
        }).slice(0, 4);
        if (enBloque.length) partes.push(`${i === 0 ? 'Mañana' : 'Tarde'}: ${enBloque.map(hora12Sim).join(', ')}`);
      }
      return partes.join('. ');
    };
    const calcularTramosSim = async (fechaISO, duracion) => {
      const bloques = bloquesDelDiaSim(fechaISO);
      if (!bloques.length) return { porBloque: [], total: 0 };
      const [y, mo, d] = fechaISO.split('-').map(Number);
      const siguiente = new Date(Date.UTC(y, mo - 1, d) + 86400000).toISOString().slice(0, 10);
      const { data: citasDia } = await supabase.from('citas')
        .select('fecha, servicio_id')
        .eq('clinica_id', clinicaId)
        .in('estado', ['pendiente', 'confirmado'])
        .gte('fecha', `${fechaISO}T00:00:00-06:00`)
        .lt('fecha', `${siguiente}T00:00:00-06:00`);
      const citas = citasDia || [];
      const prueba = citasPrueba.filter((c) => c.fecha === fechaISO);
      if (citas.length + prueba.length >= maxSim) return { porBloque: [], total: 0 };
      const durDe = (id) => {
        const sv = listaServicios.find((x) => x.id === id);
        return sv ? (sv.duracion_minutos || 30) : 30;
      };
      const rangos = citas.map((c) => {
        const partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(c.fecha));
        const ini = (Number(partes.find((p) => p.type === 'hour')?.value || 0) % 24) * 60 +
          Number(partes.find((p) => p.type === 'minute')?.value || 0);
        return { ini, fin: ini + durDe(c.servicio_id) };
      }).concat(prueba.map((c) => ({ ini: c.ini, fin: c.fin })));
      const hoyISO = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
      const ahoraMin = (() => {
        const partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
        return (Number(partes.find((p) => p.type === 'hour')?.value || 0) % 24) * 60 +
          Number(partes.find((p) => p.type === 'minute')?.value || 0);
      })();
      const porBloque = bloques.map((bloque) => {
        const abre = aMinSim(bloque.abre); const cierra = aMinSim(bloque.cierra);
        const ocup = rangos
          .map((o) => ({ ini: o.ini - descansoSim, fin: o.fin + descansoSim }))
          .filter((o) => o.fin > abre && o.ini < cierra)
          .sort((a, b) => a.ini - b.ini);
        const tramos = [];
        let cursor = fechaISO === hoyISO ? Math.max(abre, ahoraMin) : abre;
        const libre = (desde, hasta) => {
          if (hasta - duracion >= desde) tramos.push({ desde, hasta: hasta - duracion });
        };
        for (const o of ocup) {
          if (o.ini > cursor) libre(cursor, Math.min(o.ini, cierra));
          cursor = Math.max(cursor, o.fin);
        }
        if (cursor < cierra) libre(cursor, cierra);
        return { etiqueta: abre < 12 * 60 ? 'mañana' : 'tarde', tramos };
      });
      return { porBloque, total: porBloque.reduce((n, b) => n + b.tramos.length, 0) };
    };
    const textoTramosSim = async (fechaISO, duracion) => {
      const { porBloque } = await calcularTramosSim(fechaISO, duracion);
      const conTramos = porBloque.filter((b) => b.tramos.length);
      const lista = (b) => b.tramos
        .map((t) => t.desde === t.hasta ? hora12Sim(aHHMMSim(t.desde)) : `de ${hora12Sim(aHHMMSim(t.desde))} a ${hora12Sim(aHHMMSim(t.hasta))}`)
        .join(', o ');
      if (conTramos.length > 1) {
        return conTramos.map((b, i) => i === 0
          ? ` en la ${b.etiqueta}: puedes empezar ${lista(b)}`
          : `En la ${b.etiqueta}: ${lista(b)}`).join('. ');
      }
      if (conTramos.length === 1) {
        return conTramos[0].etiqueta === 'tarde'
          ? ` en la tarde: puedes empezar ${lista(conTramos[0])}`
          : `: puedes empezar ${lista(conTramos[0])}`;
      }
      return '';
    };
    const horaLibreSim = async (fechaISO, hora, duracion) => {
      const bloques = bloquesDelDiaSim(fechaISO);
      const ini = aMinSim(hora);
      if (!bloques.some((b) => ini >= aMinSim(b.abre) && ini + duracion <= aMinSim(b.cierra))) return false;
      const [y, mo, d] = fechaISO.split('-').map(Number);
      const siguiente = new Date(Date.UTC(y, mo - 1, d) + 86400000).toISOString().slice(0, 10);
      const { data: citasDia } = await supabase.from('citas')
        .select('fecha, servicio_id')
        .eq('clinica_id', clinicaId)
        .in('estado', ['pendiente', 'confirmado'])
        .gte('fecha', `${fechaISO}T00:00:00-06:00`)
        .lt('fecha', `${siguiente}T00:00:00-06:00`);
      const citas = citasDia || [];
      const prueba = citasPrueba.filter((c) => c.fecha === fechaISO);
      if (citas.length + prueba.length >= maxSim) return false;
      if (prueba.some((c) => ini < c.fin + descansoSim && ini + duracion + descansoSim > c.ini)) return false;
      const durDe = (id) => {
        const sv = listaServicios.find((x) => x.id === id);
        return sv ? (sv.duracion_minutos || 30) : 30;
      };
      return !citas.some((c) => {
        const partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(c.fecha));
        const ci = (Number(partes.find((p) => p.type === 'hour')?.value || 0) % 24) * 60 +
          Number(partes.find((p) => p.type === 'minute')?.value || 0);
        const cf = ci + durDe(c.servicio_id);
        return ini < cf + descansoSim && ini + duracion + descansoSim > ci;
      });
    };

    const horaCombinadaSim = (texto) => {
      const n = limpio(texto);
      const arma = (h, min, marca) => {
        if (marca === 'pm' && h < 12) h += 12;
        if (marca === 'am' && h === 12) h = 0;
        if (h < 0 || h > 23 || min < 0 || min > 59) return null;
        return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      };
      let m = n.match(/a las?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
      if (m) return arma(parseInt(m[1], 10), m[2] ? parseInt(m[2], 10) : 0, m[3]);
      m = n.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/);
      if (m) return arma(parseInt(m[1], 10), m[2] ? parseInt(m[2], 10) : 0, m[3]);
      m = n.match(/(\d{1,2}):(\d{2})/);
      if (m) return arma(parseInt(m[1], 10), parseInt(m[2], 10), null);
      m = n.match(/(\d{1,2})\s+de la (tarde|manana|noche)/);
      if (m) return arma(parseInt(m[1], 10), 0, m[2] === 'manana' ? 'am' : 'pm');
      return null;
    };
    const preguntaDiaSim = (servicio) =>
      `${servicio ? `Perfecto, ${servicio}. ` : ''}¿Qué día te queda bien? Escríbelo como prefieras: "el lunes", "mañana" o una fecha como "24 de diciembre". Y si ya sabes la hora, dímela de una vez: "el lunes a las 11".`;
    const finalizarSim = (hora) => {
      paso = 'inicio';
      const dur = datos.duracion || 30;
      citasPrueba.push({ fecha: datos.fecha, ini: aMinSim(hora), fin: aMinSim(hora) + dur });
      const queCita = datos.servicio
        ? `Tu cita de ${datos.servicio} quedó para el ${fechaBonitaSim(datos.fecha)} a las ${hora}.`
        : `Tu cita quedó para el ${fechaBonitaSim(datos.fecha)} a las ${hora}.`;
      return `Listo, ${datos.nombre}. ${queCita}` +
        (direccionConsultorio ? ` Te esperamos en ${direccionConsultorio}.` : '') +
        ' Te vamos a mandar recordatorios por WhatsApp.\n\n' +
        '(En esta prueba no se guardó ninguna cita, pero este espacio ya cuenta como ocupado si pruebas otra cita aquí mismo. Escribe ' + palabraClave + ' para probar otra vez.)';
    };

    const responder = async (texto) => {
      const t = texto.toLowerCase();
      if (pideHumanoSim(t)) { paso = 'inicio'; return await mensajeLlamarSim(); }
      if (paso === 'inicio') {
        if (t.includes('cita') || t.includes('hola')) {
          paso = 'nombre';
          return mapaPreguntas['registro_nombre'] ||
            `¡Hola! Te saludamos de ${nombreConsultorio}. Te ayudo a agendar tu cita en unos pocos mensajes. Para empezar, ¿me dices tu nombre completo?`;
        }
        if (t.trim() === 'ya' || t.includes('gracias') || t.includes('todo bien') || t.includes('es todo') ||
            t.includes('nada mas') || t.includes('ya quedo')) {
          return '¡Con gusto! Cuando nos necesites, aquí estamos. Escríbenos ' + palabraClave + ' y agendamos.';
        }
        return 'Escribe ' + palabraClave + ' para empezar.';
      }
      if (paso === 'nombre') {
        // La palabra clave NO es un nombre: si la escribe otra vez
        // en este paso, se le vuelve a pedir su nombre, en simple.
        const clavesSim = (conf?.palabras_clave || 'QUIERO CITA')
          .split(',').map((p) => limpio(p)).filter(Boolean);
        if (clavesSim.includes(limpio(texto)) || limpio(texto) === 'hola') {
          return 'Esa es la palabra para empezar. Para agendarte, ¿me dices tu nombre completo?';
        }
        datos.nombre = texto;
        if (listaServicios.length > 0) {
          datos.pagina = 1; paso = 'servicio';
          return `Gracias, ${texto}. ¿Qué servicio necesitas? Responde con el número:\n${catalogo(1).texto}`;
        }
        paso = 'motivo';
        return `Gracias, ${texto}. ${mapaPreguntas['registro_motivo'] || '¿Qué necesitas: te duele algo o es una revisión?'}`;
      }
      if (paso === 'servicio') {
        const cat = catalogo(datos.pagina || 1);
        const n = parseInt(texto.trim(), 10);
        const numeroVerMas = cat.desde + cat.visibles + 1;
        if (cat.hayMas && (n === numeroVerMas || t.includes('ver mas') || t.includes('mas servicios'))) {
          datos.pagina = cat.pagina + 1;
          return `Estos son los demás servicios:\n${catalogo(datos.pagina).texto}\nResponde con el número de tu servicio.`;
        }
        if (Number.isInteger(n) && n >= 1 && n <= cat.total) {
          datos.servicio = listaServicios[n - 1].nombre;
          datos.duracion = listaServicios[n - 1].duracion_minutos || 30; paso = 'dia';
          return preguntaDiaSim(datos.servicio);
        }
        if (!cat.hayMas && n === cat.total + 1) {
          paso = 'otro';
          return 'Claro, cuéntame: ¿qué necesitas?';
        }
        const porNombre = listaServicios.find((sv) =>
          limpio(sv.nombre).split(' ').some((w) => w.length > 4 && limpio(texto).includes(w)));
        if (porNombre) {
          datos.servicio = porNombre.nombre;
          datos.duracion = porNombre.duracion_minutos || 30; paso = 'dia';
          return preguntaDiaSim(datos.servicio);
        }
        return `Creo que no te entendí. ¿Qué servicio necesitas? Responde con el número:\n${cat.texto}`;
      }
      if (paso === 'otro') {
        datos.motivo = texto;
        if (t.includes('dolor') || t.includes('duele') || t.includes('molestia') || t.includes('muela')) {
          paso = 'tiempo';
          return mapaPreguntas['registro_tiempo'] || '¿Desde cuándo te molesta?';
        }
        paso = 'dia';
        return preguntaDiaSim(null);
      }
      if (paso === 'tiempo') {
        paso = 'preocupacion';
        return mapaPreguntas['registro_preocupacion'] || '¿Te preocupa que empeore o que después te salga más caro?';
      }
      if (paso === 'preocupacion' || paso === 'motivo') {
        if (paso === 'motivo') datos.motivo = texto;
        paso = 'dia';
        return preguntaDiaSim(datos.servicio || null);
      }
      if (paso === 'cita') {
        // Pruebas viejas a mitad de camino: se sigue en el día.
        paso = 'dia';
        return preguntaDiaSim(datos.servicio || null);
      }
      if (paso === 'dia') {
        if (!hayAgendaSim) {
          datos.dia = texto; paso = 'hora';
          return `Perfecto, ${texto}. ¿A qué hora te queda bien?` +
            (horariosConsultorio ? ` Atendemos ${horariosConsultorio}.` : '');
        }
        const fecha = fechaDesdeTextoSim(texto);
        if (!fecha) return 'Creo que no te entendí. Sigamos con tu cita: ¿qué día te queda bien? Escríbelo así: "el lunes", "mañana" o "24 de diciembre".';
        datos.fecha = fecha;
        const dur = datos.duracion || 30;
        if (!bloquesDelDiaSim(fecha).length) {
          return `Ese día no atendemos.${horariosConsultorio ? ` Atendemos ${horariosConsultorio}.` : ''} ¿Qué otro día te queda bien?`;
        }
        const horaComb = horaCombinadaSim(texto);
        if (horaComb) {
          if (await horaLibreSim(fecha, horaComb, dur)) return finalizarSim(horaComb);
          const tr = await calcularTramosSim(fecha, dur);
          if (tr.total) {
            paso = 'espacio';
            return `Esa hora ya está ocupada. El ${fechaBonitaSim(fecha)} tengo espacio${await textoTramosSim(fecha, dur)}. ¿A qué hora te queda bien?`;
          }
          return `Esa hora ya está ocupada y el ${fechaBonitaSim(fecha)} quedó lleno. ¿Qué otro día te queda bien?`;
        }
        const tramos = await calcularTramosSim(fecha, dur);
        if (!tramos.total) {
          return `El ${fechaBonitaSim(fecha)} ya está lleno. ¿Qué otro día te queda bien?`;
        }
        paso = 'espacio';
        return `Perfecto, el ${fechaBonitaSim(fecha)}. ${datos.servicio ? `Para tu ${datos.servicio} tengo` : 'Tengo'} espacio${await textoTramosSim(fecha, dur)}. ¿A qué hora te queda bien?`;
      }
      if (paso === 'espacio') {
        const hora = horaDesdeTextoSim(texto);
        const dur = datos.duracion || 30;
        if (!hora) return 'Creo que no te entendí la hora. Escríbela así: "a las 12" o "4:30 pm".';
        if (!(await horaLibreSim(datos.fecha, hora, dur))) {
          const tramos = await calcularTramosSim(datos.fecha, dur);
          if (tramos.total) {
            return `Esa hora ya está ocupada. El ${fechaBonitaSim(datos.fecha)} tengo espacio${await textoTramosSim(datos.fecha, dur)}. ¿A qué hora te queda bien?`;
          }
          paso = 'dia';
          return `Esa hora ya está ocupada y el ${fechaBonitaSim(datos.fecha)} quedó lleno. ¿Qué otro día te queda bien?`;
        }
        return finalizarSim(hora);
      }
      if (paso === 'hora') {
        paso = 'inicio';
        const queCita = datos.servicio
          ? `Tu cita de ${datos.servicio} quedó para ${datos.dia} a las ${texto}.`
          : `Tu cita quedó para ${datos.dia} a las ${texto}.`;
        return `Listo, ${datos.nombre}. ${queCita}` +
          (direccionConsultorio ? ` Te esperamos en ${direccionConsultorio}.` : '') +
          ' Te vamos a mandar recordatorios por WhatsApp.\n\n' +
          '(En esta prueba no se guardó ninguna cita. Escribe ' + palabraClave + ' para probar otra vez.)';
      }
      return 'Escribe ' + palabraClave + ' para empezar.';
    };
    const enviarSim = async () => {
      const texto = input.value.trim();
      if (!texto) return;
      burbujaSim(texto, true);
      input.value = '';
      const respuesta = await responder(texto);
      setTimeout(() => burbujaSim(respuesta, false), 350);
    };
    document.getElementById('bw-sim-enviar').onclick = enviarSim;
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviarSim(); });
    document.getElementById('bw-sim-reiniciar').onclick = reiniciar;
    reiniciar();
}
