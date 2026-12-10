// Autor: Adrian Alejandro Vazquez Zambrano · Contacto: adrian.ale.1130@gmail.com
// Archivo de autoría de Adrian Alejandro Vazquez Zambrano. Su distribución o modificación requiere su permiso expreso.

import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/database';
import type {
  EmpresaChinaChecklistRow,
  EmpresaChinaRequisitoDocumentoRow,
  EmpresaChinaRequisitoValorRow,
  EmpresaChinaRow,
  EtapaChinaRow,
  EtapaRequisitoRow,
} from '../../types/db.types';
import type { CrearEmpresaChinaInput, CrearRequisitoPersonalizadoInput } from './empresas-chinas.types';

const TIPO_DOCUMENTO_CLAVE = 'REQUISITO_EMPRESA_CHINA';

interface TipoDocumentoIdRow extends RowDataPacket {
  id: number;
}

interface ValorActualRow extends RowDataPacket {
  id: number;
  documento_id: number | null;
  valor_texto: string | null;
  deleted_at: Date | null;
}

interface DocumentoIdRow extends RowDataPacket {
  id: number;
}

interface ProgresoRow extends RowDataPacket {
  total: number;
  completados: number;
}

const VALOR_JOIN = `
  SELECT
    ecr.id,
    ecr.empresa_china_id,
    ecr.requisito_id,
    er.codigo             AS requisito_codigo,
    er.etapa_num,
    ecr.documento_id,
    ecr.valor_texto,
    ecr.completado
  FROM empresa_china_requisitos ecr
  INNER JOIN etapa_requisitos er ON er.id = ecr.requisito_id AND er.deleted_at IS NULL
  WHERE ecr.deleted_at IS NULL
`;

export async function findEtapas(): Promise<EtapaChinaRow[]> {
  const [rows] = await pool.execute<EtapaChinaRow[]>(
    `SELECT num, nombre, personalizada FROM etapas_china WHERE deleted_at IS NULL ORDER BY num`,
  );
  return rows;
}

export async function findEtapaPorNum(num: number): Promise<EtapaChinaRow | null> {
  const [rows] = await pool.execute<EtapaChinaRow[]>(
    `SELECT num, nombre, personalizada FROM etapas_china WHERE num = ? AND deleted_at IS NULL LIMIT 1`,
    [num],
  );
  return rows[0] ?? null;
}

