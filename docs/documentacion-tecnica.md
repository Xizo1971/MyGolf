# MyGolf · Documentación técnica

*Borrador inicial · 15 de noviembre de 2026 · repositorio `Xizo1971/MyGolf` · dominio `aprende-golf.com`*

Etiquetas: **[Certeza]** comprobado · **[Probable]** inferencia sólida · **No puedo confirmar** cuando no se ha podido verificar.

Toma como referencia el stack de Naipera (`Xizo1971/Juegos_cartas`), quitando lo que aquí no se necesita y evitando su deuda técnica.

## 1. Stack

| Pieza | Tecnología | Igual que Naipera |
|---|---|---|
| Lenguaje | TypeScript **con comprobación de tipos también en la interfaz** (`@types/react` instalado) | No: Naipera no comprueba la interfaz |
| Interfaz | React 19, CSS propio, SVG propio | Sí |
| Empaquetado, pruebas y servidor local | Bun | Sí |
| Producción | Cloudflare Workers + Static Assets | Sí, pero **sin Durable Objects** (no hay multijugador) |
| Base de datos y autenticación | Supabase, proyecto **nuevo**, API REST sin librerías cliente, RLS en todas las tablas | Sí |
| Vídeo (fase 2) | Cloudflare R2, almacenamiento temporal | Nuevo |
| IA | API de Claude con la clave de cada usuario; MediaPipe en el dispositivo (fase 2) | Nuevo |
| Apps (futuro) | Capacitor | Previsto en ambos |
| Pruebas de navegador | Playwright **dentro del repositorio** | No: en Naipera no están en el repo |
| Compilación | La hace Cloudflare; `public/` compilado **no** se sube al repo | No: Naipera sube `public/` |

## 2. Datos verificados para decidir

- [Certeza] La organización de Supabase está en el plan **Pro** (consultado el 15/11/2026). Proyectos activos: «Juegos de cartas» y «TOC TT»; «CCPM Project Manager» está inactivo.
- [Certeza] En Pro, el límite por fichero de Supabase Storage se puede subir hasta 500 GB (docs de Supabase, «Storage file limits»).
- [Certeza] Cloudflare limita el cuerpo de las peticiones a 100 MB en los planes Free y Pro (docs de Cloudflare Workers, «Limits»): los vídeos no deben pasar por el Worker.
- [Certeza] La API de Claude admite imágenes, no vídeo: el análisis se hace con fotogramas.
- **No puedo confirmar** cuánto cuesta al mes un proyecto adicional en Supabase Pro: hay que mirarlo en el panel de facturación antes de crearlo.

## 3. Decisiones (15/11/2026)

- **Clave de Claude:** cada usuario la guarda en sus ajustes. Se envía una vez al Worker, que la cifra (AES-GCM con una clave maestra que es un secreto del Worker) y guarda solo el texto cifrado en Supabase. El navegador nunca vuelve a recibirla completa (solo los 4 últimos caracteres). Las llamadas a Claude las hace el Worker.
- **Suscripción de Claude en lugar de API:** no. [Certeza] La documentación de Claude Code («Legal and compliance») dice que Anthropic no permite a desarrolladores de terceros ofrecer el inicio de sesión de Claude.ai en sus aplicaciones ni enviar peticiones con credenciales de los planes Free, Pro, Max o Ultra en nombre de sus usuarios, y que quien construya productos debe usar una clave de API de Claude Console. Se usa una clave de API por usuario.
- **Dominio:** `aprende-golf.com` está en Cloudflare; se conecta al Worker como dominio propio.
- **Supabase:** proyecto nuevo; Miguel revisa el coste antes de crearlo.
- **Diseño:** «Libreta del caddie». Tipografías Barlow Condensed (títulos y números), Barlow (texto) y Caveat (notas a mano); papel `#F1ECDD`, tinta `#1E2B23`, calle `#2E6B3C`, bandera `#D9541E` (texto en `#B8441A`), arena `#E4D3A2`, agua `#3C7FA6`. En la libreta de clases se usan los símbolos de la tarjeta de juego: círculo = salió bien, cuadrado = me costó.

