// Autor: Adrian Alejandro Vazquez Zambrano · Contacto: adrian.ale.1130@gmail.com
// Archivo de autoría de Adrian Alejandro Vazquez Zambrano. Su distribución o modificación requiere su permiso expreso.

import { Component, signal, input, inject, computed, effect, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { EmpresasChinasService } from '../../../core/services/empresas-chinas.service';

interface NavItem { label:string; icon:string; route:string; children?:NavItem[]; subrol?:string; }

const ETAPAS_BASE = [
  { num: 1, nombre: 'Aprobación del nombre de la empresa y estatutos' },
  { num: 2, nombre: 'Registro Fiscal RFC' },
  { num: 3, nombre: 'Firma Electrónica' },
  { num: 4, nombre: 'Apertura de cuenta bancaria corporativa' },
  { num: 5, nombre: 'Otros' },
];

const OCULTOS_PARA_VISOR = new Set(['Usuarios', 'Configuración', 'Actividad', 'Papelera']);

function filtrarPorSubrol(items: NavItem[], tieneSubrol: (clave: string) => boolean): NavItem[] {
  return items.reduce<NavItem[]>((acc, item) => {
    if (item.subrol && !tieneSubrol(item.subrol)) return acc;
    if (item.children) {
      const children = filtrarPorSubrol(item.children, tieneSubrol);
      if (children.length === 0) return acc;
      acc.push({ ...item, children });
    } else {
      acc.push(item);
    }
    return acc;
  }, []);
}

@Component({
  selector: 'app-sidebar-nav',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './sidebar-nav.component.html',
  styleUrl: './sidebar-nav.component.scss'
})
export class SidebarNavComponent {
  private auth = inject(AuthService);
  private empresasChinas = inject(EmpresasChinasService);
  expanded = signal<Set<string>>(new Set());

  private todosLosItems = computed<NavItem[]>(() => [
    { label:'Inicio',        icon:'fi-rr-home', route:'/dashboard' },
    { label:'Empresas',      icon:'fi-rr-building', route:'/empresas'  },
    { label:'Documentos',    icon:'fi-rr-folder', route:'#', children:[
      { label:'ARDUM', icon:'fi-rr-folder-open', route:'/empresas/1', children:[
        { label:'Documentos Personales', icon:'fi-rr-document', route:'/empresas/1/documentos/personales', subrol:'ARDUM' },
        { label:'Documentos Fiscales',   icon:'fi-rr-folder', route:'#', children:[
          { label:'FIEL',          icon:'fi-rr-document', route:'/empresas/1/documentos/fiel', subrol:'ARDUM' },
          { label:'Declaraciones', icon:'fi-rr-document', route:'/empresas/1/documentos/declaraciones', subrol:'ARDUM' },
          { label:'Facturas ARDUM', icon:'fi-rr-document', route:'/empresas/1/documentos/facturas', subrol:'ARDUM' },
          { label:'Facturas HL',   icon:'fi-rr-document', route:'/hl/facturas', subrol:'ARDUM_HL' },
        ]},
      ]},
      { label:'Empresas Chinas', icon:'fi-rr-globe', route:'#', subrol:'EMPRESAS_CHINAS', children:[
        ...(this.empresasChinas.etapas().length ? this.empresasChinas.etapas() : ETAPAS_BASE).map(etapa => ({ label:`Etapa ${etapa.num}: ${etapa.nombre}`, icon:'fi-rr-document', route:`/empresas-chinas/etapa/${etapa.num}` })),
      ]},
    ]},
    { label:'Usuarios',      icon:'fi-rr-user', route:'/usuarios'       },
    { label:'Configuración', icon:'fi-rr-settings', route:'/configuracion'  },
    { label:'Actividad',     icon:'fi-rr-clock', route:'/actividad'      },
    { label:'Papelera',      icon:'fi-rr-trash', route:'/papelera'       },
  ]);

  constructor() {
    effect(() => {
      if (this.auth.tieneSubrol('EMPRESAS_CHINAS')) untracked(() => this.empresasChinas.cargarEtapas());
    });
  }

  navItems = computed(() => {
    const base = this.auth.esVisor()
      ? this.todosLosItems().filter(item => !OCULTOS_PARA_VISOR.has(item.label))
      : this.todosLosItems();
    return filtrarPorSubrol(base, (clave) => this.auth.tieneSubrol(clave));
  });

  toggle(label:string) {
    this.expanded.update(s => { const n=new Set(s); n.has(label)?n.delete(label):n.add(label); return n; });
  }
  isOpen(label:string) { return this.expanded().has(label); }
}
