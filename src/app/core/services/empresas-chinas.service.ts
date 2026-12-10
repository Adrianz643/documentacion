// Autor: Adrian Alejandro Vazquez Zambrano · Contacto: adrian.ale.1130@gmail.com
// Archivo de autoría de Adrian Alejandro Vazquez Zambrano. Su distribución o modificación requiere su permiso expreso.

import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { EmpresaChina, EmpresaChinaRequisito, EtapaChina, EtapaRequisito, KpiEmpresasChinas, TipoCampo } from '../models';
import { environment } from '../../../environments/environment';

export interface FilaEtapaChina extends EmpresaChina {
  requisitos: Record<string, EmpresaChinaRequisito>;
  checkList: boolean;
}

export interface EtapaDetalle {
  etapaNum: number;
  nombre: string;
  requisitosEstado: { req: EtapaRequisito; valor: EmpresaChinaRequisito | undefined }[];
  checkList: boolean;
}

export interface EmpresaChinaDetalle extends EmpresaChina {
  etapas: EtapaDetalle[];
}

export interface CrearEmpresaChinaData {
  nombre: string;
  representanteLegal?: string | null;
  correoElectronico?: string | null;
  telefono?: string | null;
  fechaRegistro?: string | null;
}

@Injectable({ providedIn: 'root' })
export class EmpresasChinasService {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/empresas-chinas`;

  listarRequisitos(etapaNum: number): Observable<EtapaRequisito[]> {
    return this.http.get<EtapaRequisito[]>(`${this.base}/etapa/${etapaNum}/requisitos`);
  }

  etapas = signal<EtapaChina[]>([]);

  cargarEtapas(): void {
    this.http.get<EtapaChina[]>(`${this.base}/etapas`).subscribe({ next: (etapas) => this.etapas.set(etapas) });
  }

  nombreEtapa(num: number): string {
    return this.etapas().find((etapa) => etapa.num === num)?.nombre ?? '';
  }

  crearEtapa(nombre: string): Observable<EtapaChina[]> {
    return this.http.post<EtapaChina[]>(`${this.base}/etapas`, { nombre }).pipe(tap((etapas) => this.etapas.set(etapas)));
  }

  renombrarEtapa(num: number, nombre: string): Observable<EtapaChina[]> {
    return this.http.patch<EtapaChina[]>(`${this.base}/etapas/${num}`, { nombre }).pipe(tap((etapas) => this.etapas.set(etapas)));
  }

  eliminarEtapa(num: number): Observable<EtapaChina[]> {
    return this.http.delete<EtapaChina[]>(`${this.base}/etapas/${num}`).pipe(tap((etapas) => this.etapas.set(etapas)));
  }

  crearRequisito(etapaNum: number, descripcion: string, tipoCampo: TipoCampo): Observable<EtapaRequisito[]> {
    return this.http.post<EtapaRequisito[]>(`${this.base}/etapa/${etapaNum}/requisitos`, { descripcion, tipoCampo });
  }

  actualizarRequisito(id: number, descripcion: string, tipoCampo: TipoCampo): Observable<EtapaRequisito[]> {
    return this.http.patch<EtapaRequisito[]>(`${this.base}/requisitos/${id}`, { descripcion, tipoCampo });
  }

  eliminarRequisitoPersonalizado(id: number): Observable<EtapaRequisito[]> {
    return this.http.delete<EtapaRequisito[]>(`${this.base}/requisitos/${id}`);
  }

  listarEtapa(etapaNum: number): Observable<FilaEtapaChina[]> {
    return this.http.get<FilaEtapaChina[]>(`${this.base}/etapa/${etapaNum}`);
  }

  listarTodas(): Observable<EmpresaChina[]> {
    return this.http.get<EmpresaChina[]>(`${this.base}/todas`);
  }

  obtenerKpis(): Observable<KpiEmpresasChinas> {
    return this.http.get<KpiEmpresasChinas>(`${this.base}/kpis`);
  }

  obtenerDetalle(id: number): Observable<EmpresaChinaDetalle> {
    return this.http.get<EmpresaChinaDetalle>(`${this.base}/${id}`);
  }

  crear(data: CrearEmpresaChinaData): Observable<EmpresaChina> {
    return this.http.post<EmpresaChina>(this.base, data);
  }

  eliminar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  subirArchivo(id: number, codigo: string, file: File): Observable<EmpresaChinaDetalle> {
    const form = new FormData();
    form.append('archivo', file, file.name);
    return this.http.post<EmpresaChinaDetalle>(`${this.base}/${id}/requisitos/${encodeURIComponent(codigo)}`, form);
  }

  subirValorTexto(id: number, codigo: string, valorTexto: string): Observable<EmpresaChinaDetalle> {
    return this.http.post<EmpresaChinaDetalle>(`${this.base}/${id}/requisitos/${encodeURIComponent(codigo)}`, { valorTexto });
  }

  eliminarDocumentoRequisito(id: number, codigo: string, documentoId: number): Observable<EmpresaChinaDetalle> {
    return this.http.delete<EmpresaChinaDetalle>(`${this.base}/${id}/requisitos/${encodeURIComponent(codigo)}/documentos/${documentoId}`);
  }

  eliminarRequisito(id: number, codigo: string): Observable<EmpresaChinaDetalle> {
    return this.http.delete<EmpresaChinaDetalle>(`${this.base}/${id}/requisitos/${encodeURIComponent(codigo)}`);
  }
}
