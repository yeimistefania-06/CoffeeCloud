import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Cliente, ClientesService } from '../core/clientes.service';
import { ComprasService, Proveedor } from '../core/compras.service';
import { textoError } from '../core/errores';
import { Filtro, TIPOS } from '../core/metricas';
import { Producto, ProductosService } from '../core/productos.service';
import { Preset, rangoDe } from '../core/rangos';
import { EmpleadoLista, Reporte, ReportesService } from '../core/reportes.service';

/** AAAA-MM-DD → DD/MM/AAAA, sin pasar por Date (evita desfases de zona horaria). */
function enDMA(fecha: string): string {
    return fecha.split('-').reverse().join('/');
}

@Component({
    selector: 'app-reportes-page',
    standalone: true,
    imports: [FormsModule, RouterLink, DatePipe],
    template: `
        <div class="barra">
        <h1>Reportes</h1>
        </div>

        @if (error()) { <div class="error">{{ error() }}</div> }

        <div class="tarjeta formulario" style="max-width:none">
        <h2 style="margin-top:0">Nuevo reporte</h2>

        <label for="r-tipo" style="margin-top:0">Tipo de reporte</label>
        <select id="r-tipo" [ngModel]="tipo()" (ngModelChange)="elegirTipo($event)">
            @for (t of tipos; track t.codigo) {
            <option [value]="t.codigo">{{ t.nombre }}</option>
            }
        </select>
        <p><small>{{ info().ayuda }}</small></p>

        <label>Periodo</label>
        <div class="filtros" style="margin-top:.25rem">
            <label class="check">
            Desde
            <input type="date" [max]="hasta()" [ngModel]="desde()" (ngModelChange)="desde.set($event)" />
            </label>
            <label class="check">
            Hasta
            <input type="date" [ngModel]="hasta()" (ngModelChange)="hasta.set($event)" />
            </label>
            <button type="button" class="secundario" (click)="atajo('hoy')">Hoy</button>
            <button type="button" class="secundario" (click)="atajo('mes')">Este mes</button>
            <button type="button" class="secundario" (click)="atajo('anterior')">Mes anterior</button>
        </div>
        @if (!periodoValido()) {
            <small style="color:#8a1c1c">La fecha inicial no puede ser posterior a la final.</small>
        }

        @if (usa('cliente')) {
            <label for="r-cliente">Cliente (opcional)</label>
            <select id="r-cliente" [ngModel]="clienteId()" (ngModelChange)="clienteId.set($event)">
            <option [ngValue]="null">Todos los clientes</option>
            @for (c of clientes(); track c.id) {
                <option [ngValue]="c.id">{{ c.nombre }}</option>
            }
            </select>
        }
        @if (usa('producto')) {
            <label for="r-producto">Producto (opcional)</label>
            <select id="r-producto" [ngModel]="productoId()" (ngModelChange)="productoId.set($event)">
            <option [ngValue]="null">Todos los productos</option>
            @for (p of productos(); track p.id) {
                <option [ngValue]="p.id">{{ p.nombre }}</option>
            }
            </select>
        }
        @if (usa('proveedor')) {
            <label for="r-proveedor">Proveedor (opcional)</label>
            <select id="r-proveedor" [ngModel]="proveedorId()" (ngModelChange)="proveedorId.set($event)">
            <option [ngValue]="null">Todos los proveedores</option>
            @for (p of proveedores(); track p.id) {
                <option [ngValue]="p.id">{{ p.nombre }}</option>
            }
            </select>
        }
        @if (usa('empleado')) {
            <label for="r-empleado">Empleado (opcional)</label>
            <select id="r-empleado" [ngModel]="empleadoId()" (ngModelChange)="empleadoId.set($event)">
            <option [ngValue]="null">Todos los empleados</option>
            @for (e of empleados(); track e.id) {
                <option [ngValue]="e.id">{{ e.nombre }}</option>
            }
            </select>
        }

        <label for="r-nombre">Nombre del reporte</label>
        <input id="r-nombre" maxlength="100" [ngModel]="nombre()" (ngModelChange)="nombreEditado.set($event)" />

        <label for="r-desc">Descripción (opcional)</label>
        <input id="r-desc" maxlength="200" [ngModel]="descripcion()" (ngModelChange)="descripcion.set($event)" />

        <p>
            <button type="button" [disabled]="!puedeGenerar()" (click)="generar()">
            {{ generando() ? 'Generando…' : 'Generar reporte' }}
            </button>
        </p>
        </div>

        <div class="barra" style="margin-top:2rem">
        <h2 style="margin:0">Reportes anteriores</h2>
        <select style="width:auto" [ngModel]="fTipo()" (ngModelChange)="fTipo.set($event)">
            <option value="">Todos los tipos</option>
            @for (t of tipos; track t.codigo) {
            <option [value]="t.codigo">{{ t.nombre }}</option>
            }
        </select>
        </div>

        <table style="margin-top:.75rem">
        <thead>
            <tr>
            <th>Generado</th>
            <th>Nombre</th>
            <th>Tipo</th>
            <th>Periodo</th>
            <th>Filtros</th>
            <th>Por</th>
            <th></th>
            </tr>
        </thead>
        <tbody>
            @for (r of visibles(); track r.id) {
            <tr>
                <td>{{ r.fecha_generacion | date: 'dd/MM/yyyy HH:mm' }}</td>
                <td>{{ r.nombre }}</td>
                <td>{{ r.tipo_nombre }}</td>
                <td>{{ r.fecha_inicio | date: 'dd/MM/yyyy' }} al {{ r.fecha_fin | date: 'dd/MM/yyyy' }}</td>
                <td>{{ filtrosDe(r) }}</td>
                <td>{{ r.usuario_nombre }}</td>
                <td><a [routerLink]="['/reportes', r.id]">Ver</a></td>
            </tr>
            } @empty {
            <tr><td colspan="7">{{ cargando() ? 'Cargando…' : 'Todavía no hay reportes generados.' }}</td></tr>
            }
        </tbody>
        </table>

        @if (filtrados().length > limite) {
        <p><small>Se muestran los primeros {{ limite }} de {{ filtrados().length }}. Filtre por tipo para afinar.</small></p>
        }
    `,
})
export class ReportesPage implements OnInit {
    private api = inject(ReportesService);
    private clientesApi = inject(ClientesService);
    private productosApi = inject(ProductosService);
    private comprasApi = inject(ComprasService);
    private router = inject(Router);