## 4. Estructura del repositorio (0.2.0)

```
build.ts                 Compila static/ + src/main.tsx → public/ (no se sube al repo)
wrangler.jsonc           Worker «mygolf», Static Assets, dominio aprende-golf.com
worker/index.ts          Worker: /api/salud; el resto lo sirve Static Assets
server/dev.ts            Servidor local (http://localhost:8788)
static/                  index.html, estilo.css, icono.svg, manifest.webmanifest
src/main.tsx             Arranque y rutas por almohadilla (#/, #/hoyo/N, #/ajustes…)
src/i18n/t.ts            tx(): textos de la interfaz (español = clave)
src/curso/               Curso: tipos, programa en 3 niveles y contenido/es/principiante.ts
src/figuras/             Dibujos del curso (18): SVG 2D y figuras 3D (tres.tsx), con versión para zurdos
src/tres/                Motor 3D propio sin dependencias: motor.ts, Visor3D.tsx, maniqui.ts, manos.ts
src/ui/                  Pantallas: Recorrido, HoyoPantalla, Ajustes, Nav
tests/                   bun test: curso, dibujos, motor 3D y sello de versión
scripts/capturas.ts      Captura cada dibujo 2D en capturas/ para revisarlo
scripts/vistas3d.tsx     Captura las vistas de las figuras 3D
```

## 5. El curso

- **Hoyo = lección; golpe = paso; par = número de golpes.** Cada hoyo tiene objetivo, golpes (texto, dibujo, nota del caddie, ejercicio), preguntas de green con explicación y fuentes.
- **Tres niveles (0.2.0, a petición de Miguel):** en las clases se tarda meses en salir al campo, así que el curso empieza por la técnica.
  - **Principiante · Campo de prácticas (15 hoyos):** todo lo necesario antes de salir al campo. Grip, postura, alineación, putt, chip, pitch, swing, impacto; los palos, el driver, el búnker y las nociones del campo van al final. Escritos los 15 (0.2.6). Los hoyos 9–11, 13 y 14 aún no tienen figuras propias del swing.
  - **Intermedio · En el campo (9):** reglas que se usan jugando, rutina, estrategia, cuestas, rough, viento, primera vuelta, hándicap. Sin escribir.
  - **Avanzado · Afinar (9):** efectos, altura, distancias con wedges, greens difíciles, presión, juego mental, práctica con objetivo, estadísticas. Sin escribir.
  - Identificador de hoyo `<nivel>-<n>`; rutas `#/nivel/<nivel>` y `#/hoyo/<nivel>/<n>`. Programa en `src/curso/programa.ts`.
- **Figuras 3D:** maniquí de madera y manos que se giran arrastrando, con vistas fijas (detrás de la línea, de frente, en diagonal, desde arriba; en el grip: de frente, como lo ves tú, desde el objetivo, desde atrás). Notas que se pueden ocultar. Para zurdos se refleja el mundo. Motor propio porque no hay dependencias 3D instaladas: esferas y cápsulas proyectadas en perspectiva, pintadas de lejos a cerca, con contorno de tinta.
  - Ejes: +x hacia el objetivo, +y arriba, +z del jugador hacia la bola.
