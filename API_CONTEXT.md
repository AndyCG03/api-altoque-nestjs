# API de alTOQUE

Intermediario entre la app y la API v2 de [elTOQUE](https://tasas.eltoque.com).
Guarda las respuestas en SQLite y entrega la copia anterior si elTOQUE no
responde.

- URL base: `https://altoque-api.devisisoft.com`
- Cabecera obligatoria: `x-api-key: <clave de la app>`
- Límite: `RATE_LIMIT_MAX` peticiones por IP cada 60 s (30 por defecto). Al
  superarlo responde `429` con `Retry-After`.
- Los valores son CUP por unidad, de referencia. Fuente: elTOQUE.

## GET /v2/tasas

Tasas del mercado informal: `USD`, `EUR`, `CAD`, `MXN`, `ZELLE`, `CLA`, `BTC`,
`TRX`, `USDT_TRC20`.

```json
{
  "actualizado": "2026-12-31T19:08:18-05:00",
  "zona_horaria": "America/Havana",
  "ventana": { "desde": "2026-12-30 19:08:00", "hasta": "2026-12-31 19:08:00" },
  "tasas": [
    {
      "moneda": "EUR",
      "nombre": "Euro",
      "tipo": "divisa",
      "valor": 1002.5,
      "calculo": "mediana",
      "anterior": 1010,
      "variacion": -7.5,
      "variacion_porcentual": -0.74
    }
  ]
}
```

`anterior` es el cierre del día anterior. `variacion` es `null` si no hay con qué
comparar.

## GET /v2/historico?moneda=USD&dias=30

Una tasa por día. `moneda` es opcional (sin ella llegan todas) y `dias` va de 1
a 90. El histórico de Zelle se arma con las lecturas guardadas aquí.

```json
{
  "desde": "2026-12-01",
  "hasta": "2026-12-31",
  "zona_horaria": "America/Havana",
  "monedas": [
    {
      "moneda": "USD",
      "nombre": "Dólar estadounidense",
      "tipo": "divisa",
      "dias": [{ "fecha": "2026-12-31", "valor": 970, "calculo": "mediana" }]
    }
  ]
}
```

## GET /v2/tasas-formales

Tasa oficial del BCC y compra/venta de bancos y CADECA.

```json
{
  "actualizado": "2026-12-31T19:08:20-05:00",
  "fecha_consulta": "2026-12-31",
  "oficial_bcc": {
    "fecha": "2026-12-31",
    "tasas": { "USD": { "tasa": 0, "tasa_poblacion": 0 } }
  },
  "instituciones": [
    {
      "id": "bpa",
      "nombre": "BPA",
      "modalidad": null,
      "fecha": "2026-12-30",
      "tasas": { "USD": { "compra": 915.32, "venta": 952.68 } }
    }
  ]
}
```

## Compatibilidad con la app 1.x

`GET /tasas`, `/tasas/historial`, `/tasas/variacion` y `/tasas/debug/db-info`
conservan su formato para las apps ya instaladas, con los datos de la v2. El
euro se llama `ECU`, la `fecha` es la hora de La Habana con sufijo `Z` y el MLC
ya no se publica.

## Actualización de datos

- Cron (`CRON_ENABLED=true`): cada 10 a 25 minutos.
- Bajo demanda (`ACTUALIZAR_BAJO_DEMANDA`, activado por defecto): si la copia
  venció (tasas 10 min, histórico y formales 1 h), la siguiente petición la
  renueva. Así la API no se queda atrás si el proceso se reinicia.
- Si elTOQUE responde `429`, se respeta su `Retry-After`.
