import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CajaService } from '../core/caja.service';
import { Cliente, ClientesService, ComprobanteAbono, Credito } from '../core/clientes.service';
import { textoError } from '../core/errores';
import { estadoCredito, EstadoCredito, fechaLocal, peso } from '../core/utils';
import { MetodoCobro, MetodosAgrupados, VentasService } from '../core/ventas.service';
import { ClienteAcuerdosComponent } from './cliente-acuerdos.component';
import { ClienteEstadoCuentaComponent } from './cliente-estado-cuenta.component';

type Forma = 'efectivo' | 'transferencia';

const ETIQUETAS: Record<EstadoCredito, string> = {
    pendiente: 'Pendiente',
    vencido: 'Vencido',
    pagado: 'Pagado',
    anulado: 'Anulado',
};

@Component({
    selector: 'app-cliente-detalle-page',
    standalone: true,
    imports: [RouterLink, FormsModule, DatePipe, ClienteAcuerdosComponent, ClienteEstadoCuentaComponent],
    styles: [
        `
        .formas { display: flex; gap: 0.5rem; margin: 0.5rem 0; }
        .formas button { flex: 1; }
        .totales { margin: 0.75rem 0; }
        .totales div { display: flex; justify-content: space-between; padding: 0.2rem 0; }
        .totales .grande { font-size: 1.4rem; font-weight: 700; color: var(--cafe); border-top: 1px solid var(--borde); margin-top: 0.4rem; padding-top: 0.5rem; }
        .comprobante { max-width: 420px; margin: 0 auto; }
        .comprobante h2 { text-align: center; margin: 0; }
        .centro { text-align: center; margin: 0.25rem 0; }
        .datos { color: var(--cafe-claro); margin: 0.25rem 0 1rem; }
        .vencido { color: #8a1c1c; font-weight: 600; }
        .pagado { color: #1b5e20; }
        `,
    ],
    template: `
        @if (comprobante(); as c) {
        <div class="tarjeta comprobante">
            <h2>{{ c.negocio }}</h2>
            <p class="centro"><strong>{{ c.tipo }}</strong><br />N.º {{ c.numero }}</p>
            <p class="centro">{{ c.fecha | date: 'dd/MM/yyyy HH:mm' }}</p>
            <p>
            Cliente: {{ c.cliente }}<br />
            Crédito de la venta #{{ c.venta }}<br />
            Recibido por: {{ c.recibido_por }}
            </p>
            <div class="totales">
            <div><span>Valor del crédito</span><span>{{ peso(c.valor_credito) }}</span></div>
            <div class="grande"><span>Abono</span><span>{{ peso(c.valor_abono) }}</span></div>
            <div><span>Saldo pendiente</span><span>{{ peso(c.saldo_despues_del_abono) }}</span></div>
            </div>
            <p>
            Forma de pago: {{ c.metodo_pago }}
            @if (c.referencia) { · Ref. {{ c.referencia }} }
            </p>
            @if (c.observacion) { <p>Nota: {{ c.observacion }}</p> }
        </div>
        <p class="no-imprimir" style="text-align:center">
            <button type="button" (click)="imprimir()">Imprimir</button>
            <button type="button" class="secundario" (click)="cerrarComprobante()">Volver al cliente</button>
        </p>
        } @else {
        @if (error()) { <div class="error">{{ error() }}</div> }
        @if (exito()) { <div class="exito">{{ exito() }}</div> }

        @if (cliente(); as cl) {
            <div class="barra">
            <h1>{{ cl.nombre }} @if (!cl.estado) { <small>(inactivo)</small> }</h1>
            <div>
                <a class="boton secundario" routerLink="/clientes">← Clientes</a>
                <a class="boton secundario" [routerLink]="['/clientes', cl.id, 'editar']">Editar</a>
            </div>
            </div>
            <p class="datos">
            {{ cl.documento ? 'Documento: ' + cl.documento : 'Sin documento' }}
            @if (cl.telefono) { · Tel. {{ cl.telefono }} }
            @if (cl.correo) { · {{ cl.correo }} }
            @if (cl.direccion) { · {{ cl.direccion }} }
            </p>

            <div class="tarjetas">
            <div class="tarjeta">
                <div class="numero">{{ peso(debe()) }}</div>
                <div class="etiqueta">Debe</div>
            </div>
            <div class="tarjeta">
                <div class="numero">{{ peso(vencido()) }}</div>
                <div class="etiqueta">De eso, vencido</div>
            </div>
            <div class="tarjeta">
                <div class="numero">{{ abiertos().length }}</div>
                <div class="etiqueta">Créditos abiertos</div>
            </div>
            </div>

            <div class="barra" style="margin-top:1.5rem">
            <h2 style="margin:0">Créditos</h2>
            <label class="check">
                <input type="checkbox" [ngModel]="verTodos()" (ngModelChange)="verTodos.set($event)" />
                Mostrar también los pagados y anulados
            </label>
            </div>

            <table style="margin-top:.75rem">
            <thead>
                <tr>
                <th>Venta</th>
                <th>Fecha</th>
                <th class="num">Monto</th>
                <th class="num">Saldo</th>
                <th>Vence</th>
                <th>Estado</th>
                <th></th>
                </tr>
            </thead>
            <tbody>
                @for (c of visibles(); track c.id) {
                <tr [class.bajo]="estado(c) === 'vencido'" [class.inactivo]="estado(c) === 'anulado'">
                    <td>#{{ c.venta }}</td>
                    <td>{{ c.fecha | date: 'dd/MM/yyyy' }}</td>
                    <td class="num">{{ peso(c.monto) }}</td>
                    <td class="num"><strong>{{ peso(c.saldo) }}</strong></td>
                    <td>{{ c.fecha_vencimiento ? (c.fecha_vencimiento | date: 'dd/MM/yyyy') : '—' }}</td>
                    <td [class.vencido]="estado(c) === 'vencido'" [class.pagado]="estado(c) === 'pagado'">
                    {{ etiqueta(estado(c)) }}
                    </td>
                    <td>
                    @if (abierto(c)) {
                        <button type="button" (click)="elegirCredito(c)">Abonar</button>
                    }
                    </td>
                </tr>
                } @empty {
                <tr><td colspan="7">{{ cargando() ? 'Cargando…' : 'Este cliente no tiene créditos abiertos.' }}</td></tr>
                }
            </tbody>
            </table>

            @if (creditoSel(); as cr) {
            <div class="tarjeta formulario" style="margin-top:1.5rem">
                <h2>Registrar abono</h2>
                <p>
                Crédito de la venta #{{ cr.venta }} · saldo pendiente <strong>{{ peso(cr.saldo) }}</strong>
                </p>

                <label for="monto">Valor del abono</label>
                <input id="monto" type="number" min="1" [ngModel]="monto()" (ngModelChange)="monto.set($event)" />
                <p style="margin:.4rem 0">
                <button type="button" class="enlace" (click)="pagarTodo(cr)">Pagar todo el saldo</button>
                </p>
                @if (montoInvalido()) {
                <small style="color:#8a1c1c">El valor debe ser mayor que cero y no superar el saldo.</small>
                } @else if (monto() !== null) {
                <small>Quedaría debiendo {{ peso(saldoDespues()) }}.</small>
                }

                <label>Forma de pago</label>
                <div class="formas">
                <button type="button" [class.secundario]="forma() !== 'efectivo'" (click)="elegirForma('efectivo')">Efectivo</button>
                <button type="button" [class.secundario]="forma() !== 'transferencia'" (click)="elegirForma('transferencia')">Transferencia</button>
                </div>

                @if (forma() === 'efectivo' && cajaAbierta() === false) {
                <p class="aviso">
                    Para recibir efectivo necesita una caja abierta. <a routerLink="/caja">Abrir caja</a>
                </p>
                }

                @if (opciones().length === 0) {
                <p class="aviso">No hay métodos de pago de este tipo. Pídale al administrador que los cree.</p>
                } @else {
                @if (opciones().length > 1) {
                    <label for="cuenta">Cuenta</label>
                    <select id="cuenta" [ngModel]="metodoId()" (ngModelChange)="metodoId.set($event)">
                    <option [ngValue]="null">Seleccione…</option>
                    @for (m of opciones(); track m.id) {
                        <option [ngValue]="m.id">{{ m.nombre }}</option>
                    }
                    </select>
                }
                @if (metodoSel()?.requiere_referencia) {
                    <label for="referencia">Número de la transferencia</label>
                    <input id="referencia" [ngModel]="referencia()" (ngModelChange)="referencia.set($event)" />
                }
                }

                <label for="nota">Nota (opcional)</label>
                <input id="nota" [ngModel]="observacion()" (ngModelChange)="observacion.set($event)" />

                <p>
                <button type="button" [disabled]="!puedeAbonar()" (click)="abonar()">
                    {{ guardando() ? 'Registrando…' : 'Registrar abono ' + peso(monto()) }}
                </button>
                <button type="button" class="secundario" (click)="cancelarAbono()">Cancelar</button>
                </p>
            </div>
            }

            <app-cliente-acuerdos [clienteId]="cl.id" [creditos]="creditos()" />
            <app-cliente-estado-cuenta [clienteId]="cl.id" [creditos]="creditos()" />
        } @else if (!error()) {
            <p>Cargando…</p>
        }
        }
    `,
})
export class ClienteDetallePage implements OnInit {
    private ruta = inject(ActivatedRoute);
    private api = inject(ClientesService);
    private ventasApi = inject(VentasService);
    private cajaApi = inject(CajaService);

