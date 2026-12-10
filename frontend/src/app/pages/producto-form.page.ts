import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { textoError } from '../core/errores';
import { Categoria, DatosProducto, ProductosService } from '../core/productos.service';

@Component({
    selector: 'app-producto-form-page',
    standalone: true,
    imports: [ReactiveFormsModule, RouterLink],
    template: `
        <h1>{{ id() ? 'Editar producto' : 'Nuevo producto' }}</h1>

        @if (categorias().length === 0 && !cargando()) {
        <p class="aviso">No hay categorías. Cree la primera con el botón «+ Nueva categoría».</p>
        }
        @if (exito()) { <div class="exito">{{ exito() }}</div> }
        @if (error()) { <div class="error">{{ error() }}</div> }

        <form class="tarjeta formulario" [formGroup]="form" (ngSubmit)="guardar()">
        <label for="nombre">Nombre</label>
        <input id="nombre" formControlName="nombre" />

        <label for="categoria">Categoría</label>
        <select id="categoria" formControlName="categoria">
            <option [ngValue]="null">Seleccione…</option>
            @for (c of categoriasVisibles(); track c.id) {
            <option [ngValue]="c.id">{{ c.nombre }}</option>
            }
        </select>

        @if (!mostrarNueva()) {
            <p style="margin:.4rem 0 0">
            <button type="button" class="enlace" (click)="abrirNueva()">+ Nueva categoría</button>
            </p>
        } @else {
            <div style="border:1px dashed var(--borde); border-radius:8px; padding:.75rem; margin-top:.5rem">
            <label for="nc-nombre" style="margin-top:0">Nombre de la categoría nueva</label>
            <input id="nc-nombre" maxlength="80"
                    [value]="nombreNueva()"
                    (input)="nombreNueva.set($any($event.target).value)"
                    (keydown.enter)="$event.preventDefault(); crearCategoria()" />
            @if (duplicada(); as d) {
                <small style="color:#8a1c1c">
                {{ d.estado
                    ? 'Ya existe una categoría con ese nombre. Selecciónela en la lista.'
                    : 'Ya existe una categoría con ese nombre, pero está inactiva. Actívela desde el panel de administración.' }}
                </small>
            }

            <label for="nc-desc">Descripción (opcional)</label>
            <input id="nc-desc" maxlength="150"
                    [value]="descripcionNueva()"
                    (input)="descripcionNueva.set($any($event.target).value)"
                    (keydown.enter)="$event.preventDefault(); crearCategoria()" />

            <p>
                <button type="button" [disabled]="!puedeCrearCategoria()" (click)="crearCategoria()">
                {{ creandoCategoria() ? 'Guardando…' : 'Guardar categoría' }}
                </button>
                <button type="button" class="secundario" (click)="cancelarNueva()">Cancelar</button>
            </p>
            </div>
        }

        <label for="descripcion">Descripción</label>
        <input id="descripcion" formControlName="descripcion" />

        <label for="pcompra">Precio de compra</label>
        <input id="pcompra" type="number" step="0.01" min="0" formControlName="precio_compra" />

        <label for="pventa">Precio de venta</label>
        <input id="pventa" type="number" step="0.01" min="0" formControlName="precio_venta" />

        <label for="stock">{{ id() ? 'Stock actual (cambia con compras y ventas)' : 'Stock inicial' }}</label>
        <input id="stock" type="number" min="0" formControlName="stock_actual" />

        <label for="minimo">Stock mínimo</label>
        <input id="minimo" type="number" min="0" formControlName="stock_minimo" />

        <label class="check" style="margin-top:1rem">
            <input type="checkbox" formControlName="estado" /> Activo
        </label>

        <p>
            <button type="submit" [disabled]="guardando() || form.invalid">
            {{ guardando() ? 'Guardando…' : 'Guardar' }}
            </button>
            <a class="boton secundario" routerLink="/productos">Cancelar</a>
        </p>
        </form>
    `,
})
export class ProductoFormPage implements OnInit {
    private fb = inject(NonNullableFormBuilder);
    private api = inject(ProductosService);
    private router = inject(Router);
    private ruta = inject(ActivatedRoute);

