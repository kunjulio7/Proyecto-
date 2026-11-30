# Panel de entrenamiento

Panel con tus entrenamientos y objetivos de Strava, pensado para verlo rápido en el móvil.

- **Se actualiza solo** dos veces al día con GitHub Actions (y cuando lo lanzas a mano).
- **Tus datos van cifrados** (AES-256-GCM) con una contraseña que solo tú conoces. El repositorio es público, pero en él solo hay código: los datos se descargan de Strava en cada actualización y se publican cifrados en GitHub Pages, nunca en el historial de git.
- **Sin dependencias**: Node 22 en la Action y una web estática (d3 incluido en `site/vendor`).

## Puesta en marcha (una sola vez)

### 1. Crea tu app en Strava
1. Entra en <https://www.strava.com/settings/api>.
2. Rellena: nombre (p. ej. «Mi panel»), categoría «Visualizer», web `https://kunjulio7.github.io/Proyecto-/`.
3. En **Authorization Callback Domain** escribe: `kunjulio7.github.io`
4. Guarda. Anota el **Client ID** y el **Client Secret**.

### 2. Guarda tres secretos en GitHub
En el repo: **Settings → Secrets and variables → Actions → New repository secret**.

| Nombre | Valor |
|---|---|
| `STRAVA_CLIENT_ID` | el Client ID de Strava |
| `STRAVA_CLIENT_SECRET` | el Client Secret de Strava |
| `PANEL_PASSWORD` | la contraseña con la que abrirás el panel (larga: es lo que protege tus datos) |
| `PANEL_NOMBRE` | *(opcional)* el nombre que aparece arriba del panel; si no está, se usa el de Strava |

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

## Qué muestra

- Objetivos del año con proyección y comparación con el año anterior a la misma fecha.
- Acumulado frente al objetivo, historial por temporadas y mes a mes.
- Forma, fatiga y frescura (CTL/ATL/TSB con el esfuerzo relativo de Strava).
- Curva de potencia (temporada y últimas 6 semanas) y tiempo en zonas de pulso y potencia.
- Logros en segmentos (mejores marcas y top 10) de los últimos 60 días.
- Carreras: las actividades marcadas como «Carrera» en Strava, con el puesto en la general y en la categoría leído de la descripción (p. ej. «Pos 14 · 3er M30», «Pos 61 General 19 M30», «P24 6m30»).
- Horas por semana y disciplina, calendario, últimas actividades, km por bici, material y racha.

La curva de potencia, las zonas y los segmentos necesitan el detalle de cada actividad. Para respetar los límites de Strava (100 peticiones cada 15 minutos, 1.000 al día) se descargan poco a poco, de lo más reciente a lo más antiguo, y se guardan en una caché cifrada de GitHub Actions: la primera vez pueden hacer falta 2 o 3 actualizaciones para completar la temporada.

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `site/` | La web: pide la contraseña, descifra `data.enc.json` en el navegador y dibuja el panel. |
| `scripts/actualizar-datos.mjs` | Descarga perfil, zonas, material y todo tu historial de actividades, calcula la racha y cifra el resultado. |
| `scripts/carreras.mjs` | Lee el puesto en la general y en la categoría de la descripción de cada carrera. |
| `scripts/analisis.mjs` | Curva de potencia y tiempo en zonas a partir de los datos segundo a segundo. |
| `scripts/conectar.mjs` | Cambia el código de autorización por un token de Strava. |
| `.strava/token.enc.json` | El token de Strava, cifrado con tu Client Secret (solo las Actions pueden leerlo). |
| `.github/workflows/` | `Conectar Strava` (una vez) y `Actualizar panel` (06:23 y 20:47 hora peninsular en verano). |

**Objetivos**: se editan al final del panel y se guardan en el navegador de cada dispositivo. Los valores por defecto están en `site/panel-setup.js` (`OBJETIVOS`).

**Cambiar la contraseña**: actualiza el secreto `PANEL_PASSWORD` y lanza «Actualizar panel».

**Desconectar**: revoca el acceso en <https://www.strava.com/settings/apps> y borra `.strava/token.enc.json`.

## Probar en local

```sh
cp -r site dist
STRAVA_CLIENT_ID=… STRAVA_CLIENT_SECRET=… PANEL_PASSWORD=… node scripts/actualizar-datos.mjs dist
```

Sirve `dist/` por **https** (el descifrado usa WebCrypto, que el navegador solo ofrece en páginas seguras o en `localhost`).
