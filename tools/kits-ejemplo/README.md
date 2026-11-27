# Kits de ejemplo (sintéticos)

Tres «kits» escritos por el equipo para validar `tools/replay-kit.mjs`. Imitan el **comportamiento**
de kits reales (exfiltración por bot de Telegram, `form.submit()` con campos ocultos, campos divididos
y XHR a una IP), pero sin la marca de ningún banco real y con dominios `.example`.

El arnés intercepta toda la red: ni el HTML sale de aquí ni las peticiones del kit llegan a internet.

Para kits reales, usa `tools/urlscan-kits.mjs` (descarga la instantánea del DOM que urlscan.io
guardó de páginas de phishing ya reportadas) y ponlos en otra carpeta con la misma estructura:

    kits/<nombre>/meta.json   { "url": "https://dominio-del-kit/ruta" }
    kits/<nombre>/index.html
