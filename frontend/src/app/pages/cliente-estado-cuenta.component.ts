import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth.service';
import { ClientesService, Corte, Credito, EstadoCuentaDatos } from '../core/clientes.service';
import { textoError } from '../core/errores';
import { fechaLocal, peso } from '../core/utils';

@Component({
    selector: 'app-cliente-estado-cuenta',
    standalone: true,
    imports: [FormsModule, DatePipe],
    template: `
        <div class="barra" style="margin-top:2rem">
        <h2 style="margin:0">Estado de cuenta</h2>
        @if (puedeGestionar()) {
            <button type="button" class="secundario" [disabled]="!periodoValido() || guardando()" (click)="guardarCorte()">
            {{ guardando() ? 'Guardando…' : 'Guardar corte a ' + (hasta() | date: 'dd/MM/yyyy') }}
            </button>
        }
        </div>
        <p>
        <small>
            Saldo actual = saldo anterior + créditos del periodo − abonos del periodo. Al guardar un corte, el
            siguiente estado de cuenta empieza el día después.
        </small>
        </p>

        @if (error()) { <div class="error">{{ error() }}</div> }
        @if (mensaje()) { <div class="exito">{{ mensaje() }}</div> }

        <div class="filtros">
        <label class="check">
            Desde
            <input type="date" [max]="hasta()" [ngModel]="desde()" (ngModelChange)="desde.set($event)" />
        </label>
        <label class="check">
            Hasta
            <input type="date" [max]="hoy" [ngModel]="hasta()" (ngModelChange)="hasta.set($event)" />
        </label>
        <button type="button" [disabled]="!periodoValido() || cargando()" (click)="consultar()">
            {{ cargando() ? 'Consultando…' : 'Consultar' }}
        </button>
        </div>

        @if (datos(); as d) {
        <div class="tarjetas">
            <div class="tarjeta">
            <div class="numero">{{ peso(d.saldo_anterior) }}</div>
            <div class="etiqueta">Saldo anterior</div>
            </div>
            <div class="tarjeta">
            <div class="numero">+ {{ peso(d.total_creditos) }}</div>
            <div class="etiqueta">Créditos del periodo</div>
            </div>
            <div class="tarjeta">
            <div class="numero">− {{ peso(d.total_abonos) }}</div>
            <div class="etiqueta">Abonos del periodo</div>
            </div>
            <div class="tarjeta">
            <div class="numero">{{ peso(d.saldo_actual) }}</div>
            <div class="etiqueta">Saldo actual</div>
            </div>
        </div>

        <p><small>Periodo: {{ d.desde | date: 'dd/MM/yyyy' }} al {{ d.hasta | date: 'dd/MM/yyyy' }}</small></p>

        <table>
            <thead>
            <tr><th>Fecha</th><th>Movimiento</th><th>Detalle</th><th class="num">Valor</th></tr>
            </thead>
            <tbody>
            @for (m of d.movimientos; track $index) {
                <tr>
                <td>{{ m.fecha | date: 'dd/MM/yyyy HH:mm' }}</td>
                <td>{{ m.tipo === 'credito' ? 'Crédito (fiado)' : 'Abono' }}</td>
                <td>{{ m.referencia }}</td>
                <td class="num">{{ m.tipo === 'credito' ? '+' : '−' }} {{ peso(m.valor) }}</td>
                </tr>
            } @empty {
                <tr><td colspan="4">No hay movimientos en este periodo.</td></tr>
            }
            </tbody>
        </table>
        }

        <h2 style="margin:1.5rem 0 .5rem">Cortes guardados</h2>
        <table>
        <thead>
            <tr>
            <th>Corte</th>
            <th class="num">Saldo anterior</th>
            <th class="num">Créditos</th>
            <th class="num">Abonos</th>
            <th class="num">Saldo</th>
            </tr>
        </thead>
        <tbody>
            @for (c of cortes(); track c.id) {
            <tr>
                <td>{{ c.fecha_corte | date: 'dd/MM/yyyy' }}</td>
                <td class="num">{{ peso(c.saldo_anterior) }}</td>
                <td class="num">{{ peso(c.total_creditos) }}</td>
                <td class="num">{{ peso(c.total_abonos) }}</td>
                <td class="num"><strong>{{ peso(c.saldo_actual) }}</strong></td>
            </tr>
            } @empty {
            <tr><td colspan="5">Todavía no hay cortes guardados.</td></tr>
            }
        </tbody>
        </table>
    `,
})
export class ClienteEstadoCuentaComponent {
    private api = inject(ClientesService);
    private auth = inject(AuthService);

    clienteId = input.required<number>();
    creditos = input.required<Credito[]>(); // solo para volver a consultar cuando cambian

    readonly peso = peso;
    readonly hoy = fechaLocal(0);

    datos = signal<EstadoCuentaDatos | null>(null);
    cortes = signal<Corte[]>([]);
    desde = signal('');
    hasta = signal(fechaLocal(0));
    cargando = signal(false);
    guardando = signal(false);
    error = signal('');
    mensaje = signal('');

    puedeGestionar = computed(() => this.auth.rol() === 'administrador');
    periodoValido = computed(
        () => !!this.hasta() && this.hasta() <= this.hoy && (!this.desde() || this.desde() <= this.hasta()),
    );

    constructor() {
        effect(() => {
        const id = this.clienteId();
        this.creditos();
        untracked(() => {
            this.consultar();
            this.cargarCortes(id);
        });
        });
    }

    consultar(): void {
        this.error.set('');
        this.cargando.set(true);
        this.api.estadoCuenta(this.clienteId(), this.desde() || undefined, this.hasta() || undefined).subscribe({
        next: (d) => {
            this.datos.set(d);
            this.desde.set(d.desde); // si no se indicó, el servidor eligió el inicio del periodo
            this.hasta.set(d.hasta);
            this.cargando.set(false);
        },
        error: (e: HttpErrorResponse) => {
            this.error.set(textoError(e));
            this.cargando.set(false);
        },
        });
    }

    guardarCorte(): void {
        if (!this.puedeGestionar() || !this.periodoValido()) return;
        this.error.set('');
        this.mensaje.set('');
        this.guardando.set(true);
        const fecha = this.hasta();

        this.api.generarCorte(this.clienteId(), fecha).subscribe({
        next: () => {
            this.guardando.set(false);
            this.mensaje.set(`Corte guardado al ${fecha.split('-').reverse().join('/')}.`);
            this.cargarCortes(this.clienteId());
        },
        error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
        },
        });
    }

    private cargarCortes(id: number): void {
        this.api.cortes(id).subscribe({
        next: (lista) => this.cortes.set(lista),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
    }
}