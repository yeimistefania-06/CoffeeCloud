import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CajaService } from '../core/caja.service';
import { textoError } from '../core/errores';
import { MetodoCobro, MetodosAgrupados, VentasService } from '../core/ventas.service';

export interface SeleccionPago {
    metodo: number | null;
    referencia: string;
    valido: boolean;
}
type Forma = 'efectivo' | 'transferencia';

@Component({
    selector: 'app-selector-pago',
    standalone: true,
    imports: [FormsModule, RouterLink],
    styles: [
        `
        .formas { display: flex; gap: 0.5rem; margin: 0.5rem 0; }
        .formas button { flex: 1; }
        `,
    ],
    template: `
        @if (error()) { <div class="error">{{ error() }}</div> }

        <label>Forma de pago</label>
        <div class="formas">
        <button type="button" [class.secundario]="forma() !== 'efectivo'" (click)="elegirForma('efectivo')">Efectivo</button>
        <button type="button" [class.secundario]="forma() !== 'transferencia'" (click)="elegirForma('transferencia')">Transferencia</button>
        </div>

        @if (forma() === 'efectivo' && cajaAbierta() === false) {
        <p class="aviso">
            Para pagar en efectivo necesita una caja abierta. <a routerLink="/caja">Abrir caja</a>
        </p>
        }

        @if (opciones().length === 0) {
        <p class="aviso">No hay métodos de pago de este tipo. Cree o active uno en el panel de administración.</p>
        } @else {
        @if (opciones().length > 1) {
            <label for="cuenta-pago">Cuenta</label>
            <select id="cuenta-pago" [ngModel]="metodoId()" (ngModelChange)="metodoId.set($event)">
            <option [ngValue]="null">Seleccione…</option>
            @for (m of opciones(); track m.id) {
                <option [ngValue]="m.id">{{ m.nombre }}</option>
            }
            </select>
        }
        @if (metodoSel()?.requiere_referencia) {
            <label for="ref-pago">Número de la transferencia</label>
            <input id="ref-pago" [ngModel]="referencia()" (ngModelChange)="referencia.set($event)" />
        }
        }
    `,
})
export class SelectorPagoComponent implements OnInit {
    private ventasApi = inject(VentasService);
    private cajaApi = inject(CajaService);

    metodos = signal<MetodosAgrupados>({ efectivo: [], transferencia: [] });
    cajaAbierta = signal<boolean | null>(null);
    forma = signal<Forma>('efectivo');
    metodoId = signal<number | null>(null);
    referencia = signal('');
    error = signal('');

    opciones = computed<MetodoCobro[]>(() => this.metodos()[this.forma()]);

    metodoSel = computed<MetodoCobro | null>(() => {
        const lista = this.opciones();
        const elegido = lista.find((m) => m.id === this.metodoId());
        if (elegido) return elegido;
        return lista.length === 1 ? lista[0] : null;
    });

    /** Lo que la pantalla que lo usa necesita saber: la cuenta, la referencia y si está completo. */
    seleccion = computed<SeleccionPago>(() => {
        const m = this.metodoSel();
        const ref = this.referencia().trim();
        const valido =
        !!m &&
        (!m.requiere_referencia || ref.length > 0) &&
        (this.forma() !== 'efectivo' || this.cajaAbierta() === true);
        return { metodo: m?.id ?? null, referencia: m?.requiere_referencia ? ref : '', valido };
    });

    ngOnInit(): void {
        this.ventasApi.metodos().subscribe({
        next: (m) => this.metodos.set(m),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
        this.cajaApi.actual().subscribe({
        next: () => this.cajaAbierta.set(true),
        error: () => this.cajaAbierta.set(false),
        });
    }

    elegirForma(f: Forma): void {
        this.forma.set(f);
        this.metodoId.set(null);
        this.referencia.set('');
    }

    reiniciar(): void {
        this.elegirForma('efectivo');
    }
}