// Autor: Adrian Alejandro Vazquez Zambrano · Contacto: adrian.ale.1130@gmail.com
// Archivo de autoría de Adrian Alejandro Vazquez Zambrano. Su distribución o modificación requiere su permiso expreso.

import { HttpError } from '../../utils/httpError';
import { guardarArchivo } from '../../utils/fileStorage';
import { insertarDocumentoGenerico } from '../../utils/documentos';
import type {
  EmpresaChinaChecklistRow,
  EmpresaChinaRequisitoDocumentoRow,
  EmpresaChinaRequisitoValorRow,
  EmpresaChinaRow,
  EtapaChinaRow,
  EtapaRequisitoRow,
} from '../../types/db.types';
import * as actividadService from '../actividad/actividad.service';
import * as repository from './empresas-chinas.repository';
import type {
  ArchivoSubidoInput,
  CrearEmpresaChinaInput,
  ActualizarRequisitoInput,
  CrearRequisitoPersonalizadoInput,
  DocumentoDTO,
  EmpresaChinaDTO,
  EmpresaChinaDetalleDTO,
  EmpresaChinaRequisitoDTO,
  EtapaChinaDTO,
  EtapaDetalleDTO,
  EtapaRequisitoDTO,
  FilaEtapaDTO,
  KpiEmpresasChinasDTO,
} from './empresas-chinas.types';

const EMPRESA_ID_CHINAS = 2;

const MAX_ETAPAS = 50;
const COLUMNAS_INICIALES_ETAPA = 5;

