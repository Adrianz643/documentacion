// Autor: Adrian Alejandro Vazquez Zambrano · Contacto: adrian.ale.1130@gmail.com
// Archivo de autoría de Adrian Alejandro Vazquez Zambrano. Su distribución o modificación requiere su permiso expreso.

import { Component, computed, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { NgbDropdownModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { AuthService } from '../../../core/services/auth.service';
import { EmpresasChinasService } from '../../../core/services/empresas-chinas.service';

@Component({
  selector: 'app-gestor-etapas',
  standalone: true,
  imports: [ReactiveFormsModule, NgbDropdownModule],
  template: `
    @if (auth.esSuperadmin()) {
      <div ngbDropdown>
        <button type="button" class="btn btn-sm btn-outline-secondary" ngbDropdownToggle aria-label="Gestionar etapas">✎ Etapas</button>
        <div ngbDropdownMenu>
          <button ngbDropdownItem type="button" (click)="abrirRenombrar(modalRenombrar)">Cambiar nombre de esta etapa</button>
          @if (etapaNum() === 1) {
            <button ngbDropdownItem type="button" (click)="abrirNueva(modalNueva)">＋ Agregar etapa</button>
          }
          @if (etapaActual()?.personalizada) {
            <button ngbDropdownItem type="button" class="text-danger" (click)="abrirEliminar(modalEliminar)">Eliminar esta etapa</button>
          }
        </div>
      </div>
    }

    <ng-template #modalRenombrar let-modal>
      <div class="modal-header">
        <h3 class="modal-title fs-6">Cambiar nombre · Etapa {{ etapaNum() }}</h3>
        <button type="button" class="btn-close" aria-label="Cerrar" (click)="modal.dismiss()"></button>
      </div>
      <div class="modal-body">
        @if (error()) {
          <div class="alert alert-danger py-2 small" role="alert">{{ error() }}</div>
        }
        <label class="form-label" for="geNombreEtapa">Nombre de la etapa <span class="text-danger">*</span></label>
        <input id="geNombreEtapa" type="text" class="form-control" [formControl]="nombre" maxlength="200"
               [class.is-invalid]="nombre.invalid && nombre.touched" (keydown.enter)="renombrar(modal)"/>
        <div class="invalid-feedback">El nombre es obligatorio.</div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary btn-sm" (click)="modal.dismiss()">Cancelar</button>
        <button type="button" class="btn btn-primary btn-sm gd-btn-primary" [disabled]="guardando()" (click)="renombrar(modal)">
          {{ guardando() ? 'Guardando…' : 'Guardar' }}
        </button>
      </div>
    </ng-template>

    <ng-template #modalNueva let-modal>
      <div class="modal-header">
        <h3 class="modal-title fs-6">Nueva etapa</h3>
        <button type="button" class="btn-close" aria-label="Cerrar" (click)="modal.dismiss()"></button>
      </div>
      <div class="modal-body">
        @if (error()) {
          <div class="alert alert-danger py-2 small" role="alert">{{ error() }}</div>
        }
        <label class="form-label" for="geNombreNueva">Nombre de la etapa <span class="text-danger">*</span></label>
        <input id="geNombreNueva" type="text" class="form-control" [formControl]="nombre" maxlength="200"
               [class.is-invalid]="nombre.invalid && nombre.touched" (keydown.enter)="crear(modal)"/>
        <div class="invalid-feedback">El nombre es obligatorio.</div>
        <div class="form-text">Se crea con 5 columnas que después puedes renombrar, cambiar de tipo o ampliar.</div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary btn-sm" (click)="modal.dismiss()">Cancelar</button>
        <button type="button" class="btn btn-primary btn-sm gd-btn-primary" [disabled]="guardando()" (click)="crear(modal)">
          {{ guardando() ? 'Guardando…' : 'Agregar etapa' }}
        </button>
      </div>
    </ng-template>

    <ng-template #modalEliminar let-modal>
      <div class="modal-header">
        <h3 class="modal-title fs-6">Eliminar etapa</h3>
        <button type="button" class="btn-close" aria-label="Cerrar" (click)="modal.dismiss()"></button>
      </div>
      <div class="modal-body">
        @if (error()) {
          <div class="alert alert-danger py-2 small" role="alert">{{ error() }}</div>
        }
        <p class="mb-0">¿Seguro que deseas eliminar la etapa <strong>{{ etapaActual()?.nombre }}</strong>? Dejará de mostrarse en el menú; sus columnas y datos se conservan en la base de datos.</p>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary btn-sm" (click)="modal.dismiss()">Cancelar</button>
        <button type="button" class="btn btn-danger btn-sm" [disabled]="guardando()" (click)="eliminar(modal)">Eliminar</button>
      </div>
    </ng-template>
  `,
})
export class GestorEtapasComponent {
  private modalService = inject(NgbModal);
  private service = inject(EmpresasChinasService);
  private router = inject(Router);
  protected auth = inject(AuthService);

  etapaNum = input.required<number>();
  etapaActual = computed(() => this.service.etapas().find(etapa => etapa.num === this.etapaNum()));

  guardando = signal(false);
  error = signal<string | null>(null);
  nombre = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] });

  abrirRenombrar(ref: any) {
    this.abrir(ref, this.etapaActual()?.nombre ?? '');
  }

  abrirNueva(ref: any) {
    this.abrir(ref, '');
  }

  abrirEliminar(ref: any) {
    this.error.set(null);
    this.modalService.open(ref, { centered: true });
  }

  renombrar(modal: any) {
    const nombre = this.nombre.value.trim();
    if (!nombre) { this.nombre.markAsTouched(); return; }
    this.ejecutar(this.service.renombrarEtapa(this.etapaNum(), nombre), modal, 'No fue posible cambiar el nombre de la etapa.');
  }

  crear(modal: any) {
    const nombre = this.nombre.value.trim();
    if (!nombre) { this.nombre.markAsTouched(); return; }
    this.ejecutar(this.service.crearEtapa(nombre), modal, 'No fue posible agregar la etapa.', (etapas) => {
      const nueva = Math.max(...etapas.map(etapa => etapa.num));
      this.router.navigate(['/empresas-chinas/etapa', nueva]);
    });
  }

  eliminar(modal: any) {
    this.ejecutar(this.service.eliminarEtapa(this.etapaNum()), modal, 'No fue posible eliminar la etapa.', () => {
      this.router.navigate(['/empresas-chinas/dashboard']);
    });
  }

  private abrir(ref: any, valorInicial: string) {
    this.error.set(null);
    this.nombre.reset(valorInicial);
    this.modalService.open(ref, { centered: true, size: 'sm' });
  }

  private ejecutar<T>(peticion: Observable<T>, modal: any, mensajeError: string, alTerminar?: (resultado: T) => void) {
    this.guardando.set(true);
    this.error.set(null);
    peticion.subscribe({
      next: (resultado) => { this.guardando.set(false); modal.close(); alTerminar?.(resultado); },
      error: () => { this.guardando.set(false); this.error.set(mensajeError); },
    });
  }
}
