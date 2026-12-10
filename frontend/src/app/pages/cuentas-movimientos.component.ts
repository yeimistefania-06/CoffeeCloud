import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
    ComprobanteMovimiento,
    CuentasService,
    MetodoCuenta,
    Movimiento,
    SaldoCuenta,
    TipoMovimiento,
} from '../core/cuentas.service';
import { textoError } from '../core/errores';
import { Preset, rangoDe } from '../core/rangos';
import { peso } from '../core/utils';

const ETIQUETAS: Record<TipoMovimiento, string> = {
    retiro: 'Retiro de fondos',
    aporte: 'Ingreso de fondos',
    traslado: 'Traslado',
};

@Component({
    selector: 'app-cuentas-movimientos',
    standalone: true,
    imports: [FormsModule, DatePipe, RouterLink],
    styles: [
        `
        .formas { display: flex; gap: 0.5rem; margin: 0.5rem 0; }
        .formas button { flex: 1; padding-left: 0.4rem; padding-right: 0.4rem; }
        .totales { margin: 0.75rem 0; }
        .totales div { display: flex; justify-content: space-between; padding: 0.2rem 0; }
        .totales .grande { font-size: 1.4rem; font-weight: 700; color: var(--cafe); border-top: 1px solid var(--borde); margin-top: 0.4rem; padding-top: 0.5rem; }
        .comprobante { max-width: 420px; margin: 0 auto; }
        .comprobante h2 { text-align: center; margin: 0; }
        .centro { text-align: center; margin: 0.25rem 0; }
        .mal { color: #8a1c1c; }
        `,
    ],
    template: `
        @if (comprobante(); as c) {
        <div class="tarjeta comprobante">
            <h2>{{ c.negocio }}</h2>
            <p class="centro"><strong>{{ c.tipo }}</strong><br />N.º {{ c.numero }}</p>
            <p class="centro">{{ c.fecha | date: 'dd/MM/yyyy HH:mm' }}</p>
            <p>Registrado por: {{ c.registrado_por }}</p>
            @if (c.cuenta_origen) { <p>Sale de: {{ c.cuenta_origen }}</p> }
            @if (c.cuenta_destino) { <p>Entra a: {{ c.cuenta_destino }}</p> }
            <div class="totales">
            <div class="grande"><span>Valor</span><span>{{ peso(c.monto) }}</span></div>
            </div>
            @if (c.motivo) { <p>Motivo: {{ c.motivo }}</p> }
            @if (c.referencia) { <p>Referencia: {{ c.referencia }}</p> }
            @if (c.observacion) { <p>Nota: {{ c.observacion }}</p> }
        </div>
        <p class="no-imprimir" style="text-align:center">
            <button type="button" (click)="imprimir()">Imprimir</button>
            <button type="button" class="secundario" (click)="comprobante.set(null)">Volver a los movimientos</button>
        </p>
        } @else {
        <div class="barra" style="margin-top:1rem">
            <h2 style="margin:0">Movimientos de dinero</h2>
            @if (!mostrarForm()) {
            <button type="button" (click)="abrirForm()">+ Nuevo movimiento</button>
            }
        </div>

        @if (error()) { <div class="error">{{ error() }}</div> }
        @if (exito()) { <div class="exito">{{ exito() }}</div> }

        @if (mostrarForm()) {
            <div class="tarjeta formulario" style="margin:1rem 0">
            <h2 style="margin-top:0">Nuevo movimiento</h2>

            <div class="formas">
                <button type="button" [class.secundario]="tipo() !== 'retiro'" (click)="elegirTipo('retiro')">Retiro de fondos</button>
                <button type="button" [class.secundario]="tipo() !== 'aporte'" (click)="elegirTipo('aporte')">Ingreso de fondos</button>
                <button type="button" [class.secundario]="tipo() !== 'traslado'" (click)="elegirTipo('traslado')">Traslado</button>
            </div>
            <p><small>{{ explicacion() }}</small></p>

            @if (necesitaOrigen()) {
                <label for="m-origen">{{ tipo() === 'retiro' ? '¿De qué cuenta sale el dinero?' : 'Cuenta de origen' }}</label>
                <select id="m-origen" [ngModel]="origenId()" (ngModelChange)="origenId.set($event)">
                <option [ngValue]="null">Seleccione…</option>
                @for (c of cuentas(); track c.id) {
                    <option [ngValue]="c.id">{{ c.nombre }}</option>
                }
                </select>
                @if (cuentaOrigen()) {
                <small>
                    Disponible:
                    {{ dispOrigen() === null ? 'sin caja abierta' : peso(dispOrigen()) }}
                </small>
                }
            }

            @if (necesitaDestino()) {
                <label for="m-destino">{{ tipo() === 'aporte' ? '¿A qué cuenta entra el dinero?' : 'Cuenta de destino' }}</label>
                <select id="m-destino" [ngModel]="destinoId()" (ngModelChange)="destinoId.set($event)">
                <option [ngValue]="null">Seleccione…</option>
                @for (c of cuentas(); track c.id) {
                    <option [ngValue]="c.id">{{ c.nombre }}</option>
                }
                </select>
            }

            @if (tipo() === 'traslado' && origenId() !== null && origenId() === destinoId()) {
                <p class="mal"><small>El origen y el destino no pueden ser la misma cuenta.</small></p>
            }

            <label for="m-monto">Valor</label>
            <input id="m-monto" type="number" min="1" step="100" [ngModel]="monto()" (ngModelChange)="monto.set($event)" />
            @if (excedeDisponible()) {
                <small class="mal">El valor supera lo disponible en esa cuenta.</small>
            }

            @if (tipo() !== 'traslado') {
                <label for="m-motivo">{{ tipo() === 'retiro' ? 'Motivo del retiro' : 'Origen o motivo del ingreso' }}</label>
                <input id="m-motivo" [ngModel]="motivo()" (ngModelChange)="motivo.set($event)" />
            } @else {
                <label for="m-motivo">Motivo (opcional)</label>
                <input id="m-motivo" [ngModel]="motivo()" (ngModelChange)="motivo.set($event)" />
            }

            @if (requiereReferencia()) {
                <label for="m-ref">Número de la operación bancaria</label>
                <input id="m-ref" [ngModel]="referencia()" (ngModelChange)="referencia.set($event)" />
            }

            @if (sinCaja()) {
                <p class="aviso" style="margin-top:.75rem">
                Para mover efectivo necesita una caja abierta. <a routerLink="/caja">Abrir caja</a>
                </p>
            }

            <label for="m-nota">Nota (opcional)</label>
            <input id="m-nota" [ngModel]="observacion()" (ngModelChange)="observacion.set($event)" />

            <p>
                <button type="button" [disabled]="!puedeGuardar()" (click)="guardar()">
                {{ guardando() ? 'Registrando…' : 'Registrar movimiento' }}
                </button>
                <button type="button" class="secundario" (click)="mostrarForm.set(false)">Cancelar</button>
            </p>
            </div>
        }

        <div class="filtros">
            <select [ngModel]="fTipo()" (ngModelChange)="fTipo.set($event)">
            <option value="">Todos los tipos</option>
            <option value="retiro">Retiros de fondos</option>
            <option value="aporte">Ingresos de fondos</option>
            <option value="traslado">Traslados</option>
            </select>
            <label class="check">
            Desde
            <input type="date" [max]="hasta()" [ngModel]="desde()" (ngModelChange)="desde.set($event)" />
            </label>
            <label class="check">
            Hasta
            <input type="date" [ngModel]="hasta()" (ngModelChange)="hasta.set($event)" />
            </label>
            <button type="button" [disabled]="!periodoValido() || cargando()" (click)="consultar()">
            {{ cargando() ? 'Consultando…' : 'Consultar' }}
            </button>
            <button type="button" class="secundario" (click)="atajo('hoy')">Hoy</button>
            <button type="button" class="secundario" (click)="atajo('mes')">Este mes</button>
            <button type="button" class="secundario" (click)="atajo('anterior')">Mes anterior</button>
        </div>

        <p>
            <small>
            En el periodo: retiros {{ peso(totales().retiro) }} · ingresos {{ peso(totales().aporte) }} ·
            traslados {{ peso(totales().traslado) }}
            </small>
        </p>

        <table>
            <thead>
            <tr>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Sale de</th>
                <th>Entra a</th>
                <th class="num">Valor</th>
                <th>Motivo</th>
                <th>Referencia</th>
                <th></th>
            </tr>
            </thead>
            <tbody>
            @for (m of movimientos(); track m.id) {
                <tr>
                <td>{{ m.fecha | date: 'dd/MM/yyyy HH:mm' }}</td>
                <td>{{ etiquetas[m.tipo] }}</td>
                <td>{{ nombreDe(m.cuenta_origen) }}</td>
                <td>{{ nombreDe(m.cuenta_destino) }}</td>
                <td class="num">{{ m.tipo === 'retiro' ? '−' : (m.tipo === 'aporte' ? '+' : '') }} {{ peso(m.monto) }}</td>
                <td>{{ m.motivo || '—' }}</td>
                <td>{{ m.referencia || '—' }}</td>
                <td><button type="button" class="enlace" (click)="verComprobante(m)">Comprobante</button></td>
                </tr>
            } @empty {
                <tr><td colspan="8">{{ cargando() ? 'Cargando…' : 'No hay movimientos en este periodo.' }}</td></tr>
            }
            </tbody>
        </table>
        <p><small>Los movimientos no se editan ni se borran. Si hubo un error, registre el movimiento contrario.</small></p>
        }
    `,
})
export class CuentasMovimientosComponent implements OnInit {
    private api = inject(CuentasService);

