import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Empleado, EmpleadosService } from '../core/empleados.service';
import { textoError } from '../core/errores';
import { peso } from '../core/utils';
import { EmpleadoAsistenciaComponent } from './empleado-asistencia.component';
import { EmpleadoHorarioComponent } from './empleado-horario.component';

@Component({
    selector: 'app-empleado-detalle-page',
    standalone: true,
    imports: [RouterLink, DatePipe, EmpleadoHorarioComponent, EmpleadoAsistenciaComponent],
    styles: [
        `
        .datos { color: var(--cafe-claro); margin: 0.25rem 0 1rem; }
        `,
    ],
    template: `
        @if (error()) { <div class="error">{{ error() }}</div> }

        @if (empleado(); as e) {
        <div class="barra">
            <h1>{{ e.nombre }} @if (!e.estado) { <small>(inactivo)</small> }</h1>
            <div>
            <a class="boton secundario" routerLink="/empleados">← Empleados</a>
            <a class="boton secundario" [routerLink]="['/empleados', e.id, 'editar']">Editar</a>
            </div>
        </div>
        <p class="datos">
            Documento: {{ e.documento }}
            @if (e.telefono) { · Tel. {{ e.telefono }} }
        </p>

        <div class="tarjetas">
            <div class="tarjeta">
            <div class="numero" style="font-size:1.3rem">{{ e.cargo || '—' }}</div>
            <div class="etiqueta">Cargo</div>
            </div>
            <div class="tarjeta">
            <div class="numero">{{ peso(e.salario_base) }}</div>
            <div class="etiqueta">Salario base mensual</div>
            </div>
            <div class="tarjeta">
            <div class="numero" style="font-size:1.3rem">{{ e.fecha_ingreso | date: 'dd/MM/yyyy' }}</div>
            <div class="etiqueta">Ingreso · {{ antiguedad() }}</div>
            </div>
        </div>

        <app-empleado-horario [empleadoId]="e.id" />
        <app-empleado-asistencia [empleadoId]="e.id" />
        } @else if (!error()) {
        <p>Cargando…</p>
        }
    `,
})
export class EmpleadoDetallePage implements OnInit {
    private ruta = inject(ActivatedRoute);
    private api = inject(EmpleadosService);

    readonly peso = peso;

    empleado = signal<Empleado | null>(null);
    error = signal('');

    antiguedad = computed(() => {
        const e = this.empleado();
        if (!e) return '';
        const [a, m, d] = e.fecha_ingreso.split('-').map(Number);
        const h = new Date();
        let meses = (h.getFullYear() - a) * 12 + (h.getMonth() + 1 - m);
        if (h.getDate() < d) meses -= 1;
        if (meses < 0) return 'todavía no ingresa';
        if (meses === 0) return 'menos de un mes';
        const anios = Math.floor(meses / 12);
        const resto = meses % 12;
        const partes: string[] = [];
        if (anios > 0) partes.push(anios === 1 ? '1 año' : `${anios} años`);
        if (resto > 0) partes.push(resto === 1 ? '1 mes' : `${resto} meses`);
        return partes.join(' y ');
    });

    ngOnInit(): void {
        const id = Number(this.ruta.snapshot.paramMap.get('id'));
        this.api.obtener(id).subscribe({
        next: (e) => this.empleado.set(e),
        error: (e: HttpErrorResponse) =>
            this.error.set(e.status === 404 ? 'No se encontró el empleado.' : textoError(e)),
        });
    }
}