import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Nucleo de la verificacion de integridad del codigo.
 *
 * Idea: al generar el comprimido que se entrega, el autor firma (Ed25519) un manifiesto con el
 * SHA-256 de cada archivo. El proyecto solo lleva la clave PUBLICA, asi que cualquiera puede
 * verificar pero solo el autor puede emitir un manifiesto valido. Es deteccion, no bloqueo.
 *
 * Solo usa node:crypto/fs para poder ejecutarse tanto desde el servidor como desde los scripts CLI.
 */

// server/src/utils (tsx) o server/dist/utils (build) -> tres niveles arriba es la raiz del repo.
export const RAIZ_PROYECTO = path.resolve(__dirname, '../../..');
export const DIR_INTEGRIDAD = path.join(RAIZ_PROYECTO, 'server', 'integrity');
export const RUTA_MANIFIESTO = path.join(DIR_INTEGRIDAD, 'manifest.json');
export const RUTA_CLAVE_PUBLICA = path.join(DIR_INTEGRIDAD, 'public.pem');
export const RUTA_ESTADO = path.join(DIR_INTEGRIDAD, 'estado.json');

const DIRS_EXCLUIDOS = new Set([
  'node_modules', '.git', '.angular', 'dist', 'uploads', 'backups',
  '.claude', 'tmp', 'out-tsc', 'coverage', '.idea', '.vscode', '.history',
]);
const ARCHIVOS_EXCLUIDOS = new Set(['.env', '.env.local', 'Thumbs.db', '.DS_Store']);
const EXTENSIONES_EXCLUIDAS = ['.zip', '.log'];
// El manifiesto no puede incluirse a si mismo; el estado cambia en cada ejecucion.
const RUTAS_EXCLUIDAS = new Set(['server/integrity']);

export interface Manifiesto {
  version: 1;
  generadoEn: string;
  alertEmail: string | null;
  archivos: Record<string, string>;
  firma: string;
}

export type EstadoIntegridad =
  | 'ok'
  | 'modificado'
  | 'firma_invalida'
  | 'sin_manifiesto'
  | 'sin_clave_publica'
  | 'omitido';

export interface ResultadoIntegridad {
  estado: EstadoIntegridad;
  detalle: string;
  modificados: string[];
  agregados: string[];
  eliminados: string[];
  huellaClave: string | null;
  alertEmail: string | null;
  generadoEn: string | null;
}

function aPosix(ruta: string): string {
  return ruta.split(path.sep).join('/');
}

