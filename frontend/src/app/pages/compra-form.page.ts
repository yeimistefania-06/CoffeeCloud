import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { Compra, ComprasService, Proveedor } from '../core/compras.service';
import { textoError } from '../core/errores';
import { Producto, ProductosService } from '../core/productos.service';
import { peso } from '../core/utils';
import { SelectorPagoComponent } from './selector-pago.component';

interface Linea {
    producto: Producto;
    cantidad: number | null;
    precio: number | null;
}

@Component({
    selector: 'app-compra-form-page',
    standalone: true,
    imports: [FormsModule, RouterLink, SelectorPagoComponent],
    styles: [
        `
        .vender { display: grid; grid-template-columns: 1.1fr 1fr; gap: 1.25rem; align-items: start; }
        @media (max-width: 860px) { .vender { grid-template-columns: 1fr; } }
        .totales { margin: 0.75rem 0; }
        .totales div { display: flex; justify-content: space-between; padding: 0.2rem 0; }
        .totales .grande { font-size: 1.4rem; font-weight: 700; color: var(--cafe); border-top: 1px solid var(--borde); margin-top: 0.4rem; padding-top: 0.5rem; }
        .formas { display: flex; gap: 0.5rem; margin: 0.5rem 0; }
        .formas button { flex: 1; }
        input.cant { width: 80px; }
        input.costo { width: 110px; }
        `,
    ],
    template: `
        <div class="barra">
        <h1>Nueva compra</h1>
        <a class="boton secundario" routerLink="/compras">← Compras</a>
        </div>

        @if (error()) { <div class="error">{{ error() }}</div> }

        @if (creada(); as c) {
        <div class="aviso">
            La compra #{{ c.id }} ya quedó registrada como pendiente de pago, pero el pago no se pudo registrar.
            Ábrala y regístrelo desde allí.
        </div>
        <p><a class="boton" [routerLink]="['/compras', c.id]">Ir a la compra</a></p>
        } @else {
        <div class="tarjeta" style="margin-bottom:1rem">
            <label for="prov" style="margin-top:0">Proveedor</label>
            <select id="prov" [ngModel]="proveedorId()" (ngModelChange)="proveedorId.set($event)">
            <option [ngValue]="null">Seleccione un proveedor…</option>
            @for (p of proveedoresActivos(); track p.id) {
                <option [ngValue]="p.id">{{ p.nombre }}@if (p.documento) { · {{ p.documento }} }</option>
            }
            </select>

            @if (!mostrarNuevo()) {
            <p style="margin:.5rem 0 0">
                <button type="button" class="enlace" (click)="mostrarNuevo.set(true)">+ Crear proveedor nuevo</button>
            </p>
            } @else {
            <div style="margin-top:.75rem">
                <label for="np-nombre" style="margin-top:0">Nombre del proveedor nuevo</label>
                <input id="np-nombre" [ngModel]="nombreNuevo()" (ngModelChange)="nombreNuevo.set($event)" />
                <label for="np-doc">Documento o NIT (opcional)</label>
                <input id="np-doc" [ngModel]="documentoNuevo()" (ngModelChange)="documentoNuevo.set($event)" />
                <label for="np-tel">Teléfono (opcional)</label>
                <input id="np-tel" [ngModel]="telefonoNuevo()" (ngModelChange)="telefonoNuevo.set($event)" />
                <p>
                <button type="button" [disabled]="!nombreNuevo().trim() || creandoProveedor()" (click)="crearProveedor()">
                    {{ creandoProveedor() ? 'Guardando…' : 'Guardar proveedor' }}
                </button>
                <button type="button" class="secundario" (click)="cancelarNuevo()">Cancelar</button>
                </p>
            </div>
            }
        </div>

        <div class="vender">
            <div>
            <input type="search" placeholder="Buscar producto (Enter agrega el primero)"
                    [ngModel]="q()" (ngModelChange)="q.set($event)" (keyup.enter)="agregarPrimero()" />
            <table style="margin-top:.75rem">
                <thead>
                <tr><th>Producto</th><th class="num">Stock</th><th class="num">Último costo</th><th></th></tr>
                </thead>
                <tbody>
                @for (p of visibles(); track p.id) {
                    <tr>
                    <td>{{ p.nombre }}<br /><small>{{ p.categoria_nombre }}</small></td>
                    <td class="num">{{ p.stock_actual }}</td>
                    <td class="num">{{ peso(p.precio_compra) }}</td>
                    <td><button type="button" (click)="agregar(p)">Agregar</button></td>
                    </tr>
                } @empty {
                    <tr><td colspan="4">No hay productos activos con ese nombre.</td></tr>
                }
                </tbody>
            </table>
            @if (hayMas()) {
                <p><small>Se muestran los primeros 30. Escriba en el buscador para afinar.</small></p>
            }
            </div>

            <div class="tarjeta">
            <h2>Productos a comprar</h2>

            @if (lineas().length === 0) {
                <p>Agregue productos de la lista.</p>
            } @else {
                <table>
                <thead>
                    <tr><th>Producto</th><th>Cant.</th><th>Costo unit.</th><th class="num">Valor</th><th></th></tr>
                </thead>
                <tbody>
                    @for (l of lineas(); track l.producto.id) {
                    <tr>
                        <td>{{ l.producto.nombre }}</td>
                        <td>
                        <input class="cant" type="number" min="1" step="1"
                                [ngModel]="l.cantidad" (ngModelChange)="cambiarCantidad(l, $event)" />
                        </td>
                        <td>
                        <input class="costo" type="number" min="0" step="50"
                                [ngModel]="l.precio" (ngModelChange)="cambiarPrecio(l, $event)" />
                        </td>
                        <td class="num">{{ peso(subtotalLinea(l)) }}</td>
                        <td><button type="button" class="enlace" aria-label="Quitar" (click)="quitar(l)">✕</button></td>
                    </tr>
                    }
                </tbody>
                </table>
                @if (hayLineaInvalida()) {
                <small style="color:#8a1c1c">Cada producto necesita una cantidad entera de 1 o más y un costo mayor que cero.</small>
                }
            }

            <div class="totales">
                <div class="grande"><span>Total</span><span>{{ peso(total()) }}</span></div>
            </div>

            @if (esAdmin()) {
                <label>¿Cómo se paga?</label>
                <div class="formas">
                <button type="button" [class.secundario]="pagarAhora()" (click)="pagarAhora.set(false)">Dejar pendiente de pago</button>
                <button type="button" [class.secundario]="!pagarAhora()" (click)="pagarAhora.set(true)">Pagar ahora</button>
                </div>
                @if (pagarAhora()) {
                <app-selector-pago />
                <p><small>Se registra la compra y, enseguida, el pago por el total.</small></p>
                } @else {
                <p><small>El pago se registra después, desde la ficha de la compra.</small></p>
                }
            } @else {
                <p class="aviso">La compra queda pendiente de pago. El administrador registra el pago.</p>
            }

            <p>
                <button type="button" style="width:100%" [disabled]="!puedeRegistrar()" (click)="registrar()">
                {{ guardando() ? 'Guardando…' : (pagarAhora() ? 'Registrar y pagar ' : 'Registrar compra ') + peso(total()) }}
                </button>
            </p>
            </div>
        </div>
        }
    `,
})
export class CompraFormPage implements OnInit {
    private api = inject(ComprasService);
    private productosApi = inject(ProductosService);
    private auth = inject(AuthService);
    private router = inject(Router);

