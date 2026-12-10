import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ClientesService, DatosCliente } from '../core/clientes.service';
import { textoError } from '../core/errores';

@Component({
    selector: 'app-cliente-form-page',
    standalone: true,
    imports: [ReactiveFormsModule, RouterLink],
    template: `
        <h1>{{ id() ? 'Editar cliente' : 'Nuevo cliente' }}</h1>

        @if (error()) { <div class="error">{{ error() }}</div> }

        <form class="tarjeta formulario" [formGroup]="form" (ngSubmit)="guardar()">
        <label for="nombre">Nombre</label>
        <input id="nombre" formControlName="nombre" />

        <label for="documento">Documento (opcional)</label>
        <input id="documento" formControlName="documento" />

        <label for="telefono">Teléfono (opcional)</label>
        <input id="telefono" formControlName="telefono" />

        <label for="correo">Correo (opcional)</label>
        <input id="correo" type="email" formControlName="correo" />
        @if (form.controls.correo.invalid && form.controls.correo.touched) {
            <small style="color:#8a1c1c">Escriba un correo válido.</small>
        }

        <label for="direccion">Dirección (opcional)</label>
        <input id="direccion" formControlName="direccion" />

        <label class="check" style="margin-top:1rem">
            <input type="checkbox" formControlName="estado" /> Activo
        </label>

        <p>
            <button type="submit" [disabled]="guardando() || form.invalid">
            {{ guardando() ? 'Guardando…' : 'Guardar' }}
            </button>
            <a class="boton secundario" [routerLink]="id() ? ['/clientes', id()] : ['/clientes']">Cancelar</a>
        </p>
        </form>
    `,
})
export class ClienteFormPage implements OnInit {
    private fb = inject(NonNullableFormBuilder);
    private api = inject(ClientesService);
    private router = inject(Router);
    private ruta = inject(ActivatedRoute);

    id = signal<number | null>(null);
    error = signal('');
    guardando = signal(false);

    form = this.fb.group({
        nombre: ['', [Validators.required, Validators.maxLength(100)]],
        documento: [''],
        telefono: [''],
        correo: ['', [Validators.email]],
        direccion: [''],
        estado: [true],
    });

    ngOnInit(): void {
        const parametro = this.ruta.snapshot.paramMap.get('id');
        if (!parametro) return;

        this.id.set(Number(parametro));
        this.api.obtener(Number(parametro)).subscribe({
        next: (c) =>
            this.form.patchValue({
            nombre: c.nombre,
            documento: c.documento ?? '',
            telefono: c.telefono ?? '',
            correo: c.correo ?? '',
            direccion: c.direccion ?? '',
            estado: c.estado,
            }),
        error: (e: HttpErrorResponse) => this.error.set(textoError(e)),
        });
    }

    guardar(): void {
        if (this.form.invalid) return;
        this.error.set('');
        this.guardando.set(true);

        const v = this.form.getRawValue();
        const datos: DatosCliente = {
        nombre: v.nombre.trim(),
        documento: v.documento.trim() || null, // vacío = sin documento (evita choques de unicidad)
        telefono: v.telefono.trim(),
        correo: v.correo.trim(),
        direccion: v.direccion.trim(),
        estado: v.estado,
        };

        const id = this.id();
        const peticion = id ? this.api.actualizar(id, datos) : this.api.crear(datos);
        peticion.subscribe({
        next: (c) => this.router.navigate(['/clientes', c.id]),
        error: (e: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(textoError(e));
        },
        });
    }
}