    saldos = input.required<SaldoCuenta[]>();
    efectivo = input.required<number | null>();
    cajaAbierta = input.required<boolean | null>();
    cambio = output<void>();

    readonly peso = peso;
    readonly etiquetas = ETIQUETAS;

    metodos = signal<MetodoCuenta[]>([]);
    movimientos = signal<Movimiento[]>([]);
    cargando = signal(true);
    error = signal('');
    exito = signal('');
    comprobante = signal<ComprobanteMovimiento | null>(null);

    // filtros
    fTipo = signal('');
    desde = signal(rangoDe('mes').desde);
    hasta = signal(rangoDe('mes').hasta);

    // formulario
    mostrarForm = signal(false);
    tipo = signal<TipoMovimiento>('retiro');
    origenId = signal<number | null>(null);
    destinoId = signal<number | null>(null);
    monto = signal<number | null>(null);
    motivo = signal('');
    referencia = signal('');
    observacion = signal('');
    guardando = signal(false);

    periodoValido = computed(() => !!this.desde() && !!this.hasta() && this.desde() <= this.hasta());

    /** Cuentas de dinero activas: el efectivo primero y luego las de transferencia. */
    cuentas = computed(() =>
        this.metodos()
        .filter((m) => !m.es_credito && m.estado)
        .sort((a, b) => Number(b.es_efectivo) - Number(a.es_efectivo) || a.nombre.localeCompare(b.nombre, 'es')),
    );

