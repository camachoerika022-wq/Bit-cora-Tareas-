# Desplegar tu Bitácora de Tareas con link propio

Al final de esta guía vas a tener una URL tipo `bitacora-tareas.vercel.app` que puedes compartir con cualquier persona, y todos van a ver y editar las mismas tareas en vivo.

## Paso 1 — Crear el proyecto en Supabase (base de datos compartida)

1. Entra a [supabase.com](https://supabase.com) → **Start your project** → crea una cuenta gratis.
2. **New project** → ponle un nombre (ej. `bitacora-tareas`) → elige una contraseña de base de datos (guárdala, no la vuelves a ver) → **Create new project**. Tarda uno o dos minutos en aprovisionar.
3. En el menú lateral, ve a **SQL Editor** → **New query**, pega esto y dale a **Run**:

```sql
create table tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text default '',
  priority text default 'media',
  status text default 'pendiente',
  origin text default 'otro',
  due_date date,
  assigned_by text default '',
  created_at timestamptz default now()
);

alter table tasks enable row level security;

create policy "Cualquiera con la anon key puede leer y escribir"
on tasks for all
using (true)
with check (true);
```

   **Nota de seguridad:** esta política deja que cualquiera con el link de tu app pueda leer y modificar las tareas — es la config más simple para un equipo pequeño de confianza. Si más adelante quieres login por persona, se puede endurecer con Supabase Auth; avísame cuando llegues ahí.

4. En el menú lateral izquierdo, entra a **Ajustes**. Ahí vas a necesitar dos páginas distintas:
   - En la sección **Integraciones**, haz clic en **API de datos** (tiene un ícono ↗) → ahí está el **Project URL**.
   - En la sección **Configuración**, haz clic en **Claves API** → ahí está la clave para el navegador.

   Sobre esa clave: Supabase la está migrando de nombre, así que puede aparecer como **anon public key** (formato antiguo, empieza con `eyJ...`) o como **publishable key** (formato nuevo, empieza con `sb_publishable_...`). Cualquiera de las dos sirve para `VITE_SUPABASE_ANON_KEY`; usa la que te muestre tu panel.

   **Nunca copies** la `service_role` (formato antiguo) ni la `secret key` (formato nuevo), aunque estén en esa misma página — esas son solo para el servidor, jamás para el navegador.

## Paso 2 — Conseguir una API key de Anthropic

1. Entra a [console.anthropic.com](https://console.anthropic.com) → **API Keys** → crea una nueva.
2. Guárdala, la vas a necesitar en el paso 4. Esta key sí es sensible — nunca la pegues en el código, solo en variables de entorno.

## Paso 3 — Subir el código a GitHub

1. Crea una cuenta gratis en [github.com](https://github.com) si no tienes.
2. **New repository** → nómbralo `bitacora-tareas` → **Create repository**.
3. En tu repo vacío, usa el botón **uploading an existing file** y arrastra **todos** los archivos y carpetas de este proyecto (`package.json`, `vite.config.js`, `index.html`, `tailwind.config.js`, `postcss.config.js`, la carpeta `src/`, la carpeta `api/`, `.gitignore`). Commit.

## Paso 4 — Desplegar en Vercel

1. Entra a [vercel.com](https://vercel.com) → regístrate con tu cuenta de GitHub (gratis).
2. **Add New → Project** → elige el repo `bitacora-tareas` → **Import**.
3. Antes de darle a Deploy, abre **Environment Variables** y agrega estas tres:

   | Nombre | Valor |
   |---|---|
   | `VITE_SUPABASE_URL` | el Project URL del paso 1 |
   | `VITE_SUPABASE_ANON_KEY` | el anon public key del paso 1 |
   | `ANTHROPIC_API_KEY` | la key del paso 2 |

4. Dale a **Deploy**. En un par de minutos te da una URL pública, algo como `https://bitacora-tareas.vercel.app`.

## Paso 5 — Compartir el acceso

Ese link ya es tu app real. Envíaselo a quien quieras que la use — no necesitan cuenta de Claude, Google ni nada, solo abrir el link. Todos ven y editan la misma lista de tareas en tiempo real.

## Si necesitas hacer cambios después

- Edita los archivos directo en GitHub (ícono de lápiz en cada archivo) o clona el repo a tu computador.
- Cada vez que subas un cambio (`commit`), Vercel vuelve a desplegar automáticamente — no hay que repetir estos pasos.

## Costos

Los tres servicios (Supabase, Vercel, GitHub) tienen un plan gratuito que sobra para este uso. La única variable es el consumo de la API de Anthropic al usar "Importar de reunión" — eso se cobra por uso, muy bajo costo para transcripciones normales; puedes revisar el consumo en console.anthropic.com.
