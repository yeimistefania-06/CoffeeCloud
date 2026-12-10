import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatosEmpleado, EmpleadosService } from '../core/empleados.service';
import { textoError } from '../core/errores';
import { fechaLocal } from '../core/utils';

@Component({
    selector: 'app-empleado-form-page',
    standalone: true,
    imports: [ReactiveFormsModule, RouterLink],
    template: `
        <h1>{{ id() ? 'Editar empleado' : 'Nuevo empleado' }}</h1>

        @if (error()) { <div class="error">{{ error() }}</div> }

        <form class="tarjeta formulario" [formGroup]="form" (ngSubmit)="guardar()">
        <label for="nombre">Nombre</label>
        <input id="nombre" formControlName="nombre" />

        <label for="documento">Documento</label>
        <input id="documento" formControlName="documento" />

        <label for="cargo">Cargo (opcional)</label>
        <input id="cargo" formControlName="cargo" />

        <label for="telefono">Teléfono (opcional)</label>
        <input id="telefono" formControlName="telefono" />

        <label for="salario">Salario base (mensual)</label>
        <input id="salario" type="number" min="0" step="1000" formControlName="salario_base" />
        @if (form.controls.salario_base.invalid && form.controls.salario_base.touched) {
            <small style="color:#8a1c1c">Escriba un salario de cero o más.</small>
        }

        <label for="ingreso">Fecha de ingreso</label>
        <input id="ingreso" type="date" formControlName="fecha_ingreso" />

        <label class="check" style="margin-top:1rem">
            <input type="checkbox" formControlName="estado" /> Activo
        </label>

        <p>
            <button type="submit" [disabled]="guardando() || form.invalid">
            {{ guardando() ? 'Guardando…' : 'Guardar' }}
            </button>
            <a class="boton secundario" [routerLink]="id() ? ['/empleados', id()] : ['/empleados']">Cancelar</a>
        </p>
        </form>
    `,
})
export class EmpleadoFormPage implements OnInit {
    private fb = inject(NonNullableFormBuilder);
    private api = inject(EmpleadosService);
    private router = inject(Router);
    private ruta = inject(ActivatedRoute);

    id = signal<number | null>(null);
    error = signal('');
    guardando = signal(false);

    form = this.fb.group({
        nombre: ['', [Validators.required, Validators.maxLength(100)]],
        documento: ['', [Validators.required, Validators.maxLength(30)]],
        cargo: [''],
        telefono: [''],
        salario_base: [0, [Validators.required, Validators.min(0)]],
        fecha_ingreso: [fechaLocal(0), Validators.required],
        estado: [true],
    });

    ngOnInit(): void {
        const parametro = this.ruta.snapshot.paramMap.get('id');
        if (!parametro) return;

        this.id.set(Number(parametro));
        this.api.obtener(Number(parametro)).subscribe({
        next: (e) =>
            this.form.patchValue({
            nombre: e.nombre,
            documento: e.documento,
            cargo: e.cargo ?? '',
            telefono: e.telefono ?? '',
            salario_base: Number(e.salario_base),
            fecha_ingreso: e.fecha_ingreso,
            estado: e.estado,
            }),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
    }

    guardar(): void {
        if (this.form.invalid) return;
        this.error.set('');
        this.guardando.set(true);

        const v = this.form.getRawValue();
        const datos: DatosEmpleado = {
        nombre: v.nombre.trim(),
        documento: v.documento.trim(),
        cargo: v.cargo.trim(),
        telefono: v.telefono.trim(),
        salario_base: Number(v.salario_base),
        fecha_ingreso: v.fecha_ingreso,
        estado: v.estado,
        };

        const id = this.id();
        const peticion = id ? this.api.actualizar(id, datos) : this.api.crear(datos);
        peticion.subscribe({
        next: (e) => this.router.navigate(['/empleados', e.id]),
        error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
        },
        });
    }
}