// Clínica actual: cada dentista solo ve y toca los datos de SU clínica.
// Todos los módulos usan obtenerClinicaId() para filtrar por clinica_id.
import { supabase } from './config.js';

let clinicaIdCache = null;

export async function obtenerClinicaId() {
  if (clinicaIdCache) return clinicaIdCache;
  const { data: { session } } = await supabase.auth.getSession();
  const user = session && session.user;
  if (!user) return null;
  const { data, error } = await supabase
    .from('clinicas')
    .select('id')
    .eq('auth_user_id', user.id)
    .maybeSingle();
  if (error || !data) return null;
  clinicaIdCache = data.id;
  return clinicaIdCache;
}

export function limpiarClinicaId() {
  clinicaIdCache = null;
}
