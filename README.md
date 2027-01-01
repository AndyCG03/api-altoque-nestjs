<p align="center">
  <img src="https://raw.githubusercontent.com/AndyCG03/andy_clemente_portfolio/main/public/projects/card-al-toque.webp" alt="Al Toque · API" width="100%">
</p>

<h1 align="center">Al Toque · API</h1>

<p align="center">API en NestJS para consultar tasas de cambio en Cuba</p>

<p align="center">
  <a href="https://github.com/AndyCG03/al_toque_app"><b>App</b></a>
</p>

Sistema completo de consulta de tasas de cambio en Cuba compuesto por una API
NestJS y una app Flutter con widget nativo Android.

## Arquitectura

```
App Flutter y widgets ──x-api-key──▶ API NestJS ──Bearer──▶ elTOQUE API v2
                                        │
                                        └─ SQLite (sql.js): caché e histórico
```

## API

Consulta la API v2 de [elTOQUE](https://tasas.eltoque.com), guarda las
respuestas y las sirve aunque elTOQUE no responda.

| Endpoint | Descripción |
|---|---|
| `/v2/tasas` | Mercado informal con la variación frente a ayer |
| `/v2/historico` | Una tasa por día, hasta 90 días |
| `/v2/tasas-formales` | BCC, bancos y CADECA |
| `/tasas`, `/tasas/historial`, `/tasas/variacion` | Formato de la app 1.x |

Detalle de cada respuesta en [API_CONTEXT.md](API_CONTEXT.md).

### Seguridad

- La cabecera `x-api-key` es obligatoria; el servidor solo guarda su hash SHA-256.
- Sin `API_KEY_HASH` ni `API_KEYS_INVITADOS`, la API rechaza todas las peticiones.
- Para dar acceso a otra persona, crea una clave propia y añade su hash a
  `API_KEYS_INVITADOS` (`nombre:hash,otro:hash`). Al borrar su entrada pierde
  el acceso sin afectar a la app.
- El token de elTOQUE vive únicamente en las variables de entorno del servidor.
- Límite de peticiones por IP.

### Instalación

```bash
npm install
cp .env.example .env   # ELTOQUE_API_TOKEN, API_KEY_HASH, CRON_ENABLED
npm run start:dev
```

Swagger en `http://localhost:3000/api`.

## Licencia

Proyecto privado — Todos los derechos reservados.

---

<p align="center">
  <sub>Desarrollado por <a href="https://andyclemente.com"><b>Andy Clemente Gago</b></a><br>
  <a href="https://andyclemente.com">andyclemente.com</a> · <a href="https://github.com/AndyCG03">GitHub</a> · <a href="https://www.linkedin.com/in/andy-clemente-gago/">LinkedIn</a></sub>
</p>
