import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CuentasService, Monto, ResumenCuentas } from '../core/cuentas.service';
import { textoError } from '../core/errores';
import { Preset, rangoDe } from '../core/rangos';
import { peso } from '../core/utils';

@Component({
    selector: 'app-cuentas-resumen',
    standalone: true,
    imports: [FormsModule, DatePipe],
    template: `
        <p style="margin-top:1rem">
        <small>
            Muestra cuánto entró y salió por cada cuenta en el periodo. No son saldos: el saldo de las
            transferencias está arriba, y el del efectivo se ve en el cierre de cada caja.
        </small>
        </p>

        @if (error()) { <div class="error">{{ error() }}</div> }

        <div class="filtros">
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

        @if (datos(); as d) {
        <p>
            <small>Periodo: {{ d.desde | date: 'dd/MM/yyyy' }} al {{ d.hasta | date: 'dd/MM/yyyy' }}</small>
        </p>

        <div class="tarjetas">
            <div class="tarjeta">
            <div class="numero">{{ peso(d.totales.general.entradas) }}</div>
            <div class="etiqueta">Entradas</div>
            </div>
            <div class="tarjeta">
            <div class="numero">{{ peso(d.totales.general.salidas) }}</div>
            <div class="etiqueta">Salidas</div>
            </div>
            <div class="tarjeta">
            <div class="numero">{{ peso(d.totales.general.neto) }}</div>
            <div class="etiqueta">Neto del periodo</div>
            </div>
            <div class="tarjeta">
            <div class="numero">{{ peso(d.retiros_de_fondos) }}</div>
            <div class="etiqueta">Retiros de fondos</div>
            </div>
            <div class="tarjeta">
            <div class="numero">{{ peso(d.ingresos_de_fondos) }}</div>
            <div class="etiqueta">Ingresos de fondos</div>
            </div>
        </div>

        <h2 style="margin:1.5rem 0 .5rem">Por cuenta</h2>
        <div style="overflow-x:auto">
            <table>
            <thead>
                <tr>
                <th>Cuenta</th>
                <th class="num">Ventas</th>
                <th class="num">Abonos</th>
                <th class="num">Ingresos de fondos</th>
                <th class="num">Pagos a proveedores</th>
                <th class="num">Gastos</th>
                <th class="num">Nómina</th>
                <th class="num">Retiros</th>
                <th class="num">Traslados</th>
                <th class="num">Neto</th>
                </tr>
            </thead>
            <tbody>
                @for (f of d.cuentas; track f.metodo_id) {
                <tr>
                    <td>{{ f.metodo }} <small>({{ f.tipo }})</small></td>
                    <td class="num">{{ v(f.ventas) }}</td>
                    <td class="num">{{ v(f.abonos) }}</td>
                    <td class="num">{{ v(f.aportes_fondos) }}</td>
                    <td class="num">{{ v(f.pagos_proveedores) }}</td>
                    <td class="num">{{ v(f.gastos) }}</td>
                    <td class="num">{{ v(f.pagos_nomina) }}</td>
                    <td class="num">{{ v(f.retiros_fondos) }}</td>
                    <td class="num">{{ v(f.traslados) }}</td>
                    <td class="num"><strong>{{ peso(f.neto) }}</strong></td>
                </tr>
                } @empty {
                <tr><td colspan="10">No hay movimientos en este periodo.</td></tr>
                }
            </tbody>
            </table>
        </div>

        <h2 style="margin:1.5rem 0 .5rem">Totales</h2>
        <table>
            <thead>
            <tr>
                <th></th>
                <th class="num">Entradas</th>
                <th class="num">Salidas</th>
                <th class="num">Traslados</th>
                <th class="num">Neto</th>
            </tr>
            </thead>
            <tbody>
            <tr>
                <td>Efectivo</td>
                <td class="num">{{ peso(d.totales.efectivo.entradas) }}</td>
                <td class="num">{{ peso(d.totales.efectivo.salidas) }}</td>
                <td class="num">{{ peso(d.totales.efectivo.traslados) }}</td>
                <td class="num">{{ peso(d.totales.efectivo.neto) }}</td>
            </tr>
            <tr>
                <td>Transferencias</td>
                <td class="num">{{ peso(d.totales.transferencias.entradas) }}</td>
                <td class="num">{{ peso(d.totales.transferencias.salidas) }}</td>
                <td class="num">{{ peso(d.totales.transferencias.traslados) }}</td>
                <td class="num">{{ peso(d.totales.transferencias.neto) }}</td>
            </tr>
            <tr>
                <td><strong>General</strong></td>
                <td class="num"><strong>{{ peso(d.totales.general.entradas) }}</strong></td>
                <td class="num"><strong>{{ peso(d.totales.general.salidas) }}</strong></td>
                <td class="num"><strong>{{ peso(d.totales.general.traslados) }}</strong></td>
                <td class="num"><strong>{{ peso(d.totales.general.neto) }}</strong></td>
            </tr>
            </tbody>
        </table>
        <p>
            <small>
            Entradas = ventas + abonos + ingresos de fondos. Salidas = pagos a proveedores + gastos + nómina +
            retiros. Los traslados mueven dinero entre cuentas y se compensan: no cambian el total general. Las
            ventas a crédito no entran hasta que el cliente abona.
            </small>
        </p>
        }
    `,
})
export class CuentasResumenComponent implements OnInit {
    private api = inject(CuentasService);

    readonly peso = peso;

    datos = signal<ResumenCuentas | null>(null);
    desde = signal(rangoDe('mes').desde);
    hasta = signal(rangoDe('mes').hasta);
    cargando = signal(false);
    error = signal('');

    periodoValido = computed(() => !!this.desde() && !!this.hasta() && this.desde() <= this.hasta());

    ngOnInit(): void {
        this.consultar();
    }

    /** Muestra un guion cuando el valor es cero, para que la tabla se lea mejor. */
    v(valor: Monto): string {
        return Number(valor) === 0 ? '—' : peso(valor);
    }

    atajo(p: Preset): void {
        const r = rangoDe(p);
        this.desde.set(r.desde);
        this.hasta.set(r.hasta);
        this.consultar();
    }

    consultar(): void {
        if (!this.periodoValido()) return;
        this.error.set('');
        this.cargando.set(true);
        this.api.resumen(this.desde(), this.hasta()).subscribe({
        next: (d) => {
            this.datos.set(d);
            this.cargando.set(false);
        },
        error: (e: HttpErrorResponse) => {
            this.error.set(textoError(e));
            this.cargando.set(false);
        },
        });
    }
}