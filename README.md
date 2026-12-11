# Verana

Plataforma de las 82 casas de Residencial Verana (Huehuetenango) para reportar problemas, ver cuáles comparten más casas y decidirlos por votación. **Cada casa cuenta.**

- Todo se identifica por casa (`Casa E-11`), nunca por nombre de persona.
- Una casa, un voto. Se ve qué casas votaron, nunca qué votó cada una.
- Código abierto, para que cualquiera pueda revisar cómo se cuentan los votos.

> Estado: **paso 5 de la demo**. Hay entrada por código de casa, padrón para administración, el esquema completo con sus reglas de acceso y la página para reportar: mientras la casa escribe, ve problemas parecidos y puede sumarse con "A mí también"; la IA agrupa el reporte y quita nombres y números de casas. El ranking se actualiza en tiempo real. La junta ve qué casa hizo cada reporte, une y separa grupos, selecciona problemas y prepara las opciones de votación. Las casas comentan las opciones, votan con comprobante secreto y ven los resultados con la lista de comprobantes y la huella del cierre. Todo cambio queda en el registro público, que cualquier casa puede comprobar desde su teléfono.

## Cómo está hecho

| Parte | Herramienta |
|---|---|
| Aplicación | Next.js 16 (App Router), TypeScript, Tailwind CSS 4 |
| Base de datos y acceso | Supabase (Postgres con RLS y Auth) |
| IA para agrupar reportes | OpenAI `gpt-6-luna` (paso 2) |
| Diseño | Tokens del design system "Verana" en `design/tokens.json` |

El código está en inglés; el texto que ven las casas, en español y de usted.

## Primeros pasos

Necesita Node 22 o más reciente.

```bash
npm install
cp .env.example .env.local   # y complete los valores
npm run dev                   # http://localhost:3000
```

### En local

Con Docker abierto:

```bash
npx supabase start      # Supabase local; muestra la URL y las llaves para .env.local
npx supabase db reset   # migraciones + datos de ejemplo (supabase/seed.sql)
npm run dev
```

Los datos de ejemplo traen problemas de muestra, una cuenta de administración y códigos fijos para las casas E-11 y B-7 (de la junta); están al inicio de `supabase/seed.sql`. También traen el caso de demostración: ratificar los acuerdos 1 a 3 del acta del 25/11/2026. El acuerdo 1 (horario de la cancha) ya cerró y quedó decidido, el 2 (patinetas) está en votación y el 3 (parqueos a Q300) está en comentarios. Las fechas son relativas al momento del reset, así que la demo funciona cualquier día; E-11 y B-7 todavía no han votado ni comentado. Sin `OPENAI_API_KEY` los reportes se guardan igual, pero sin agruparse.

### Demo desde su computadora (ngrok)

