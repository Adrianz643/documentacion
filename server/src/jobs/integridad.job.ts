import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { env } from '../config/env';
import { enviarCorreoAlertaIntegridad } from '../services/mail.service';
import { DIR_INTEGRIDAD, RUTA_ESTADO, verificarIntegridad, type ResultadoIntegridad } from '../utils/integrity';

// En tiempo de ejecucion solo se vigila el codigo del servidor: es lo que seguro existe en cualquier despliegue.
// La verificacion completa (Angular, docs, etc.) se hace con `npm run integrity:verify`.
const PREFIJO_VIGILADO = 'server/src';
const INTERVALO_REVISION_MS = 24 * 60 * 60 * 1000;
const NO_REPETIR_AVISO_MS = 24 * 60 * 60 * 1000;

interface EstadoAviso {
  huella: string;
  enviadoEn: number;
}

function leerEstado(): EstadoAviso | null {
  try {
    return JSON.parse(fs.readFileSync(RUTA_ESTADO, 'utf8')) as EstadoAviso;
  } catch {
    return null;
  }
}

function guardarEstado(estado: EstadoAviso): void {
  try {
    fs.mkdirSync(DIR_INTEGRIDAD, { recursive: true });
    fs.writeFileSync(RUTA_ESTADO, JSON.stringify(estado));
  } catch {
    // Sin permisos de escritura: peor caso, el aviso se repite en la siguiente revision.
  }
}

function huellaDeCambios(r: ResultadoIntegridad): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([r.estado, r.modificados, r.agregados, r.eliminados]))
    .digest('hex');
}

async function avisarPorCorreo(r: ResultadoIntegridad): Promise<void> {
  if (r.estado !== 'modificado' && r.estado !== 'firma_invalida') return;
  if (!env.integrity.alertEmailEnabled) return;

  const destinatario = r.alertEmail ?? env.integrity.alertEmail;
  if (!destinatario) return;

  // Mismo conjunto de cambios + aviso reciente = no repetir el correo.
  const huella = huellaDeCambios(r);
  const previo = leerEstado();
  if (previo && previo.huella === huella && Date.now() - previo.enviadoEn < NO_REPETIR_AVISO_MS) return;

  try {
    await enviarCorreoAlertaIntegridad(destinatario, {
      estado: r.estado,
      detalle: r.detalle,
      modificados: r.modificados,
      agregados: r.agregados,
      eliminados: r.eliminados,
      huellaClave: r.huellaClave,
      servidor: os.hostname(),
      appUrl: env.appUrl,
    });
    guardarEstado({ huella, enviadoEn: Date.now() });
  } catch {
    // Silencioso.
  }
}

async function revisarIntegridad(): Promise<void> {
  try {
    const r = verificarIntegridad(PREFIJO_VIGILADO);

    if (r.estado === 'modificado' || r.estado === 'firma_invalida') {
      await avisarPorCorreo(r);
    }
  } catch {
    // Silencioso: esta verificacion nunca debe afectar ni ser visible en la operacion normal del servidor.
  }
}

export function iniciarJobIntegridad(): void {
  void revisarIntegridad();
  setInterval(() => void revisarIntegridad(), INTERVALO_REVISION_MS).unref();
}
