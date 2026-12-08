import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CajaService } from '../core/caja.service';
import { CuentasService, SaldoCuenta } from '../core/cuentas.service';
import { textoError } from '../core/errores';
import { peso } from '../core/utils';
import { CuentasGastosComponent } from './cuentas-gastos.component';
import { CuentasMovimientosComponent } from './cuentas-movimientos.component';
import { CuentasResumenComponent } from './cuentas-resumen.component';

type Vista = 'resumen' | 'movimientos' | 'gastos';

@Component({
    selector: 'app-cuentas-page',
    standalone: true,
    imports: [RouterLink, CuentasResumenComponent, CuentasMovimientosComponent, CuentasGastosComponent],
    styles: [
        `
        .pestanas { display: flex; gap: 0.5rem; margin: 1.25rem 0 0.5rem; flex-wrap: wrap; }
        `,
    ],
    template: `
        <div class="no-imprimir">
        <div class="barra">
            <h1>Cuentas</h1>
            <button type="button" class="secundario" (click)="recargar()">Actualizar saldos</button>
        </div>

        @if (error()) { <div class="error">{{ error() }}</div> }

        <div class="tarjetas">
            @for (s of visibles(); track s.cuenta) {
            <div class="tarjeta">
                <div class="numero">{{ peso(s.saldo) }}</div>
                <div class="etiqueta">Saldo de {{ s.cuenta }} @if (!s.activa) { (inactiva) }</div>
            </div>
            } @empty {
            <div class="tarjeta">
                <div class="numero">—</div>
                <div class="etiqueta">No hay una cuenta de transferencias. Cree o active una en el panel de administración.</div>
            </div>
            }
            <div class="tarjeta">
            @if (efectivo() !== null) {
                <div class="numero">{{ peso(efectivo()) }}</div>
                <div class="etiqueta">Efectivo esperado en su caja abierta</div>
            } @else {
                <div class="numero">—</div>
                <div class="etiqueta">Sin caja abierta · <a routerLink="/caja">Abrir caja</a></div>
            }
            </div>
        </div>
        <p>
            <small>
            El saldo de transferencias es el que el sistema espera tener en el banco: saldo inicial más todos los
            movimientos. Compárelo con el extracto; si no coincide, falta registrar algo (comisiones, 4x1000,
            intereses). El saldo inicial se fija una sola vez en el panel de administración, en Métodos de pago.
            </small>
        </p>

        <div class="pestanas">
            <button type="button" [class.secundario]="vista() !== 'resumen'" (click)="vista.set('resumen')">Resumen</button>
            <button type="button" [class.secundario]="vista() !== 'movimientos'" (click)="vista.set('movimientos')">Movimientos</button>
            <button type="button" [class.secundario]="vista() !== 'gastos'" (click)="vista.set('gastos')">Gastos</button>
        </div>
        </div>

        @switch (vista()) {
        @case ('resumen') {
            <app-cuentas-resumen />
        }
        @case ('movimientos') {
            <app-cuentas-movimientos
            [saldos]="saldos()"
            [efectivo]="efectivo()"
            [cajaAbierta]="cajaAbierta()"
            (cambio)="recargar()"
            />
        }
        @case ('gastos') {
            <app-cuentas-gastos (cambio)="recargar()" />
        }
        }
    `,
})
export class CuentasPage implements OnInit {
    private api = inject(CuentasService);
    private cajaApi = inject(CajaService);

    readonly peso = peso;

    vista = signal<Vista>('resumen');
    saldos = signal<SaldoCuenta[]>([]);
    efectivo = signal<number | null>(null);
    cajaAbierta = signal<boolean | null>(null);
    error = signal('');

    /** Las cuentas activas, y las inactivas solo si todavía tienen saldo. */
    visibles = computed(() => this.saldos().filter((s) => s.activa || Number(s.saldo) !== 0));

    ngOnInit(): void {
        this.recargar();
    }

    recargar(): void {
        this.api.saldos().subscribe({
        next: (s) => this.saldos.set(s),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
        this.cajaApi.actual().subscribe({
        next: (d) => {
            this.efectivo.set(Number(d.resumen.saldo_esperado));
            this.cajaAbierta.set(true);
        },
        error: () => {
            this.efectivo.set(null);
            this.cajaAbierta.set(false);
        },
        });
    }
}