/** Hash SHA-256 del archivo. Los textos se normalizan a LF para que CRLF (Windows/autocrlf) no cambie el hash. */
function hashArchivo(rutaAbsoluta: string): string {
  const contenido = fs.readFileSync(rutaAbsoluta);
  const esTexto = !contenido.subarray(0, 8000).includes(0);
  const bytes = esTexto
    ? Buffer.from(contenido.toString('latin1').replace(/\r\n/g, '\n'), 'latin1')
    : contenido;
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function recorrer(dirAbsoluto: string, salida: Record<string, string>): void {
  for (const entrada of fs.readdirSync(dirAbsoluto, { withFileTypes: true })) {
    const absoluta = path.join(dirAbsoluto, entrada.name);
    const relativa = aPosix(path.relative(RAIZ_PROYECTO, absoluta));

    if (entrada.isSymbolicLink()) continue;

    if (entrada.isDirectory()) {
      if (DIRS_EXCLUIDOS.has(entrada.name) || RUTAS_EXCLUIDAS.has(relativa)) continue;
      recorrer(absoluta, salida);
    } else if (entrada.isFile()) {
      if (ARCHIVOS_EXCLUIDOS.has(entrada.name)) continue;
      if (EXTENSIONES_EXCLUIDAS.some((ext) => entrada.name.endsWith(ext))) continue;
      salida[relativa] = hashArchivo(absoluta);
    }
  }
}

/** Calcula las huellas de los archivos bajo `prefijo` (relativo a la raiz del repo; '' = todo). */
export function calcularHuellas(prefijo = ''): Record<string, string> {
  const inicio = path.join(RAIZ_PROYECTO, prefijo);
  const salida: Record<string, string> = {};
  if (fs.existsSync(inicio)) recorrer(inicio, salida);
  return salida;
}

function payloadFirmado(m: Pick<Manifiesto, 'version' | 'generadoEn' | 'alertEmail' | 'archivos'>): Buffer {
  const archivos = Object.entries(m.archivos).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return Buffer.from(
    JSON.stringify({ version: m.version, generadoEn: m.generadoEn, alertEmail: m.alertEmail, archivos }),
    'utf8',
  );
}

export function firmarManifiesto(
  claveprivadaPem: string,
  alertEmail: string | null,
  archivos: Record<string, string>,
): Manifiesto {
  const base = { version: 1 as const, generadoEn: new Date().toISOString(), alertEmail, archivos };
  const firma = crypto.sign(null, payloadFirmado(base), crypto.createPrivateKey(claveprivadaPem));
  return { ...base, firma: firma.toString('base64') };
}

/** Primeros 16 hex del SHA-256 de la clave publica, para compararla a ojo con la del autor. */
export function huellaClavePublica(clavePublicaPem: string): string {
  const der = crypto.createPublicKey(clavePublicaPem).export({ type: 'spki', format: 'der' });
  return crypto.createHash('sha256').update(der).digest('hex').slice(0, 16).replace(/(.{4})(?=.)/g, '$1 ');
}

function resultadoVacio(estado: EstadoIntegridad, detalle: string): ResultadoIntegridad {
  return {
    estado, detalle, modificados: [], agregados: [], eliminados: [],
    huellaClave: null, alertEmail: null, generadoEn: null,
  };
}

/**
 * Compara el codigo actual contra el manifiesto firmado.
 * `prefijo` limita la comparacion a una subcarpeta (p. ej. 'server/src' en tiempo de ejecucion).
 */
export function verificarIntegridad(prefijo = ''): ResultadoIntegridad {
  if (prefijo && !fs.existsSync(path.join(RAIZ_PROYECTO, prefijo))) {
    return resultadoVacio('omitido', `No existe ${prefijo} (build sin codigo fuente): verificacion omitida.`);
  }
  if (!fs.existsSync(RUTA_MANIFIESTO)) {
    return resultadoVacio('sin_manifiesto', 'No hay manifiesto de integridad (server/integrity/manifest.json).');
  }
  if (!fs.existsSync(RUTA_CLAVE_PUBLICA)) {
    return resultadoVacio('sin_clave_publica', 'Falta la clave publica (server/integrity/public.pem).');
  }

  const clavePublicaPem = fs.readFileSync(RUTA_CLAVE_PUBLICA, 'utf8');
  let huellaClave: string | null = null;
  let manifiesto: Manifiesto;
  let firmaValida = false;

  try {
    huellaClave = huellaClavePublica(clavePublicaPem);
    manifiesto = JSON.parse(fs.readFileSync(RUTA_MANIFIESTO, 'utf8')) as Manifiesto;
    firmaValida = crypto.verify(
      null,
      payloadFirmado(manifiesto),
      crypto.createPublicKey(clavePublicaPem),
      Buffer.from(manifiesto.firma, 'base64'),
    );
  } catch {
    return {
      ...resultadoVacio('firma_invalida', 'El manifiesto o la clave publica estan corruptos o fueron alterados.'),
      huellaClave,
    };
  }

  const raizPrefijo = prefijo ? `${prefijo.replace(/\/$/, '')}/` : '';
  const esperados = Object.entries(manifiesto.archivos).filter(([ruta]) => ruta.startsWith(raizPrefijo));
  const actuales = calcularHuellas(prefijo);

  const modificados: string[] = [];
  const eliminados: string[] = [];
  const mapaEsperado = new Set<string>();
  for (const [ruta, hash] of esperados) {
    mapaEsperado.add(ruta);
    const actual = actuales[ruta];
    if (actual === undefined) eliminados.push(ruta);
    else if (actual !== hash) modificados.push(ruta);
  }
  const agregados = Object.keys(actuales).filter((ruta) => !mapaEsperado.has(ruta));

  const hayCambios = modificados.length + eliminados.length + agregados.length > 0;
  const estado: EstadoIntegridad = !firmaValida ? 'firma_invalida' : hayCambios ? 'modificado' : 'ok';
  const detalle = !firmaValida
    ? 'La firma del manifiesto NO es valida: el manifiesto o la clave publica fueron alterados.'
    : hayCambios
      ? `${modificados.length} modificado(s), ${agregados.length} agregado(s), ${eliminados.length} eliminado(s).`
      : 'El codigo coincide con el manifiesto firmado.';

  return {
    estado, detalle, modificados, agregados, eliminados,
    huellaClave, alertEmail: manifiesto.alertEmail, generadoEn: manifiesto.generadoEn,
  };
}
