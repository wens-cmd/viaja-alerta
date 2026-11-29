# Probar los videos sin base de datos (modo rápido)

> Para tener el sitio COMPLETO (foro, comentarios, cuentas, reportes) usa **LEEME-XAMPP.md**.

Solo necesitas **Node.js 22.12 o superior** (https://nodejs.org). No hace falta base de datos.

1. Abre una terminal en esta carpeta y ejecuta: `npm install`
2. Ejecuta: `npm run dev:sin-bd`
3. Abre http://localhost:5173

## Qué hace
Levanta un servidor falso (`scripts/dev-sin-bd.mjs`) que guarda todo en memoria con los datos de `server/seed.json`.
Al detenerlo (Ctrl+C) y volver a iniciarlo, todo regresa a los datos iniciales.

## Qué probar
- **Entrar como administrador:** inicia sesión con cualquier correo y contraseña.
- **Panel de administración:** en una situación pega un enlace de YouTube en "Enlace de YouTube" y otro en "Video de la consecuencia" de una decisión.
  Prueba también un enlace inválido (por ejemplo https://example.org/x): debe marcar error.
- **Como alumno:** cierra sesión y abre un módulo. El video de la situación debe reproducirse solo, sin sonido y en bucle.
  Al elegir una decisión, el mismo reproductor cambia al video de esa decisión (si no tiene video, se queda el del planteamiento).
- Para que se reproduzca, el video de YouTube debe permitir "insertar en otros sitios" (público o no listado).

## Qué NO prueba
La base de datos, el registro de alumnos, el foro ni los reportes: esas rutas no existen en el servidor falso.
Para eso usa la guía **LEEME-XAMPP.md** (MySQL de XAMPP).


