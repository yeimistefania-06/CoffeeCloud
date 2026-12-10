import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Asistencia, EmpleadosService } from '../core/empleados.service';
import { textoError } from '../core/errores';
import { fechaLocal } from '../core/utils';

const ESTADOS = [
    { codigo: 'presente', nombre: 'Presente' },
    { codigo: 'tarde', nombre: 'Tarde' },
    { codigo: 'ausente', nombre: 'Ausente' },
    { codigo: 'permiso', nombre: 'Permiso' },
];

function minutos(hora: string): number {
    const [h, m] = hora.split(':').map(Number);
    return h * 60 + m;
}

@Component({
    selector: 'app-empleado-asistencia',
    standalone: true,
    imports: [FormsModule, DatePipe],
    styles: [
        `
        .ok { color: #1b5e20; font-weight: 600; }
        .mal { color: #8a1c1c; font-weight: 600; }
        .medio { color: #6b5200; font-weight: 600; }
        `,
    ],
    template: `
        <div class="barra" style="margin-top:2rem">
        <h2 style="margin:0">Asistencia</h2>
        </div>

        @if (error()) { <div class="error">{{ error() }}</div> }
        @if (exito()) { <div class="exito">{{ exito() }}</div> }

        <div class="tarjeta" style="margin:1rem 0">
        <h2 style="margin-top:0">Registrar asistencia</h2>
        <div class="filtros" style="margin:0">
            <label class="check">
            Fecha
            <input type="date" [max]="hoy" [ngModel]="fecha()" (ngModelChange)="cambiarFecha($event)" />
            </label>
            <label class="check">
            Estado
            <select [ngModel]="estado()" (ngModelChange)="estado.set($event)">
                @for (s of estados; track s.codigo) {
                <option [value]="s.codigo">{{ s.nombre }}</option>
                }
            </select>
            </label>
            @if (conHoras()) {
            <label class="check">
                Entrada
                <input type="time" [ngModel]="entrada()" (ngModelChange)="entrada.set($event)" />
            </label>
            <label class="check">
                Salida
                <input type="time" [ngModel]="salida()" (ngModelChange)="salida.set($event)" />
            </label>
            }
        </div>

        <label for="a-obs">Observación (opcional)</label>
        <input id="a-obs" maxlength="200" [ngModel]="observacion()" (ngModelChange)="observacion.set($event)" />

        @if (!horasValidas()) {
            <small style="color:#8a1c1c">La hora de salida debe ser posterior a la de entrada.</small>
        }
        @if (existente()) {
            <p class="aviso" style="margin-top:.75rem">
            Ya hay un registro para este día ({{ nombreEstado(existente()!.estado) }}). Al guardar se actualiza.
            </p>
        }

        <p>
            <button type="button" [disabled]="!puedeGuardar()" (click)="guardar()">
            {{ guardando() ? 'Guardando…' : (existente() ? 'Actualizar registro' : 'Registrar asistencia') }}
            </button>
        </p>
        </div>

        <div class="filtros">
        <label class="check">
            Mes
            <input type="month" [max]="hoy.slice(0, 7)" [ngModel]="mes()" (ngModelChange)="cambiarMes($event)" />
        </label>
        </div>

        <p>
        @for (s of estados; track s.codigo) {
            <span style="margin-right:1rem">{{ s.nombre }}: <strong>{{ resumen().conteo[s.codigo] }}</strong></span>
        }
        <span>Horas trabajadas: <strong>{{ fmt(resumen().horas) }}</strong></span>
        </p>

        <table>
        <thead>
            <tr>
            <th>Fecha</th><th>Estado</th><th>Entrada</th><th>Salida</th><th class="num">Horas</th><th>Observación</th><th></th>
            </tr>
        </thead>
        <tbody>
            @for (r of ordenados(); track r.id) {
            <tr>
                <td>{{ r.fecha | date: 'EEE dd/MM/yyyy' }}</td>
                <td [class.ok]="r.estado === 'presente'" [class.medio]="r.estado === 'tarde' || r.estado === 'permiso'" [class.mal]="r.estado === 'ausente'">
                {{ nombreEstado(r.estado) }}
                </td>
                <td>{{ hm(r.hora_entrada) }}</td>
                <td>{{ hm(r.hora_salida) }}</td>
                <td class="num">{{ horasDe(r) === null ? '—' : fmt(horasDe(r)!) }}</td>
                <td>{{ r.observacion || '—' }}</td>
                <td><button type="button" class="enlace" (click)="editar(r)">Editar</button></td>
            </tr>
            } @empty {
            <tr><td colspan="7">{{ cargando() ? 'Cargando…' : 'No hay registros de asistencia en este mes.' }}</td></tr>
            }
        </tbody>
        </table>
        <p><small>Los registros no se borran: si hubo un error, edítelo.</small></p>
    `,
})
export class EmpleadoAsistenciaComponent {
    private api = inject(EmpleadosService);