Mientras no haya hosting pagado, la app se puede mostrar desde su computadora con [ngrok](https://ngrok.com) (cuenta gratuita, `ngrok config add-authtoken …` una vez). Con Supabase local corriendo:

```bash
npm run demo
```

Abre el túnel, construye la app con la dirección de ngrok (también para los QR de las tarjetas) y la sirve en el puerto 3100. La dirección sale en pantalla; Ctrl+C lo detiene todo. Mientras corre, cualquiera con la dirección llega a la app, y los códigos de E-11, B-7 y administración del seed son públicos: compártala solo con quien vea la demo y deténgala al terminar. La computadora tiene que quedar encendida y despierta. ngrok gratis muestra una advertencia la primera vez que alguien abre la dirección.

### Base de datos

Con la [CLI de Supabase](https://supabase.com/docs/guides/local-development) (ya viene en `devDependencies`):

```bash
npx supabase login
npx supabase link --project-ref <ref-del-proyecto>
npx supabase db push          # aplica supabase/migrations, incluidas las 82 casas
```

En el panel de Supabase, en **Authentication → Sign In / Providers**, desactive **Allow new users to sign up**: solo administración crea accesos.

### Crear la primera cuenta de administración

1. En **Authentication → Users**, cree un usuario con correo y contraseña.
2. En el **SQL Editor**:
   ```sql
   insert into public.staff_users (user_id)
   select id from auth.users where email = 'correo@de-administracion';
   ```
3. Entre en `/sign-in?staff=1`. En **Padrón** puede emitir la tarjeta de cada casa.

Para que una casa sea de la junta:

```sql
insert into public.board_members (house_id) select id from public.houses where code = 'B-7';
```

## Cómo entra una casa

Administración emite un código por casa, por ejemplo `E11-7KQ2-M9XD-4HPA`, y lo entrega impreso con un QR. El QR abre `/sign-in#c=…`: el código va después del `#`, así que el navegador nunca lo envía al servidor. Al emitir un código nuevo, el anterior deja de funcionar y la casa se desconecta de todos sus dispositivos. El código no se guarda en texto plano.

## Cómo se protege el voto

- `poll_participation` guarda **qué casas votaron**; `ballots` guarda **qué se votó**. No hay columna que los una, ni hora en ninguna de las dos.
- **Firmas ciegas (RFC 9474, RSABSSA-SHA384-PSS-Randomized).** Votar son dos peticiones:
  1. Con la sesión de la casa (`/api/polls/[id]/ballot`): el navegador genera un token al azar, lo "ciega" y lo manda a firmar. El servidor anota que la casa votó (`take_ballot()`) y firma sin poder ver el token. La opción no viaja en esta petición.
  2. Entre 2 y 6 segundos después, sin sesión ni cookies (`/api/ballots`, fuera de `proxy.ts`): el navegador manda el token, la firma, la opción y el comprobante. El servidor verifica la firma, gasta el token (`used_tokens`, por hash) y guarda el voto con `cast_blind_ballot()`, que solo puede llamar el servidor.
  La firma prueba que una casa con papeleta mandó ese voto, sin decir cuál. Un token sirve una sola vez, y nunca puede haber más votos que papeletas entregadas.
- Cada votación tiene su propia llave. La huella de la llave pública queda en el registro público, y el navegador se niega a votar si la llave que recibió no es esa: así el servidor no puede darle a cada casa una llave distinta para reconocerla.
- Los votos solo se pueden leer cuando la votación cerró, y en orden de comprobante. Al cerrar se publica una huella (SHA-256) de todos los comprobantes. El quórum cuenta los votos que llegaron.
- Al cerrar, cualquier casa puede descargar o compartir el **certificado** (PDF): resultado, casas que votaron, todos los comprobantes, la huella del cierre, la de la llave y la última del registro público. La junta lo manda al grupo de WhatsApp el mismo día; cada copia fuera de la app sirve para demostrar si algo cambió después.
- Las reglas (fecha de cierre, quórum, opciones) quedan fijas al abrir la votación.
- `audit_log` es un registro público encadenado: cada fila lleva el hash de la anterior y no se puede editar ni borrar. Nunca contiene votos. Cualquier casa puede comprobar la cadena desde `/log`.

Lo que las firmas no resuelven: quien administra el hospedaje ve la dirección IP y la hora de cada petición. Con pocas casas votando al mismo tiempo, las dos peticiones de una casa se pueden emparejar por IP u hora. La espera aleatoria solo ayuda cuando varias casas votan a la vez. La llave privada está en la base (tabla `poll_keys`, solo para el servidor), así que quien administra la base podría firmar papeletas, pero no más que las que quedaron sin usar: la base rechaza más votos que papeletas entregadas.

## Pruebas

```bash
npm test            # pruebas de las funciones de casas y códigos
npm run typecheck
npm run lint
npm run test:db     # migraciones + pruebas del esquema en un Postgres desechable
```

`npm run test:db` usa las variables estándar `PGHOST`, `PGPORT` y `PGUSER`; crea una base temporal, aplica las migraciones sobre un sustituto mínimo de Supabase (`supabase/tests/supabase_stub.sql`) y verifica, entre otras cosas, que una casa no pueda votar dos veces ni reportar a nombre de otra, que los votos no se vean antes del cierre y que el registro no se pueda alterar.

## Diseño

`design/tokens.json` viene del design system "Verana". `npm run tokens` (se corre solo antes de `dev` y `build`) genera `src/app/tokens.css` con los temas Día y Noche, que siguen el modo del teléfono.
