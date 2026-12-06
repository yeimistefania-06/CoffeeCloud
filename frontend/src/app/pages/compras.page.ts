import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Compra, ComprasService, Proveedor } from '../core/compras.service';
import { textoError } from '../core/errores';
import { fechaLocal, peso } from '../core/utils';

const ETIQUETAS: Record<string, string> = {
    pendiente: 'Pendiente de pago',
    pagada: 'Pagada',
    anulada: 'Anulada',
};

@Component({
    selector: 'app-compras-page',
    standalone: true,
    imports: [RouterLink, FormsModule, DatePipe],
    styles: [
        `
        .ok { color: #1b5e20; font-weight: 600; }
        .mal { color: #8a1c1c; font-weight: 600; }
        `,
    ],
    template: `
        <div class="barra">
        <h1>Compras</h1>
        <a class="boton" routerLink="/compras/nueva">+ Nueva compra</a>
        </div>

        @if (error()) { <div class="error">{{ error() }}</div> }

        <div class="tarjetas">
        <div class="tarjeta">
            <div class="numero">{{ peso(deudaTotal()) }}</div>
            <div class="etiqueta">Deuda con proveedores</div>
        </div>
        <div class="tarjeta">
            <div class="numero">{{ pendientes() }}</div>
            <div class="etiqueta">Compras pendientes de pago</div>
        </div>
        <div class="tarjeta">
            <div class="numero">{{ peso(comprasMes()) }}</div>
            <div class="etiqueta">Comprado este mes</div>
        </div>
        </div>

        <div class="filtros">
        <select [ngModel]="fEstado()" (ngModelChange)="fEstado.set($event)">
            <option value="">Todos los estados</option>
            <option value="pendiente">Pendientes de pago</option>
            <option value="pagada">Pagadas</option>
            <option value="anulada">Anuladas</option>
        </select>
        <select [ngModel]="fProveedor()" (ngModelChange)="fProveedor.set($event)">
            <option value="">Todos los proveedores</option>
            @for (p of proveedores(); track p.id) {
            <option [value]="p.id">{{ p.nombre }}</option>
            }
        </select>
        <button type="button" class="secundario" (click)="limpiar()">Limpiar</button>
        </div>

        <table>
        <thead>
            <tr>
            <th>N.º</th>
            <th>Fecha</th>
            <th>Proveedor</th>
            <th>Registró</th>
            <th class="num">Total</th>
            <th class="num">Debe</th>
            <th>Estado</th>
            <th></th>
            </tr>
        </thead>
        <tbody>
            @for (c of visibles(); track c.id) {
            <tr [class.bajo]="c.estado === 'pendiente'" [class.inactivo]="c.estado === 'anulada'">
                <td>#{{ c.id }}</td>
                <td>{{ c.fecha | date: 'dd/MM/yyyy' }}</td>
                <td>{{ c.proveedor_nombre }}</td>
                <td>{{ c.usuario_nombre }}</td>
                <td class="num">{{ peso(c.total) }}</td>
                <td class="num">{{ c.estado === 'pendiente' ? peso(c.deuda) : '—' }}</td>
                <td [class.ok]="c.estado === 'pagada'" [class.mal]="c.estado === 'pendiente'">{{ etiqueta(c.estado) }}</td>
                <td><a [routerLink]="['/compras', c.id]">Ver</a></td>
            </tr>
            } @empty {
            <tr><td colspan="8">{{ cargando() ? 'Cargando…' : 'No hay compras con esos filtros.' }}</td></tr>
            }
        </tbody>
        </table>

        @if (filtradas().length > limite) {
        <p><small>Se muestran las primeras {{ limite }} de {{ filtradas().length }}. Use los filtros para afinar.</small></p>
        }
    `,
})
export class ComprasPage implements OnInit {
    private api = inject(ComprasService);

    readonly peso = peso;
    readonly limite = 50;
    private hoy = fechaLocal(0);

    compras = signal<Compra[]>([]);
    proveedores = signal<Proveedor[]>([]);
    cargando = signal(true);
    error = signal('');
    fEstado = signal('');
    fProveedor = signal('');

    deudaTotal = computed(() =>
        this.compras()
        .filter((c) => c.estado === 'pendiente')
        .reduce((s, c) => s + Number(c.deuda), 0),
    );
    pendientes = computed(() => this.compras().filter((c) => c.estado === 'pendiente').length);
    comprasMes = computed(() =>
        this.compras()
        .filter((c) => c.estado !== 'anulada' && c.fecha.slice(0, 7) === this.hoy.slice(0, 7))
        .reduce((s, c) => s + Number(c.total), 0),
    );

    filtradas = computed(() =>
        this.compras().filter(
        (c) =>
            (!this.fEstado() || c.estado === this.fEstado()) &&
            (!this.fProveedor() || String(c.proveedor) === this.fProveedor()),
        ),
    );
    visibles = computed(() => this.filtradas().slice(0, this.limite));

    ngOnInit(): void {
        this.api.compras().subscribe({
        next: (lista) => {
            this.compras.set(lista);
            this.cargando.set(false);
        },
        error: (e: HttpErrorResponse) => {
            this.error.set(textoError(e));
            this.cargando.set(false);
        },
        });
        this.api.proveedores().subscribe({
        next: (lista) => this.proveedores.set(lista),
        error: () => {},
        });
    }

    etiqueta(estado: string): string {
        return ETIQUETAS[estado] ?? estado;
    }

    limpiar(): void {
        this.fEstado.set('');
        this.fProveedor.set('');
    }
}