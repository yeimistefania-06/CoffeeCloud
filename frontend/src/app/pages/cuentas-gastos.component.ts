import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CuentasService, Gasto, MetodoCuenta } from '../core/cuentas.service';
import { textoError } from '../core/errores';
import { Preset, rangoDe } from '../core/rangos';
import { peso } from '../core/utils';
import { SelectorPagoComponent } from './selector-pago.component';

@Component({
    selector: 'app-cuentas-gastos',
    standalone: true,
    imports: [FormsModule, DatePipe, DecimalPipe, SelectorPagoComponent],
    template: `
        <div class="barra" style="margin-top:1rem">
        <h2 style="margin:0">Gastos del negocio</h2>
        @if (!mostrarForm()) {
            <button type="button" (click)="abrirForm()">+ Nuevo gasto</button>
        }
        </div>
        <p>
        <small>
            Un gasto es dinero que sale por un costo del negocio (arriendo, servicios, transporte). Si el dinero sale
            por otro motivo, como un retiro personal, use «Movimientos → Retiro de fondos».
        </small>
        </p>

        @if (error()) { <div class="error">{{ error() }}</div> }
        @if (exito()) { <div class="exito">{{ exito() }}</div> }

        @if (mostrarForm()) {
        <div class="tarjeta formulario" style="margin:1rem 0">
            <h2 style="margin-top:0">Nuevo gasto</h2>

            <label for="g-tipo">Tipo de gasto</label>
            <input id="g-tipo" list="tipos-gasto" maxlength="60" [ngModel]="tipoGasto()" (ngModelChange)="tipoGasto.set($event)" />
            <datalist id="tipos-gasto">
            @for (t of sugeridos; track t) {
                <option [value]="t"></option>
            }
            </datalist>

            <label for="g-valor">Valor</label>
            <input id="g-valor" type="number" min="1" step="100" [ngModel]="valor()" (ngModelChange)="valor.set($event)" />
            @if (valor() !== null && !(valor()! > 0)) {
            <small style="color:#8a1c1c">El valor debe ser mayor que cero.</small>
            }

            <app-selector-pago />

            <label for="g-desc">Descripción (opcional)</label>
            <input id="g-desc" [ngModel]="descripcion()" (ngModelChange)="descripcion.set($event)" />

            <p>
            <button type="button" [disabled]="!puedeGuardar()" (click)="guardar()">
                {{ guardando() ? 'Registrando…' : 'Registrar gasto ' + peso(valor()) }}
            </button>
            <button type="button" class="secundario" (click)="cancelar()">Cancelar</button>
            </p>
        </div>
        }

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

        <div class="tarjetas">
        <div class="tarjeta">
            <div class="numero">{{ peso(total()) }}</div>
            <div class="etiqueta">Gastos del periodo ({{ gastos().length }})</div>
        </div>
        </div>

        @if (porTipo().length > 0) {
        <h2 style="margin:1.5rem 0 .5rem">Por tipo</h2>
        <table>
            <thead>
            <tr><th>Tipo</th><th class="num">Valor</th><th class="num">Porcentaje</th></tr>
            </thead>
            <tbody>
            @for (t of porTipo(); track t.tipo) {
                <tr>
                <td>{{ t.tipo }}</td>
                <td class="num">{{ peso(t.valor) }}</td>
                <td class="num">{{ pct(t.valor) | number: '1.0-1' }} %</td>
                </tr>
            }
            </tbody>
        </table>
        }

        <h2 style="margin:1.5rem 0 .5rem">Detalle</h2>
        <table>
        <thead>
            <tr>
            <th>Fecha</th>
            <th>Tipo</th>
            <th>Descripción</th>
            <th>Cuenta</th>
            <th>Referencia</th>
            <th class="num">Valor</th>
            </tr>
        </thead>
        <tbody>
            @for (g of gastos(); track g.id) {
            <tr>
                <td>{{ g.fecha | date: 'dd/MM/yyyy HH:mm' }}</td>
                <td>{{ g.tipo_gasto }}</td>
                <td>{{ g.descripcion || '—' }}</td>
                <td>{{ cuentaDe(g) }}</td>
                <td>{{ g.referencia || '—' }}</td>
                <td class="num">{{ peso(g.valor) }}</td>
            </tr>
            } @empty {
            <tr><td colspan="6">{{ cargando() ? 'Cargando…' : 'No hay gastos en este periodo.' }}</td></tr>
            }
        </tbody>
        </table>
        <p><small>Los gastos no se editan ni se borran desde la aplicación.</small></p>
    `,
})
export class CuentasGastosComponent implements OnInit {
    private api = inject(CuentasService);
    private selector = viewChild(SelectorPagoComponent);

