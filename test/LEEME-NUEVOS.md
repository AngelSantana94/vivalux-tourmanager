# Pruebas nuevas (sobre tu carpeta test/)

Archivos que sustituyen a los tuyos: `fase1.mjs`, `comparar.mjs`, `package.json` (añade esbuild: `npm install`).
Archivos nuevos: `egress.mjs`, `permisos.mjs`, `esquema.json`, `inventario.sql`, `puras.mjs`, `puras.casos.mjs`.

## 1. Fase 1 (cambios)
- Los HTTP 4xx de hosts que no son Supabase (fotos de Google, 429) pasan a avisos.
- Cada paso guarda KB recibidos, peticiones duplicadas (<1 s) y las 8 rutas que más bajan.
- `node pruebas.mjs comparar` añade esas filas.

## 2. Egress: lo que más importa para tu consumo
Arranca la app (`npm run preview` o `npm run dev`; por defecto se usa http://localhost:4173, cambia con APP_URL).

    node egress.mjs original reposo 10
    node egress.mjs original multiplicador 3 --actor=guia

- `reposo`: bytes y peticiones por minuto con la app abierta sin tocarla (Realtime incluido).
- `multiplicador`: abre N ventanas de admin y una "actora". Haces UNA acción en la actora (por ejemplo
  Confirmar tour como guía) y mide lo que baja en CADA otra ventana. La cifra clave es `kb_por_observador`.
  Mes estimado = kb_por_observador × usuarios conectados × acciones al día × 30.
- Resultados en `informes/<nombre>/egress-*.json`. Repítelo con el refactor y, sobre todo, tras arreglar fetchTours.

## 3. Permisos (usa un proyecto de PRUEBAS)

    set SUPABASE_URL=...  set SUPABASE_ANON_KEY=...
    set ADMIN_EMAIL=... ADMIN_PASS=... GUIA_EMAIL=... GUIA_PASS=... GUIA2_EMAIL=... GUIA2_PASS=...
    node permisos.mjs antes --entorno-de-pruebas
    node permisos.mjs antes --entorno-de-pruebas --escribir     (también llama a las RPC que pueden escribir)
    node permisos.mjs diff antes despues

Sin `--escribir` solo llama a RPC de lectura. Con `--escribir`, en pruebas, llama al resto con ids nulos
(`000…0`) y valores falsos: no debería cambiar nada, pero algunas crean filas (admin_add_*, create_support_ticket,
alert_*, notify_admins, next_admin_voucher_number): por eso solo en pruebas.
`esquema.json` sale de tu `database.types.ts`: si cambias tablas o funciones, pídeme que lo regenere.
Limitación: UPDATE y DELETE no se prueban (RLS responde 204 sin filas); para eso están las consultas 2 y 4 de `inventario.sql`.

## 4. inventario.sql
Se pega en el SQL editor de Supabase (solo lectura). Guarda cada resultado en `linea-base/`.
La consulta 8 da el tamaño real de `select * from tours` (la cifra que baja cada recarga del calendario).

## 5. Funciones puras, original contra refactor

    node puras.mjs "C:\ruta\original\src" "C:\ruta\vivalux-prueba\src"

`puras.casos.mjs` lista los pares (misma función en las dos rutas) y las entradas. Comprobado: directorio y colores
de proveedor dan salida idéntica con las rutas de ambos proyectos. El par de facturación apunta a
`shared/domain/billing/index.ts`: si ahí no se exportan esas funciones, sale "SIN COMPARAR"; cambia la ruta en el par.