- **Ilustraciones de Gemini (0.2.1):** maniquí de madera a tinta y acuarela, sin texto y con fondo crema liso; las notas las pinta la app encima (`src/figuras/ilustradas.tsx`) y el botón «↻ Girar en 3D» cambia a la figura 3D. Original en `arte/originales/`; `python3 arte/procesar.py original salida.webp x0 y0 x1 y1` recorta y equilibra el blanco (el papel queda blanco) y la app pinta la imagen con `mix-blend-mode: multiply`. Para zurdos se refleja. Hechas: `postura-lateral` (hoyo 4) y `putt-frente` (hoyo 6, golpe 2).
  - (0.2.3) El maniquí 3D imita al de la ilustración: cintura estrecha, cabeza de huevo en la línea de la espalda, articulaciones de bola, manos de madera, contorno fino marrón y acabado `acuarela` (un degradado por pieza con `objectBoundingBox`; las piezas largas van en `grupo` para que el troceado no se note).
  - (0.2.4) Putt y chip en 3D (`src/tres/poses.ts`: postura a partir de parámetros; `golpes.ts`: escenas). «▶ Ver el golpe» anima el triángulo de hombros, brazos y palo girándolo alrededor de la columna (`girarTriangulo`); el visor recibe un `encuadre` fijo para que la cámara no baile. Las notas que se pisan se recolocan solas (`colocarNotas`). Sustituyen a los dibujos 2D `pendulo` y `chip-postura`.
  - (0.2.6) Filtro `ilus` en el visor (escenas `acuarela`): trazo que tiembla un poco (feTurbulence + feDisplacementMap) y manchas suaves de acuarela, con semilla fija. El chip se queda sin ilustración de Gemini: en dos intentos puso la bola adelantada y las manos por detrás.
  - (0.2.7) El swing en 3D (`poseSwing` en poses.ts): la postura se mueve con mandos (giro de hombros alrededor de la columna, brazos que suben sobre la línea de hombros, bisagra y rodado de muñecas, caderas, desplazamiento, enderezar la espalda y piernas del final). Los momentos clave (`momentos` en golpes.ts) se ajustaron buscando parámetros con objetivos medibles: arriba, palo paralelo a la línea del objetivo; a las 9, brazo horizontal y palo vertical. Figuras `medio-swing-3d` (hoyo 9), `swing-3d` (hoyo 10) e `impacto-3d` (hoyo 11): botones para parar en cada momento con sus notas y «▶ Ver el golpe».
  - Limitación conocida: la vista «como lo ves tú» del grip se lee peor por el escorzo; por eso la vista por defecto es «de frente».
- **Todo hoyo nace con `revisadoPorProfe: false`** y la lección lo avisa. Lo técnico (grip, postura, chip…) es enseñanza estándar, pero debe validarlo el profesor de Miguel antes de darlo por bueno.
- Datos de reglas comprobados (15/11/2026) contra The R&A, la USGA y prensa especializada; las fuentes van en cada hoyo.
- La regla del 12 del chip: las fuentes coinciden en PW 1:2, 9 1:3, 7 1:5, pero **no** en los wedges más abiertos; por eso el dibujo solo usa esos tres palos.
- Dibujos: `FIGURAS` en `src/figuras/index.ts`; `porMano: true` si cambian para zurdos (se reflejan y los textos se recolocan, no se invierten). Cada dibujo lleva `aria-label` descriptivo.
- El progreso (hoyos terminados) y la mano se guardan en `localStorage` (`mygolf.curso.v2`, `mygolf.mano`, `mygolf.nivel`) hasta que haya cuentas.

## 6. Desarrollo, pruebas y despliegue

```
bun install
bun run dev        # compila y sirve http://localhost:8788
bun test           # 97 pruebas
bun run typecheck  # tsc (necesita bun install: incluye @types/react)
bun run capturas   # PNG de cada dibujo en capturas/
```

- **Despliegue automático (funcionando desde el 16/11/2026):** cada push a `main` compila y publica en aprende-golf.com.
  - Worker `mygolf` → Settings → Builds: repo `Xizo1971/MyGolf`, rama `main`, compilación `bun install && bun run build`, despliegue `npx wrangler deploy`, carpeta `/`.
  - Variables de compilación: `BUN_VERSION=1.4.4` y `SKIP_DEPENDENCY_INSTALL=true`.
  - La app de Cloudflare en GitHub necesita acceso al repo MyGolf (github.com/settings/installations); sin él, el panel avisa de «This project is disconnected from your Git account».
  - Token de compilación: se reutiliza el de Naipera (`juegos-cartas build token`).
  - Para publicar a mano en caso de emergencia: `bun run build && npx wrangler deploy`.
- **Limitaciones de la 0.1.0:**
  - `bun.lock` y `typecheck` se comprobaron el 15/11/2026 en el Mac de Miguel (sin errores).
  - Las fuentes salen de Google Fonts; para la PWA sin conexión habrá que alojarlas en el propio sitio (licencia OFL).

## 7. Sello de versión

