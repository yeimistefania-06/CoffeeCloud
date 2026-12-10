import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { Compra, ComprasService, ComprobantePagoCompra, PagoCompra } from '../core/compras.service';
import { textoError } from '../core/errores';
import { peso } from '../core/utils';
import { SelectorPagoComponent } from './selector-pago.component';

const ETIQUETAS: Record<string, string> = {
    pendiente: 'Pendiente de pago',
    pagada: 'Pagada',
    anulada: 'Anulada',
};

@Component({
    selector: 'app-compra-detalle-page',
    standalone: true,
    imports: [RouterLink, FormsModule, DatePipe, SelectorPagoComponent],
    styles: [
        `
        .totales { margin: 0.75rem 0; }
        .totales div { display: flex; justify-content: space-between; padding: 0.2rem 0; }
        .totales .grande { font-size: 1.4rem; font-weight: 700; color: var(--cafe); border-top: 1px solid var(--borde); margin-top: 0.4rem; padding-top: 0.5rem; }
        .comprobante { max-width: 420px; margin: 0 auto; }
        .comprobante h2 { text-align: center; margin: 0; }
        .centro { text-align: center; margin: 0.25rem 0; }
        .datos { color: var(--cafe-claro); margin: 0.25rem 0 1rem; }
        .ok { color: #1b5e20; font-weight: 600; }
        .mal { color: #8a1c1c; font-weight: 600; }
        `,
    ],
    template: `
        @if (comprobante(); as c) {
        <div class="tarjeta comprobante">
            <h2>{{ c.negocio }}</h2>
            <p class="centro"><strong>{{ c.tipo }}</strong><br />N.º {{ c.numero }}</p>
            <p class="centro">{{ c.fecha | date: 'dd/MM/yyyy HH:mm' }}</p>
            <p>
            Proveedor: {{ c.proveedor }}<br />
            Compra #{{ c.compra }}<br />
            Pagado por: {{ c.pagado_por }}
            </p>
            <div class="totales">
            <div><span>Total de la compra</span><span>{{ peso(c.total_compra) }}</span></div>
            <div class="grande"><span>Pago</span><span>{{ peso(c.valor_pago) }}</span></div>
            <div><span>Deuda restante</span><span>{{ peso(c.deuda_despues_del_pago) }}</span></div>
            </div>
            <p>
            Forma de pago: {{ c.metodo_pago }}
            @if (c.referencia) { · Ref. {{ c.referencia }} }
            </p>
            @if (c.observacion) { <p>Nota: {{ c.observacion }}</p> }
        </div>
        <p class="no-imprimir" style="text-align:center">
            <button type="button" (click)="imprimir()">Imprimir</button>
            <button type="button" class="secundario" (click)="comprobante.set(null)">Volver a la compra</button>
        </p>
        } @else {
        @if (error()) { <div class="error">{{ error() }}</div> }
        @if (exito()) { <div class="exito">{{ exito() }}</div> }

        @if (compra(); as c) {
            <div class="barra">
            <h1>Compra #{{ c.id }}</h1>
            <a class="boton secundario" routerLink="/compras">← Compras</a>
            </div>
            <p class="datos">
            {{ c.proveedor_nombre }} · {{ c.fecha | date: 'dd/MM/yyyy HH:mm' }} · registrada por {{ c.usuario_nombre }}
            · <span [class.ok]="c.estado === 'pagada'" [class.mal]="c.estado !== 'pagada'">{{ etiqueta(c.estado) }}</span>
            </p>

            @if (c.estado === 'anulada') {
            <p class="aviso">
                Compra anulada el {{ c.fecha_anulacion | date: 'dd/MM/yyyy HH:mm' }}. Motivo: {{ c.motivo_anulacion }}.
                El stock que había sumado se descontó.
            </p>
            }

            <div class="tarjetas">
            <div class="tarjeta">
                <div class="numero">{{ peso(c.total) }}</div>
                <div class="etiqueta">Total</div>
            </div>
            <div class="tarjeta">
                <div class="numero">{{ peso(pagado()) }}</div>
                <div class="etiqueta">Pagado</div>
            </div>
            <div class="tarjeta">
                <div class="numero">{{ peso(c.deuda) }}</div>
                <div class="etiqueta">Debe</div>
            </div>
            </div>

            <h2 style="margin:1.5rem 0 .5rem">Productos</h2>
            <table>
            <thead>
                <tr><th>Producto</th><th class="num">Cantidad</th><th class="num">Costo unit.</th><th class="num">Valor</th></tr>
            </thead>
            <tbody>
                @for (d of c.detalles; track d.id) {
                <tr>
                    <td>{{ d.producto_nombre }}</td>
                    <td class="num">{{ d.cantidad }}</td>
                    <td class="num">{{ peso(d.precio_unitario) }}</td>
                    <td class="num">{{ peso(d.subtotal) }}</td>
                </tr>
                }
            </tbody>
            </table>

            @if (esAdmin()) {
            <h2 style="margin:1.5rem 0 .5rem">Pagos</h2>
            <table>
                <thead>
                <tr>
                    <th>Fecha</th><th>Cuenta</th><th>Referencia</th><th>Registró</th><th class="num">Valor</th><th></th>
                </tr>
                </thead>
                <tbody>
                @for (p of pagos(); track p.id) {
                    <tr>
                    <td>{{ p.fecha | date: 'dd/MM/yyyy HH:mm' }}</td>
                    <td>{{ p.metodo_nombre }}</td>
                    <td>{{ p.referencia || '—' }}</td>
                    <td>{{ p.usuario_nombre }}</td>
                    <td class="num">{{ peso(p.monto) }}</td>
                    <td><button type="button" class="enlace" (click)="verComprobante(p)">Comprobante</button></td>
                    </tr>
                } @empty {
                    <tr><td colspan="6">Todavía no hay pagos registrados.</td></tr>
                }
                </tbody>
            </table>

            @if (c.estado === 'pendiente') {
                <div class="tarjeta formulario" style="margin-top:1.5rem">
                <h2 style="margin-top:0">Registrar pago</h2>
                <p>Deuda pendiente: <strong>{{ peso(c.deuda) }}</strong></p>

                <label for="monto">Valor del pago</label>
                <input id="monto" type="number" min="1" [ngModel]="monto()" (ngModelChange)="monto.set($event)" />
                <p style="margin:.4rem 0">
                    <button type="button" class="enlace" (click)="pagarTodo(c)">Pagar toda la deuda</button>
                </p>
                @if (montoInvalido()) {
                    <small style="color:#8a1c1c">El valor debe ser mayor que cero y no superar la deuda.</small>
                } @else {
                    <small>Quedaría debiendo {{ peso(deudaDespues()) }}.</small>
                }

                <app-selector-pago />

                <label for="nota">Nota (opcional)</label>
                <input id="nota" [ngModel]="observacion()" (ngModelChange)="observacion.set($event)" />

                <p>
                    <button type="button" [disabled]="!puedePagar()" (click)="pagar()">
                    {{ guardando() ? 'Registrando…' : 'Registrar pago ' + peso(monto()) }}
                    </button>
                </p>
                </div>
            }

            @if (c.estado !== 'anulada' && pagosCargados()) {
                <div style="margin-top:1.5rem">
                @if (pagos().length > 0) {
                    <p><small>Esta compra tiene pagos registrados, por eso no se puede anular.</small></p>
                } @else if (!anulando()) {
                    <button type="button" class="secundario" (click)="anulando.set(true)">Anular compra…</button>
                } @else {
                    <div class="tarjeta formulario">
                    <h2 style="margin-top:0">Anular compra</h2>
                    <p>El stock que sumó esta compra se descontará. Si ya se vendió parte de esa mercancía, el sistema no lo permitirá.</p>
                    <label for="motivo">Motivo</label>
                    <input id="motivo" [ngModel]="motivo()" (ngModelChange)="motivo.set($event)" />
                    <p>
                        <button type="button" [disabled]="!motivo().trim() || guardando()" (click)="anular()">
                        {{ guardando() ? 'Anulando…' : 'Confirmar anulación' }}
                        </button>
                        <button type="button" class="secundario" (click)="cancelarAnular()">Cancelar</button>
                    </p>
                    </div>
                }
                </div>
            }
            } @else if (c.estado === 'pendiente') {
            <p class="aviso" style="margin-top:1.5rem">Pendiente de pago. El administrador registra el pago.</p>
            }
        } @else if (!error()) {
            <p>Cargando…</p>
        }
        }
    `,
})
export class CompraDetallePage implements OnInit {
    private ruta = inject(ActivatedRoute);
    private api = inject(ComprasService);
    private auth = inject(AuthService);

