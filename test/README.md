# Pruebas original vs refactor

## Preparar (una vez)

    npm install
    npx playwright install chromium

Los dos proyectos necesitan `node_modules` y su `.env`. El puerto 4173 debe estar libre.

## Orden

    node pruebas.mjs original 1 "C:\Nueva carpeta\vivalux-tour-manager"
    node pruebas.mjs original 2 "C:\Nueva carpeta\vivalux-tour-manager"
    node pruebas.mjs original 3 "C:\Nueva carpeta\vivalux-tour-manager"

    node pruebas.mjs refactor 1 "C:\Nueva carpeta\vivalux-prueba"
    node pruebas.mjs refactor 2 "C:\Nueva carpeta\vivalux-prueba"
    node pruebas.mjs refactor 3 "C:\Nueva carpeta\vivalux-prueba"

    node pruebas.mjs comparar

## Antes de empezar

- Las dos copias usan la misma base de datos: los casos [ESCRIBE] solo con datos de prueba (o un Supabase aparte).
- Fase 1: ejecuta original y refactor el mismo día, con los mismos tours y guías. Los ms varían con la red: repite si hay diferencias grandes.
- Fase 3: arranca tú la app (`npm run dev`, o `vercel dev` para vouchers) antes de empezar.
- `.auth/` guarda tu sesión de Supabase: no la compartas.
