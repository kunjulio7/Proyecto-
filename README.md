# Panel de entrenamiento

Panel con tus entrenamientos, tu forma y tus carreras de Strava, pensado para verlo rápido en el móvil y orientado a llegar en el mejor estado a tu objetivo de la temporada.

- **Se actualiza solo** dos veces al día con GitHub Actions (y cuando lo lanzas a mano).
- **Tus datos van cifrados** (AES-256-GCM, PBKDF2 con 600.000 iteraciones) con una contraseña que solo tú conoces. El repositorio es público, pero en él solo hay código: los datos se descargan de Strava en cada actualización y se publican cifrados en GitHub Pages, nunca en el historial de git.
- **Sin dependencias ni servidor**: Node 24 en la Action y una web estática (d3 y las fuentes incluidos en `site/vendor`). Se puede instalar en el móvil como una app y abrir sin conexión.

## Puesta en marcha (una sola vez)

### 1. Crea tu app en Strava
1. Entra en <https://www.strava.com/settings/api>.
2. Rellena: nombre (p. ej. «Mi panel»), categoría «Visualizer», web `https://kunjulio7.github.io/Proyecto-/`.
3. En **Authorization Callback Domain** escribe: `kunjulio7.github.io`
4. Guarda. Anota el **Client ID** y el **Client Secret**.

### 2. Guarda los secretos en GitHub
En el repo: **Settings → Secrets and variables → Actions → New repository secret** (en «Repository secrets», no en «Environment»).

| Nombre | Valor |
|---|---|
| `STRAVA_CLIENT_ID` | el Client ID de Strava |
| `STRAVA_CLIENT_SECRET` | el Client Secret de Strava |
| `PANEL_PASSWORD` | la contraseña con la que abrirás el panel. Usa una frase larga (4–5 palabras): es lo único que protege tus datos |
| `PANEL_NOMBRE` | *(opcional)* el nombre que aparece arriba del panel; si no está, se usa el de Strava |
| `PANEL_CARRERAS` | *(opcional)* tu calendario de próximas carreras (ver abajo) |
| `PANEL_FTP` | *(opcional)* tus cambios de FTP con su fecha, para calcular bien la carga de cada época (ver abajo) |
| `PANEL_SEMANA` | *(opcional)* las horas que tienes cada día para el plan de entrenamiento (ver abajo) |

Los secretos opcionales viajan cifrados dentro de los datos del panel: no quedan en el código público.

### 3. Activa GitHub Pages
**Settings → Pages → Build and deployment → Source: GitHub Actions**.

### 4. Publica la web
**Actions → Actualizar panel → Run workflow**. La primera vez se publica sin datos.

### 5. Conecta Strava
1. Abre <https://kunjulio7.github.io/Proyecto-/conectar.html> y pulsa **Autorizar en Strava** (deja marcadas todas las casillas).
2. Copia el código que aparece.
3. **Actions → Conectar Strava → Run workflow**, pega el código y lánzalo.
4. Al terminar se lanza sola la actualización. En un par de minutos: <https://kunjulio7.github.io/Proyecto-/>

En el móvil, «Añadir a pantalla de inicio» para tenerlo como una app.

## Calendario de carreras (`PANEL_CARRERAS`)

Una carrera por línea: `fecha | nombre | prioridad | nota opcional`. La carrera con prioridad **A** es el objetivo de la temporada y todo el bloque principal del panel gira a su alrededor; **B** son carreras importantes y **C** de preparación.

```
2027-02-21 | Castellón Gravel Race | B | fecha estimada
2027-03-26 | Vuelta a Ibiza | B | fecha estimada
2027-05-01 | Small | B | fecha estimada
2027-06-05 | Gigante de Piedra | A | fecha estimada
2027-06-26 | Pedals de Foc Non Stop | B | fecha estimada
```

Usa nombres parecidos a los de tus actividades en Strava: así el panel encuentra las ediciones anteriores de cada carrera (p. ej. «Gigante de Piedra» empareja con «Gigante de piedra 26», pero no con «Gigante de piedra Small»).

## Historial de FTP (`PANEL_FTP`)

Fechas desde las que cambió tu FTP, separadas por comas: `2024-01-01=290, 2025-03-01=305, 2026-04-01=321`. Sin este secreto se usa el FTP actual de Strava para todo el historial. Si cambias el FTP en Strava y no tocas este secreto, el panel lo añade solo como un cambio desde el día en que lo detecta. Antes de la primera fecha apuntada se usa el FTP más antiguo de la lista.