    readonly peso = peso;
    private id = 0;
    private selector = viewChild(SelectorPagoComponent);

    compra = signal<Compra | null>(null);
    pagos = signal<PagoCompra[]>([]);
    pagosCargados = signal(false);
    error = signal('');
    exito = signal('');
    guardando = signal(false);
    comprobante = signal<ComprobantePagoCompra | null>(null);

    // pago
    monto = signal<number | null>(null);
    observacion = signal('');

    // anulación
    anulando = signal(false);
    motivo = signal('');

    esAdmin = computed(() => this.auth.rol() === 'administrador');

    pagado = computed(() => {
        const c = this.compra();
        if (!c || c.estado === 'anulada') return 0;
        return Number(c.total) - Number(c.deuda);
    });

    montoInvalido = computed(() => {
        const c = this.compra();
        const m = Number(this.monto());
        return !c || this.monto() === null || !(m > 0) || m > Number(c.deuda);
    });
    deudaDespues = computed(() => Number(this.compra()?.deuda ?? 0) - Number(this.monto() ?? 0));

    puedePagar = computed(() => {
        const c = this.compra();
        return (
        !!c && c.estado === 'pendiente' && !this.montoInvalido() && !this.guardando() && !!this.selector()?.seleccion().valido
        );
    });

    ngOnInit(): void {
        this.id = Number(this.ruta.snapshot.paramMap.get('id'));
        this.recargar();
    }

