import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { API_URL } from './config';

export interface Usuario {
    id: number;
    username: string;
    nombre: string;
    rol: string | null;
}

interface RespuestaLogin {
    token: string;
    usuario: Usuario;
}

const CLAVE_TOKEN = 'coffeecloud_token';
const CLAVE_USUARIO = 'coffeecloud_usuario';

@Injectable({ providedIn: 'root' })
export class AuthService {
    private http = inject(HttpClient);
    private router = inject(Router);

    private _token = signal<string | null>(localStorage.getItem(CLAVE_TOKEN));
    private _usuario = signal<Usuario | null>(this.leerUsuario());

    readonly usuario = this._usuario.asReadonly();
    readonly rol = computed(() => this._usuario()?.rol ?? null);
    readonly autenticado = computed(() => !!this._token());

    token(): string | null {
    return this._token();
    }

    login(username: string, password: string): Observable<RespuestaLogin> {
    return this.http
        .post<RespuestaLogin>(`${API_URL}/auth/login/`, { username, password })
        .pipe(
        tap((r) => {
            localStorage.setItem(CLAVE_TOKEN, r.token);
            localStorage.setItem(CLAVE_USUARIO, JSON.stringify(r.usuario));
            this._token.set(r.token);
            this._usuario.set(r.usuario);
        }),
        );
    }

  /** Vuelve a pedir los datos del usuario (por si le cambiaron el rol). */
    refrescar(): void {
    if (!this._token()) return;
    this.http.get<Usuario>(`${API_URL}/auth/yo/`).subscribe({
        next: (u) => {
        localStorage.setItem(CLAVE_USUARIO, JSON.stringify(u));
        this._usuario.set(u);
        },
        error: () => {},
    });
    }

    logout(avisarAlServidor = true): void {
    if (avisarAlServidor && this._token()) {
      // se envía antes de borrar el token, para que el interceptor lo adjunte
        this.http.post(`${API_URL}/auth/logout/`, {}).subscribe({ error: () => {} });
    }
    localStorage.removeItem(CLAVE_TOKEN);
    localStorage.removeItem(CLAVE_USUARIO);
    this._token.set(null);
    this._usuario.set(null);
    this.router.navigate(['/login']);
    }

    private leerUsuario(): Usuario | null {
    try {
        const texto = localStorage.getItem(CLAVE_USUARIO);
        return texto ? (JSON.parse(texto) as Usuario) : null;
    } catch {
        return null;
    }
    }
}