    readonly peso = peso;
    private hoy = fechaLocal(0);
    private id = 0;

    cliente = signal<Cliente | null>(null);
    creditos = signal<Credito[]>([]);
    metodos = signal<MetodosAgrupados>({ efectivo: [], transferencia: [] });
    cajaAbierta = signal<boolean | null>(null);
    cargando = signal(true);
    verTodos = signal(false);
    error = signal('');
    exito = signal('');

    // formulario de abono
    creditoSel = signal<Credito | null>(null);
    monto = signal<number | null>(null);
    forma = signal<Forma>('efectivo');
    metodoId = signal<number | null>(null);
    referencia = signal('');
    observacion = signal('');
    guardando = signal(false);
    comprobante = signal<ComprobanteAbono | null>(null);

    abiertos = computed(() => this.creditos().filter((c) => this.abierto(c)));
    visibles = computed(() => (this.verTodos() ? this.creditos() : this.abiertos()));
    debe = computed(() => this.abiertos().reduce((s, c) => s + Number(c.saldo), 0));
    vencido = computed(() =>
        this.abiertos()
        .filter((c) => this.estado(c) === 'vencido')
        .reduce((s, c) => s + Number(c.saldo), 0),
    );

    opciones = computed<MetodoCobro[]>(() => this.metodos()[this.forma()]);
    metodoSel = computed<MetodoCobro | null>(() => {
        const lista = this.opciones();
        const elegido = lista.find((m) => m.id === this.metodoId());
        if (elegido) return elegido;
        return lista.length === 1 ? lista[0] : null;
    });

