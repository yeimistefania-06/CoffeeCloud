import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CajaService } from '../core/caja.service';
import { Cliente, ClientesService } from '../core/clientes.service';
import { textoError } from '../core/errores';
import { Producto, ProductosService } from '../core/productos.service';
import { Comprobante, MetodoCobro, MetodosAgrupados, VentasService } from '../core/ventas.service';

interface Linea {
    producto: Producto;
    cantidad: number;
}
type Forma = 'efectivo' | 'transferencia' | 'fiado';

/** Fecha local en formato AAAA-MM-DD, sumando días (sin desfases de zona horaria). */
function fechaLocal(dias: number): string {
    const d = new Date();
    d.setDate(d.getDate() + dias);
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mes}-${dia}`;
}

@Component({
    selector: 'app-vender-page',
    standalone: true,
    imports: [FormsModule, DatePipe, RouterLink],
    styles: [
    `
        .vender { display: grid; grid-template-columns: 1.1fr 1fr; gap: 1.25rem; align-items: start; }
        @media (max-width: 860px) { .vender { grid-template-columns: 1fr; } }
        .totales { margin: 0.75rem 0; }
        .totales div { display: flex; justify-content: space-between; padding: 0.2rem 0; }
        .totales .grande { font-size: 1.4rem; font-weight: 700; color: var(--cafe); border-top: 1px solid var(--borde); margin-top: 0.4rem; padding-top: 0.5rem; }
        .formas { display: flex; gap: 0.5rem; margin: 0.5rem 0; }
        .formas button { flex: 1; padding-left: 0.4rem; padding-right: 0.4rem; }
        input.cant { width: 70px; }
        .comprobante { max-width: 420px; margin: 0 auto; }
        .comprobante h2 { text-align: center; margin: 0; }
        .centro { text-align: center; margin: 0.25rem 0; }
        .fiado { border: 1px dashed var(--borde); border-radius: 8px; padding: 0.75rem; margin: 0.5rem 0; }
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
            Atendido por: {{ c.atendido_por }}
            </p>
            <table>
            <thead>
                <tr><th>Producto</th><th class="num">Cant.</th><th class="num">Valor</th></tr>
            </thead>
            <tbody>
                @for (l of c.lineas; track $index) {
                <tr>
                    <td>{{ l.producto }}</td>
                    <td class="num">{{ l.cantidad }}</td>
                    <td class="num">{{ peso(l.subtotal) }}</td>
                </tr>
                }
            </tbody>
            </table>
            <div class="totales">
            <div><span>Subtotal</span><span>{{ peso(c.subtotal) }}</span></div>
            @if (num(c.descuento) > 0) {
                <div><span>Descuento</span><span>-{{ peso(c.descuento) }}</span></div>
            }
            <div class="grande"><span>Total</span><span>{{ peso(c.total) }}</span></div>
            </div>
            @if (c.saldo_pendiente !== undefined) {
            <p>
                <strong>Venta a crédito.</strong><br />
                Saldo pendiente: {{ peso(c.saldo_pendiente) }}
                @if (c.fecha_vencimiento) { <br />Fecha de vencimiento: {{ c.fecha_vencimiento | date: 'dd/MM/yyyy' }} }
            </p>
            } @else {
            <p>
                Forma de pago: {{ c.metodo_pago }}
                @if (c.referencia) { · Ref. {{ c.referencia }} }
            </p>
            }
        </div>
        <p class="no-imprimir" style="text-align:center">
            <button type="button" (click)="imprimir()">Imprimir</button>
            <button type="button" class="secundario" (click)="nueva()">Nueva venta</button>
        </p>
        } @else {
        <div class="barra"><h1>Vender</h1></div>

        @if (exito()) { <div class="exito">{{ exito() }}</div> }
        @if (error()) { <div class="error">{{ error() }}</div> }

        @if (cajaAbierta() === false) {
            <div class="aviso">
            Para vender necesita una caja abierta. <a routerLink="/caja">Abrir caja</a>
            </div>
        } @else if (cajaAbierta() === true) {
            <div class="vender">
            <div>
                <input type="search" placeholder="Buscar producto (Enter agrega el primero)"
                    [ngModel]="q()" (ngModelChange)="q.set($event)" (keyup.enter)="agregarPrimero()" />
                <table style="margin-top:.75rem">
                <thead>
                    <tr><th>Producto</th><th class="num">Precio</th><th class="num">Disponible</th><th></th></tr>
                </thead>
                <tbody>
                    @for (p of visibles(); track p.id) {
                    <tr>
                        <td>{{ p.nombre }}<br /><small>{{ p.categoria_nombre }}</small></td>
                        <td class="num">{{ peso(p.precio_venta) }}</td>
                        <td class="num">{{ disponible(p) }}</td>
                        <td>
                        <button type="button" [disabled]="disponible(p) <= 0" (click)="agregar(p)">Agregar</button>
                        </td>
                    </tr>
                    } @empty {
                    <tr><td colspan="4">No hay productos con ese nombre y stock.</td></tr>
                    }
                </tbody>
                </table>
                @if (hayMas()) {
                <p><small>Se muestran los primeros 30. Escriba en el buscador para afinar.</small></p>
                }
            </div>

            <div class="tarjeta">
                <h2>Venta actual</h2>

                @if (carrito().length === 0) {
                <p>Agregue productos de la lista.</p>
                } @else {
                <table>
                    <thead>
                    <tr><th>Producto</th><th>Cant.</th><th class="num">Valor</th><th></th></tr>
                    </thead>
                    <tbody>
                    @for (l of carrito(); track l.producto.id) {
                        <tr>
                        <td>{{ l.producto.nombre }}<br /><small>{{ peso(l.producto.precio_venta) }} c/u</small></td>
                        <td>
                            <input class="cant" type="number" min="1" [max]="l.producto.stock_actual"
                                [ngModel]="l.cantidad" (ngModelChange)="cambiarCantidad(l, $event)" />
                        </td>
                        <td class="num">{{ peso(subtotalLinea(l)) }}</td>
                        <td><button type="button" class="enlace" aria-label="Quitar" (click)="quitar(l)">✕</button></td>
                        </tr>
                    }
                    </tbody>
                </table>
                }

                <label for="descuento">Descuento (pesos)</label>
                <input id="descuento" type="number" min="0" step="100"
                    [ngModel]="descuento()" (ngModelChange)="descuento.set($event)" />
                @if (descuentoInvalido()) { <small style="color:#8a1c1c">El descuento supera el subtotal.</small> }

                <div class="totales">
                <div><span>Subtotal</span><span>{{ peso(subtotal()) }}</span></div>
                @if (descuentoValor() > 0) {
                    <div><span>Descuento</span><span>-{{ peso(descuentoValor()) }}</span></div>
                }
                <div class="grande"><span>Total</span><span>{{ peso(total()) }}</span></div>
                </div>

                <label>Forma de pago</label>
                <div class="formas">
                <button type="button" [class.secundario]="forma() !== 'efectivo'" (click)="elegirForma('efectivo')">Efectivo</button>
                <button type="button" [class.secundario]="forma() !== 'transferencia'" (click)="elegirForma('transferencia')">Transferencia</button>
                <button type="button" [class.secundario]="forma() !== 'fiado'" (click)="elegirForma('fiado')">Fiado</button>
                </div>

                @if (forma() === 'fiado') {
                <div class="fiado">
                    <label for="cliente" style="margin-top:0">Cliente</label>
                    <input type="search" placeholder="Buscar cliente por nombre o documento"
                        [ngModel]="qCliente()" (ngModelChange)="qCliente.set($event)" />
                    <select id="cliente" style="margin-top:.4rem"
                            [ngModel]="clienteId()" (ngModelChange)="clienteId.set($event)">
                    <option [ngValue]="null">Seleccione un cliente…</option>
                    @for (cl of clientesLista(); track cl.id) {
                        <option [ngValue]="cl.id">{{ cl.nombre }}@if (cl.documento) { · {{ cl.documento }} }</option>
                    }
                    </select>

                    @if (!mostrarNuevo()) {
                    <p style="margin:.5rem 0 0">
                        <button type="button" class="enlace" (click)="mostrarNuevo.set(true)">+ Crear cliente nuevo</button>
                    </p>
                    } @else {
                    <div style="margin-top:.75rem">
                        <label for="nc-nombre" style="margin-top:0">Nombre del cliente nuevo</label>
                        <input id="nc-nombre" [ngModel]="nombreNuevo()" (ngModelChange)="nombreNuevo.set($event)" />
                        <label for="nc-doc">Documento (opcional)</label>
                        <input id="nc-doc" [ngModel]="documentoNuevo()" (ngModelChange)="documentoNuevo.set($event)" />
                        <label for="nc-tel">Teléfono (opcional)</label>
                        <input id="nc-tel" [ngModel]="telefonoNuevo()" (ngModelChange)="telefonoNuevo.set($event)" />
                        <p>
                        <button type="button" [disabled]="!nombreNuevo().trim() || creandoCliente()" (click)="crearCliente()">
                            {{ creandoCliente() ? 'Guardando…' : 'Guardar cliente' }}
                        </button>
                        <button type="button" class="secundario" (click)="cancelarNuevo()">Cancelar</button>
                        </p>
                    </div>
                    }

                    <label for="vence">Fecha de vencimiento</label>
                    <input id="vence" type="date" [min]="hoy" [ngModel]="vencimiento()" (ngModelChange)="vencimiento.set($event)" />
                    @if (!vencimientoValido()) {
                    <small style="color:#8a1c1c">Elija una fecha de hoy en adelante.</small>
                    }
                    <p><small>El cliente queda debiendo {{ peso(total()) }}. Los abonos se registran después en Clientes.</small></p>
                </div>
                } @else if (opciones().length === 0) {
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

                @if (forma() === 'efectivo') {
                    <label for="recibido">Efectivo recibido (opcional)</label>
                    <input id="recibido" type="number" min="0" step="100"
                        [ngModel]="recibido()" (ngModelChange)="recibido.set($event)" />
                    @if (recibido() !== null && total() > 0) {
                    @if (cambio() >= 0) {
                        <p>Cambio a devolver: <strong>{{ peso(cambio()) }}</strong></p>
                    } @else {
                        <p class="error" style="margin-top:.5rem">Faltan {{ peso(-cambio()) }}</p>
                    }
                    }
                }

                @if (metodoSel()?.requiere_referencia) {
                    <label for="referencia">Número de la transferencia</label>
                    <input id="referencia" [ngModel]="referencia()" (ngModelChange)="referencia.set($event)" />
                }
                }

                <p>
                <button type="button" style="width:100%" [disabled]="!puedeCobrar()" (click)="cobrar()">
                    {{ guardando() ? 'Guardando…' : (forma() === 'fiado' ? 'Registrar fiado ' : 'Cobrar ') + peso(total()) }}
                </button>
                </p>
            </div>
            </div>
        } @else {
            <p>Cargando…</p>
        }
        }
    `,
    })
    export class VenderPage implements OnInit {
    private productosApi = inject(ProductosService);
    private cajaApi = inject(CajaService);
    private ventasApi = inject(VentasService);
    private clientesApi = inject(ClientesService);

    readonly hoy = fechaLocal(0);

    productos = signal<Producto[]>([]);
    clientes = signal<Cliente[]>([]);
    metodos = signal<MetodosAgrupados>({ efectivo: [], transferencia: [] });
    cajaAbierta = signal<boolean | null>(null);
    carrito = signal<Linea[]>([]);
    q = signal('');
    descuento = signal<number | null>(null);
    forma = signal<Forma>('efectivo');
    metodoId = signal<number | null>(null);
    referencia = signal('');
    recibido = signal<number | null>(null);
    guardando = signal(false);
    error = signal('');
    exito = signal('');
    comprobante = signal<Comprobante | null>(null);

    // fiado
    qCliente = signal('');
    clienteId = signal<number | null>(null);
    vencimiento = signal(fechaLocal(30));
    mostrarNuevo = signal(false);
    nombreNuevo = signal('');
    documentoNuevo = signal('');
    telefonoNuevo = signal('');
    creandoCliente = signal(false);

    private limite = 30;
    private formato = new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        maximumFractionDigits: 0,
    });

    coincidencias = computed(() => {
        const t = this.q().trim().toLowerCase();
        return this.productos().filter(
        (p) =>
            p.estado &&
            p.stock_actual > 0 &&
            (!t || p.nombre.toLowerCase().includes(t) || (p.descripcion ?? '').toLowerCase().includes(t)),
        );
    });
    visibles = computed(() => this.coincidencias().slice(0, this.limite));
    hayMas = computed(() => this.coincidencias().length > this.limite);

    subtotal = computed(() => this.carrito().reduce((suma, l) => suma + this.subtotalLinea(l), 0));
    descuentoValor = computed(() => Math.max(0, Number(this.descuento() ?? 0)));
    descuentoInvalido = computed(() => this.descuentoValor() > this.subtotal());
    total = computed(() => this.subtotal() - this.descuentoValor());
    cambio = computed(() => Number(this.recibido() ?? 0) - this.total());

    opciones = computed<MetodoCobro[]>(() => {
        const f = this.forma();
        return f === 'fiado' ? [] : this.metodos()[f];
    });
    metodoSel = computed<MetodoCobro | null>(() => {
        const lista = this.opciones();
        const elegido = lista.find((m) => m.id === this.metodoId());
        if (elegido) return elegido;
        return lista.length === 1 ? lista[0] : null;
    });

    /** Clientes activos que coinciden con la búsqueda; el elegido siempre se mantiene en la lista. */
    clientesLista = computed(() => {
        const t = this.qCliente().trim().toLowerCase();
        const filtrados = this.clientes()
        .filter(
            (c) =>
            c.estado && (!t || c.nombre.toLowerCase().includes(t) || (c.documento ?? '').toLowerCase().includes(t)),
        )
        .slice(0, 50);
        const elegido = this.clientes().find((c) => c.id === this.clienteId());
        return elegido && !filtrados.some((c) => c.id === elegido.id) ? [elegido, ...filtrados] : filtrados;
    });

    vencimientoValido = computed(() => !!this.vencimiento() && this.vencimiento() >= this.hoy);

    puedeCobrar = computed(() => {
        if (this.carrito().length === 0 || this.total() <= 0 || this.descuentoInvalido() || this.guardando()) {
        return false;
        }
        if (this.forma() === 'fiado') {
        return this.clienteId() !== null && this.vencimientoValido();
        }
        const m = this.metodoSel();
        return !!m && (!m.requiere_referencia || this.referencia().trim().length > 0);
    });

    ngOnInit(): void {
        this.cajaApi.actual().subscribe({
        next: () => {
            this.cajaAbierta.set(true);
            this.cargarDatos();
        },
        error: (e: HttpErrorResponse) => {
            if (e.status === 404) {
            this.cajaAbierta.set(false);
            return;
            }
            this.error.set(textoError(e));
        },
        });
    }

    peso(valor: string | number | null | undefined): string {
        return this.formato.format(Number(valor ?? 0));
    }

    num(valor: string | null | undefined): number {
        return Number(valor ?? 0);
    }

    subtotalLinea(l: Linea): number {
        return Number(l.producto.precio_venta) * l.cantidad;
    }

    /** Unidades que todavía se pueden agregar: stock menos lo que ya está en el carrito. */
    disponible(p: Producto): number {
        const enCarrito = this.carrito().find((l) => l.producto.id === p.id)?.cantidad ?? 0;
        return p.stock_actual - enCarrito;
    }

    agregar(p: Producto): void {
        if (this.disponible(p) <= 0) return;
        this.carrito.update((lista) => {
        const i = lista.findIndex((l) => l.producto.id === p.id);
        if (i === -1) return [...lista, { producto: p, cantidad: 1 }];
        return lista.map((l, k) => (k === i ? { ...l, cantidad: l.cantidad + 1 } : l));
        });
    }

    agregarPrimero(): void {
        const primero = this.visibles()[0];
        if (!primero) return;
        this.agregar(primero);
        this.q.set('');
    }

    cambiarCantidad(linea: Linea, valor: number | null): void {
        if (valor === null || Number.isNaN(Number(valor))) return;
        const n = Math.min(Math.max(1, Math.floor(Number(valor))), linea.producto.stock_actual);
        this.carrito.update((lista) =>
        lista.map((l) => (l.producto.id === linea.producto.id ? { ...l, cantidad: n } : l)),
        );
    }

    quitar(linea: Linea): void {
        this.carrito.update((lista) => lista.filter((l) => l.producto.id !== linea.producto.id));
    }

    elegirForma(forma: Forma): void {
        this.forma.set(forma);
        this.metodoId.set(null);
        this.referencia.set('');
        this.recibido.set(null);
        this.error.set('');
    }

    crearCliente(): void {
        const nombre = this.nombreNuevo().trim();
        if (!nombre) return;
        this.error.set('');
        this.creandoCliente.set(true);
        this.clientesApi
        .crear({
            nombre,
            documento: this.documentoNuevo().trim() || null, // vacío = sin documento (evita choques de unicidad)
            telefono: this.telefonoNuevo().trim(),
            correo: '',
            direccion: '',
            estado: true,
        })
        .subscribe({
            next: (c) => {
            this.clientes.update((lista) => [...lista, c]);
            this.clienteId.set(c.id);
            this.qCliente.set('');
            this.cancelarNuevo();
            this.creandoCliente.set(false);
            },
            error: (e: HttpErrorResponse) => {
            this.creandoCliente.set(false);
            this.error.set(textoError(e));
            },
        });
    }

    cancelarNuevo(): void {
        this.mostrarNuevo.set(false);
        this.nombreNuevo.set('');
        this.documentoNuevo.set('');
        this.telefonoNuevo.set('');
    }

    cobrar(): void {
        if (!this.puedeCobrar()) return;
        const detalles = this.carrito().map((l) => ({ producto: l.producto.id, cantidad: l.cantidad }));

        let peticion;
        if (this.forma() === 'fiado') {
        peticion = this.ventasApi.crear({
            estado: 'credito',
            cliente: this.clienteId(),
            fecha_vencimiento: this.vencimiento(),
            descuento: this.descuentoValor(),
            detalles,
        });
        } else {
        const metodo = this.metodoSel();
        if (!metodo) return;
        peticion = this.ventasApi.crear({
            estado: 'pagada',
            metodo_pago: metodo.id,
            referencia_pago: metodo.requiere_referencia ? this.referencia().trim() : '',
            descuento: this.descuentoValor(),
            detalles,
        });
        }

        this.error.set('');
        this.exito.set('');
        this.guardando.set(true);

        peticion.subscribe({
        next: (venta) => {
            // la venta ya quedó registrada: se limpia el carrito antes de pedir el comprobante,
            // para que un fallo al cargarlo no lleve a cobrar dos veces
            this.vaciar();
            this.recargarProductos();
            this.ventasApi.comprobante(venta.id).subscribe({
            next: (c) => {
                this.comprobante.set(c);
                this.guardando.set(false);
            },
            error: () => {
                this.guardando.set(false);
                this.exito.set(`Venta #${venta.id} registrada. No se pudo cargar el comprobante.`);
            },
            });
        },
        error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
            this.recargarProductos(); // por si el stock cambió
        },
        });
    }

    nueva(): void {
        this.comprobante.set(null);
        this.exito.set('');
        this.error.set('');
    }

    imprimir(): void {
        window.print();
    }

    private vaciar(): void {
        this.carrito.set([]);
        this.descuento.set(null);
        this.referencia.set('');
        this.recibido.set(null);
        this.metodoId.set(null);
        this.clienteId.set(null);
        this.qCliente.set('');
        this.vencimiento.set(fechaLocal(30));
        this.forma.set('efectivo');
        this.cancelarNuevo();
    }

    private cargarDatos(): void {
        this.recargarProductos();
        this.ventasApi.metodos().subscribe({
        next: (m) => this.metodos.set(m),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
        this.clientesApi.listar().subscribe({
        next: (c) => this.clientes.set(c),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
    }

    private recargarProductos(): void {
        this.productosApi.listar().subscribe({
        next: (lista) => this.productos.set(lista),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
    }
}