- Cada compilación lleva un **sello**: versión de `package.json`, commit (7 caracteres) y fecha. En Cloudflare el commit sale de `WORKERS_CI_COMMIT_SHA`; en local, de git (con `+local` si hay cambios sin subir).
- Se ve en **tres sitios**: al pie de todas las pantallas («MyGolf v0.1.1 · a1b2c3d · 16/11/2026 10:20», hora de Madrid), en `/version.json` y en `/api/salud`.
- Si el sello de la app abierta no coincide con `/version.json` (navegador o app instalada con una copia vieja), la app muestra «Hay una versión más nueva… Toca para recargar».
- **Norma:** subir la versión de `package.json` en cada entrega (0.1.1 = sello de versión; 0.2.0 = tres niveles y figuras 3D; 0.3.0 = cuentas, libreta y caddie).

## Cuentas, Libreta y Caddie (0.3.0)

- **Base de datos (provisional):** MyGolf usa el proyecto de Supabase de Naipera («Juegos de cartas», `dxdclwfktzkbgepqinie`) hasta tener uno propio. Sus tablas llevan el prefijo `golf_` (migración `mygolf_inicial`):
  - `golf_miembros`: lista cerrada de cuentas con acceso. Se añaden a mano (SQL). La función `golf_es_miembro()` lo comprueba.
  - `golf_clases`: la Libreta (fecha, tema, qué trabajamos, qué practicar).
  - `golf_ajustes`: la clave de Claude **cifrada por el Worker** y sus 4 últimos caracteres.
  - RLS: cada uno solo ve y escribe lo suyo, y solo si es miembro; `anon` no tiene permisos. Probado en la base real con una transacción que se deshace.
  - Las cuentas son las de Naipera (correo y contraseña). MyGolf no permite crear cuentas: un alta nueva crearía también un perfil de Naipera (disparador `al_crear_usuario`).
- **App:** cliente mínimo sin dependencias (`src/datos/sesion.ts`): entrar, renovar el token, salir, REST y llamadas al Worker. Pantallas `Cuenta.tsx` (entrar y puerta de acceso), `Secciones.tsx` (Ajustes), `Libreta.tsx` y `Caddie.tsx`.
- **Worker:** solo donde hace falta un secreto, y siempre con el token del usuario (RLS se aplica igual):
  - `POST /api/clave`: comprueba la forma de la clave y que Anthropic la acepta (listar modelos, gratis), la cifra con AES-GCM (secreto `CLAVE_CIFRADO`, id del usuario como dato asociado) y la guarda. `DELETE /api/clave` la borra.
  - `POST /api/caddie`: descifra la clave, lee las 8 últimas clases y llama a la API de Mensajes (`MODELO_CADDIE`, por defecto `claude-sonnet-5-5`). Modo `pregunta` o `plan` (plan de 7 días a partir de «a practicar»). La conversación vive en la pestaña (sessionStorage), no se guarda.
  - `/api/salud` dice si el secreto está configurado (`cifrado: true`).
- **Secreto:** `CLAVE_CIFRADO` = 32 bytes aleatorios en base64, en Cloudflare → Workers → mygolf → Settings → Variables and Secrets (tipo Secret). Si se cambia, las claves guardadas dejan de leerse y hay que volver a guardarlas.
- **Pruebas:** `tests/worker.test.ts` (cifrado, conversación y rutas con Supabase y Anthropic simulados). El E2E de las pantallas se hizo con Supabase simulado: desde el entorno de desarrollo no hay red a Supabase.

## Análisis de vídeo (0.4.0)

