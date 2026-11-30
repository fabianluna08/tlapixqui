# Tlapixqui en Microsoft Edge

Edge es Chromium con el mismo formato MV3: **la extensión no cambia ni una línea**. Lo que cambia es dónde se instala y dónde se ponen las políticas de empresa.

## Dos caminos para instalarla

1. **Desde la Chrome Web Store (cero trabajo).** Edge permite instalar extensiones de esa tienda (aparece un aviso de «permitir extensiones de otras tiendas»). El ID es el de Chrome, y las políticas de `docs/politica/*-edge.*` sirven cambiando `ID_DE_EDGE_ADDONS` por ese ID.
2. **Desde Microsoft Edge Add-ons (recomendado para empresas).** Edge Add-ons asigna su **propio ID**, distinto del de Chrome. Las políticas deben usar ese ID.

## Publicar en Edge Add-ons

```
npm run pack:edge        # dist/tlapixqui-edge-addons-v<versión>.zip (sin «key», con LICENSE.txt)
```

1. Entrar a https://partner.microsoft.com/dashboard/microsoftedge/ con una cuenta Microsoft (el registro como desarrollador de Edge Add-ons es gratuito).
2. **Crear nueva extensión** → subir el `.zip`.
3. Textos, capturas e ícono: los mismos de `docs/chrome-web-store.md` y `dist/store/` (`npm run store`).
4. Privacidad: la política de `docs/politica/` aplica igual (todo se procesa localmente).
5. Al aprobarla, copiar el **ID de la extensión** que muestra el panel y reemplazar `ID_DE_EDGE_ADDONS` en `docs/politica/*-edge.*`.

## Políticas de empresa (Intune / GPO)

| Sistema | Archivo | Dónde va |
|---|---|---|
| Windows | `windows-edge.reg` | `HKLM\SOFTWARE\Policies\Microsoft\Edge\3rdparty\extensions\<ID>\policy` |
| Linux | `linux-edge.json` | `/etc/opt/edge/policies/managed/` |
| macOS | `macos-edge.mobileconfig` | dominio de preferencias `com.microsoft.Edge.extensions.<ID>` |

Son las mismas claves del esquema (`extension/managed_schema.json`); solo cambia la ruta.

## Probarla en Edge real

En este repositorio la compatibilidad se verificó con Chromium (el mismo motor). La prueba en Edge de verdad hay que correrla en una máquina con Edge instalado:

```
npm ci
npm run e2e:edge         # equivale a: node tools/e2e.mjs --edge  (Playwright con channel «msedge»)
```

Esperado: 18/18 verificaciones y Red Team 20/21 (la que pasa es el cifrado propio de la página).

**Cosas de Edge a vigilar la primera vez:** (1) que *Seguridad mejorada* / *Prevención de seguimiento* no estorben al laboratorio local (`*.localhost`); (2) que el aviso en la «top layer» (`<dialog>.showModal()`) se vea sobre páginas con *Vista de lectura* o *Colecciones*; (3) que la política administrada llegue al arrancar, como en Chrome (los primeros segundos rige la configuración local).
