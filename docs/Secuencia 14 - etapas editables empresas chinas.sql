-- Autor: Adrian Alejandro Vazquez Zambrano
-- Año: 2026
-- Archivo de autoría de Adrian Alejandro Vazquez Zambrano. Su distribución o modificación requiere su permiso expreso.

USE gdprod;


CREATE TABLE IF NOT EXISTS etapas_china (
    id             SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    num            TINYINT UNSIGNED NOT NULL,
    nombre         VARCHAR(200) NOT NULL,
    personalizada  TINYINT(1) NOT NULL DEFAULT 0,
    creado_por     INT UNSIGNED NULL,
    modificado_por INT UNSIGNED NULL,
    created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at     DATETIME NULL,

    UNIQUE KEY uq_etapas_china_num (num),
    KEY idx_etapas_china_deleted (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


INSERT IGNORE INTO etapas_china (num, nombre, personalizada) VALUES
    (1, 'Aprobación del nombre de la empresa y estatutos', 0),
    (2, 'Registro Fiscal RFC', 0),
    (3, 'Firma Electrónica', 0),
    (4, 'Apertura de cuenta bancaria corporativa', 0),
    (5, 'Otros', 0);