export async function crearEtapa(nombre: string, columnasIniciales: number, actorId: number): Promise<number> {
  const connection: PoolConnection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [siguienteRows] = await connection.execute<RowDataPacket[]>(
      `SELECT COALESCE(MAX(num), 0) + 1 AS siguiente FROM etapas_china FOR UPDATE`,
    );
    const num = Number(siguienteRows[0]?.siguiente ?? 1);
    await connection.execute<ResultSetHeader>(
      `INSERT INTO etapas_china (num, nombre, personalizada, creado_por, modificado_por) VALUES (?, ?, 1, ?, ?)`,
      [num, nombre, actorId, actorId],
    );
    for (let indice = 1; indice <= columnasIniciales; indice++) {
      await connection.execute<ResultSetHeader>(
        `INSERT INTO etapa_requisitos (etapa_num, codigo, descripcion, tipo_campo, personalizado, creado_por, modificado_por)
         VALUES (?, ?, ?, 'archivo', 0, ?, ?)`,
        [num, `${num}.${indice}`, `Columna ${indice}`, actorId, actorId],
      );
    }
    await connection.commit();
    return num;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function actualizarEtapa(num: number, nombre: string, actorId: number): Promise<void> {
  await pool.execute<ResultSetHeader>(
    `UPDATE etapas_china SET nombre = ?, modificado_por = ? WHERE num = ? AND deleted_at IS NULL`,
    [nombre, actorId, num],
  );
}

export async function eliminarEtapa(num: number, actorId: number): Promise<void> {
  await pool.execute<ResultSetHeader>(
    `UPDATE etapas_china SET deleted_at = NOW(), modificado_por = ? WHERE num = ? AND personalizada = 1 AND deleted_at IS NULL`,
    [actorId, num],
  );
}

export async function findRequisitosPorEtapa(etapaNum: number): Promise<EtapaRequisitoRow[]> {
  const [rows] = await pool.execute<EtapaRequisitoRow[]>(
    `SELECT id, etapa_num, codigo, descripcion, tipo_campo, personalizado FROM etapa_requisitos WHERE etapa_num = ? AND deleted_at IS NULL ORDER BY id`,
    [etapaNum],
  );
  return rows;
}

export async function findTodosRequisitos(): Promise<EtapaRequisitoRow[]> {
  const [rows] = await pool.execute<EtapaRequisitoRow[]>(
    `SELECT id, etapa_num, codigo, descripcion, tipo_campo, personalizado FROM etapa_requisitos WHERE deleted_at IS NULL ORDER BY etapa_num, id`,
  );
  return rows;
}

export async function findRequisitoPorCodigo(codigo: string): Promise<EtapaRequisitoRow | null> {
  const [rows] = await pool.execute<EtapaRequisitoRow[]>(
    `SELECT id, etapa_num, codigo, descripcion, tipo_campo, personalizado FROM etapa_requisitos WHERE codigo = ? AND deleted_at IS NULL LIMIT 1`,
    [codigo],
  );
  return rows[0] ?? null;
}

export async function findRequisitoPorId(id: number): Promise<EtapaRequisitoRow | null> {
  const [rows] = await pool.execute<EtapaRequisitoRow[]>(
    `SELECT id, etapa_num, codigo, descripcion, tipo_campo, personalizado FROM etapa_requisitos WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
    [id],
  );
  return rows[0] ?? null;
}

async function renumerarRequisitosPersonalizados(connection: PoolConnection, etapaNum: number): Promise<void> {
  await connection.execute(
    `UPDATE etapa_requisitos SET codigo = CONCAT('del-', id)
     WHERE etapa_num = ? AND deleted_at IS NOT NULL AND codigo NOT LIKE 'del-%'`,
    [etapaNum],
  );
  const [baseRows] = await connection.execute<RowDataPacket[]>(
    `SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(codigo, '.', -1) AS UNSIGNED)), 0) AS ultimo
     FROM etapa_requisitos WHERE etapa_num = ? AND personalizado = 0 AND deleted_at IS NULL`,
    [etapaNum],
  );
  const [personalizadas] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM etapa_requisitos WHERE etapa_num = ? AND personalizado = 1 AND deleted_at IS NULL ORDER BY id`,
    [etapaNum],
  );
  await connection.execute(
    `UPDATE etapa_requisitos SET codigo = CONCAT('tmp-', id)
     WHERE etapa_num = ? AND personalizado = 1 AND deleted_at IS NULL`,
    [etapaNum],
  );
  const ultimoBase = Number(baseRows[0]?.ultimo ?? 0);
  for (const [indice, fila] of personalizadas.entries()) {
    await connection.execute(`UPDATE etapa_requisitos SET codigo = ? WHERE id = ?`, [`${etapaNum}.${ultimoBase + indice + 1}`, fila.id]);
  }
}

