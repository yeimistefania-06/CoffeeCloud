import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Cliente, ClientesService, Credito } from '../core/clientes.service';
import { textoError } from '../core/errores';
import { fechaLocal, peso } from '../core/utils';

interface Deuda {
    debe: number;
    vencido: number;
    creditos: number;
}
const SIN_DEUDA: Deuda = { debe: 0, vencido: 0, creditos: 0 };

@Component({
    selector: 'app-clientes-page',
    standalone: true,
    imports: [RouterLink, FormsModule],
    template: `
        <div class="barra">
        <h1>Clientes</h1>
        <a class="boton" routerLink="/clientes/nuevo">+ Nuevo cliente</a>
        </div>

        @if (error()) { <div class="error">{{ error() }}</div> }

        <div class="tarjetas">
        <div class="tarjeta">
            <div class="numero">{{ peso(totales().debe) }}</div>
            <div class="etiqueta">Cartera pendiente (fiado)</div>
        </div>
        <div class="tarjeta">
            <div class="numero">{{ peso(totales().vencido) }}</div>
            <div class="etiqueta">Cartera vencida</div>
        </div>
        <div class="tarjeta">
            <div class="numero">{{ totales().clientes }}</div>
            <div class="etiqueta">Clientes con deuda</div>
        </div>
        </div>

        <div class="filtros">
        <input type="search" placeholder="Buscar por nombre, documento o teléfono"
                [ngModel]="q()" (ngModelChange)="q.set($event)" />
        <label class="check">
            <input type="checkbox" [ngModel]="soloDeuda()" (ngModelChange)="soloDeuda.set($event)" /> Solo con deuda
        </label>
        <label class="check">
            <input type="checkbox" [ngModel]="inactivos()" (ngModelChange)="inactivos.set($event)" /> Incluir inactivos
        </label>
        <button type="button" class="secundario" (click)="limpiar()">Limpiar</button>
        </div>

        <table>
        <thead>
            <tr>
            <th>Cliente</th>
            <th>Documento</th>
            <th>Teléfono</th>
            <th class="num">Debe</th>
            <th class="num">Vencido</th>
            <th></th>
            </tr>
        </thead>
        <tbody>
            @for (c of visibles(); track c.id) {
            <tr [class.bajo]="deuda(c.id).vencido > 0" [class.inactivo]="!c.estado">
                <td>{{ c.nombre }} @if (!c.estado) { <small>(inactivo)</small> }</td>
                <td>{{ c.documento || '—' }}</td>
                <td>{{ c.telefono || '—' }}</td>
                <td class="num">{{ deuda(c.id).debe > 0 ? peso(deuda(c.id).debe) : '—' }}</td>
                <td class="num">{{ deuda(c.id).vencido > 0 ? peso(deuda(c.id).vencido) : '—' }}</td>
                <td>
                <a [routerLink]="['/clientes', c.id]">Ver</a>
                &nbsp;
                <a [routerLink]="['/clientes', c.id, 'editar']">Editar</a>
                </td>
            </tr>
            } @empty {
            <tr><td colspan="6">{{ cargando() ? 'Cargando…' : 'No hay clientes con esos filtros.' }}</td></tr>
            }
        </tbody>
        </table>

        @if (filtrados().length > limite) {
        <p><small>Se muestran los primeros {{ limite }} de {{ filtrados().length }}. Escriba en el buscador para afinar.</small></p>
        }
    `,
})
export class ClientesPage implements OnInit {
    private api = inject(ClientesService);

    readonly peso = peso;
    readonly limite = 50;
    private hoy = fechaLocal(0);

    clientes = signal<Cliente[]>([]);
    creditos = signal<Credito[]>([]);
    cargando = signal(true);
    error = signal('');

    q = signal('');
    soloDeuda = signal(false);
    inactivos = signal(false);

    /** Lo que debe cada cliente, calculado con sus créditos abiertos. */
    deudas = computed(() => {
        const mapa = new Map<number, Deuda>();
        for (const c of this.creditos()) {
        const saldo = Number(c.saldo);
        if (saldo <= 0 || c.estado === 'pagado' || c.estado === 'anulado') continue;
        const d = mapa.get(c.cliente) ?? { debe: 0, vencido: 0, creditos: 0 };
        d.debe += saldo;
        d.creditos += 1;
        if (c.fecha_vencimiento && c.fecha_vencimiento < this.hoy) d.vencido += saldo;
        mapa.set(c.cliente, d);
        }
        return mapa;
    });

    totales = computed(() => {
        let debe = 0;
        let vencido = 0;
        for (const d of this.deudas().values()) {
        debe += d.debe;
        vencido += d.vencido;
        }
        return { debe, vencido, clientes: this.deudas().size };
    });

    filtrados = computed(() => {
        const t = this.q().trim().toLowerCase();
        const lista = this.clientes().filter(
        (c) =>
            (this.inactivos() || c.estado) &&
            (!this.soloDeuda() || this.deuda(c.id).debe > 0) &&
            (!t ||
            c.nombre.toLowerCase().includes(t) ||
            (c.documento ?? '').toLowerCase().includes(t) ||
            (c.telefono ?? '').toLowerCase().includes(t)),
        );
        return this.soloDeuda()
        ? lista.sort((a, b) => this.deuda(b.id).debe - this.deuda(a.id).debe)
        : lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    });

    visibles = computed(() => this.filtrados().slice(0, this.limite));

    ngOnInit(): void {
        this.api.listar().subscribe({
        next: (lista) => {
            this.clientes.set(lista);
            this.cargando.set(false);
        },
        error: (e: HttpErrorResponse) => {
            this.error.set(textoError(e));
            this.cargando.set(false);
        },
        });
        this.api.creditos().subscribe({
        next: (lista) => this.creditos.set(lista),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
    }

    deuda(clienteId: number): Deuda {
        return this.deudas().get(clienteId) ?? SIN_DEUDA;
    }

    limpiar(): void {
        this.q.set('');
        this.soloDeuda.set(false);
        this.inactivos.set(false);
    }
}