function mapEmpresa(row: EmpresaChinaRow): EmpresaChinaDTO {
  return {
    id: row.id,
    codigo: row.codigo,
    nombre: row.nombre,
    representanteLegal: row.representante_legal,
    correoElectronico: row.correo_electronico,
    telefono: row.telefono,
    fechaRegistro: row.fecha_registro ? row.fecha_registro.toISOString().slice(0, 10) : null,
    etapaActual: row.etapa_actual,
    estado: row.estado,
    progresoPct: row.progreso_pct,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function mapRequisito(row: EtapaRequisitoRow): EtapaRequisitoDTO {
  return {
    id: row.id,
    etapaNum: row.etapa_num,
    codigo: row.codigo,
    descripcion: row.descripcion,
    tipoCampo: row.tipo_campo,
    personalizado: row.personalizado === 1,
  };
}

function mapDocumento(row: EmpresaChinaRequisitoDocumentoRow): DocumentoDTO {
  return {
    id: row.documento_id,
    empresaId: EMPRESA_ID_CHINAS,
    propietarioId: null,
    tipoDocumentoId: row.doc_tipo_id,
    nombreArchivo: row.doc_nombre,
    rutaStorage: row.doc_ruta,
    mimeType: row.doc_mime,
    tamanoByes: row.doc_tam,
    subidoPor: row.doc_subido_por,
    createdAt: row.doc_creado.toISOString(),
  };
}

function mapValor(row: EmpresaChinaRequisitoValorRow, documentos: DocumentoDTO[]): EmpresaChinaRequisitoDTO {
  return {
    id: row.id,
    empresaChinaId: row.empresa_china_id,
    requisitoId: row.requisito_id,
    documentoId: documentos[0]?.id ?? null,
    documento: documentos[0] ?? null,
    documentos,
    valorTexto: row.valor_texto,
    completado: row.completado === 1,
  };
}

async function mapValores(valores: EmpresaChinaRequisitoValorRow[]): Promise<Map<number, EmpresaChinaRequisitoDTO>> {
  const documentos = await repository.findDocumentosDeValores(valores.map((v) => v.id));
  const documentosPorValor = new Map<number, DocumentoDTO[]>();
  for (const doc of documentos) {
    const lista = documentosPorValor.get(doc.requisito_valor_id) ?? [];
    lista.push(mapDocumento(doc));
    documentosPorValor.set(doc.requisito_valor_id, lista);
  }
  return new Map(valores.map((v) => [v.id, mapValor(v, documentosPorValor.get(v.id) ?? [])]));
}

function mapEtapa(row: EtapaChinaRow): EtapaChinaDTO {
  return { num: row.num, nombre: row.nombre, personalizada: row.personalizada === 1 };
}

async function asegurarEtapa(etapaNum: number): Promise<EtapaChinaRow> {
  const etapa = await repository.findEtapaPorNum(etapaNum);
  if (!etapa) {
    throw new HttpError(404, 'Etapa no encontrada');
  }
  return etapa;
}

function exigirSuperadmin(actor: { rol: string }): void {
  if (actor.rol.toLowerCase() !== 'superadmin') {
    throw new HttpError(403, 'No tienes permiso para editar etapas');
  }
}

export async function listarEtapas(): Promise<EtapaChinaDTO[]> {
  const rows = await repository.findEtapas();
  return rows.map(mapEtapa);
}

export async function crearEtapa(nombre: string, actor: { sub: number; rol: string }): Promise<EtapaChinaDTO[]> {
  exigirSuperadmin(actor);
  const existentes = await repository.findEtapas();
  if (existentes.length >= MAX_ETAPAS) {
    throw new HttpError(400, `No se pueden crear mas de ${MAX_ETAPAS} etapas`);
  }
  const num = await repository.crearEtapa(nombre, COLUMNAS_INICIALES_ETAPA, actor.sub);
  void actividadService.registrar({
    usuarioId: actor.sub,
    modulo: 'EMPRESAS_CHINAS',
    accion: 'crear',
    descripcion: `Agregó la Etapa ${num}: "${nombre}"`,
    referenciaTabla: 'etapas_china',
    referenciaId: num,
  });
  return listarEtapas();
}

export async function renombrarEtapa(num: number, nombre: string, actor: { sub: number; rol: string }): Promise<EtapaChinaDTO[]> {
  exigirSuperadmin(actor);
  const etapa = await asegurarEtapa(num);
  await repository.actualizarEtapa(num, nombre, actor.sub);
  void actividadService.registrar({
    usuarioId: actor.sub,
    modulo: 'EMPRESAS_CHINAS',
    accion: 'editar',
    descripcion: `Renombró la Etapa ${num} de "${etapa.nombre}" a "${nombre}"`,
    referenciaTabla: 'etapas_china',
    referenciaId: num,
  });
  return listarEtapas();
}

export async function eliminarEtapa(num: number, actor: { sub: number; rol: string }): Promise<EtapaChinaDTO[]> {
  exigirSuperadmin(actor);
  const etapa = await asegurarEtapa(num);
  if (etapa.personalizada !== 1) {
    throw new HttpError(400, 'Solo se pueden eliminar etapas creadas por un usuario');
  }
  await repository.eliminarEtapa(num, actor.sub);
  void actividadService.registrar({
    usuarioId: actor.sub,
    modulo: 'EMPRESAS_CHINAS',
    accion: 'eliminar',
    descripcion: `Eliminó la Etapa ${num}: "${etapa.nombre}"`,
    referenciaTabla: 'etapas_china',
    referenciaId: num,
  });
  return listarEtapas();
}

export async function listarRequisitosPorEtapa(etapaNum: number): Promise<EtapaRequisitoDTO[]> {
  await asegurarEtapa(etapaNum);
  const rows = await repository.findRequisitosPorEtapa(etapaNum);
  return rows.map(mapRequisito);
}

function validarValorPersonalizado(tipoCampo: string, valor: string): void {
  if (tipoCampo === 'numero' && (!valor || !Number.isFinite(Number(valor)))) {
    throw new HttpError(400, 'El valor debe ser un numero');
  }
  if (tipoCampo === 'fecha' && (!/^\d{4}-\d{2}-\d{2}$/.test(valor) || Number.isNaN(Date.parse(valor)))) {
    throw new HttpError(400, 'El valor debe ser una fecha valida');
  }
  if (tipoCampo === 'boolean' && valor !== 'Sí' && valor !== 'No') {
    throw new HttpError(400, 'El valor debe ser Sí o No');
  }
}

export async function crearRequisitoPersonalizado(
  etapaNum: number,
  input: CrearRequisitoPersonalizadoInput,
  actorId: number,
): Promise<EtapaRequisitoDTO[]> {
  await asegurarEtapa(etapaNum);
  const id = await repository.crearRequisitoPersonalizado(etapaNum, input, actorId);
  void actividadService.registrar({
    usuarioId: actorId,
    modulo: 'EMPRESAS_CHINAS',
    accion: 'crear',
    descripcion: `Agregó la columna "${input.descripcion}" en la Etapa ${etapaNum}`,
    referenciaTabla: 'etapa_requisitos',
    referenciaId: id,
  });
  return listarRequisitosPorEtapa(etapaNum);
}

export async function actualizarRequisito(
  id: number,
  input: ActualizarRequisitoInput,
  actor: { sub: number; rol: string },
): Promise<EtapaRequisitoDTO[]> {
  if (actor.rol.toLowerCase() !== 'superadmin') {
    throw new HttpError(403, 'No tienes permiso para editar columnas');
  }
  const requisito = await repository.findRequisitoPorId(id);
  if (!requisito) {
    throw new HttpError(404, 'Columna no encontrada');
  }
  const tipoCampo = input.tipoCampo ?? requisito.tipo_campo;
  const cambioTipo = tipoCampo !== requisito.tipo_campo;
  await repository.actualizarRequisito(id, input.descripcion, tipoCampo, actor.sub);
  const detalleTipo = cambioTipo ? ` y su tipo de ${requisito.tipo_campo} a ${tipoCampo}` : '';
  void actividadService.registrar({
    usuarioId: actor.sub,
    modulo: 'EMPRESAS_CHINAS',
    accion: 'editar',
    descripcion: `Editó la columna "${requisito.descripcion}" (nombre: "${input.descripcion}"${detalleTipo}) en la Etapa ${requisito.etapa_num}`,
    referenciaTabla: 'etapa_requisitos',
    referenciaId: id,
  });
  return listarRequisitosPorEtapa(requisito.etapa_num);
}

export async function eliminarRequisitoPersonalizado(id: number, actorId: number): Promise<EtapaRequisitoDTO[]> {
  const requisito = await repository.findRequisitoPorId(id);
  if (!requisito) {
    throw new HttpError(404, 'Columna no encontrada');
  }
  if (requisito.personalizado !== 1) {
    throw new HttpError(400, 'Solo se pueden eliminar columnas personalizadas');
  }
  await repository.eliminarRequisitoPersonalizado(id, requisito.etapa_num, actorId);
  void actividadService.registrar({
    usuarioId: actorId,
    modulo: 'EMPRESAS_CHINAS',
    accion: 'eliminar',
    descripcion: `Eliminó la columna "${requisito.descripcion}" de la Etapa ${requisito.etapa_num}`,
    referenciaTabla: 'etapa_requisitos',
    referenciaId: id,
  });
  return listarRequisitosPorEtapa(requisito.etapa_num);
}

export async function listarEtapa(etapaNum: number): Promise<FilaEtapaDTO[]> {
  await asegurarEtapa(etapaNum);
  const [empresas, valores, checklist] = await Promise.all([
    repository.findEmpresasActivas(),
    repository.findValoresPorEtapa(etapaNum),
    repository.findChecklistPorEtapa(etapaNum),
  ]);

  const valoresMapeados = await mapValores(valores);
  const valoresPorEmpresa = new Map<number, Record<string, EmpresaChinaRequisitoDTO>>();
  for (const row of valores) {
    if (!valoresPorEmpresa.has(row.empresa_china_id)) {
      valoresPorEmpresa.set(row.empresa_china_id, {});
    }
    valoresPorEmpresa.get(row.empresa_china_id)![row.requisito_codigo] = valoresMapeados.get(row.id)!;
  }

  const checklistPorEmpresa = new Map<number, boolean>();
  for (const row of checklist) {
    checklistPorEmpresa.set(row.empresa_china_id, row.completada === 1);
  }

  return empresas.map((empresa) => ({
    ...mapEmpresa(empresa),
    requisitos: valoresPorEmpresa.get(empresa.id) ?? {},
    checkList: checklistPorEmpresa.get(empresa.id) ?? false,
  }));
}

export async function obtenerDetalle(id: number): Promise<EmpresaChinaDetalleDTO> {
  const empresa = await repository.findEmpresaById(id);
  if (!empresa) {
    throw new HttpError(404, 'Empresa no encontrada');
  }

  const [etapasCatalogo, requisitos, valores, checklist] = await Promise.all([
    repository.findEtapas(),
    repository.findTodosRequisitos(),
    repository.findValoresPorEmpresa(id),
    repository.findChecklistPorEmpresa(id),
  ]);

  const valoresMapeados = await mapValores(valores);
  const valoresPorCodigo = new Map<string, EmpresaChinaRequisitoDTO>();
  for (const row of valores) {
    valoresPorCodigo.set(row.requisito_codigo, valoresMapeados.get(row.id)!);
  }
  const checklistPorEtapa = new Map<number, boolean>();
  for (const row of checklist) {
    checklistPorEtapa.set(row.etapa_num, row.completada === 1);
  }

  const etapas: EtapaDetalleDTO[] = etapasCatalogo.map(({ num: etapaNum, nombre }) => {
    const requisitosEtapa = requisitos.filter((r) => r.etapa_num === etapaNum);
    return {
      etapaNum,
      nombre,
      requisitosEstado: requisitosEtapa.map((req) => ({
        req: mapRequisito(req),
        valor: valoresPorCodigo.get(req.codigo),
      })),
      checkList: checklistPorEtapa.get(etapaNum) ?? false,
    };
  }).filter((etapa) => etapa.requisitosEstado.length > 0);

  return { ...mapEmpresa(empresa), etapas };
}

export async function listarTodas(): Promise<EmpresaChinaDTO[]> {
  const empresas = await repository.findEmpresasActivas();
  return empresas.map(mapEmpresa);
}

export async function obtenerKpis(): Promise<KpiEmpresasChinasDTO> {
  const [filas, etapasCatalogo] = await Promise.all([repository.countPorEtapaYEstado(), repository.findEtapas()]);

  let total = 0;
  let enProceso = 0;
  let pendientes = 0;
  let finalizadas = 0;

  const porEtapa = new Map<number, { empresas: number; completadas: number; enProceso: number; pendientes: number }>();
  for (const etapa of etapasCatalogo) {
    porEtapa.set(etapa.num, { empresas: 0, completadas: 0, enProceso: 0, pendientes: 0 });
  }
  const nombresEtapa = new Map(etapasCatalogo.map((etapa) => [etapa.num, etapa.nombre]));

  for (const fila of filas) {
    const cantidad = Number(fila.total);
    total += cantidad;

    if (fila.estado === 'en_proceso') enProceso += cantidad;
    else if (fila.estado === 'pendiente') pendientes += cantidad;
    else if (fila.estado === 'finalizada' || fila.estado === 'archivada') finalizadas += cantidad;

    const bucket = porEtapa.get(fila.etapa_actual);
    if (bucket) {
      bucket.empresas += cantidad;
      if (fila.estado === 'finalizada' || fila.estado === 'archivada') bucket.completadas += cantidad;
      else if (fila.estado === 'en_proceso') bucket.enProceso += cantidad;
      else if (fila.estado === 'pendiente') bucket.pendientes += cantidad;
    }
  }

  const progresoPorEtapa = Array.from(porEtapa.entries()).map(([etapa, datos]) => ({
    etapa,
    nombre: nombresEtapa.get(etapa) ?? `Etapa ${etapa}`,
    ...datos,
  }));

  return { total, enProceso, pendientes, finalizadas, progresoPorEtapa };
}

export async function crear(input: CrearEmpresaChinaInput, actorId: number): Promise<EmpresaChinaDTO> {
  const id = await repository.crear(input, actorId);
  const empresa = await repository.findEmpresaById(id);
  void actividadService.registrar({
    usuarioId: actorId,
    modulo: 'EMPRESAS_CHINAS',
    accion: 'crear',
    descripcion: `Agregó la empresa "${input.nombre}"`,
    referenciaTabla: 'empresas_chinas',
    referenciaId: id,
  });
  return mapEmpresa(empresa!);
}

export async function eliminar(id: number, actorId: number): Promise<void> {
  const empresa = await repository.findEmpresaById(id);
  if (!empresa) {
    throw new HttpError(404, 'Empresa no encontrada');
  }
  await repository.eliminar(id, actorId);
  void actividadService.registrar({
    usuarioId: actorId,
    modulo: 'EMPRESAS_CHINAS',
    accion: 'eliminar',
    descripcion: `Eliminó la empresa "${empresa.nombre}"`,
    referenciaTabla: 'empresas_chinas',
    referenciaId: id,
  });
}

export async function subirRequisito(
  empresaChinaId: number,
  requisitoCodigo: string,
  archivo: ArchivoSubidoInput | null,
  valorTexto: string | null,
  actorId: number,
): Promise<void> {
  const empresa = await repository.findEmpresaById(empresaChinaId);
  if (!empresa) {
    throw new HttpError(404, 'Empresa no encontrada');
  }
  const requisito = await repository.findRequisitoPorCodigo(requisitoCodigo);
  if (!requisito) {
    throw new HttpError(404, 'Requisito no encontrado');
  }

  if (requisito.tipo_campo === 'archivo') {
    if (!archivo) {
      throw new HttpError(400, 'El archivo es requerido para este requisito');
    }
    const tipoDocumentoId = await repository.findTipoDocumentoRequisito();
    if (!tipoDocumentoId) {
      throw new HttpError(500, 'El tipo de documento no esta configurado');
    }

    const guardado = await guardarArchivo('empresas-chinas', archivo);
    const documentoId = await insertarDocumentoGenerico({
      empresaId: EMPRESA_ID_CHINAS,
      propietarioId: null,
      tipoDocumentoId,
      nombreArchivo: guardado.nombreArchivo,
      rutaStorage: guardado.rutaStorage,
      mimeType: guardado.mimeType,
      tamanoBytes: guardado.tamanoBytes,
      subidoPor: actorId,
    });
    await repository.agregarDocumentoValor(empresaChinaId, requisito.id, documentoId, actorId);
  } else {
    if (!valorTexto || !valorTexto.trim()) {
      throw new HttpError(400, 'El valor es requerido para este requisito');
    }
    if (requisito.personalizado === 1) {
      validarValorPersonalizado(requisito.tipo_campo, valorTexto.trim());
    }
    await repository.upsertValorTexto(empresaChinaId, requisito.id, valorTexto.trim(), actorId);
  }

  await repository.recalcularProgreso(empresaChinaId, actorId);
  await repository.recalcularChecklist(empresaChinaId, requisito.etapa_num, actorId);

  void actividadService.registrar({
    usuarioId: actorId,
    modulo: 'EMPRESAS_CHINAS',
    accion: requisito.tipo_campo === 'archivo' ? 'subir' : 'editar',
    descripcion: `Actualizó el requisito "${requisito.descripcion}" de "${empresa.nombre}"`,
    referenciaTabla: 'empresas_chinas',
    referenciaId: empresaChinaId,
  });
}

export async function eliminarDocumentoRequisito(
  empresaChinaId: number,
  requisitoCodigo: string,
  documentoId: number,
  actorId: number,
): Promise<void> {
  const empresa = await repository.findEmpresaById(empresaChinaId);
  if (!empresa) {
    throw new HttpError(404, 'Empresa no encontrada');
  }
  const requisito = await repository.findRequisitoPorCodigo(requisitoCodigo);
  if (!requisito) {
    throw new HttpError(404, 'Requisito no encontrado');
  }

  const eliminado = await repository.eliminarDocumentoValor(empresaChinaId, requisito.id, documentoId, actorId);
  if (!eliminado) {
    throw new HttpError(404, 'Documento no encontrado en este requisito');
  }
  await repository.recalcularProgreso(empresaChinaId, actorId);
  await repository.recalcularChecklist(empresaChinaId, requisito.etapa_num, actorId);

  void actividadService.registrar({
    usuarioId: actorId,
    modulo: 'EMPRESAS_CHINAS',
    accion: 'eliminar',
    descripcion: `Eliminó un documento del requisito "${requisito.descripcion}" de "${empresa.nombre}"`,
    referenciaTabla: 'empresas_chinas',
    referenciaId: empresaChinaId,
  });
}

export async function eliminarRequisito(
  empresaChinaId: number,
  requisitoCodigo: string,
  actorId: number,
): Promise<void> {
  const empresa = await repository.findEmpresaById(empresaChinaId);
  if (!empresa) {
    throw new HttpError(404, 'Empresa no encontrada');
  }
  const requisito = await repository.findRequisitoPorCodigo(requisitoCodigo);
  if (!requisito) {
    throw new HttpError(404, 'Requisito no encontrado');
  }

  // Igual que arriba: solo se marca deleted_at, el archivo fisico se conserva hasta que se
  // purgue desde Papelera.
  await repository.eliminarValor(empresaChinaId, requisito.id, actorId);
  await repository.recalcularProgreso(empresaChinaId, actorId);
  await repository.recalcularChecklist(empresaChinaId, requisito.etapa_num, actorId);

  void actividadService.registrar({
    usuarioId: actorId,
    modulo: 'EMPRESAS_CHINAS',
    accion: 'eliminar',
    descripcion: `Eliminó el requisito "${requisito.descripcion}" de "${empresa.nombre}"`,
    referenciaTabla: 'empresas_chinas',
    referenciaId: empresaChinaId,
  });
}