    necesitaOrigen = computed(() => this.tipo() !== 'aporte');
    necesitaDestino = computed(() => this.tipo() !== 'retiro');

    cuentaOrigen = computed(() => this.cuentas().find((c) => c.id === this.origenId()) ?? null);
    cuentaDestino = computed(() => this.cuentas().find((c) => c.id === this.destinoId()) ?? null);

    /** Las cuentas que de verdad participan en este tipo de movimiento. */
    private involucradas = computed(() => {
        const lista: (MetodoCuenta | null)[] = [];
        if (this.necesitaOrigen()) lista.push(this.cuentaOrigen());
        if (this.necesitaDestino()) lista.push(this.cuentaDestino());
        return lista;
    });

    requiereReferencia = computed(() => this.involucradas().some((c) => !!c?.requiere_referencia));
    tocaEfectivo = computed(() => this.involucradas().some((c) => !!c?.es_efectivo));
    sinCaja = computed(() => this.tocaEfectivo() && this.cajaAbierta() === false);

    dispOrigen = computed<number | null>(() => {
        const o = this.cuentaOrigen();
        return o && this.necesitaOrigen() ? this.disponible(o) : null;
    });

    excedeDisponible = computed(() => {
        const d = this.dispOrigen();
        const m = Number(this.monto());
        return this.necesitaOrigen() && d !== null && this.monto() !== null && m > d;
    });

    montoValido = computed(() => {
        const m = Number(this.monto());
        if (this.monto() === null || !(m > 0)) return false;
        if (this.necesitaOrigen()) {
        const d = this.dispOrigen();
        if (d === null || m > d) return false;
        }
        return true;
    });

    puedeGuardar = computed(() => {
        if (this.guardando() || !this.montoValido() || this.sinCaja()) return false;
        if (this.necesitaOrigen() && this.origenId() === null) return false;
        if (this.necesitaDestino() && this.destinoId() === null) return false;
        if (this.tipo() === 'traslado' && this.origenId() === this.destinoId()) return false;
        if (this.tipo() !== 'traslado' && !this.motivo().trim()) return false;
        if (this.requiereReferencia() && !this.referencia().trim()) return false;
        return true;
    });