## Horas por día para el plan (`PANEL_SEMANA`)

Las horas que puedes entrenar cada día, de lunes (`L`) a domingo (`D`): `L=0, M=1.5, X=1.5, J=1.5, V=0, S=5, D=3.5`. También vale un total semanal (`13`), que se reparte como el ejemplo. Sin este secreto se usa ese mismo reparto de 13 h. Un día a 0 es de descanso.

## Ajustes del plan (`plan/ajustes.txt`)

Cambios de sesión por día que el plan respeta, uno por línea: `AAAA-MM-DD | tipo | horas (opcional)`, p. ej. `2026-12-05 | descanso` o `2026-12-03 | umbral | 1.5`. Los escribe Claude en la revisión semanal de los lunes (o cuando se lo pides). El resto de la semana se recalcula alrededor. El archivo es público: solo lleva fechas, tipos y horas, sin motivos.

## Cómo se adapta el plan cada semana

- **Con cada actualización** (dos veces al día): el plan se recalcula desde tu forma real. Si vas
  por delante o por detrás, el resto de la semana se reajusta sin pasarte de tus horas.
- **Cada lunes a las 7:52**: Claude revisa la semana en Strava (lo hecho y tus sensaciones) y
  escribe los cambios en `plan/ajustes.txt` con la línea `# revisado: AAAA-MM-DD`, aunque no haya
  cambios. El panel muestra la fecha de la última revisión debajo del título del plan.

## Sensaciones (descripción de Strava)

Escribe en la descripción de la actividad, en cualquier orden y formato parecido:
`rpe 7 · piernas 6 · sueño 8`. Todo va de 1 a 10 (también vale `8/10` o `4/5`):
`rpe` o `esfuerzo` es lo dura que se te hizo (10 = al límite); `piernas` y `sueño`, 10 = genial;
`ánimo` es opcional. `dormí 6h` se guarda como horas de sueño. Si marcas el esfuerzo
percibido en la app de Strava, cuenta como rpe cuando no lo escribes. Se leen las
actividades de las últimas 6 semanas (las de los últimos 4 días se releen cada 8 h) y
solo se guardan los números, cifrados como el resto, nunca el texto.

## Qué muestra

- **Hoy**, lo primero al abrir el panel: la sesión que toca hoy (tipo, duración, TSS y vatios), si ya está hecha, la de mañana, tu frescura y forma, los días que faltan para la carrera A y las alertas de carga.
- **Plan de entrenamiento** generado hacia la carrera A:
  - *Esta semana*: la sesión de cada día (tipo, duración, TSS y vatios según tu FTP), marcada como hecha, a medias o no hecha con lo que subes a Strava. Si vas por delante o por detrás, el resto de la semana se reajusta sin pasarte de tus horas.
  - *Hasta la carrera*: bloques de base, construcción, específico, pico y puesta a punto con semanas de descarga cada 4, carga semanal prevista frente a la hecha, forma prevista y las carreras intermedias con su mini puesta a punto. La carga sube desde tu forma actual hasta la forma objetivo y la puesta a punto deja la frescura en +10 el día de la carrera.
  - *¿Y si entrenas más horas?*: compara tus horas actuales con +1 h o +2 h por semana en los bloques clave y con un fin de semana largo al mes, con la forma máxima, la forma y frescura del día de la carrera y las horas de más de cada opción.

