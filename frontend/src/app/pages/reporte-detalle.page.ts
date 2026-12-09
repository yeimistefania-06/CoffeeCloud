import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { textoError } from '../core/errores';
import { Formato, formatear, infoMetrica, porcentaje } from '../core/metricas';
import { Estadistica, ReporteDetalle, ReportesService } from '../core/reportes.service';

interface Grupo {
    metrica: string;
    nombre: string;
    formato: Formato;
    filas: Estadistica[];
    tabla: boolean;
    tienePct: boolean;
    tieneDesc: boolean;
}

@Component({
    selector: 'app-reporte-detalle-page',
    standalone: true,
    imports: [RouterLink, DatePipe],
    styles: [
        `
        .datos { color: var(--cafe-claro); margin: 0.25rem 0 1rem; }
        `,
    ],
    template: `
        @if (error()) { <div class="error">{{ error() }}</div> }

        @if (reporte(); as r) {
        <div class="barra">
            <h1>{{ r.nombre }}</h1>
            <div class="no-imprimir">
            <a class="boton secundario" routerLink="/reportes">← Reportes</a>
            <button type="button" (click)="imprimir()">Imprimir</button>
            </div>
        </div>

        <p class="datos">
            {{ r.tipo_nombre }} · del {{ r.fecha_inicio | date: 'dd/MM/yyyy' }} al {{ r.fecha_fin | date: 'dd/MM/yyyy' }}
            @if (filtros()) { · {{ filtros() }} }
            <br />
            Generado por {{ r.usuario_nombre }} el {{ r.fecha_generacion | date: 'dd/MM/yyyy HH:mm' }}
            @if (r.descripcion) { <br />{{ r.descripcion }} }
        </p>

        @if (r.estadisticas.length === 0) {
            <p class="aviso">Este reporte no tiene resultados.</p>
        }

        @if (tarjetas().length > 0) {
            <div class="tarjetas">
            @for (g of tarjetas(); track g.metrica) {
                @for (f of g.filas; track f.id) {
                <div class="tarjeta">
                    <div class="numero">{{ fmt(f.valor, g.formato) }}</div>
                    <div class="etiqueta">
                    {{ g.nombre }}@if (f.porcentaje !== null) { · {{ pct(f.porcentaje) }} }
                    </div>
                    @if (f.descripcion) { <small>{{ f.descripcion }}</small> }
                </div>
                }
            }
            </div>
        }

        @for (g of tablas(); track g.metrica) {
            <h2 style="margin:1.5rem 0 .5rem">{{ g.nombre }}</h2>
            <table>
            <thead>
                <tr>
                <th>Detalle</th>
                <th class="num">Valor</th>
                @if (g.tienePct) { <th class="num">%</th> }
                @if (g.tieneDesc) { <th>Nota</th> }
                </tr>
            </thead>
            <tbody>
                @for (f of g.filas; track f.id) {
                <tr>
                    <td>{{ f.etiqueta }}</td>
                    <td class="num">{{ fmt(f.valor, g.formato) }}</td>
                    @if (g.tienePct) { <td class="num">{{ f.porcentaje !== null ? pct(f.porcentaje) : '—' }}</td> }
                    @if (g.tieneDesc) { <td>{{ f.descripcion || '—' }}</td> }
                </tr>
                }
            </tbody>
            </table>
        }

        <p><small>Estas cifras quedaron guardadas al generar el reporte. Si los datos cambian después, genere uno nuevo.</small></p>

        <div class="no-imprimir" style="margin-top:1.5rem">
            @if (!confirmando()) {
            <button type="button" class="secundario" (click)="confirmando.set(true)">Eliminar este reporte…</button>
            } @else {
            <div class="aviso">
                Se eliminará este reporte y sus resultados. Los datos del negocio no se ven afectados. ¿Confirmar?
            </div>
            <p>
                <button type="button" [disabled]="eliminando()" (click)="eliminar()">
                {{ eliminando() ? 'Eliminando…' : 'Sí, eliminar' }}
                </button>
                <button type="button" class="secundario" (click)="confirmando.set(false)">Cancelar</button>
            </p>
            }
        </div>
        } @else if (!error()) {
        <p>Cargando…</p>
        }
    `,
})
export class ReporteDetallePage implements OnInit {
    private ruta = inject(ActivatedRoute);
    private api = inject(ReportesService);
    private router = inject(Router);

    readonly fmt = formatear;
    readonly pct = porcentaje;
    private id = 0;

    reporte = signal<ReporteDetalle | null>(null);
    error = signal('');
    confirmando = signal(false);
    eliminando = signal(false);

    filtros = computed(() => {
        const r = this.reporte();
        if (!r) return '';
        return [
        r.cliente_nombre ? `Cliente: ${r.cliente_nombre}` : '',
        r.producto_nombre ? `Producto: ${r.producto_nombre}` : '',
        r.proveedor_nombre ? `Proveedor: ${r.proveedor_nombre}` : '',
        r.empleado_nombre ? `Empleado: ${r.empleado_nombre}` : '',
        ]
        .filter(Boolean)
        .join(' · ');
    });

    /** Agrupa las estadísticas por métrica, en el orden en que llegan. */
    grupos = computed<Grupo[]>(() => {
        const r = this.reporte();
        if (!r) return [];
        const mapa = new Map<string, Estadistica[]>();
        for (const e of r.estadisticas) {
        const lista = mapa.get(e.metrica);
        if (lista) lista.push(e);
        else mapa.set(e.metrica, [e]);
        }
        return [...mapa.entries()].map(([metrica, filas]) => {
        const info = infoMetrica(metrica);
        return {
            metrica,
            nombre: info.nombre,
            formato: info.formato,
            filas,
            tabla: filas.some((f) => !!f.etiqueta),
            tienePct: filas.some((f) => f.porcentaje !== null),
            tieneDesc: filas.some((f) => !!f.descripcion),
        };
        });
    });

    tarjetas = computed(() => this.grupos().filter((g) => !g.tabla));
    tablas = computed(() => this.grupos().filter((g) => g.tabla));

    ngOnInit(): void {
        this.id = Number(this.ruta.snapshot.paramMap.get('id'));
        this.api.obtener(this.id).subscribe({
        next: (r) => this.reporte.set(r),
        error: (e: HttpErrorResponse) =>
            this.error.set(e.status === 404 ? 'No se encontró el reporte.' : textoError(e)),
        });
    }

    imprimir(): void {
        window.print();
    }

    eliminar(): void {
        this.error.set('');
        this.eliminando.set(true);
        this.api.eliminar(this.id).subscribe({
        next: () => this.router.navigate(['/reportes']),
        error: (e: HttpErrorResponse) => {
            this.eliminando.set(false);
            this.confirmando.set(false);
            this.error.set(textoError(e));
        },
        });
    }
}