    readonly peso = peso;
    private selector = viewChild(SelectorPagoComponent);

    proveedores = signal<Proveedor[]>([]);
    productos = signal<Producto[]>([]);
    lineas = signal<Linea[]>([]);
    proveedorId = signal<number | null>(null);
    q = signal('');
    error = signal('');
    guardando = signal(false);
    pagarAhora = signal(false);
    creada = signal<Compra | null>(null);

    // proveedor nuevo
    mostrarNuevo = signal(false);
    nombreNuevo = signal('');
    documentoNuevo = signal('');
    telefonoNuevo = signal('');
    creandoProveedor = signal(false);

    private limite = 30;

    esAdmin = computed(() => this.auth.rol() === 'administrador');
    proveedoresActivos = computed(() => this.proveedores().filter((p) => p.estado));

    coincidencias = computed(() => {
        const t = this.q().trim().toLowerCase();
        return this.productos().filter(
        (p) =>
            p.estado && (!t || p.nombre.toLowerCase().includes(t) || (p.descripcion ?? '').toLowerCase().includes(t)),
        );
    });
    visibles = computed(() => this.coincidencias().slice(0, this.limite));
    hayMas = computed(() => this.coincidencias().length > this.limite);

    total = computed(() => this.lineas().reduce((s, l) => s + this.subtotalLinea(l), 0));
    hayLineaInvalida = computed(() => this.lineas().some((l) => !this.lineaValida(l)));

