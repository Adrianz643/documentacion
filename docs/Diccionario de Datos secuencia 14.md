# Diccionario de Datos — Sistema de Gestión Documental (`gdprod`)
**Módulo:** Etapas editables de Empresas Chinas
**Motor de Base de Datos:** MySQL 8.0 (InnoDB)
**Codificación / Collation:** `utf8mb4` / `utf8mb4_unicode_ci`

---

## Resumen de Tablas por Capa

| Capa | Tabla | Tipo | Descripción |
| :--- | :--- | :--- | :--- |
| **Capa 2** | `etapas_china` | Catálogo | Etapas del proceso de Empresas Chinas: número, nombre y si fue creada por un usuario. |

**Motivación:** hasta la Secuencia 13 las 5 etapas estaban fijas en el código (nombre y cantidad). Ahora el superadmin puede cambiar el nombre de una etapa, agregar etapas nuevas y eliminar las que él mismo creó. Los requisitos (columnas) de cada etapa siguen en `etapa_requisitos`, enlazados por `etapa_num`.

---

## Capa 2 — Catálogos

### 1. `etapas_china`

| Columna | Tipo de Dato | Nulo | Default | Llave / Índice | Descripción |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `id` | `SMALLINT UNSIGNED` | NO | — | **PK** | Identificador autoincremental. |
| `num` | `TINYINT UNSIGNED` | NO | — | **UQ** `uq_etapas_china_num` | Número de la etapa. Coincide con `etapa_requisitos.etapa_num`, `empresas_chinas.etapa_actual` y `empresa_china_etapa_checklist.etapa_num`. Nunca se reutiliza. |
| `nombre` | `VARCHAR(200)` | NO | — | — | Nombre visible de la etapa. |
| `personalizada` | `TINYINT(1)` | NO | `0` | — | `1` si la creó un usuario; solo esas se pueden eliminar. Las etapas 1 a 5 originales valen `0`. |
| `creado_por` | `INT UNSIGNED` | SÍ | `NULL` | — | Usuario que creó el registro. |
| `modificado_por` | `INT UNSIGNED` | SÍ | `NULL` | — | Último usuario que lo modificó. |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | — | Fecha de creación. |
| `updated_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` (ON UPDATE) | — | Fecha de última modificación. |
| `deleted_at` | `DATETIME` | SÍ | `NULL` | **IDX** `idx_etapas_china_deleted` | Borrado lógico. |

---

## Reglas de negocio (aplicadas en la aplicación, no en la BD)

- **Datos iniciales:** la Secuencia 14 inserta las etapas 1 a 5 con los nombres que tenían en el código.
- **Crear etapa:** toma el siguiente número (máximo histórico + 1, incluidas las eliminadas) y crea 5 columnas iniciales (`N.1` a `N.5`, nombre «Columna 1» a «Columna 5», tipo `archivo`) en `etapa_requisitos`, que luego se pueden renombrar, cambiar de tipo y ampliar.
- **Eliminar etapa:** solo etapas con `personalizada = 1`; se marca `deleted_at` y se conservan sus columnas y datos.
- **Permisos:** crear, renombrar y eliminar etapas es exclusivo del rol superadmin.
- **API:** `GET /api/empresas-chinas/etapas`, `POST /api/empresas-chinas/etapas`, `PATCH /api/empresas-chinas/etapas/:num`, `DELETE /api/empresas-chinas/etapas/:num`.
