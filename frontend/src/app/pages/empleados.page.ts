import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Empleado, EmpleadosService } from '../core/empleados.service';
import { textoError } from '../core/errores';
import { peso } from '../core/utils';

@Component({
    selector: 'app-empleados-page',
    standalone: true,
    imports: [RouterLink, FormsModule, DatePipe],
    template: `
        <div class="barra">
        <h1>Empleados</h1>
        <a class="boton" routerLink="/empleados/nuevo">+ Nuevo empleado</a>
        </div>

        @if (error()) { <div class="error">{{ error() }}</div> }

        <div class="tarjetas">
        <div class="tarjeta">
            <div class="numero">{{ activos().length }}</div>
            <div class="etiqueta">Empleados activos</div>
        </div>
        <div class="tarjeta">
            <div class="numero">{{ peso(nominaBase()) }}</div>
            <div class="etiqueta">Salarios base por mes (activos)</div>
        </div>
        </div>

        <div class="filtros">
        <input type="search" placeholder="Buscar por nombre, documento o cargo"
                [ngModel]="q()" (ngModelChange)="q.set($event)" />
        <label class="check">
            <input type="checkbox" [ngModel]="inactivos()" (ngModelChange)="inactivos.set($event)" /> Incluir inactivos
        </label>
        <button type="button" class="secundario" (click)="limpiar()">Limpiar</button>
        </div>

        <table>
        <thead>
            <tr>
            <th>Empleado</th>
            <th>Documento</th>
            <th>Cargo</th>
            <th>Teléfono</th>
            <th class="num">Salario base</th>
            <th>Ingreso</th>
            <th></th>
            </tr>
        </thead>
        <tbody>
            @for (e of visibles(); track e.id) {
            <tr [class.inactivo]="!e.estado">
                <td>{{ e.nombre }} @if (!e.estado) { <small>(inactivo)</small> }</td>
                <td>{{ e.documento }}</td>
                <td>{{ e.cargo || '—' }}</td>
                <td>{{ e.telefono || '—' }}</td>
                <td class="num">{{ peso(e.salario_base) }}</td>
                <td>{{ e.fecha_ingreso | date: 'dd/MM/yyyy' }}</td>
                <td>
                <a [routerLink]="['/empleados', e.id]">Ver</a>
                &nbsp;
                <a [routerLink]="['/empleados', e.id, 'editar']">Editar</a>
                </td>
            </tr>
            } @empty {
            <tr><td colspan="7">{{ cargando() ? 'Cargando…' : 'No hay empleados con esos filtros.' }}</td></tr>
            }
        </tbody>
        </table>

        @if (filtrados().length > limite) {
        <p><small>Se muestran los primeros {{ limite }} de {{ filtrados().length }}. Escriba en el buscador para afinar.</small></p>
        }
    `,
})
export class EmpleadosPage implements OnInit {
    private api = inject(EmpleadosService);

    readonly peso = peso;
    readonly limite = 50;

    empleados = signal<Empleado[]>([]);
    cargando = signal(true);
    error = signal('');
    q = signal('');
    inactivos = signal(false);

    activos = computed(() => this.empleados().filter((e) => e.estado));
    nominaBase = computed(() => this.activos().reduce((s, e) => s + Number(e.salario_base), 0));

    filtrados = computed(() => {
        const t = this.q().trim().toLowerCase();
        return this.empleados().filter(
        (e) =>
            (this.inactivos() || e.estado) &&
            (!t ||
            e.nombre.toLowerCase().includes(t) ||
            e.documento.toLowerCase().includes(t) ||
            (e.cargo ?? '').toLowerCase().includes(t)),
        );
    });
    visibles = computed(() => this.filtrados().slice(0, this.limite));

    ngOnInit(): void {
        this.api.listar().subscribe({
        next: (lista) => {
            this.empleados.set(lista);
            this.cargando.set(false);
        },
        error: (e: HttpErrorResponse) => {
            this.error.set(textoError(e));
            this.cargando.set(false);
        },
        });
    }

    limpiar(): void {
        this.q.set('');
        this.inactivos.set(false);
    }
}