    id = signal<number | null>(null);
    categorias = signal<Categoria[]>([]);
    error = signal('');
    exito = signal('');
    cargando = signal(true);
    guardando = signal(false);

    // categoría nueva
    mostrarNueva = signal(false);
    nombreNueva = signal('');
    descripcionNueva = signal('');
    creandoCategoria = signal(false);

    form = this.fb.group({
        nombre: ['', [Validators.required, Validators.maxLength(100)]],
        categoria: [null as number | null, Validators.required],
        descripcion: [''],
        precio_compra: [0, [Validators.required, Validators.min(0)]],
        precio_venta: [0, [Validators.required, Validators.min(0)]],
        stock_actual: [0, [Validators.required, Validators.min(0)]],
        stock_minimo: [0, [Validators.required, Validators.min(0)]],
        estado: [true],
    });

    /** La categoría que ya tiene ese nombre (sin importar mayúsculas), si existe. */
    duplicada = computed(() => {
        const texto = this.nombreNueva().trim().toLowerCase();
        if (!texto) return null;
        return this.categorias().find((c) => c.nombre.trim().toLowerCase() === texto) ?? null;
    });

    puedeCrearCategoria = computed(
        () => this.nombreNueva().trim().length > 0 && !this.duplicada() && !this.creandoCategoria(),
    );

    ngOnInit(): void {
        this.api.categorias().subscribe({
        next: (c) => {
            this.categorias.set(c);
            this.cargando.set(false);
            if (c.length === 0) this.mostrarNueva.set(true); // sin categorías: se abre el bloque de creación
        },
        error: (e: HttpErrorResponse) => {
            this.error.set(textoError(e));
            this.cargando.set(false);
        },
        });

        const parametro = this.ruta.snapshot.paramMap.get('id');
        if (parametro) {
        this.id.set(Number(parametro));
        this.form.controls.stock_actual.disable(); // el stock cambia con compras y ventas
        this.api.obtener(Number(parametro)).subscribe({
            next: (p) =>
            this.form.patchValue({
                nombre: p.nombre,
                categoria: p.categoria,
                descripcion: p.descripcion ?? '',
                precio_compra: Number(p.precio_compra ?? 0),
                precio_venta: Number(p.precio_venta),
                stock_actual: p.stock_actual,
                stock_minimo: p.stock_minimo,
                estado: p.estado,
            }),
            error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
        }
    }

    /** Categorías activas, más la actual del producto si ya estaba desactivada. */
    categoriasVisibles(): Categoria[] {
        const actual = this.form.controls.categoria.value;
        return this.categorias().filter((c) => c.estado || c.id === actual);
    }

    abrirNueva(): void {
        this.error.set('');
        this.exito.set('');
        this.mostrarNueva.set(true);
    }

    cancelarNueva(): void {
        this.mostrarNueva.set(false);
        this.nombreNueva.set('');
        this.descripcionNueva.set('');
    }

    crearCategoria(): void {
        if (!this.puedeCrearCategoria()) return;
        this.error.set('');
        this.exito.set('');
        this.creandoCategoria.set(true);

        this.api
        .crearCategoria({
            nombre: this.nombreNueva().trim(),
            descripcion: this.descripcionNueva().trim(),
            estado: true,
        })
        .subscribe({
            next: (c) => {
            this.categorias.update((lista) => [...lista, c]);
            this.form.controls.categoria.setValue(c.id);
            this.form.controls.categoria.markAsDirty();
            this.cancelarNueva();
            this.creandoCategoria.set(false);
            this.exito.set(`Categoría «${c.nombre}» creada y seleccionada.`);
            },
            error: (e: HttpErrorResponse) => {
            this.creandoCategoria.set(false);
            this.error.set(textoError(e));
            },
        });
    }

    guardar(): void {
        if (this.form.invalid) return;
        this.error.set('');
        this.exito.set('');
        this.guardando.set(true);
        const datos = this.form.getRawValue() as DatosProducto;
        const id = this.id();

        const peticion = id ? this.api.actualizar(id, datos) : this.api.crear(datos);
        peticion.subscribe({
        next: () => this.router.navigate(['/productos']),
        error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
        },
        });
    }
}