    cambio = output<void>();

    readonly peso = peso;
    readonly sugeridos = [
        'Arriendo',
        'Servicios públicos',
        'Transporte',
        'Mantenimiento',
        'Publicidad',
        'Papelería',
        'Impuestos',
        'Otros',
    ];

    gastos = signal<Gasto[]>([]);
    metodos = signal<MetodoCuenta[]>([]);
    cargando = signal(true);
    error = signal('');
    exito = signal('');
    desde = signal(rangoDe('mes').desde);
    hasta = signal(rangoDe('mes').hasta);

    // formulario
    mostrarForm = signal(false);
    tipoGasto = signal('');
    valor = signal<number | null>(null);
    descripcion = signal('');
    guardando = signal(false);

    periodoValido = computed(() => !!this.desde() && !!this.hasta() && this.desde() <= this.hasta());

    total = computed(() => this.gastos().reduce((s, g) => s + Number(g.valor), 0));

    porTipo = computed(() => {
        const mapa = new Map<string, number>();
        for (const g of this.gastos()) {
        const clave = g.tipo_gasto.trim() || 'Sin tipo';
        mapa.set(clave, (mapa.get(clave) ?? 0) + Number(g.valor));
        }
        return [...mapa.entries()].map(([tipo, valor]) => ({ tipo, valor })).sort((a, b) => b.valor - a.valor);
    });

    puedeGuardar = computed(
        () =>
        !this.guardando() &&
        this.tipoGasto().trim().length > 0 &&
        this.valor() !== null &&
        Number(this.valor()) > 0 &&
        !!this.selector()?.seleccion().valido,
    );

    ngOnInit(): void {
        this.api.metodos().subscribe({
        next: (lista) => this.metodos.set(lista),
        error: () => {},
        });
        this.consultar();
    }

    pct(valor: number): number {
        const t = this.total();
        return t > 0 ? (valor / t) * 100 : 0;
    }

    /** Un gasto sin método se considera efectivo. */
    cuentaDe(g: Gasto): string {
        if (g.metodo_pago === null) return 'Efectivo';
        return this.metodos().find((m) => m.id === g.metodo_pago)?.nombre ?? '—';
    }

    atajo(p: Preset): void {
        const r = rangoDe(p);
        this.desde.set(r.desde);
        this.hasta.set(r.hasta);
        this.consultar();
    }

    consultar(): void {
        if (!this.periodoValido()) return;
        this.cargando.set(true);
        this.api.gastos(this.desde(), this.hasta()).subscribe({
        next: (lista) => {
            this.gastos.set(lista);
            this.cargando.set(false);
        },
        error: (e: HttpErrorResponse) => {
            this.error.set(textoError(e));
            this.cargando.set(false);
        },
        });
    }

    abrirForm(): void {
        this.error.set('');
        this.exito.set('');
        this.limpiar();
        this.mostrarForm.set(true);
    }

    cancelar(): void {
        this.mostrarForm.set(false);
    }

    guardar(): void {
        const sel = this.selector()?.seleccion();
        if (!sel || sel.metodo === null || !this.puedeGuardar()) return;

        this.error.set('');
        this.exito.set('');
        this.guardando.set(true);

        this.api
        .crearGasto({
            tipo_gasto: this.tipoGasto().trim(),
            valor: Number(this.valor()),
            metodo_pago: sel.metodo,
            referencia: sel.referencia,
            descripcion: this.descripcion().trim(),
        })
        .subscribe({
            next: () => {
            this.guardando.set(false);
            this.mostrarForm.set(false);
            this.limpiar();
            this.exito.set('Gasto registrado.');
            this.cambio.emit();
            this.consultar();
            },
            error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
            },
        });
    }

    private limpiar(): void {
        this.tipoGasto.set('');
        this.valor.set(null);
        this.descripcion.set('');
        this.selector()?.reiniciar();
    }
}