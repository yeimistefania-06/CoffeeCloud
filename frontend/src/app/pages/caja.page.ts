import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Caja, CajaService, CierreCaja, ResumenCaja } from '../core/caja.service';
import { textoError } from '../core/errores';

type Estado = 'cargando' | 'sin_caja' | 'abierta' | 'cerrada' | 'error';

@Component({
    selector: 'app-caja-page',
    standalone: true,
    imports: [FormsModule, NgTemplateOutlet, DatePipe],
    template: `
        <div class="barra">
        <h1>Caja</h1>
        @if (estado() === 'abierta') {
            <button type="button" class="secundario" (click)="cargar()">Actualizar</button>
        }
        </div>

        @if (error()) { <div class="error">{{ error() }}</div> }

        @switch (estado()) {
        @case ('cargando') { <p>Cargando…</p> }

        @case ('sin_caja') {
            <div class="tarjeta formulario">
            <h2>No tiene una caja abierta</h2>
            <p>Para vender, abra una caja con el efectivo con que empieza el turno.</p>
            <label for="inicial">Saldo inicial (efectivo en el cajón)</label>
            <input id="inicial" type="number" min="0" step="100"
                    [ngModel]="saldoInicial()" (ngModelChange)="saldoInicial.set($event)" />
            <p>
                <button type="button" [disabled]="!valido(saldoInicial()) || trabajando()" (click)="abrir()">
                {{ trabajando() ? 'Abriendo…' : 'Abrir caja' }}
                </button>
            </p>
            </div>
        }

        @case ('abierta') {
            @if (resumen(); as r) {
            <div class="tarjetas">
                <div class="tarjeta">
                <div class="numero">{{ peso(r.saldo_esperado) }}</div>
                <div class="etiqueta">Efectivo esperado en caja</div>
                </div>
                <div class="tarjeta">
                <div class="numero">{{ peso(r.totales.transferencias.neto) }}</div>
                <div class="etiqueta">Transferencias del turno</div>
                </div>
                <div class="tarjeta">
                <div class="numero">{{ peso(r.totales.general.neto) }}</div>
                <div class="etiqueta">Movimiento total del turno</div>
                </div>
                <div class="tarjeta">
                <div class="numero">{{ peso(r.ventas_a_credito) }}</div>
                <div class="etiqueta">Ventas a crédito (fiado)</div>
                </div>
            </div>
            <p>
                <small>
                Caja #{{ caja()?.id }} · abierta el {{ caja()?.fecha_apertura | date: 'dd/MM/yyyy HH:mm' }}
                · saldo inicial {{ peso(r.saldo_inicial) }}
                </small>
            </p>

            <ng-container [ngTemplateOutlet]="detalle" [ngTemplateOutletContext]="{ $implicit: r }" />

            <div class="tarjeta formulario" style="margin-top:1.5rem">
                <h2>Cerrar caja</h2>
                <p>
                Cuente el efectivo del cajón y escríbalo. El sistema lo compara con lo esperado
                ({{ peso(r.saldo_esperado) }}).
                </p>
                <label for="contado">Efectivo contado</label>
                <input id="contado" type="number" min="0" step="100"
                    [ngModel]="contado()" (ngModelChange)="contado.set($event)" />

                @if (!confirmando()) {
                <p>
                    <button type="button" [disabled]="!valido(contado())" (click)="confirmando.set(true)">
                    Cerrar caja…
                    </button>
                </p>
                } @else {
                <div class="aviso" style="margin-top:1rem">
                    Va a cerrar la caja con {{ peso(contado()) }} contados. Después no se podrán registrar
                    ventas en ella. ¿Confirmar?
                </div>
                <p>
                    <button type="button" [disabled]="trabajando()" (click)="cerrar()">
                    {{ trabajando() ? 'Cerrando…' : 'Sí, cerrar caja' }}
                    </button>
                    <button type="button" class="secundario" (click)="confirmando.set(false)">Cancelar</button>
                </p>
                }
            </div>
            }
        }

        @case ('cerrada') {
            @if (cierre(); as c) {
            <div class="tarjetas">
                <div class="tarjeta">
                <div class="numero">{{ peso(c.saldo_esperado) }}</div>
                <div class="etiqueta">Efectivo esperado</div>
                </div>
                <div class="tarjeta">
                <div class="numero">{{ peso(c.saldo_contado) }}</div>
                <div class="etiqueta">Efectivo contado</div>
                </div>
                <div class="tarjeta">
                <div class="numero">{{ peso(dif()) }}</div>
                <div class="etiqueta">Diferencia</div>
                </div>
            </div>

            <div style="margin-top:1rem">
                @if (dif() === 0) {
                <div class="exito">La caja cuadra: lo contado coincide con lo esperado.</div>
                } @else if (dif() > 0) {
                <div class="aviso">Sobran {{ peso(dif()) }} respecto a lo esperado.</div>
                } @else {
                <div class="error">Faltan {{ peso(-dif()) }} respecto a lo esperado.</div>
                }
            </div>

            <ng-container [ngTemplateOutlet]="detalle" [ngTemplateOutletContext]="{ $implicit: c }" />

            <p style="margin-top:1.5rem">
                <button type="button" (click)="nueva()">Abrir una nueva caja</button>
            </p>
            }
        }
        }

        <ng-template #detalle let-r>
        <h2>Por cuenta</h2>
        <table>
            <thead>
            <tr>
                <th>Cuenta</th>
                <th class="num">Ventas</th>
                <th class="num">Abonos</th>
                <th class="num">Ingresos de fondos</th>
                <th class="num">Salidas</th>
                <th class="num">Traslados</th>
                <th class="num">Neto</th>
            </tr>
            </thead>
            <tbody>
            @for (f of r.por_metodo; track f.metodo_id) {
                <tr>
                <td>{{ f.metodo }} <small>({{ f.tipo }})</small></td>
                <td class="num">{{ peso(f.ventas) }}</td>
                <td class="num">{{ peso(f.abonos) }}</td>
                <td class="num">{{ peso(f.aportes_fondos) }}</td>
                <td class="num">{{ peso(f.salidas) }}</td>
                <td class="num">{{ peso(f.traslados) }}</td>
                <td class="num"><strong>{{ peso(f.neto) }}</strong></td>
                </tr>
            } @empty {
                <tr><td colspan="7">Todavía no hay movimientos en esta caja.</td></tr>
            }
            </tbody>
        </table>

        <h2>Totales</h2>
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
                <td class="num">{{ peso(r.totales.efectivo.entradas) }}</td>
                <td class="num">{{ peso(r.totales.efectivo.salidas) }}</td>
                <td class="num">{{ peso(r.totales.efectivo.traslados) }}</td>
                <td class="num">{{ peso(r.totales.efectivo.neto) }}</td>
            </tr>
            <tr>
                <td>Transferencias</td>
                <td class="num">{{ peso(r.totales.transferencias.entradas) }}</td>
                <td class="num">{{ peso(r.totales.transferencias.salidas) }}</td>
                <td class="num">{{ peso(r.totales.transferencias.traslados) }}</td>
                <td class="num">{{ peso(r.totales.transferencias.neto) }}</td>
            </tr>
            <tr>
                <td><strong>General</strong></td>
                <td class="num"><strong>{{ peso(r.totales.general.entradas) }}</strong></td>
                <td class="num"><strong>{{ peso(r.totales.general.salidas) }}</strong></td>
                <td class="num"><strong>{{ peso(r.totales.general.traslados) }}</strong></td>
                <td class="num"><strong>{{ peso(r.totales.general.neto) }}</strong></td>
            </tr>
            </tbody>
        </table>
        <p>
            <small>
            Los traslados mueven dinero entre cuentas (por ejemplo, del banco al cajón) y no cambian el total
            general. El efectivo esperado es el saldo inicial más el neto de efectivo.
            </small>
        </p>
        </ng-template>
    `,
    })
    export class CajaPage implements OnInit {
    private api = inject(CajaService);

    estado = signal<Estado>('cargando');
    caja = signal<Caja | null>(null);
    resumen = signal<ResumenCaja | null>(null);
    cierre = signal<CierreCaja | null>(null);
    error = signal('');
    trabajando = signal(false);
    confirmando = signal(false);
    saldoInicial = signal<number | null>(0);
    contado = signal<number | null>(null);

    dif = computed(() => Number(this.cierre()?.diferencia ?? 0));

    private formato = new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        maximumFractionDigits: 0,
    });

    ngOnInit(): void {
        this.cargar();
    }

    peso(valor: string | number | null | undefined): string {
        return this.formato.format(Number(valor ?? 0));
    }

    valido(valor: number | null | undefined): boolean {
        return valor !== null && valor !== undefined && !Number.isNaN(Number(valor)) && Number(valor) >= 0;
    }

    cargar(): void {
        this.error.set('');
        this.api.actual().subscribe({
        next: (d) => {
            this.caja.set(d.caja);
            this.resumen.set(d.resumen);
            this.estado.set('abierta');
        },
        error: (e: HttpErrorResponse) => {
            if (e.status === 404 && e.error?.detail === 'No tiene una caja abierta.') {
            this.estado.set('sin_caja');
            return;
            }
            this.error.set(textoError(e));
            if (this.estado() === 'cargando') this.estado.set('error');
        },
        });
    }

    abrir(): void {
        const valor = this.saldoInicial();
        if (!this.valido(valor)) return;
        this.error.set('');
        this.trabajando.set(true);
        this.api.abrir(Number(valor)).subscribe({
        next: () => {
            this.trabajando.set(false);
            this.cargar();
        },
        error: (e: HttpErrorResponse) => {
            this.trabajando.set(false);
            this.error.set(textoError(e));
        },
        });
    }

    cerrar(): void {
    const caja = this.caja();
    const valor = this.contado();
    if (!caja || !this.valido(valor)) return;
    this.error.set('');
    this.trabajando.set(true);
    this.api.cerrar(caja.id, Number(valor)).subscribe({
        next: (r) => {
            this.cierre.set(r);
            this.estado.set('cerrada');
            this.confirmando.set(false);
            this.trabajando.set(false);
            this.contado.set(null);
        },
        error: (e: HttpErrorResponse) => {
            this.trabajando.set(false);
            this.confirmando.set(false);
            this.error.set(textoError(e));
        },
    });
    }

    nueva(): void {
        this.cierre.set(null);
        this.caja.set(null);
        this.resumen.set(null);
        this.saldoInicial.set(0);
        this.error.set('');
        this.estado.set('sin_caja');
    }
}