import { HttpErrorResponse } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { textoError } from '../core/errores';
import { Categoria, Producto, ProductosService } from '../core/productos.service';

@Component({
    selector: 'app-productos-page',
    standalone: true,
    imports: [RouterLink, FormsModule, DecimalPipe],
    template: `
    <div class="barra">
        <h1>Productos</h1>
        @if (puedeEditar()) {
        <a class="boton" routerLink="/productos/nuevo">+ Nuevo producto</a>
        }
    </div>

    @if (mensaje()) { <div class="exito">{{ mensaje() }}</div> }
    @if (error()) { <div class="error">{{ error() }}</div> }

    <div class="filtros">
        <input type="search" placeholder="Buscar por nombre o descripción"
                [ngModel]="q()" (ngModelChange)="setQ($event)" />
        <select [ngModel]="categoria()" (ngModelChange)="setCategoria($event)">
        <option value="">Todas las categorías</option>
        @for (c of categorias(); track c.id) {
            <option [value]="c.id">{{ c.nombre }}</option>
        }
        </select>
        <label class="check">
        <input type="checkbox" [ngModel]="soloBajo()" (ngModelChange)="setBajo($event)" /> Solo stock bajo
        </label>
        <label class="check">
        <input type="checkbox" [ngModel]="inactivos()" (ngModelChange)="setInactivos($event)" /> Incluir inactivos
        </label>
        <button type="button" class="secundario" (click)="limpiar()">Limpiar</button>
    </div>

    <table>
        <thead>
        <tr>
            <th>Producto</th>
            <th>Categoría</th>
            @if (puedeEditar()) { <th class="num">P. compra</th> }
            <th class="num">P. venta</th>
            <th class="num">Stock</th>
            <th class="num">Mínimo</th>
            <th></th>
        </tr>
        </thead>
        <tbody>
        @for (p of visibles(); track p.id) {
            <tr [class.bajo]="p.stock_actual <= p.stock_minimo" [class.inactivo]="!p.estado">
            <td>{{ p.nombre }} @if (!p.estado) { <small>(inactivo)</small> }</td>
            <td>{{ p.categoria_nombre }}</td>
            @if (puedeEditar()) { <td class="num">\${{ dinero(p.precio_compra) | number: '1.0-0' }}</td> }
            <td class="num">\${{ dinero(p.precio_venta) | number: '1.0-0' }}</td>
            <td class="num">{{ p.stock_actual }}</td>
            <td class="num">{{ p.stock_minimo }}</td>
            <td>
                @if (puedeEditar()) {
                <a [routerLink]="['/productos', p.id, 'editar']">Editar</a>
                &nbsp;
                <button class="enlace" type="button" (click)="cambiarEstado(p)">
                    {{ p.estado ? 'Desactivar' : 'Activar' }}
                </button>
                }
            </td>
            </tr>
        } @empty {
            <tr><td [attr.colspan]="puedeEditar() ? 7 : 6">
            {{ cargando() ? 'Cargando…' : 'No hay productos con esos filtros.' }}
            </td></tr>
        }
        </tbody>
    </table>

    @if (paginas() > 1) {
        <div class="paginas">
        <button type="button" class="secundario" [disabled]="pagina() === 1" (click)="pagina.set(pagina() - 1)">« Anterior</button>
        <span>Página {{ pagina() }} de {{ paginas() }}</span>
        <button type="button" class="secundario" [disabled]="pagina() === paginas()" (click)="pagina.set(pagina() + 1)">Siguiente »</button>
        </div>
    }
    `,
})
export class ProductosPage implements OnInit {
    private api = inject(ProductosService);
    private auth = inject(AuthService);

    productos = signal<Producto[]>([]);
    categorias = signal<Categoria[]>([]);
    cargando = signal(true);
    error = signal('');
    mensaje = signal('');

    q = signal('');
    categoria = signal('');
    soloBajo = signal(false);
    inactivos = signal(false);
    pagina = signal(1);
    private tamano = 15;

    puedeEditar = computed(() => ['administrador', 'inventario'].includes(this.auth.rol() ?? ''));

    filtrados = computed(() => {
    const texto = this.q().trim().toLowerCase();
    return this.productos().filter(
        (p) =>
        (this.inactivos() || p.estado) &&
        (!this.soloBajo() || p.stock_actual <= p.stock_minimo) &&
        (!this.categoria() || String(p.categoria) === this.categoria()) &&
        (!texto || p.nombre.toLowerCase().includes(texto) || (p.descripcion ?? '').toLowerCase().includes(texto)),
    );
    });

    paginas = computed(() => Math.max(1, Math.ceil(this.filtrados().length / this.tamano)));

    visibles = computed(() => {
    const desde = (Math.min(this.pagina(), this.paginas()) - 1) * this.tamano;
    return this.filtrados().slice(desde, desde + this.tamano);
    });

    ngOnInit(): void {
    this.cargar();
    this.api.categorias().subscribe({ next: (c) => this.categorias.set(c), error: () => {} });
    }

    dinero(valor?: string): number {
    return Number(valor ?? 0);
    }

    setQ(v: string) { this.q.set(v); this.pagina.set(1); }
    setCategoria(v: string) { this.categoria.set(v); this.pagina.set(1); }
    setBajo(v: boolean) { this.soloBajo.set(v); this.pagina.set(1); }
    setInactivos(v: boolean) { this.inactivos.set(v); this.pagina.set(1); }

    limpiar(): void {
    this.q.set('');
    this.categoria.set('');
    this.soloBajo.set(false);
    this.inactivos.set(false);
    this.pagina.set(1);
    }

    cambiarEstado(p: Producto): void {
    this.mensaje.set('');
    this.error.set('');
    this.api.actualizar(p.id, { estado: !p.estado }).subscribe({
        next: (nuevo) => {
        this.productos.update((lista) => lista.map((x) => (x.id === nuevo.id ? nuevo : x)));
        this.mensaje.set(`Producto «${nuevo.nombre}» ${nuevo.estado ? 'activado' : 'desactivado'}.`);
        },
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
    });
    }

    private cargar(): void {
    this.api.listar().subscribe({
        next: (lista) => {
        this.productos.set(lista);
        this.cargando.set(false);
        },
        error: (e: HttpErrorResponse) => {
        this.error.set(textoError(e));
        this.cargando.set(false);
        },
    });
    }
}