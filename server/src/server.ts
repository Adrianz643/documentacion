// Autor: Adrian Alejandro Vazquez Zambrano · Contacto: adrian.ale.1130@gmail.com
// Archivo de autoría de Adrian Alejandro Vazquez Zambrano. Su distribución o modificación requiere su permiso expreso.

import { createApp } from './app';
import { env } from './config/env';
import { pool } from './config/database';
import { iniciarJobBackup } from './jobs/backup.job';
import { iniciarJobFielVencimiento } from './jobs/fielVencimiento.job';
import { iniciarJobDeclaracionesMensuales } from './jobs/declaracionesMensuales.job';
import { iniciarJobFacturasVencimiento } from './jobs/facturasVencimiento.job';
import { iniciarJobPurgaPapelera } from './jobs/papeleraPurge.job';
import { iniciarJobIntegridad } from './jobs/integridad.job';

async function bootstrap(): Promise<void> {
  await pool.query('SELECT 1');

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`Servidor escuchando en el puerto ${env.port} (${env.nodeEnv})`);
  });

  iniciarJobFielVencimiento();
  iniciarJobDeclaracionesMensuales();
  iniciarJobFacturasVencimiento();
  iniciarJobPurgaPapelera();
  iniciarJobBackup();
  iniciarJobIntegridad();
}

bootstrap().catch((error: unknown) => {
  console.error('No fue posible iniciar el servidor:', error);
  process.exit(1);
});
