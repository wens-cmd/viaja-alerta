# Viaja Alerta completo con MySQL de XAMPP

Con esto tendrás TODO funcionando en tu computadora: situaciones con video por decisión, cuentas de alumnos, foro con comentarios (respuestas), reportes, progreso, panel de administración y recuperación de contraseña.

## Requisitos (una sola vez)
- **XAMPP** instalado (https://www.apachefriends.org). Solo se usa el módulo **MySQL** (Apache no hace falta).
- **Node.js 22.12 o superior** (https://nodejs.org).

## Pasos
1. En el **Panel de control de XAMPP** pulsa **Start** en **MySQL** (debe ponerse en verde).
2. Abre una terminal en esta carpeta del proyecto y ejecuta:
   ```
   npm install
   ```
3. Copia el archivo `.env.example` y renómbralo a **`.env`** (en la misma carpeta). Ábrelo y cambia al menos:
   - `ADMIN_EMAIL` y `ADMIN_PASSWORD` (mínimo **12 caracteres**): serán tu usuario administrador.
   - Si pusiste contraseña a `root` en XAMPP, escríbela en `DB_PASSWORD` (por defecto va vacía).
4. Crea la base de datos con sus tablas y datos iniciales:
   ```
   npm run db:setup
   ```
   Verás ✔ en cada paso. Es seguro repetirlo: no borra nada.
5. (Opcional pero recomendado) Añade las **5 situaciones nuevas** de "Resguardo vulnerable":
   ```
   npm run db:situaciones
   ```
6. Comprueba que TODO el sitio funciona con tu MySQL (crea y borra una base de prueba aparte):
   ```
   npm run test:mysql
   ```
   Debe terminar con "✔ 15 pruebas correctas". Si falla, copia el mensaje completo para revisarlo.
7. Arranca el sitio:
   ```
   npm run dev
   ```
   Abre **http://localhost:5173**.

## Cómo entrar y qué probar
- **Administrador:** en **Cuenta** entra con el `ADMIN_EMAIL` y `ADMIN_PASSWORD` de tu `.env`. Aparece la sección **Administración**.
- **Videos:** en una situación pega el enlace de YouTube en "Enlace de YouTube" (planteamiento) y, en cada decisión, el de su consecuencia. Guarda. Como alumno, el video del planteamiento se reproduce solo y cambia al de la decisión elegida.
- **Alumnos:** crea una cuenta desde **Cuenta**, contesta situaciones (el progreso queda guardado) y revisa la sección **Progreso**.
- **Foro:** publica una alerta y responde a una publicación (comentarios). Como administrador puedes borrar publicaciones.
- **Reportes:** envía uno desde **Reportar** y revísalo, publícalo en el foro o descárgalo en CSV desde Administración.
- **Olvidé mi contraseña:** con `DEV_SHOW_RESET_CODE=1` el código aparece en pantalla y en la terminal (no se envía correo).

## Ver los datos
Con MySQL iniciado abre http://localhost/phpmyadmin (Apache de XAMPP) y entra a la base **viaja_alerta**.

## Problemas comunes
- *"No se pudo conectar a MySQL"*: MySQL no está iniciado en XAMPP, o `DB_USER`/`DB_PASSWORD` del `.env` no coinciden.
- *Puerto 3306 ocupado*: cambia el puerto de MySQL en XAMPP o ajusta `DB_PORT` en `.env`.
- Para empezar de cero: en phpMyAdmin elimina la base `viaja_alerta` y vuelve a ejecutar `npm run db:setup`.

## Importante
- XAMPP y el `.env` son solo para uso local. Para publicarlo en internet hará falta un servidor MySQL real y contraseñas distintas.
- Las evidencias (imágenes o MP4) en reportes todavía no se guardan: el formulario envía el reporte sin archivo adjunto, como en la versión anterior.