    readonly tipos = TIPOS;
    readonly limite = 30;

    reportes = signal<Reporte[]>([]);
    clientes = signal<Cliente[]>([]);
    productos = signal<Producto[]>([]);
    proveedores = signal<Proveedor[]>([]);
    empleados = signal<EmpleadoLista[]>([]);
    cargando = signal(true);
    generando = signal(false);
    error = signal('');

    // formulario
    tipo = signal('ventas');
    desde = signal(rangoDe('mes').desde);
    hasta = signal(rangoDe('mes').hasta);
    clienteId = signal<number | null>(null);
    productoId = signal<number | null>(null);
    proveedorId = signal<number | null>(null);
    empleadoId = signal<number | null>(null);
    nombreEditado = signal<string | null>(null);
    descripcion = signal('');

    // lista
    fTipo = signal('');

    info = computed(() => TIPOS.find((t) => t.codigo === this.tipo()) ?? TIPOS[0]);
    periodoValido = computed(() => !!this.desde() && !!this.hasta() && this.desde() <= this.hasta());

    /** Mientras no se escriba otro, el nombre se arma solo con el tipo y el periodo. */
    nombreAuto = computed(() => `${this.info().nombre} · ${enDMA(this.desde())} al ${enDMA(this.hasta())}`);
    nombre = computed(() => this.nombreEditado() ?? this.nombreAuto());

    puedeGenerar = computed(
        () => !this.generando() && this.periodoValido() && this.nombre().trim().length > 0,
    );

    filtrados = computed(() => this.reportes().filter((r) => !this.fTipo() || r.tipo === this.fTipo()));
    visibles = computed(() => this.filtrados().slice(0, this.limite));

    ngOnInit(): void {
        this.api.lista().subscribe({
        next: (l) => {
            this.reportes.set(l);
            this.cargando.set(false);
        },
        error: (e: HttpErrorResponse) => {
            this.error.set(textoError(e));
            this.cargando.set(false);
        },
        });
        // listas para los filtros; si alguna falla, ese filtro queda vacío
        this.clientesApi.listar().subscribe({ next: (l) => this.clientes.set(l), error: () => {} });
        this.productosApi.listar().subscribe({ next: (l) => this.productos.set(l), error: () => {} });
        this.comprasApi.proveedores().subscribe({ next: (l) => this.proveedores.set(l), error: () => {} });
        this.api.empleados().subscribe({ next: (l) => this.empleados.set(l), error: () => {} });
    }

    usa(f: Filtro): boolean {
        return this.info().filtros.includes(f);
    }

    elegirTipo(codigo: string): void {
        this.tipo.set(codigo);
        this.clienteId.set(null);
        this.productoId.set(null);
        this.proveedorId.set(null);
        this.empleadoId.set(null);
        this.nombreEditado.set(null);
    }

    atajo(p: Preset): void {
        const r = rangoDe(p);
        this.desde.set(r.desde);
        this.hasta.set(r.hasta);
    }

    filtrosDe(r: Reporte): string {
        const partes = [
        r.cliente_nombre ? `Cliente: ${r.cliente_nombre}` : '',
        r.producto_nombre ? `Producto: ${r.producto_nombre}` : '',
        r.proveedor_nombre ? `Proveedor: ${r.proveedor_nombre}` : '',
        r.empleado_nombre ? `Empleado: ${r.empleado_nombre}` : '',
        ].filter(Boolean);
        return partes.length ? partes.join(' · ') : '—';
    }

    generar(): void {
        if (!this.puedeGenerar()) return;
        this.error.set('');
        this.generando.set(true);

        this.api
        .generar({
            nombre: this.nombre().trim().slice(0, 100),
            tipo: this.tipo(),
            fecha_inicio: this.desde(),
            fecha_fin: this.hasta(),
            cliente: this.usa('cliente') ? this.clienteId() : null,
            producto: this.usa('producto') ? this.productoId() : null,
            proveedor: this.usa('proveedor') ? this.proveedorId() : null,
            empleado: this.usa('empleado') ? this.empleadoId() : null,
            descripcion: this.descripcion().trim(),
        })
        .subscribe({
            next: (r) => this.router.navigate(['/reportes', r.id]),
            error: (e: HttpErrorResponse) => {
            this.generando.set(false);
            this.error.set(textoError(e));
            },
        });
    }
}