export async function crearRequisitoPersonalizado(
  etapaNum: number,
  input: CrearRequisitoPersonalizadoInput,
  actorId: number,
): Promise<number> {
  const connection: PoolConnection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await renumerarRequisitosPersonalizados(connection, etapaNum);
    const [consecutivoRows] = await connection.execute<RowDataPacket[]>(
      `SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(codigo, '.', -1) AS UNSIGNED)), 0) + 1 AS siguiente
       FROM etapa_requisitos WHERE etapa_num = ? AND deleted_at IS NULL`,
      [etapaNum],
    );
    const codigo = `${etapaNum}.${Number(consecutivoRows[0]?.siguiente ?? 1)}`;
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO etapa_requisitos (etapa_num, codigo, descripcion, tipo_campo, personalizado, creado_por, modificado_por)
       VALUES (?, ?, ?, ?, 1, ?, ?)`,
      [etapaNum, codigo, input.descripcion, input.tipoCampo, actorId, actorId],
    );
    await connection.commit();
    return result.insertId;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function actualizarRequisito(id: number, descripcion: string, tipoCampo: string, actorId: number): Promise<void> {
  await pool.execute<ResultSetHeader>(
    `UPDATE etapa_requisitos SET descripcion = ?, tipo_campo = ?, modificado_por = ? WHERE id = ? AND deleted_at IS NULL`,
    [descripcion, tipoCampo, actorId, id],
  );
}

export async function eliminarRequisitoPersonalizado(id: number, etapaNum: number, actorId: number): Promise<void> {
  const connection: PoolConnection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute<ResultSetHeader>(
      `UPDATE etapa_requisitos SET deleted_at = NOW(), modificado_por = ? WHERE id = ? AND personalizado = 1`,
      [actorId, id],
    );
    await renumerarRequisitosPersonalizados(connection, etapaNum);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function findEmpresasActivas(): Promise<EmpresaChinaRow[]> {
  const [rows] = await pool.execute<EmpresaChinaRow[]>(
    `SELECT id, codigo, nombre, representante_legal, correo_electronico, telefono, fecha_registro,
            etapa_actual, estado, progreso_pct, created_at, updated_at
     FROM empresas_chinas WHERE deleted_at IS NULL ORDER BY nombre`,
  );
  return rows;
}

export interface ConteoPorEtapaYEstadoRow extends RowDataPacket {
  etapa_actual: number;
  estado: string;
  total: number;
}

export async function countPorEtapaYEstado(): Promise<ConteoPorEtapaYEstadoRow[]> {
  const [rows] = await pool.execute<ConteoPorEtapaYEstadoRow[]>(
    `SELECT etapa_actual, estado, COUNT(*) AS total
     FROM empresas_chinas
     WHERE deleted_at IS NULL
     GROUP BY etapa_actual, estado`,
  );
  return rows;
}

export async function findEmpresaById(id: number): Promise<EmpresaChinaRow | null> {
  const [rows] = await pool.execute<EmpresaChinaRow[]>(
    `SELECT id, codigo, nombre, representante_legal, correo_electronico, telefono, fecha_registro,
            etapa_actual, estado, progreso_pct, created_at, updated_at
     FROM empresas_chinas WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function findValoresPorEtapa(etapaNum: number): Promise<EmpresaChinaRequisitoValorRow[]> {
  const [rows] = await pool.execute<EmpresaChinaRequisitoValorRow[]>(
    `${VALOR_JOIN} AND er.etapa_num = ?`,
    [etapaNum],
  );
  return rows;
}

export async function findValoresPorEmpresa(empresaChinaId: number): Promise<EmpresaChinaRequisitoValorRow[]> {
  const [rows] = await pool.execute<EmpresaChinaRequisitoValorRow[]>(
    `${VALOR_JOIN} AND ecr.empresa_china_id = ?`,
    [empresaChinaId],
  );
  return rows;
}

export async function findDocumentosDeValores(valorIds: number[]): Promise<EmpresaChinaRequisitoDocumentoRow[]> {
  if (valorIds.length === 0) {
    return [];
  }
  const [rows] = await pool.query<EmpresaChinaRequisitoDocumentoRow[]>(
    `SELECT
       ecd.empresa_china_requisito_id AS requisito_valor_id,
       d.id                           AS documento_id,
       d.tipo_documento_id            AS doc_tipo_id,
       d.nombre_archivo               AS doc_nombre,
       d.ruta_storage                 AS doc_ruta,
       d.mime_type                    AS doc_mime,
       d.tamano_bytes                 AS doc_tam,
       d.subido_por                   AS doc_subido_por,
       d.created_at                   AS doc_creado
     FROM empresa_china_requisito_documentos ecd
     INNER JOIN documentos d ON d.id = ecd.documento_id AND d.deleted_at IS NULL
     WHERE ecd.empresa_china_requisito_id IN (?)
     ORDER BY d.created_at, d.id`,
    [valorIds],
  );
  return rows;
}

export async function findChecklistPorEtapa(etapaNum: number): Promise<EmpresaChinaChecklistRow[]> {
  const [rows] = await pool.execute<EmpresaChinaChecklistRow[]>(
    `SELECT empresa_china_id, etapa_num, completada, completada_en
     FROM empresa_china_etapa_checklist WHERE etapa_num = ?`,
    [etapaNum],
  );
  return rows;
}

export async function findChecklistPorEmpresa(empresaChinaId: number): Promise<EmpresaChinaChecklistRow[]> {
  const [rows] = await pool.execute<EmpresaChinaChecklistRow[]>(
    `SELECT empresa_china_id, etapa_num, completada, completada_en
     FROM empresa_china_etapa_checklist WHERE empresa_china_id = ?`,
    [empresaChinaId],
  );
  return rows;
}

export async function crear(input: CrearEmpresaChinaInput, actorId: number): Promise<number> {
  const connection: PoolConnection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const codigoTemporal = `TEMP-${Date.now()}`;
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO empresas_chinas (
         codigo, nombre, representante_legal, correo_electronico, telefono, fecha_registro,
         creado_por, modificado_por
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        codigoTemporal,
        input.nombre,
        input.representanteLegal,
        input.correoElectronico,
        input.telefono,
        input.fechaRegistro,
        actorId,
        actorId,
      ],
    );
    const id = result.insertId;
    const codigo = `CH-${String(id).padStart(4, '0')}`;

    await connection.execute<ResultSetHeader>(
      `UPDATE empresas_chinas SET codigo = ? WHERE id = ?`,
      [codigo, id],
    );

    await connection.commit();
    return id;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function eliminar(id: number, actorId: number): Promise<void> {
  await pool.execute<ResultSetHeader>(
    `UPDATE empresas_chinas SET deleted_at = NOW(), modificado_por = ? WHERE id = ?`,
    [actorId, id],
  );
}

export async function upsertChecklist(
  empresaChinaId: number,
  etapaNum: number,
  completada: boolean,
  actorId: number,
): Promise<void> {
  await pool.execute<ResultSetHeader>(
    `INSERT INTO empresa_china_etapa_checklist (empresa_china_id, etapa_num, completada, completada_en, creado_por, modificado_por)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE completada = VALUES(completada), completada_en = VALUES(completada_en), modificado_por = VALUES(modificado_por)`,
    [empresaChinaId, etapaNum, completada ? 1 : 0, completada ? new Date() : null, actorId, actorId],
  );
}

export async function findTipoDocumentoRequisito(): Promise<number | null> {
  const [rows] = await pool.execute<TipoDocumentoIdRow[]>(
    `SELECT id FROM tipos_documento WHERE clave = ? AND activo = 1 LIMIT 1`,
    [TIPO_DOCUMENTO_CLAVE],
  );
  return rows[0]?.id ?? null;
}

export async function findValorActual(
  empresaChinaId: number,
  requisitoId: number,
): Promise<ValorActualRow | null> {
  const [rows] = await pool.execute<ValorActualRow[]>(
    `SELECT id, documento_id FROM empresa_china_requisitos
     WHERE empresa_china_id = ? AND requisito_id = ? AND deleted_at IS NULL LIMIT 1`,
    [empresaChinaId, requisitoId],
  );
  return rows[0] ?? null;
}

export async function agregarDocumentoValor(
  empresaChinaId: number,
  requisitoId: number,
  documentoId: number,
  actorId: number,
): Promise<void> {
  const connection: PoolConnection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [actualRows] = await connection.execute<ValorActualRow[]>(
      `SELECT id, documento_id, valor_texto, deleted_at FROM empresa_china_requisitos
       WHERE empresa_china_id = ? AND requisito_id = ? LIMIT 1 FOR UPDATE`,
      [empresaChinaId, requisitoId],
    );
    const actual = actualRows[0];

    let valorId: number;
    if (!actual) {
      const [insertado] = await connection.execute<ResultSetHeader>(
        `INSERT INTO empresa_china_requisitos (empresa_china_id, requisito_id, documento_id, completado, creado_por, modificado_por)
         VALUES (?, ?, ?, 1, ?, ?)`,
        [empresaChinaId, requisitoId, documentoId, actorId, actorId],
      );
      valorId = insertado.insertId;
    } else {
      valorId = actual.id;
      const principal = actual.deleted_at === null ? (actual.documento_id ?? documentoId) : documentoId;
      await connection.execute<ResultSetHeader>(
        `UPDATE empresa_china_requisitos SET documento_id = ?, completado = 1, deleted_at = NULL, modificado_por = ? WHERE id = ?`,
        [principal, actorId, valorId],
      );
    }

    await connection.execute<ResultSetHeader>(
      `INSERT INTO empresa_china_requisito_documentos (empresa_china_requisito_id, documento_id, creado_por, modificado_por)
       VALUES (?, ?, ?, ?)`,
      [valorId, documentoId, actorId, actorId],
    );

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function eliminarDocumentoValor(
  empresaChinaId: number,
  requisitoId: number,
  documentoId: number,
  actorId: number,
): Promise<boolean> {
  const connection: PoolConnection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [actualRows] = await connection.execute<ValorActualRow[]>(
      `SELECT id, documento_id, valor_texto, deleted_at FROM empresa_china_requisitos
       WHERE empresa_china_id = ? AND requisito_id = ? AND deleted_at IS NULL LIMIT 1 FOR UPDATE`,
      [empresaChinaId, requisitoId],
    );
    const actual = actualRows[0];
    if (!actual) {
      await connection.rollback();
      return false;
    }

    const [vinculo] = await connection.execute<DocumentoIdRow[]>(
      `SELECT ecd.id FROM empresa_china_requisito_documentos ecd
       INNER JOIN documentos d ON d.id = ecd.documento_id AND d.deleted_at IS NULL
       WHERE ecd.empresa_china_requisito_id = ? AND ecd.documento_id = ? LIMIT 1`,
      [actual.id, documentoId],
    );
    if (!vinculo[0]) {
      await connection.rollback();
      return false;
    }

    await connection.execute<ResultSetHeader>(
      `UPDATE documentos SET deleted_at = NOW(), modificado_por = ? WHERE id = ?`,
      [actorId, documentoId],
    );

    const [restantes] = await connection.execute<DocumentoIdRow[]>(
      `SELECT d.id FROM empresa_china_requisito_documentos ecd
       INNER JOIN documentos d ON d.id = ecd.documento_id AND d.deleted_at IS NULL
       WHERE ecd.empresa_china_requisito_id = ?
       ORDER BY d.created_at, d.id LIMIT 1`,
      [actual.id],
    );
    const principalNuevo = restantes[0]?.id ?? null;

    if (actual.documento_id === documentoId) {
      await connection.execute<ResultSetHeader>(
        `UPDATE empresa_china_requisitos SET documento_id = ?, modificado_por = ? WHERE id = ?`,
        [principalNuevo, actorId, actual.id],
      );
    }
    if (principalNuevo === null && !actual.valor_texto) {
      await connection.execute<ResultSetHeader>(
        `UPDATE empresa_china_requisitos SET deleted_at = NOW(), modificado_por = ? WHERE id = ?`,
        [actorId, actual.id],
      );
    }

    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function upsertValorTexto(
  empresaChinaId: number,
  requisitoId: number,
  valorTexto: string,
  actorId: number,
): Promise<void> {
  await pool.execute<ResultSetHeader>(
    `INSERT INTO empresa_china_requisitos (empresa_china_id, requisito_id, valor_texto, completado, creado_por, modificado_por)
     VALUES (?, ?, ?, 1, ?, ?)
     ON DUPLICATE KEY UPDATE valor_texto = VALUES(valor_texto), completado = 1, deleted_at = NULL, modificado_por = VALUES(modificado_por)`,
    [empresaChinaId, requisitoId, valorTexto, actorId, actorId],
  );
}

export async function eliminarValor(
  empresaChinaId: number,
  requisitoId: number,
  actorId: number,
): Promise<void> {
  const connection: PoolConnection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [actualRows] = await connection.execute<ValorActualRow[]>(
      `SELECT id, documento_id, valor_texto, deleted_at FROM empresa_china_requisitos
       WHERE empresa_china_id = ? AND requisito_id = ? AND deleted_at IS NULL LIMIT 1 FOR UPDATE`,
      [empresaChinaId, requisitoId],
    );
    const actual = actualRows[0];

    if (actual) {
      await connection.execute<ResultSetHeader>(
        `UPDATE documentos SET deleted_at = NOW(), modificado_por = ?
         WHERE deleted_at IS NULL AND id IN (
           SELECT documento_id FROM empresa_china_requisito_documentos WHERE empresa_china_requisito_id = ?
         )`,
        [actorId, actual.id],
      );
      await connection.execute<ResultSetHeader>(
        `UPDATE empresa_china_requisitos SET deleted_at = NOW(), modificado_por = ? WHERE id = ?`,
        [actorId, actual.id],
      );
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function contarRequisitosEtapa(empresaChinaId: number, etapaNum: number): Promise<{ total: number; completados: number }> {
  const [rows] = await pool.execute<ProgresoRow[]>(
    `SELECT
       (SELECT COUNT(*) FROM etapa_requisitos WHERE etapa_num = ? AND personalizado = 0 AND deleted_at IS NULL) AS total,
       (SELECT COUNT(*) FROM empresa_china_requisitos ecr
          INNER JOIN etapa_requisitos er ON er.id = ecr.requisito_id
          WHERE er.etapa_num = ? AND er.personalizado = 0 AND er.deleted_at IS NULL
            AND ecr.empresa_china_id = ? AND ecr.completado = 1 AND ecr.deleted_at IS NULL) AS completados`,
    [etapaNum, etapaNum, empresaChinaId],
  );
  return rows[0] ?? { total: 0, completados: 0 };
}

export async function recalcularProgreso(empresaChinaId: number, actorId: number): Promise<void> {
  const [empresaRows] = await pool.execute<RowDataPacket[]>(
    `SELECT etapa_actual FROM empresas_chinas WHERE id = ? LIMIT 1`,
    [empresaChinaId],
  );
  const etapaActual = empresaRows[0]?.etapa_actual as number | undefined;
  if (!etapaActual) return;

  const { total, completados } = await contarRequisitosEtapa(empresaChinaId, etapaActual);
  const progresoPct = total > 0 ? Math.round((completados / total) * 100) : 0;

  await pool.execute<ResultSetHeader>(
    `UPDATE empresas_chinas SET progreso_pct = ?, modificado_por = ? WHERE id = ?`,
    [progresoPct, actorId, empresaChinaId],
  );
}

// El check list de una etapa no es un valor que el usuario capture a mano: se deriva de si
// ya se completaron todos los requisitos de esa etapa para esa empresa. Se recalcula cada
// vez que se sube o se elimina un requisito (ver empresas-chinas.service.ts).
export async function recalcularChecklist(empresaChinaId: number, etapaNum: number, actorId: number): Promise<void> {
  const { total, completados } = await contarRequisitosEtapa(empresaChinaId, etapaNum);
  const completada = total > 0 && completados === total;
  await upsertChecklist(empresaChinaId, etapaNum, completada, actorId);
}