    puedeRegistrar = computed(() => {
        if (this.guardando() || this.proveedorId() === null || this.lineas().length === 0) return false;
        if (this.hayLineaInvalida() || this.total() <= 0) return false;
        if (this.pagarAhora()) return !!this.selector()?.seleccion().valido;
        return true;
    });

    ngOnInit(): void {
        this.api.proveedores().subscribe({
        next: (lista) => this.proveedores.set(lista),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
        this.productosApi.listar().subscribe({
        next: (lista) => this.productos.set(lista),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
    }

    subtotalLinea(l: Linea): number {
        return Number(l.cantidad ?? 0) * Number(l.precio ?? 0);
    }

    lineaValida(l: Linea): boolean {
        const c = Number(l.cantidad);
        return l.cantidad !== null && Number.isInteger(c) && c >= 1 && l.precio !== null && Number(l.precio) > 0;
    }

    agregar(p: Producto): void {
        this.lineas.update((lista) => {
        const i = lista.findIndex((l) => l.producto.id === p.id);
        if (i === -1) {
            return [...lista, { producto: p, cantidad: 1, precio: Number(p.precio_compra ?? 0) || null }];
        }
        return lista.map((l, k) => (k === i ? { ...l, cantidad: Number(l.cantidad ?? 0) + 1 } : l));
        });
    }

    agregarPrimero(): void {
        const primero = this.visibles()[0];
        if (!primero) return;
        this.agregar(primero);
        this.q.set('');
    }

    cambiarCantidad(linea: Linea, valor: number | null): void {
        this.lineas.update((lista) =>
        lista.map((l) => (l.producto.id === linea.producto.id ? { ...l, cantidad: valor } : l)),
        );
    }

    cambiarPrecio(linea: Linea, valor: number | null): void {
        this.lineas.update((lista) =>
        lista.map((l) => (l.producto.id === linea.producto.id ? { ...l, precio: valor } : l)),
        );
    }

    quitar(linea: Linea): void {
        this.lineas.update((lista) => lista.filter((l) => l.producto.id !== linea.producto.id));
    }

    crearProveedor(): void {
        const nombre = this.nombreNuevo().trim();
        if (!nombre) return;
        this.error.set('');
        this.creandoProveedor.set(true);
        this.api
        .crearProveedor({
            nombre,
            documento: this.documentoNuevo().trim() || null, // vacío = sin documento (evita choques de unicidad)
            telefono: this.telefonoNuevo().trim(),
            correo: '',
            direccion: '',
            estado: true,
        })
        .subscribe({
            next: (p) => {
            this.proveedores.update((lista) => [...lista, p]);
            this.proveedorId.set(p.id);
            this.cancelarNuevo();
            this.creandoProveedor.set(false);
            },
            error: (e: HttpErrorResponse) => {
            this.creandoProveedor.set(false);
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

    registrar(): void {
        const proveedor = this.proveedorId();
        if (proveedor === null || !this.puedeRegistrar()) return;
        const pago = this.pagarAhora() ? this.selector()?.seleccion() : null;

        this.error.set('');
        this.guardando.set(true);

        // la compra siempre nace pendiente: el pago se registra aparte, para que el dinero quede en las cuentas
        this.api
        .crear({
            proveedor,
            estado: 'pendiente',
            detalles: this.lineas().map((l) => ({
            producto: l.producto.id,
            cantidad: Number(l.cantidad),
            precio_unitario: Number(l.precio),
            })),
        })
        .subscribe({
            next: (compra) => {
            if (!pago || pago.metodo === null) {
                this.router.navigate(['/compras', compra.id]);
                return;
            }
            this.api
                .pagar({
                compra: compra.id,
                metodo_pago: pago.metodo,
                referencia: pago.referencia,
                monto: Number(compra.total),
                observacion: '',
                })
                .subscribe({
                next: () => this.router.navigate(['/compras', compra.id]),
                error: (e: HttpErrorResponse) => {
                    this.guardando.set(false);
                    this.creada.set(compra);
                    this.error.set(textoError(e));
                },
                });
            },
            error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
            },
        });
    }
}