    montoInvalido = computed(() => {
        const cr = this.creditoSel();
        const m = Number(this.monto());
        return !cr || this.monto() === null || !(m > 0) || m > Number(cr.saldo);
    });
    saldoDespues = computed(() => Number(this.creditoSel()?.saldo ?? 0) - Number(this.monto() ?? 0));

    puedeAbonar = computed(() => {
        const m = this.metodoSel();
        if (this.montoInvalido() || !m || this.guardando()) return false;
        if (m.requiere_referencia && !this.referencia().trim()) return false;
        if (this.forma() === 'efectivo' && this.cajaAbierta() !== true) return false;
        return true;
    });

    ngOnInit(): void {
        this.id = Number(this.ruta.snapshot.paramMap.get('id'));

        this.api.obtener(this.id).subscribe({
        next: (c) => this.cliente.set(c),
        error: (e: HttpErrorResponse) =>
            this.error.set(e.status === 404 ? 'No se encontró el cliente.' : textoError(e)),
        });
        this.recargarCreditos();
        this.ventasApi.metodos().subscribe({
        next: (m) => this.metodos.set(m),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
        this.cajaApi.actual().subscribe({
        next: () => this.cajaAbierta.set(true),
        error: () => this.cajaAbierta.set(false),
        });
    }

    estado(c: Credito): EstadoCredito {
        return estadoCredito(c, this.hoy);
    }

    etiqueta(e: EstadoCredito): string {
        return ETIQUETAS[e];
    }

    abierto(c: Credito): boolean {
        const e = this.estado(c);
        return e === 'pendiente' || e === 'vencido';
    }

    elegirCredito(c: Credito): void {
        this.exito.set('');
        this.error.set('');
        this.creditoSel.set(c);
        this.monto.set(Number(c.saldo));
        this.referencia.set('');
        this.observacion.set('');
        this.metodoId.set(null);
        this.forma.set(this.cajaAbierta() === false ? 'transferencia' : 'efectivo');
    }

    cancelarAbono(): void {
        this.creditoSel.set(null);
    }

    pagarTodo(c: Credito): void {
        this.monto.set(Number(c.saldo));
    }

    elegirForma(f: Forma): void {
        this.forma.set(f);
        this.metodoId.set(null);
        this.referencia.set('');
    }

    abonar(): void {
        const credito = this.creditoSel();
        const metodo = this.metodoSel();
        if (!credito || !metodo || !this.puedeAbonar()) return;

        this.error.set('');
        this.exito.set('');
        this.guardando.set(true);

        this.api
        .abonar({
            credito: credito.id,
            metodo_pago: metodo.id,
            referencia: metodo.requiere_referencia ? this.referencia().trim() : '',
            monto: Number(this.monto()),
            observacion: this.observacion().trim(),
        })
        .subscribe({
            next: (abono) => {
            // el abono ya quedó registrado: se cierra el formulario antes de pedir el comprobante,
            // para que un fallo al cargarlo no lleve a registrarlo dos veces
            this.creditoSel.set(null);
            this.recargarCreditos();
            this.api.comprobanteAbono(abono.id).subscribe({
                next: (c) => {
                this.comprobante.set(c);
                this.guardando.set(false);
                },
                error: () => {
                this.guardando.set(false);
                this.exito.set(`Abono registrado (${abono.comprobante ?? '#' + abono.id}). No se pudo cargar el comprobante.`);
                },
            });
            },
            error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
            },
        });
    }

    cerrarComprobante(): void {
        this.comprobante.set(null);
    }

    imprimir(): void {
        window.print();
    }

    private recargarCreditos(): void {
        this.api.creditos(this.id).subscribe({
        next: (lista) => {
            this.creditos.set(lista);
            this.cargando.set(false);
        },
        error: (e: HttpErrorResponse) => {
            this.error.set(textoError(e));
            this.cargando.set(false);
        },
        });
    }
}