- Pantalla `#/video` (desde el Caddie). El vídeo **no se sube ni se guarda**: se abre en el navegador con una URL local, el usuario marca inicio y final del golpe y la app saca 12 fotogramas JPEG (lado largo 784 px, calidad 0,82) con un `<canvas>` (`src/video/fotogramas.ts`).
- Se ven antes de enviar («Esto es lo que verá el Caddie»). Viajan al Worker (`POST /api/swing`, máx. 12, 400 KB cada uno en base64) y de ahí a Claude como imágenes, cada una con su número y segundo. Nada se guarda; el texto del análisis se puede guardar en la Libreta.
- La API de Claude recibe imágenes, no vídeo. Coste: un token por bloque de 28×28 px → 441×784 = 448 tokens por fotograma, unos 5.400 por análisis; con Claude Sonnet 5.5 ($2/MTok de entrada, $10/MTok de salida) sale por unos 3 céntimos de dólar con una respuesta de unos 1.500 tokens, más lo que piense el modelo (cálculo, no medido).
- Claude Sonnet 5.5 piensa antes de responder (pensamiento adaptativo, activo por defecto) y ese pensamiento cuenta en `max_tokens`. Con 1.800 se gastaba entero pensando y la respuesta llegaba vacía (0.4.2); desde la 0.4.3: 16.000 para vídeo y plan, 8.000 para preguntas. El Worker registra `stop_reason` y el uso de tokens en los logs.
- Instrucciones al modelo (`worker/swing.ts`): qué se ve bien, como mucho dos correcciones con el fotograma donde se ven y un ejercicio, lo que no se puede juzgar con fotogramas, y que el profesor manda.
- (0.4.6) Cada punto y cada corrección empieza por `[confianza: alta|media|baja]`; una confianza baja no quita la corrección. La app lo pinta como ●●● / ●●○ / ●○○ con una leyenda (`Respuesta` en Caddie.tsx), también en los análisis guardados en la Libreta.
- (0.4.7) Se pueden pedir 12, 24 (por defecto) o 36 fotogramas; el Worker admite hasta 36. Por encima de 20 imágenes la API exige que ninguna pase de 2000 px (las nuestras tienen 784). El aviso de ventana larga pasa de 4 a 8 s. Con 36 fotos en 2,6 s queda una cada 0,07 s; un vídeo a 30 fps tiene un fotograma cada 0,033 s, así que pedir más no aportaría casi nada.
- Limitación: con pocas fotos y una ventana larga el impacto puede caer entre dos. Vídeos HEVC (iPhone) pueden no leerse en Chrome de escritorio sin el códec.

## Cualquier golpe (0.4.8)

- El análisis de vídeo sirve para putt, chip, pitch, búnker, swing completo y salida con driver (`GOLPES` en `worker/swing.ts`, cada uno con en qué fijarse y su hoyo del curso).
- «Qué golpe es»: por defecto «Que lo detecte el Caddie». Claude responde con una primera línea `GOLPE: <clave>`; si no está seguro, solo `GOLPE: desconocido` y el motivo. El Worker separa esa línea (`leerAnalisis`) y devuelve `{ golpe, texto }`. Con `desconocido`, la app pregunta qué golpe es y repite el análisis con las mismas fotos.
- Coste: si el Caddie no reconoce el golpe, se paga esa llamada más la repetición.

## Libreta: clases y análisis (0.4.4–0.4.5)

- `golf_clases.tipo`: `clase` (con el profesor) o `analisis` (análisis de vídeo guardado). El Caddie solo recibe como contexto las de tipo `clase`.
- En un análisis solo se pueden cambiar el tema y «qué tengo que practicar»; el texto y la fecha quedan como los dejó el Caddie. Lo impide también la base de datos (disparador `golf_clases_proteger`, migración `mygolf_proteger_analisis`), y el tipo de una nota no se puede cambiar.
- La Libreta enseña los análisis completos y con formato, con la hora en que se hicieron (`creado`), y las notas de clase completas con sus saltos de línea.

## 8. Pendiente

- Opinión de Miguel sobre las figuras 3D antes de extenderlas (chip y putt aún tienen el cuerpo en 2D).
- (Hecho en 0.2.8: `driver-3d`, hoyo 13, con tee y cabeza grande; `bunker-3d`, hoyo 14, con la arena y la marca de entrada a 5 cm.) Siguiente: el swing animado del driver y del búnker; después, intermedio y avanzado.
- Limitación del swing 3D: los codos no se doblan (en el final los brazos quedan algo estirados).
- Revisión de todo el contenido técnico por el profesor.
- Proyecto de Supabase propio para MyGolf (hoy comparte el de Naipera).
- Alojar las fuentes en el propio sitio.