    explicacion = computed(() => {
        switch (this.tipo()) {
        case 'retiro':
            return 'El dinero sale del negocio (por ejemplo, un retiro personal o un préstamo a un tercero). No es un gasto del negocio: si es un costo como el arriendo, regístrelo en la pestaña Gastos.';
        case 'aporte':
            return 'Entra dinero que no es una venta (por ejemplo, un aporte del dueño o un préstamo recibido).';
        default:
            return 'El dinero no sale del negocio, solo cambia de cuenta (por ejemplo, retirar del banco para dejar efectivo en la caja, o consignar el efectivo).';
        }
    });

    totales = computed(() => {
        const t = { retiro: 0, aporte: 0, traslado: 0 };
        for (const m of this.movimientos()) {
        t[m.tipo] += Number(m.monto);
        }
        return t;
    });

    ngOnInit(): void {
        this.api.metodos().subscribe({
        next: (lista) => this.metodos.set(lista),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
        this.consultar();
    }

    /** Cuánto hay en una cuenta: el efectivo esperado de la caja abierta o el saldo de la transferencia. */
    disponible(m: MetodoCuenta): number | null {
        if (m.es_efectivo) return this.efectivo();
        const s = this.saldos().find((x) => x.cuenta === m.nombre);
        return s ? Number(s.saldo) : null;
    }

    nombreDe(id: number | null): string {
        if (id === null) return '—';
        return this.metodos().find((m) => m.id === id)?.nombre ?? '—';
    }

    atajo(p: Preset): void {
        const r = rangoDe(p);
        this.desde.set(r.desde);
        this.hasta.set(r.hasta);
        this.consultar();
    }

    consultar(): void {
        if (!this.periodoValido()) return;
        this.cargando.set(true);
        this.api
        .movimientos({
            tipo: this.fTipo() || undefined,
            desde: this.desde() || undefined,
            hasta: this.hasta() || undefined,
        })
        .subscribe({
            next: (lista) => {
            this.movimientos.set(lista);
            this.cargando.set(false);
            },
            error: (e: HttpErrorResponse) => {
            this.error.set(textoError(e));
            this.cargando.set(false);
            },
        });
    }

    abrirForm(): void {
        this.error.set('');
        this.exito.set('');
        this.tipo.set('retiro');
        this.limpiarCampos();
        this.mostrarForm.set(true);
    }

    elegirTipo(t: TipoMovimiento): void {
        this.tipo.set(t);
        this.origenId.set(null);
        this.destinoId.set(null);
        this.referencia.set('');
        this.error.set('');
    }

    guardar(): void {
        if (!this.puedeGuardar()) return;
        this.error.set('');
        this.exito.set('');
        this.guardando.set(true);

        this.api
        .crearMovimiento({
            tipo: this.tipo(),
            cuenta_origen: this.necesitaOrigen() ? this.origenId() : null,
            cuenta_destino: this.necesitaDestino() ? this.destinoId() : null,
            monto: Number(this.monto()),
            motivo: this.motivo().trim(),
            referencia: this.requiereReferencia() ? this.referencia().trim() : '',
            observacion: this.observacion().trim(),
        })
        .subscribe({
            next: (mov) => {
            // el movimiento ya quedó registrado: se cierra el formulario antes de pedir el comprobante,
            // para que un fallo al cargarlo no lleve a registrarlo dos veces
            this.mostrarForm.set(false);
            this.limpiarCampos();
            this.cambio.emit();
            this.consultar();
            this.api.comprobanteMovimiento(mov.id).subscribe({
                next: (c) => {
                this.comprobante.set(c);
                this.guardando.set(false);
                },
                error: () => {
                this.guardando.set(false);
                this.exito.set('Movimiento registrado. No se pudo cargar el comprobante.');
                },
            });
            },
            error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
            },
        });
    }

    verComprobante(m: Movimiento): void {
        this.error.set('');
        this.api.comprobanteMovimiento(m.id).subscribe({
        next: (c) => this.comprobante.set(c),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
    }

    imprimir(): void {
        window.print();
    }

    private limpiarCampos(): void {
        this.origenId.set(null);
        this.destinoId.set(null);
        this.monto.set(null);
        this.motivo.set('');
        this.referencia.set('');
        this.observacion.set('');
    }
}