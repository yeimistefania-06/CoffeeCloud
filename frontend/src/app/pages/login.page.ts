import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
    selector: 'app-login-page',
    standalone: true,
    imports: [ReactiveFormsModule],
    template: `
    <div class="tarjeta login">
        <h1>☕ CoffeeCloud</h1>
        @if (error()) {
        <div class="error">{{ error() }}</div>
        }
        <form [formGroup]="form" (ngSubmit)="entrar()">
        <label for="usuario">Usuario</label>
        <input id="usuario" formControlName="username" autocomplete="username" />

        <label for="clave">Contraseña</label>
        <input id="clave" type="password" formControlName="password" autocomplete="current-password" />

        <p>
            <button type="submit" [disabled]="cargando()" style="width:100%">
            {{ cargando() ? 'Ingresando…' : 'Ingresar' }}
            </button>
        </p>
        </form>
    </div>
    `,
    styles: [`.login { max-width: 380px; margin: 4rem auto; }`],
})
export class LoginPage {
    private auth = inject(AuthService);
    private router = inject(Router);
    private fb = inject(NonNullableFormBuilder);

    form = this.fb.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
    });
    error = signal('');
    cargando = signal(false);

    entrar(): void {
    if (this.form.invalid) {
        this.error.set('Escriba su usuario y su contraseña.');
        return;
    }
    this.error.set('');
    this.cargando.set(true);
    const { username, password } = this.form.getRawValue();

    this.auth.login(username, password).subscribe({
        next: () => this.router.navigate(['/']),
        error: (e: HttpErrorResponse) => {
        this.cargando.set(false);
        this.error.set(
            e.status === 0
            ? 'No se pudo conectar con el servidor. ¿Está encendido el backend?'
            : (e.error?.detail ?? 'No se pudo ingresar.'),
        );
        },
    });
    }
}