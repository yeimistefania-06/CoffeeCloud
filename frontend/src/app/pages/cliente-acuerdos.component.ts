import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth.service';
import { Acuerdo, ClientesService, Credito } from '../core/clientes.service';
import { textoError } from '../core/errores';
import { estadoCredito, fechaLocal, peso, sumarMeses } from '../core/utils';

@Component({
    selector: 'app-cliente-acuerdos',
    standalone: true,
    imports: [FormsModule, DatePipe],
    styles: [
        `
        .ok { color: #1b5e20; font-weight: 600; }
        .mal { color: #8a1c1c; font-weight: 600; }
        `,
    ],
    template: `
    <div class="barra" style="margin-top:2rem">
        <h2 style="margin:0">Acuerdos de pago</h2>
        @if (puedeGestionar() && !mostrarForm() && elegibles().length > 0) {
        <button type="button" (click)="abrirForm()">+ Nuevo acuerdo</button>
        }
    </div>

    @if (!puedeGestionar()) {
        <p class="aviso">Solo el administrador puede crear acuerdos de pago. Su rol actual es «{{ rolActual() }}».</p>
    } @else if (elegibles().length === 0 && !cargando()) {
        <p class="aviso">Este cliente no tiene créditos abiertos sin un acuerdo activo.</p>
    }

    <p>
        <small>
        Un acuerdo divide la deuda de un crédito en cuotas mensuales. No mueve dinero: los abonos se registran
        normalmente y aquí se ve si el cliente va al día.
        </small>
    </p>

        @if (error()) { <div class="error">{{ error() }}</div> }
        @if (exito()) { <div class="exito">{{ exito() }}</div> }

        @if (mostrarForm()) {
        <div class="tarjeta formulario" style="margin:1rem 0">
            <h2 style="margin-top:0">Nuevo acuerdo de pago</h2>

            <label for="ac-credito">Crédito</label>
            <select id="ac-credito" [ngModel]="creditoId()" (ngModelChange)="elegirCredito($event)">
            <option [ngValue]="null">Seleccione…</option>
            @for (c of elegibles(); track c.id) {
                <option [ngValue]="c.id">Venta #{{ c.venta }} · saldo {{ peso(c.saldo) }}</option>
            }
            </select>

            @if (creditoSel(); as cr) {
            <label for="ac-monto">Monto acordado</label>
            <input id="ac-monto" type="number" min="1" [max]="cr.saldo"
                    [ngModel]="monto()" (ngModelChange)="monto.set($event)" />
            @if (!montoValido()) {
                <small style="color:#8a1c1c">Debe ser mayor que cero y no superar el saldo ({{ peso(cr.saldo) }}).</small>
            }

            <label for="ac-cuotas">Número de cuotas (mensuales, máximo 60)</label>
            <input id="ac-cuotas" type="number" min="1" max="60" step="1"
                    [ngModel]="cuotas()" (ngModelChange)="cuotas.set($event)" />
            @if (!cuotasValidas()) {
                <small style="color:#8a1c1c">Escriba un número entero entre 1 y 60.</small>
            }

            <label for="ac-inicio">Fecha de la primera cuota</label>
            <input id="ac-inicio" type="date" [min]="hoy"
                    [ngModel]="inicio()" (ngModelChange)="inicio.set($event)" />
            @if (!inicioValido()) {
                <small style="color:#8a1c1c">Elija una fecha de hoy en adelante.</small>
            }

            @if (vistaPrevia(); as v) {
                <p style="margin-top:.75rem">
                Serán {{ v.cuotas }} cuotas de <strong>{{ peso(v.cuota) }}</strong>, desde el
                {{ v.primera | date: 'dd/MM/yyyy' }} hasta el {{ v.ultima | date: 'dd/MM/yyyy' }}.
                </p>
            }
            }

            <p>
            <button type="button" [disabled]="!puedeCrear()" (click)="crear()">
                {{ guardando() ? 'Creando…' : 'Crear acuerdo' }}
            </button>
            <button type="button" class="secundario" (click)="cerrarForm()">Cancelar</button>
            </p>
        </div>
        }

        <table>
        <thead>
            <tr>
            <th>Crédito</th>
            <th class="num">Acordado</th>
            <th>Cuotas</th>
            <th>Primera</th>
            <th>Última</th>
            <th class="num">Pagado desde el acuerdo</th>
            <th>Avance</th>
            <th>Estado</th>
            <th></th>
            </tr>
        </thead>
        <tbody>
            @for (a of lista(); track a.id) {
            <tr [class.inactivo]="a.estado !== 'activo'">
                <td>Venta #{{ ventaDe(a.credito) }}</td>
                <td class="num">{{ peso(a.monto_acordado) }}</td>
                <td>{{ a.numero_cuotas }} × {{ peso(a.valor_cuota) }}</td>
                <td>{{ a.fecha_inicio | date: 'dd/MM/yyyy' }}</td>
                <td>{{ a.fecha_fin | date: 'dd/MM/yyyy' }}</td>
                <td class="num">{{ peso(a.pagado_desde_acuerdo) }}</td>
                <td>{{ a.cuotas_cubiertas }} de {{ a.numero_cuotas }}</td>
                <td>
                @if (a.estado === 'activo') {
                    @if (a.al_dia) {
                    <span class="ok">Al día</span>
                    } @else {
                    <span class="mal">Atrasado ({{ atraso(a) }} {{ atraso(a) === 1 ? 'cuota' : 'cuotas' }})</span>
                    }
                } @else if (a.estado === 'cumplido') {
                    <span class="ok">Cumplido</span>
                } @else {
                    <span class="mal">Incumplido</span>
                }
                </td>
                <td>
                @if (puedeGestionar() && a.estado === 'activo') {
                    @if (confirmar() === a.id) {
                    <button type="button" class="enlace" (click)="marcarIncumplido(a)">Confirmar</button>
                    &nbsp;
                    <button type="button" class="enlace" (click)="confirmar.set(null)">No</button>
                    } @else {
                    <button type="button" class="enlace" (click)="confirmar.set(a.id)">Marcar incumplido</button>
                    }
                }
                </td>
            </tr>
            } @empty {
            <tr><td colspan="9">{{ cargando() ? 'Cargando…' : 'Este cliente no tiene acuerdos de pago.' }}</td></tr>
            }
        </tbody>
        </table>
    `,
})
export class ClienteAcuerdosComponent {
    private api = inject(ClientesService);
    private auth = inject(AuthService);

