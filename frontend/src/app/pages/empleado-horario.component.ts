import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EmpleadosService, Horario } from '../core/empleados.service';
import { textoError } from '../core/errores';

const DIAS = [
    { codigo: 'lunes', nombre: 'Lunes' },
    { codigo: 'martes', nombre: 'Martes' },
    { codigo: 'miercoles', nombre: 'Miércoles' },
    { codigo: 'jueves', nombre: 'Jueves' },
    { codigo: 'viernes', nombre: 'Viernes' },
    { codigo: 'sabado', nombre: 'Sábado' },
    { codigo: 'domingo', nombre: 'Domingo' },
];

function minutos(hora: string): number {
    const [h, m] = hora.split(':').map(Number);
    return h * 60 + m;
}

@Component({
    selector: 'app-empleado-horario',
    standalone: true,
    imports: [FormsModule],
    template: `
        <div class="barra" style="margin-top:2rem">
        <h2 style="margin:0">Horario semanal</h2>
        <small>{{ fmt(totalHoras()) }} horas por semana</small>
        </div>
        <p><small>Los días sin horario cuentan como descanso.</small></p>

        @if (error()) { <div class="error">{{ error() }}</div> }

        <table>
        <thead>
            <tr><th>Día</th><th>Entrada</th><th>Salida</th><th class="num">Horas</th><th></th></tr>
        </thead>
        <tbody>
            @for (f of filas(); track f.codigo) {
            <tr [class.inactivo]="!f.horario && editando() !== f.codigo">
                <td>{{ f.nombre }}</td>
                @if (editando() === f.codigo) {
                <td><input type="time" [ngModel]="entrada()" (ngModelChange)="entrada.set($event)" /></td>
                <td><input type="time" [ngModel]="salida()" (ngModelChange)="salida.set($event)" /></td>
                <td class="num">{{ horasEdicion() }}</td>
                <td>
                    <button type="button" [disabled]="!edicionValida() || guardando()" (click)="guardar(f.codigo, f.horario)">
                    {{ guardando() ? 'Guardando…' : 'Guardar' }}
                    </button>
                    <button type="button" class="secundario" (click)="cancelar()">Cancelar</button>
                </td>
                } @else {
                <td>{{ f.horario ? hm(f.horario.hora_entrada) : 'Descanso' }}</td>
                <td>{{ f.horario ? hm(f.horario.hora_salida) : '—' }}</td>
                <td class="num">{{ f.horario ? fmt(horas(f.horario)) : '—' }}</td>
                <td>
                    <button type="button" class="enlace" (click)="editar(f.codigo, f.horario)">
                    {{ f.horario ? 'Editar' : 'Agregar horario' }}
                    </button>
                    @if (f.horario) {
                    &nbsp;
                    @if (confirmar() === f.horario.id) {
                        <button type="button" class="enlace" (click)="quitar(f.horario)">Confirmar</button>
                        &nbsp;
                        <button type="button" class="enlace" (click)="confirmar.set(null)">No</button>
                    } @else {
                        <button type="button" class="enlace" (click)="confirmar.set(f.horario.id)">Quitar</button>
                    }
                    }
                </td>
                }
            </tr>
            }
        </tbody>
        </table>
    `,
})
export class EmpleadoHorarioComponent {
    private api = inject(EmpleadosService);

    empleadoId = input.required<number>();

    horarios = signal<Horario[]>([]);
    error = signal('');
    guardando = signal(false);
    editando = signal<string | null>(null);
    confirmar = signal<number | null>(null);
    entrada = signal('08:00');
    salida = signal('17:00');

    filas = computed(() =>
        DIAS.map((d) => ({ ...d, horario: this.horarios().find((h) => h.dia === d.codigo) ?? null })),
    );

    totalHoras = computed(() => this.horarios().reduce((s, h) => s + this.horas(h), 0));

    edicionValida = computed(() => !!this.entrada() && !!this.salida() && this.salida() > this.entrada());
    horasEdicion = computed(() =>
        this.edicionValida() ? this.fmt((minutos(this.salida()) - minutos(this.entrada())) / 60) : '—',
    );

    constructor() {
        effect(() => {
        const id = this.empleadoId();
        untracked(() => this.cargar(id));
        });
    }

    hm(hora: string): string {
        return hora.slice(0, 5);
    }

    horas(h: Horario): number {
        return Math.max(0, (minutos(h.hora_salida) - minutos(h.hora_entrada)) / 60);
    }

    fmt(n: number): string {
        return n.toLocaleString('es-CO', { maximumFractionDigits: 1 });
    }

    editar(dia: string, actual: Horario | null): void {
        this.error.set('');
        this.confirmar.set(null);
        this.entrada.set(actual ? this.hm(actual.hora_entrada) : '08:00');
        this.salida.set(actual ? this.hm(actual.hora_salida) : '17:00');
        this.editando.set(dia);
    }

    cancelar(): void {
        this.editando.set(null);
    }

    guardar(dia: string, actual: Horario | null): void {
        if (!this.edicionValida()) return;
        this.error.set('');
        this.guardando.set(true);

        const datos = { hora_entrada: this.entrada(), hora_salida: this.salida() };
        const peticion = actual
        ? this.api.actualizarHorario(actual.id, datos)
        : this.api.crearHorario({ empleado: this.empleadoId(), dia, ...datos });

        peticion.subscribe({
        next: () => {
            this.guardando.set(false);
            this.editando.set(null);
            this.cargar(this.empleadoId());
        },
        error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
        },
        });
    }

    quitar(h: Horario): void {
        this.error.set('');
        this.api.borrarHorario(h.id).subscribe({
        next: () => {
            this.confirmar.set(null);
            this.cargar(this.empleadoId());
        },
        error: (e: HttpErrorResponse) => {
            this.confirmar.set(null);
            this.error.set(textoError(e));
        },
        });
    }

    private cargar(id: number): void {
        this.api.horarios(id).subscribe({
        next: (lista) => this.horarios.set(lista),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
    }
}