    empleadoId = input.required<number>();

    readonly hoy = fechaLocal(0);
    readonly estados = ESTADOS;

    registros = signal<Asistencia[]>([]);
    mes = signal(fechaLocal(0).slice(0, 7));
    cargando = signal(true);
    error = signal('');
    exito = signal('');
    guardando = signal(false);

    // formulario
    fecha = signal(fechaLocal(0));
    estado = signal('presente');
    entrada = signal('');
    salida = signal('');
    observacion = signal('');

    conHoras = computed(() => this.estado() === 'presente' || this.estado() === 'tarde');
    existente = computed(() => this.registros().find((r) => r.fecha === this.fecha()) ?? null);
    horasValidas = computed(
        () => !this.conHoras() || !this.entrada() || !this.salida() || this.salida() > this.entrada(),
    );
    puedeGuardar = computed(
        () => !!this.fecha() && this.fecha() <= this.hoy && this.horasValidas() && !this.guardando(),
    );

    ordenados = computed(() => [...this.registros()].sort((a, b) => b.fecha.localeCompare(a.fecha)));

    resumen = computed(() => {
        const conteo: Record<string, number> = { presente: 0, tarde: 0, ausente: 0, permiso: 0 };
        let horas = 0;
        for (const r of this.registros()) {
        conteo[r.estado] = (conteo[r.estado] ?? 0) + 1;
        horas += this.horasDe(r) ?? 0;
        }
        return { conteo, horas };
    });

    constructor() {
        effect(() => {
        this.empleadoId();
        untracked(() => this.cargar());
        });
    }

    nombreEstado(codigo: string): string {
        return ESTADOS.find((s) => s.codigo === codigo)?.nombre ?? codigo;
    }

    hm(hora: string | null): string {
        return hora ? hora.slice(0, 5) : '—';
    }

    horasDe(r: Asistencia): number | null {
        if (!r.hora_entrada || !r.hora_salida) return null;
        return Math.max(0, (minutos(r.hora_salida) - minutos(r.hora_entrada)) / 60);
    }

    fmt(n: number): string {
        return n.toLocaleString('es-CO', { maximumFractionDigits: 1 });
    }

    cambiarMes(valor: string): void {
        this.mes.set(valor);
        this.cargar();
    }

    /** Si la fecha elegida es de otro mes, se muestra ese mes para detectar si ya hay un registro. */
    cambiarFecha(valor: string): void {
        this.fecha.set(valor);
        if (valor && valor.slice(0, 7) !== this.mes()) {
        this.mes.set(valor.slice(0, 7));
        this.cargar();
        }
    }

    editar(r: Asistencia): void {
        this.error.set('');
        this.exito.set('');
        this.fecha.set(r.fecha);
        this.estado.set(r.estado);
        this.entrada.set(r.hora_entrada ? r.hora_entrada.slice(0, 5) : '');
        this.salida.set(r.hora_salida ? r.hora_salida.slice(0, 5) : '');
        this.observacion.set(r.observacion ?? '');
    }

    guardar(): void {
        if (!this.puedeGuardar()) return;
        this.error.set('');
        this.exito.set('');
        this.guardando.set(true);

        const conHoras = this.conHoras();
        const datos = {
        estado: this.estado(),
        hora_entrada: conHoras && this.entrada() ? this.entrada() : null,
        hora_salida: conHoras && this.salida() ? this.salida() : null,
        observacion: this.observacion().trim(),
        };
        const actual = this.existente();
        const peticion = actual
        ? this.api.actualizarAsistencia(actual.id, datos)
        : this.api.crearAsistencia({ empleado: this.empleadoId(), fecha: this.fecha(), ...datos });

        peticion.subscribe({
        next: () => {
            this.guardando.set(false);
            this.exito.set(actual ? 'Asistencia actualizada.' : 'Asistencia registrada.');
            this.estado.set('presente');
            this.entrada.set('');
            this.salida.set('');
            this.observacion.set('');
            this.cargar();
        },
        error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
        },
        });
    }

    private cargar(): void {
        if (!this.mes()) return;
        const [a, m] = this.mes().split('-').map(Number);
        const ultimo = new Date(a, m, 0).getDate();
        const desde = `${this.mes()}-01`;
        const hasta = `${this.mes()}-${String(ultimo).padStart(2, '0')}`;

        this.cargando.set(true);
        this.api.asistencias(this.empleadoId(), desde, hasta).subscribe({
        next: (lista) => {
            this.registros.set(lista);
            this.cargando.set(false);
        },
        error: (e: HttpErrorResponse) => {
            this.error.set(textoError(e));
            this.cargando.set(false);
        },
        });
    }
}