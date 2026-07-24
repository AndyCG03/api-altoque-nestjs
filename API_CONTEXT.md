# API — elTOQUE Nest API

API que consulta periódicamente las tasas de cambio de [elTOQUE](https://tasas.eltoque.com), las almacena en SQLite y las sirve sin depender de la disponibilidad de elTOQUE en tiempo real.

---

## URL base

```
https://altoque-api.devisisoft.com
```

---

## Headers globales

| Header | Valor | Obligatorio |
|---|---|---|
| `x-api-key` | `eltq-movil-2026` | Sí |
| `Accept` | `application/json` | Recomendado |

El servidor solo almacena el hash SHA-256 de la clave, nunca la clave en texto plano.

Si la key falta o es incorrecta → `401 Unauthorized`:
```json
{
  "message": "API key inválida o ausente",
  "error": "Unauthorized",
  "statusCode": 401
}
```

Todos los responses incluyen estos headers:

| Header | Valor | Propósito |
|---|---|---|
| `X-API-Version` | `1.0.0` | Versión de la API |
| `Cache-Control` | `no-store, max-age=0` | Evita cacheo intermedio |
| `X-RateLimit-Limit` | `30` | Máximo de peticiones por ventana |
| `X-RateLimit-Remaining` | `N` | Peticiones restantes en ventana actual |
| `X-RateLimit-Reset` | timestamp | Cuándo se reinicia la ventana |

Si se excede el rate limit → `429 Too Many Requests`.

---

## Endpoints

### 1. Últimas tasas disponibles

```
GET /tasas
```

Devuelve el snapshot más reciente guardado en la base de datos. Los datos se actualizan cada **10–25 minutos** mediante un cron interno con intervalo aleatorio.

**Respuesta** (`200 OK`):
```json
{
  "fecha": "2026-07-24T12:30:00.000Z",
  "ultima_actualizacion": "2026-07-24T12:30:00.000Z",
  "tasas": {
    "USD": 245,
    "EUR": 268,
    "MLC": 40,
    "USDT": 244.5,
    "BTC": 61200
  }
}
```

| Campo | Descripción |
|---|---|
| `fecha` | Timestamp ISO 8601 del snapshot (hora reportada por elTOQUE). |
| `ultima_actualizacion` | Mismo valor que `fecha`. Se agregó como alias descriptivo. |
| `tasas` | Objeto `{ moneda: valor }` con todas las monedas disponibles. |

**Nota**: `MLC` puede aparecer con valor `0` cuando no está disponible ese día. La app debe manejar ese caso (mostrar "N/A" o filtar).

**Respuesta** (`400 Bad Request`) si el cron aún no ha guardado ningún dato:
```json
{
  "message": "Aún no hay datos guardados. Espera al próximo snapshot del cron.",
  "error": "Bad Request",
  "statusCode": 400
}
```

---

### 2. Forzar actualización desde elTOQUE

```
GET /tasas/refresh
```

Fuerza una consulta en vivo a elTOQUE, guarda el resultado en la base de datos y lo devuelve. La app puede llamar este endpoint cuando el usuario haga pull-to-refresh.

**Respuesta** (`200 OK`):
```json
{
  "fecha": "2026-07-24T12:35:00.000Z",
  "tasas": {
    "USD": 246,
    "EUR": 269,
    "MLC": 40,
    "USDT": 245.5,
    "BTC": 61300
  }
}
```

**Respuesta** (`502 Bad Gateway`) si elTOQUE está caído o Cloudflare bloquea:
```json
{
  "message": "Cloudflare bloqueó la petición. Se reintentará en el próximo ciclo del cron.",
  "error": "Bad Gateway",
  "statusCode": 502
}
```

---

### 3. Histórico para gráfica

```
GET /tasas/historial?moneda=USD&desde=2026-06-01&hasta=2026-07-01&solo_cambios=true&incluir_variacion=true
```

Devuelve puntos ordenados por fecha para dibujar la evolución de una moneda.

**Query params**:

| Parámetro | Tipo | Requerido | Descripción | Ejemplo |
|---|---|---|---|---|
| `moneda` | string | Sí | Código de moneda en mayúsculas (acepta `EUR` y como alias `ECU`) | `USD` |
| `desde` | string | Sí | Fecha inicial ISO (`YYYY-MM-DD`) | `2026-06-01` |
| `hasta` | string | Sí | Fecha final ISO (`YYYY-MM-DD`) | `2026-07-01` |
| `solo_cambios` | bool | No | Si es `true`, omite puntos consecutivos con el mismo valor (menos datos, gráfica más limpia) | `true` |
| `incluir_variacion` | bool | No | Si es `true`, incluye un objeto `variacion` en el response | `true` |

**Respuesta** (`200 OK`) — sin `incluir_variacion`:
```json
{
  "datos": [
    { "fecha": "2026-06-01T12:00:00.000Z", "valor": 240 },
    { "fecha": "2026-06-02T12:30:00.000Z", "valor": 241 },
    { "fecha": "2026-06-03T13:00:00.000Z", "valor": 245 }
  ]
}
```

**Respuesta** (`200 OK`) — con `incluir_variacion=true`:
```json
{
  "datos": [
    { "fecha": "2026-06-01T12:00:00.000Z", "valor": 240 },
    { "fecha": "2026-06-03T13:00:00.000Z", "valor": 245 }
  ],
  "variacion": {
    "moneda": "USD",
    "valor_inicial": 240,
    "valor_final": 245,
    "variacion_absoluta": 5,
    "variacion_porcentual": 2.08
  }
}
```

**Con `solo_cambios=true`**: los puntos duplicados consecutivos se eliminan. Por ejemplo, si hay tres snapshots con valor 240 seguidos, solo se devuelve el primero. Ideal para reducir la cantidad de puntos en la gráfica cuando la tasa no ha cambiado.

**Con `incluir_variacion=true`**: `variacion` contiene el cálculo completo de variación en el rango, ahorrando una llamada extra a `/tasas/variacion`.

**Respuesta cuando no hay datos**:
```json
{ "datos": [] }
```
Con `incluir_variacion=true`, `variacion` será `null` si no hay datos.

---

### 4. Variación en un rango (endpoint independiente)

```
GET /tasas/variacion?moneda=USD&desde=2026-06-01&hasta=2026-07-01
```

Calcula valor inicial, final, variación absoluta y porcentual en el rango indicado.

**Query params**: `moneda`, `desde`, `hasta` (mismos que `/historial`, todos obligatorios).

**Respuesta** (`200 OK`):
```json
{
  "moneda": "USD",
  "valor_inicial": 240,
  "valor_final": 245,
  "variacion_absoluta": 5,
  "variacion_porcentual": 2.08
}
```

**Respuesta** (`400 Bad Request`) si no hay datos:
```json
{
  "message": "No hay datos históricos para la moneda y el rango indicado",
  "error": "Bad Request",
  "statusCode": 400
}
```

---

### 5. Diagnóstico de la base de datos

```
GET /tasas/debug/db-info
```

Muestra cuántos registros hay guardados y el rango de fechas cubierto. Útil para depuración.

**Respuesta** (`200 OK`):
```json
{
  "total": 4523,
  "masAntiguo": "2026-06-25T18:30:00.000Z",
  "masReciente": "2026-07-24T12:30:00.000Z"
}
```

---

## Flujo de datos

1. Un cron interno ejecuta `GET https://tasas.eltoque.com/v1/trmi` **cada 10–25 minutos** (intervalo aleatorio para evitar patrones fijos detectables por Cloudflare).
2. Cada ejecución guarda un snapshot en SQLite con todas las monedas disponibles y su valor.
3. Todos los endpoints (`GET /tasas`, `/historial`, `/variacion`) leen exclusivamente de la base de datos local. **Nunca consultan a elTOQUE en tiempo real**, excepto `/tasas/refresh` que sí hace la llamada en vivo.
4. Cron se habilita con variable de entorno `CRON_ENABLED=true`. Si no está en `true`, el cron no ejecuta nada y solo se pueden servir datos cargados manualmente.

---

## Rate limiting

| Variable | Default | Descripción |
|---|---|---|
| `RATE_LIMIT_MAX` | `30` | Máximo de peticiones por IP en ventana de 60 segundos |

Al exceder → `429 Too Many Requests` con headers:
- `Retry-After`: segundos hasta reiniciar la ventana
- `X-RateLimit-Reset`: timestamp UNIX de reinicio

---

## Monedas disponibles

No hay lista fija. El cron guarda todas las monedas que aparezcan en la respuesta de elTOQUE. Las más comunes:

| Código | Moneda | Notas |
|---|---|---|
| `USD` | Dólar estadounidense | Siempre presente |
| `EUR` | Euro | elTOQUE lo devuelve como `ECU`; el backend guarda `ECU`. La app debe mapear `ECU → EUR` en el cliente. |
| `MLC` | Moneda Libremente Convertible | Puede aparecer con valor `0` cuando no hay tasa ese día |
| `USDT` | Tether (USDT) | |
| `BTC` | Bitcoin | |

---

## Consideraciones importantes para el frontend

### 1. Mostrar antigüedad de los datos

Usar el campo `fecha` de `GET /tasas` para calcular hace cuánto se actualizó:

```dart
final snapshot = await getUltimasTasas();
final ultimaFecha = DateTime.parse(snapshot['fecha']);
final minutos = DateTime.now().toUtc().difference(ultimaFecha).inMinutes;
// "Última actualización: hace 12 minutos"
```

### 2. Manejo del valor 0 en MLC

elTOQUE a veces devuelve `MLC: 0`. La app debe tratar `0` como "dato no disponible" y mostrar "N/A" o un guión, no el valor 0 literal.

### 3. ECU → EUR

elTOQUE devuelve la tasa del euro como `ECU`. El backend guarda el dato tal cual. La app debe mapear `ECU → EUR` al procesar la respuesta:

```dart
Map<String, dynamic> normalizarTasas(Map<String, dynamic> raw) {
  final tasas = Map<String, dynamic>.from(raw['tasas']);
  if (tasas.containsKey('ECU') && !tasas.containsKey('EUR')) {
    tasas['EUR'] = tasas['ECU'];
    tasas.remove('ECU');
  }
  return {...raw, 'tasas': tasas};
}
```

### 4. Pull-to-refresh

Usar `GET /tasas/refresh` cuando el usuario haga pull-to-refresh. Manejar el `502 Bad Gateway` mostrando un mensaje como "elTOQUE no está disponible ahora" y seguir mostrando los datos cacheados.

### 5. Widget de pantalla de inicio (iOS home screen widget)

Para widgets que se actualizan en segundo plano:
- **No** llamar a `/tasas/refresh` desde el widget (usa datos en vivo y puede fallar).
- Usar solo `GET /tasas` (lee de la base de datos local, siempre disponible).
- Si el widget tiene un timer, intervalo recomendado: **mínimo 15 minutos** entre actualizaciones (coincide con el intervalo del cron).
- La app principal puede llamar a `/tasas/refresh` y luego el widget leerá los datos frescos en su próxima actualización.

### 6. Manejo de errores

| Código | Causa | Acción recomendada |
|---|---|---|
| `401` | API key inválida | Mostrar pantalla de error, impedir uso |
| `400` | Sin datos aún | Mostrar "Cargando...", reintentar en 30s |
| `429` | Rate limit excedido | Esperar y reintentar con backoff |
| `502` | elTOQUE bloqueado (Cloudflare) | Mostrar datos cacheados, reintentar más tarde |
| Timeout (30s+) | Red lenta o servidor caído | Mostrar error de conexión amigable |

### 7. Widget de tipo de cambio con variación

Si el widget muestra "USD +2.08%", se puede obtener en una sola llamada usando `GET /tasas/historial?moneda=USD&desde=<hoy>&hasta=<hoy>&solo_cambios=true&incluir_variacion=true`.

### 8. Cache local en la app

La app puede cachear el último snapshot en SharedPreferences / Hive para mostrar datos instantáneamente mientras se actualiza en segundo plano:

```dart
// Al recibir GET /tasas:
guardarEnCache(response.body);

// Al abrir la app:
final cache = leerCache();
if (cache != null) {
  mostrar(cache); // inmediato
  actualizarEnSegundoPlano(); // luego refresca
}
```

---

## Cómo consumir desde Flutter (Dart)

```dart
import 'dart:convert';
import 'package:http/http.dart' as http;

const baseUrl = 'https://altoque-api.devisisoft.com';
const apiKey = 'eltq-movil-2026';

Map<String, String> get _headers => {
  'x-api-key': apiKey,
  'Accept': 'application/json',
};

// 1. Últimas tasas
Future<Map<String, dynamic>> getUltimasTasas() async {
  final response = await http.get(
    Uri.parse('$baseUrl/tasas'),
    headers: _headers,
  );
  final data = jsonDecode(response.body) as Map<String, dynamic>;
  return normalizarTasas(data);
}

// 2. Forzar refresh
Future<Map<String, dynamic>> refreshTasas() async {
  final response = await http.get(
    Uri.parse('$baseUrl/tasas/refresh'),
    headers: _headers,
  );
  final data = jsonDecode(response.body) as Map<String, dynamic>;
  return normalizarTasas(data);
}

// 3. Histórico para gráfica
Future<Map<String, dynamic>> getHistorial({
  required String moneda,
  required DateTime desde,
  required DateTime hasta,
  bool soloCambios = true,
  bool incluirVariacion = false,
}) async {
  final fmt = (DateTime d) =>
    '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  final uri = Uri.parse('$baseUrl/tasas/historial').replace(queryParameters: {
    'moneda': moneda,
    'desde': fmt(desde),
    'hasta': fmt(hasta),
    if (soloCambios) 'solo_cambios': 'true',
    if (incluirVariacion) 'incluir_variacion': 'true',
  });
  final response = await http.get(uri, headers: _headers);
  return jsonDecode(response.body) as Map<String, dynamic>;
}

// 4. Variación
Future<Map<String, dynamic>> getVariacion({
  required String moneda,
  required DateTime desde,
  required DateTime hasta,
}) async {
  final fmt = (DateTime d) =>
    '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  final uri = Uri.parse('$baseUrl/tasas/variacion').replace(queryParameters: {
    'moneda': moneda,
    'desde': fmt(desde),
    'hasta': fmt(hasta),
  });
  final response = await http.get(uri, headers: _headers);
  return jsonDecode(response.body) as Map<String, dynamic>;
}

// Normalización ECU → EUR
Map<String, dynamic> normalizarTasas(Map<String, dynamic> raw) {
  final tasas = Map<String, dynamic>.from(raw['tasas'] ?? {});
  if (tasas.containsKey('ECU') && !tasas.containsKey('EUR')) {
    tasas['EUR'] = tasas['ECU'];
    tasas.remove('ECU');
  }
  return {...raw, 'tasas': tasas};
}
```

Para la gráfica con `fl_chart`:
```dart
// datos viene de response['datos']
List<FlSpot> puntos = (response['datos'] as List)
  .asMap()
  .entries
  .map((e) => FlSpot(e.key.toDouble(), (e.value['valor'] as num).toDouble()))
  .toList();
```