- **Camino al objetivo A**: cuenta atrás, fase del entrenamiento (base, construcción, específico, pico, puesta a punto) con su consejo, forma de hoy frente a la forma objetivo, carga de la semana, previsión de forma y frescura el día de la carrera (con el plan y si sigues como ahora), salida más larga reciente frente a la duración de la carrera, gráfico de forma hasta el día D comparado con tus ediciones anteriores, y las carreras intermedias.
- **Forma, fatiga y frescura** (CTL/ATL/TSB) con la carga en **TSS calculada con tu potencia** (IF² · horas · 100). Sin potenciómetro se usa el esfuerzo relativo de Strava, calibrado con tus salidas que tienen ambos datos. Rampa semanal y alertas de sobrecarga.
- **Potencia**: curva de la temporada frente a la anterior y a las últimas 6 semanas, W/kg, FTP estimado (eFTP), tiempo en zonas de pulso y potencia con el reparto polarizado, y **resistencia aeróbica** (desacoplamiento pulso/potencia de las salidas largas).
- **Objetivos del año** con proyección (a partir de la tercera semana) y comparación con el año anterior a la misma fecha. Acumulado, historial por temporadas y mes a mes.
- **Carreras**: las actividades marcadas como «Carrera» en Strava, con el puesto en la general y en la categoría leído de la descripción («Pos 14 · 3er M30», «45/320 · 7/60 en M30», «M30: 5º»…), vueltas por etapas agrupadas, y una ficha de cada carrera con sus ediciones anteriores año a año y el tiempo que hizo (Open-Meteo).
- Horas por semana, calendario, últimas actividades (con NP, IF y TSS), logros en segmentos, km por bici, material y racha. Al tocar una actividad o carrera se abre su ficha con enlace a Strava.

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `site/` | La web: pide la contraseña, descifra `data.enc.json` en el navegador y dibuja el panel. |
| `site/panel-entreno.js` | Carga (TSS), forma, curva de potencia, eFTP, zonas, carreras y el camino al objetivo A. |
| `scripts/actualizar-datos.mjs` | Descarga perfil, zonas, material y todo tu historial, el detalle de cada salida (una sola vez) y lo publica comprimido y cifrado. Además publica `widget.json` sin cifrar, solo con tu FTP actual, para los vatios del widget de iPhone. |
| `scripts/carreras.mjs` | Lee el puesto en la general y en la categoría de la descripción de cada carrera. |
| `scripts/analisis.mjs` | Curva de potencia, tiempo en zonas y desacoplamiento a partir de los datos segundo a segundo. |
| `scripts/clima.mjs` | Tiempo durante cada carrera (Open-Meteo; coordenadas redondeadas a ~10 km). |
| `scripts/duplicadas.mjs` | Detecta actividades grabadas dos veces para que no sumen doble. |
| `.strava/token.enc.json` | El token de Strava, cifrado con tu Client Secret (solo las Actions pueden leerlo). |
| `.github/workflows/` | `Conectar Strava` (una vez), `Actualizar panel` (06:23 y 20:47 hora peninsular en verano) y `Tests`. |

**Límites de Strava** (100 peticiones cada 15 minutos, 1.000 al día): el detalle segundo a segundo de cada salida (desde el 1 de enero de la temporada anterior) se descarga una sola vez y se guarda en una caché cifrada de GitHub Actions. Si la caché se pierde, se reconstruye a partir de los datos ya publicados.

**Botones de «Actualizar panel» (Run workflow)**:
- *completa*: vuelve a descargar todas las actividades (por defecto, se hace solo una vez por semana).
- *releer_carreras*: vuelve a leer la descripción de todas las carreras, por ejemplo después de añadir puestos a carreras antiguas. Las de los últimos 30 días se releen solas, y las que no tienen puesto, una vez por semana.

**Objetivos de volumen**: se editan al final del panel y se guardan en el navegador de cada dispositivo. Los valores por defecto están en `site/panel-setup.js` (`OBJETIVOS`).

**Cambiar la contraseña**: actualiza el secreto `PANEL_PASSWORD` y lanza «Actualizar panel». Los dispositivos que la recordaban la pedirán de nuevo.

**Desconectar**: revoca el acceso en <https://www.strava.com/settings/apps> y borra `.strava/token.enc.json`.

**Mantenimiento**: GitHub desactiva las tareas programadas tras 60 días sin actividad en el repositorio; el workflow lo evita reactivándose en cada ejecución. Las acciones van fijadas por SHA y Dependabot propone las actualizaciones.

## Seguridad y privacidad

- El descifrado ocurre en tu navegador. Con «Recordar en este dispositivo» se guarda la clave AES ya derivada en IndexedDB, marcada como no extraíble, nunca la contraseña.
- La web lleva una política de seguridad de contenidos (CSP) que solo permite cargar código del propio sitio y no hace peticiones a otros dominios.
- Los logs de GitHub Actions son públicos: el script solo escribe recuentos, nunca nombres, identificadores ni datos de actividades.

## Desarrollo

```sh
node --test test/*.test.mjs        # tests (también en cada push con el workflow «Tests»)
cp -r site dist
STRAVA_CLIENT_ID=… STRAVA_CLIENT_SECRET=… PANEL_PASSWORD=… node scripts/actualizar-datos.mjs dist
```

Sirve `dist/` por **https** (el descifrado usa WebCrypto, que el navegador solo ofrece en páginas seguras o en `localhost`).
