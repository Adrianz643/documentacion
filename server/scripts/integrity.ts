/**
 * CLI de integridad del codigo.
 *
 *   npm run integrity:keygen                          genera el par de claves (una sola vez)
 *   npm run integrity:sign -- --email tu@correo.com   firma el manifiesto (antes de crear el comprimido)
 *   npm run integrity:verify                          compara TODO el proyecto contra el manifiesto
 *
 * La clave privada se guarda FUERA del proyecto (~/.gdprod-integrity/private.pem) para que nunca
 * viaje en el comprimido. Se puede cambiar con --key <ruta> o INTEGRITY_PRIVATE_KEY_PATH.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DIR_INTEGRIDAD,
  RUTA_CLAVE_PUBLICA,
  RUTA_MANIFIESTO,
  calcularHuellas,
  firmarManifiesto,
  huellaClavePublica,
  verificarIntegridad,
} from '../src/utils/integrity';

function argumento(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function rutaClavePrivada(): string {
  return path.resolve(
    argumento('key') ?? process.env.INTEGRITY_PRIVATE_KEY_PATH ?? path.join(os.homedir(), '.gdprod-integrity', 'private.pem'),
  );
}

function publicaDesdePrivada(privadaPem: string): string {
  return crypto.createPublicKey(crypto.createPrivateKey(privadaPem)).export({ type: 'spki', format: 'pem' }).toString();
}

function keygen(): void {
  const destino = rutaClavePrivada();
  if (fs.existsSync(destino)) {
    console.error(`Ya existe una clave privada en ${destino}. No se sobrescribe (invalidaria lo ya entregado).`);
    process.exit(1);
  }
  const { privateKey } = crypto.generateKeyPairSync('ed25519');
  const privadaPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, privadaPem, { mode: 0o600 });
  fs.mkdirSync(DIR_INTEGRIDAD, { recursive: true });
  fs.writeFileSync(RUTA_CLAVE_PUBLICA, publicaDesdePrivada(privadaPem));

  console.log(`Clave privada: ${destino}  (GUARDALA, no la compartas ni la metas al proyecto)`);
  console.log(`Clave publica: ${RUTA_CLAVE_PUBLICA}`);
  console.log(`Huella de la clave publica: ${huellaClavePublica(publicaDesdePrivada(privadaPem))}`);
}

function sign(): void {
  const email = argumento('email') ?? process.env.INTEGRITY_ALERT_EMAIL;
  if (!email) {
    console.error('Falta el correo donde quieres recibir los avisos: --email tu@correo.com');
    process.exit(1);
  }
  const origen = rutaClavePrivada();
  if (!fs.existsSync(origen)) {
    console.error(`No hay clave privada en ${origen}. Ejecuta primero: npm run integrity:keygen`);
    process.exit(1);
  }

  const privadaPem = fs.readFileSync(origen, 'utf8');
  const publicaPem = publicaDesdePrivada(privadaPem);
  fs.mkdirSync(DIR_INTEGRIDAD, { recursive: true });
  fs.writeFileSync(RUTA_CLAVE_PUBLICA, publicaPem);

  const archivos = calcularHuellas();
  const manifiesto = firmarManifiesto(privadaPem, email, archivos);
  fs.writeFileSync(RUTA_MANIFIESTO, `${JSON.stringify(manifiesto, null, 2)}\n`);

  console.log(`Manifiesto firmado con ${Object.keys(archivos).length} archivos -> ${RUTA_MANIFIESTO}`);
  console.log(`Avisos a: ${email}`);
  console.log(`Huella de la clave publica: ${huellaClavePublica(publicaPem)}`);
}

function verify(): void {
  const r = verificarIntegridad();
  console.log(`Estado: ${r.estado}\n${r.detalle}`);
  if (r.huellaClave) console.log(`Huella de la clave publica: ${r.huellaClave}`);
  if (r.generadoEn) console.log(`Manifiesto generado: ${r.generadoEn}`);
  for (const [titulo, lista] of [['Modificados', r.modificados], ['Agregados', r.agregados], ['Eliminados', r.eliminados]] as const) {
    if (lista.length) console.log(`\n${titulo}:\n${lista.map((f) => `  - ${f}`).join('\n')}`);
  }
  process.exit(r.estado === 'ok' ? 0 : 1);
}

const comando = process.argv[2];
if (comando === 'keygen') keygen();
else if (comando === 'sign') sign();
else if (comando === 'verify') verify();
else {
  console.error('Uso: integrity <keygen|sign|verify>');
  process.exit(1);
}
