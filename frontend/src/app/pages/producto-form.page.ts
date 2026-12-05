import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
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
        <p class="aviso">No hay categorías. Cree una primero en el panel de administración (/admin).</p>
    }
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
    cargando = signal(true);
    guardando = signal(false);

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

    ngOnInit(): void {
    this.api.categorias().subscribe({
        next: (c) => { this.categorias.set(c); this.cargando.set(false); },
        error: (e: HttpErrorResponse) => { this.error.set(textoError(e)); this.cargando.set(false); },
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

    guardar(): void {
    if (this.form.invalid) return;
    this.error.set('');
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