    clienteId = input.required<number>();
    creditos = input.required<Credito[]>();

    readonly peso = peso;
    readonly hoy = fechaLocal(0);

    acuerdos = signal<Acuerdo[]>([]);
    cargando = signal(true);
    error = signal('');
    exito = signal('');
    guardando = signal(false);
    confirmar = signal<number | null>(null);

    // formulario
    mostrarForm = signal(false);
    creditoId = signal<number | null>(null);
    monto = signal<number | null>(null);
    cuotas = signal<number | null>(3);
    inicio = signal(sumarMeses(fechaLocal(0), 1));

    puedeGestionar = computed(() => this.auth.rol() === 'administrador');
    lista = computed(() => this.acuerdos());

    rolActual = computed(() => this.auth.rol() ?? 'sin rol');

    /** Créditos abiertos que todavía no tienen un acuerdo activo. */
    elegibles = computed(() =>
        this.creditos().filter((c) => {
        const e = estadoCredito(c, this.hoy);
        return (
            (e === 'pendiente' || e === 'vencido') &&
            !this.acuerdos().some((a) => a.credito === c.id && a.estado === 'activo')
        );
        }),
    );

    creditoSel = computed(() => this.elegibles().find((c) => c.id === this.creditoId()) ?? null);

    montoValido = computed(() => {
        const cr = this.creditoSel();
        const m = Number(this.monto());
        return !!cr && this.monto() !== null && m > 0 && m <= Number(cr.saldo);
    });
    cuotasValidas = computed(() => {
        const n = Number(this.cuotas());
        return this.cuotas() !== null && Number.isInteger(n) && n >= 1 && n <= 60;
    });
    inicioValido = computed(() => !!this.inicio() && this.inicio() >= this.hoy);

    vistaPrevia = computed(() => {
        if (!this.creditoSel() || !this.montoValido() || !this.cuotasValidas() || !this.inicioValido()) return null;
        const n = Number(this.cuotas());
        const m = Number(this.monto());
        return {
        cuotas: n,
        cuota: Math.ceil((m / n) * 100 - 1e-9) / 100, // la cuota se redondea hacia arriba, como en el servidor
        primera: this.inicio(),
        ultima: sumarMeses(this.inicio(), n - 1),
        };
    });

    puedeCrear = computed(() => !!this.vistaPrevia() && !this.guardando());

    constructor() {
        // se vuelve a cargar cuando cambia el cliente o sus créditos (por ejemplo, después de un abono)
        effect(() => {
        const id = this.clienteId();
        this.creditos();
        untracked(() => this.cargar(id));
        });
    }

    ventaDe(creditoId: number): string | number {
        return this.creditos().find((c) => c.id === creditoId)?.venta ?? '—';
    }

    atraso(a: Acuerdo): number {
        return Math.max(0, a.cuotas_vencidas - a.cuotas_cubiertas);
    }

    abrirForm(): void {
        this.exito.set('');
        this.error.set('');
        this.creditoId.set(null);
        this.monto.set(null);
        this.cuotas.set(3);
        this.inicio.set(sumarMeses(this.hoy, 1));
        this.mostrarForm.set(true);
    }

    cerrarForm(): void {
        this.mostrarForm.set(false);
    }

    elegirCredito(id: number | null): void {
        this.creditoId.set(id);
        const cr = this.elegibles().find((c) => c.id === id);
        this.monto.set(cr ? Number(cr.saldo) : null);
    }

    crear(): void {
        const cr = this.creditoSel();
        if (!cr || !this.vistaPrevia()) return;
        this.error.set('');
        this.exito.set('');
        this.guardando.set(true);

        this.api
        .crearAcuerdo({
            credito: cr.id,
            monto_acordado: Number(this.monto()),
            numero_cuotas: Number(this.cuotas()),
            fecha_inicio: this.inicio(),
        })
        .subscribe({
            next: () => {
            this.guardando.set(false);
            this.mostrarForm.set(false);
            this.exito.set('Acuerdo de pago creado.');
            this.cargar(this.clienteId());
            },
            error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
            },
        });
    }

    marcarIncumplido(a: Acuerdo): void {
        this.error.set('');
        this.exito.set('');
        this.api.marcarIncumplido(a.id).subscribe({
        next: () => {
            this.confirmar.set(null);
            this.exito.set('Acuerdo marcado como incumplido.');
            this.cargar(this.clienteId());
        },
        error: (e: HttpErrorResponse) => {
            this.confirmar.set(null);
            this.error.set(textoError(e));
        },
        });
    }

    private cargar(id: number): void {
        this.api.acuerdos(id).subscribe({
        next: (lista) => {
            this.acuerdos.set(lista);
            this.cargando.set(false);
        },
        error: (e: HttpErrorResponse) => {
            this.error.set(textoError(e));
            this.cargando.set(false);
        },
        });
    }
}