    etiqueta(estado: string): string {
        return ETIQUETAS[estado] ?? estado;
    }

    pagarTodo(c: Compra): void {
        this.monto.set(Number(c.deuda));
    }

    pagar(): void {
        const c = this.compra();
        const sel = this.selector()?.seleccion();
        if (!c || !sel || sel.metodo === null || !this.puedePagar()) return;

        this.error.set('');
        this.exito.set('');
        this.guardando.set(true);

        this.api
        .pagar({
            compra: c.id,
            metodo_pago: sel.metodo,
            referencia: sel.referencia,
            monto: Number(this.monto()),
            observacion: this.observacion().trim(),
        })
        .subscribe({
            next: (pago) => {
            // el pago ya quedó registrado: se limpia el formulario antes de pedir el comprobante,
            // para que un fallo al cargarlo no lleve a registrarlo dos veces
            this.observacion.set('');
            this.selector()?.reiniciar();
            this.recargar();
            this.api.comprobante(pago.id).subscribe({
                next: (comp) => {
                this.comprobante.set(comp);
                this.guardando.set(false);
                },
                error: () => {
                this.guardando.set(false);
                this.exito.set('Pago registrado. No se pudo cargar el comprobante.');
                },
            });
            },
            error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
            },
        });
    }

    verComprobante(p: PagoCompra): void {
        this.error.set('');
        this.api.comprobante(p.id).subscribe({
        next: (c) => this.comprobante.set(c),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
    }

    anular(): void {
        const motivo = this.motivo().trim();
        if (!motivo) return;
        this.error.set('');
        this.exito.set('');
        this.guardando.set(true);

        this.api.anular(this.id, motivo).subscribe({
        next: () => {
            this.guardando.set(false);
            this.cancelarAnular();
            this.exito.set('Compra anulada. El stock se descontó.');
            this.recargar();
        },
        error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
        },
        });
    }

    cancelarAnular(): void {
        this.anulando.set(false);
        this.motivo.set('');
    }

    imprimir(): void {
        window.print();
    }

    private recargar(): void {
        this.api.obtener(this.id).subscribe({
        next: (c) => {
            this.compra.set(c);
            this.monto.set(Number(c.deuda) > 0 ? Number(c.deuda) : null);
        },
        error: (e: HttpErrorResponse) =>
            this.error.set(e.status === 404 ? 'No se encontró la compra.' : textoError(e)),
        });

        // los pagos solo los ve el administrador
        if (this.esAdmin()) {
        this.api.pagos(this.id).subscribe({
            next: (lista) => {
            this.pagos.set(lista);
            this.pagosCargados.set(true);
            },
            error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
        }
    }
}