// Autor: Adrian Alejandro Vazquez Zambrano · Contacto: adrian.ale.1130@gmail.com
// Archivo de autoría de Adrian Alejandro Vazquez Zambrano. Su distribución o modificación requiere su permiso expreso.

import { HttpError } from '../../utils/httpError';
import type { ActualizarRequisitoInput, CrearEmpresaChinaInput, CrearRequisitoPersonalizadoInput, TipoCampoRequisito } from './empresas-chinas.types';

const TIPOS_CAMPO_VALIDOS: TipoCampoRequisito[] = ['archivo', 'texto', 'numero', 'boolean', 'fecha'];

type Body = Record<string, unknown>;

function optionalString(body: Body, campo: string, maxLength: number, etiqueta: string): string | null {
  const valor = body[campo];
  if (valor === undefined || valor === null || valor === '') {
    return null;
  }
  if (typeof valor !== 'string') {
    throw new HttpError(400, `${etiqueta} es invalido`);
  }
  const recortado = valor.trim();
  if (recortado.length > maxLength) {
    throw new HttpError(400, `${etiqueta} no puede exceder ${maxLength} caracteres`);
  }
  return recortado || null;
}

export function parseEtapaNumParam(value: string | undefined): number {
  const etapaNum = Number(value);
  if (!Number.isInteger(etapaNum) || etapaNum < 1 || etapaNum > 255) {
    throw new HttpError(400, 'El numero de etapa es invalido');
  }
  return etapaNum;
}

export function parseCodigoParam(value: string | undefined): string {
  if (!value || !value.trim()) {
    throw new HttpError(400, 'El codigo de requisito es requerido');
  }
  return value;
}

export function parseIdParam(value: string | undefined): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Id invalido');
  }
  return id;
}

export function parseCrearEmpresaChinaInput(body: unknown): CrearEmpresaChinaInput {
  const b = (body ?? {}) as Body;
  const nombre = typeof b.nombre === 'string' ? b.nombre.trim() : '';
  if (!nombre || nombre.length > 180) {
    throw new HttpError(400, 'El nombre de la empresa es requerido');
  }

  const correoElectronico = optionalString(b, 'correoElectronico', 180, 'El correo electronico');
  const fechaRegistro = b.fechaRegistro;
  if (fechaRegistro !== undefined && fechaRegistro !== null && fechaRegistro !== '') {
    if (typeof fechaRegistro !== 'string' || Number.isNaN(Date.parse(fechaRegistro))) {
      throw new HttpError(400, 'La fecha de registro no es valida');
    }
  }

  return {
    nombre,
    representanteLegal: optionalString(b, 'representanteLegal', 180, 'El representante legal'),
    correoElectronico: correoElectronico ? correoElectronico.toLowerCase() : null,
    telefono: optionalString(b, 'telefono', 30, 'El telefono'),
    fechaRegistro: (fechaRegistro as string) || null,
  };
}

function parseNombreColumna(b: Body): string {
  const descripcion = typeof b.descripcion === 'string' ? b.descripcion.trim() : '';
  if (!descripcion || descripcion.length > 200) {
    throw new HttpError(400, 'El nombre de la columna es requerido y no puede exceder 200 caracteres');
  }
  return descripcion;
}

function parseTipoColumna(b: Body): TipoCampoRequisito {
  const tipoCampo = b.tipoCampo;
  if (typeof tipoCampo !== 'string' || !TIPOS_CAMPO_VALIDOS.includes(tipoCampo as TipoCampoRequisito)) {
    throw new HttpError(400, 'El tipo de columna es invalido');
  }
  return tipoCampo as TipoCampoRequisito;
}

export function parseActualizarRequisitoInput(body: unknown): ActualizarRequisitoInput {
  const b = (body ?? {}) as Body;
  return {
    descripcion: parseNombreColumna(b),
    tipoCampo: b.tipoCampo === undefined ? undefined : parseTipoColumna(b),
  };
}

export function parseNombreEtapaInput(body: unknown): string {
  const b = (body ?? {}) as Body;
  const nombre = typeof b.nombre === 'string' ? b.nombre.trim() : '';
  if (!nombre || nombre.length > 200) {
    throw new HttpError(400, 'El nombre de la etapa es requerido y no puede exceder 200 caracteres');
  }
  return nombre;
}

export function parseCrearRequisitoPersonalizadoInput(body: unknown): CrearRequisitoPersonalizadoInput {
  const b = (body ?? {}) as Body;
  return { descripcion: parseNombreColumna(b), tipoCampo: parseTipoColumna(b) };
}
