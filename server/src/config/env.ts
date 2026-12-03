// Autor: Adrian Alejandro Vazquez Zambrano · Contacto: adrian.ale.1130@gmail.com
// Archivo de autoría de Adrian Alejandro Vazquez Zambrano. Su distribución o modificación requiere su permiso expreso.

import 'dotenv/config';
import path from 'node:path';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta la variable de entorno requerida: ${name}`);
  }
  return value;
}

const isProduction = process.env.NODE_ENV === 'production';

export const env = {
  port: Number(process.env.PORT ?? 3000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction,
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:4200',
  angularDistPath: process.env.ANGULAR_DIST_PATH ?? null,
  appUrl: process.env.APP_URL ?? 'http://localhost:4200',
  db: {
    host: required('DB_HOST'),
    port: Number(process.env.DB_PORT ?? 3306),
    user: required('DB_USER'),
    password: required('DB_PASSWORD'),
    database: required('DB_NAME'),
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT ?? 10),
  },
  jwt: {
    secret: required('JWT_SECRET'),
    expiresIn: process.env.JWT_EXPIRES_IN ?? '8h',
  },
  security: {
    fielContrasenaKey: required('FIEL_CONTRASENA_KEY'),
  },
  mail: {
    host: process.env.SMTP_HOST ?? null,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER ?? null,
    pass: process.env.SMTP_PASS ?? null,
    from: process.env.EMAIL_FROM ?? 'Gestión Documental <no-reply@gdprod.local>',
  },
  integrity: {
    // Correo de respaldo si el manifiesto firmado no trae uno (normalmente el destino sale del manifiesto).
    alertEmail: process.env.INTEGRITY_ALERT_EMAIL ?? null,
    // Por defecto solo avisa por correo en produccion, para no enviar uno por cada guardado en desarrollo.
    alertEmailEnabled: process.env.INTEGRITY_ALERT_EMAIL_ENABLED
      ? process.env.INTEGRITY_ALERT_EMAIL_ENABLED === 'true'
      : isProduction,
  },
  backups: {
    dir: process.env.BACKUPS_DIR ?? path.join(__dirname, '../../backups'),
    mysqldumpPath: process.env.MYSQLDUMP_PATH ?? 'mysqldump',
    retencionDias: Number(process.env.BACKUPS_RETENCION_DIAS ?? 14),
  },
} as const;
