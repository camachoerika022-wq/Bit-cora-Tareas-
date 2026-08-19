import { createClient } from "@supabase/supabase-js";

// Estos dos valores se configuran como variables de entorno en Vercel
// (ver la guía DEPLOY.md). Nunca pongas aquí la "service_role key",
// solo la "anon public key" — esa sí está pensada para usarse en el navegador.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
