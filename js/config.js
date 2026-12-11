// Configuración de Supabase
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

const SUPABASE_URL = 'https://qftqcjwstwtgvdsqvpye.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_yrlxeN3_lHgp4ktz7IThow_PPBit0Yq';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
