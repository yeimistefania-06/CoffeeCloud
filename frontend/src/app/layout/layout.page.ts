import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';

interface Entrada {
    ruta: string;
    texto: string;
    roles: string[];
}

@Component({
    selector: 'app-layout-page',
    standalone: true,
    imports: [RouterOutlet, RouterLink, RouterLinkActive],
    template: `
    <header class="cabecera">
        <span class="marca">☕ CoffeeCloud</span>
        <nav>
        @for (e of menu(); track e.ruta) {
            <a [routerLink]="e.ruta" routerLinkActive="activo" [routerLinkActiveOptions]="{ exact: e.ruta === '/' }">
            {{ e.texto }}
            </a>
        }
        </nav>
        <div class="usuario">
        <span>
            {{ auth.usuario()?.username }}
            @if (auth.rol()) {
            · <span class="rol">{{ auth.rol() }}</span>
            }
        </span>
        <button class="enlace" type="button" (click)="auth.logout()">Salir</button>
        </div>
    </header>
    <main>
        <router-outlet />
    </main>
    `,
})
export class LayoutPage {
    auth = inject(AuthService);

  // Aquí iremos agregando Productos, Caja, Ventas... con los roles que pueden verlas.
    private todas: Entrada[] = [
        { ruta: '/', texto: 'Inicio', roles: ['administrador', 'cajero', 'inventario'] },
        { ruta: '/vender', texto: 'Vender', roles: ['administrador', 'cajero'] },
        { ruta: '/productos', texto: 'Productos', roles: ['administrador', 'cajero', 'inventario'] },
        { ruta: '/compras', texto: 'Compras', roles: ['administrador', 'inventario'] },
        { ruta: '/clientes', texto: 'Clientes', roles: ['administrador', 'cajero'] },
        { ruta: '/caja', texto: 'Caja', roles: ['administrador', 'cajero'] },
        { ruta: '/cuentas', texto: 'Cuentas', roles: ['administrador'] },
        { ruta: '/empleados', texto: 'Empleados', roles: ['administrador'] },
        { ruta: '/reportes', texto: 'Reportes', roles: ['administrador'] },
    ];
    menu = computed(() => this.todas.filter((e) => e.roles.includes(this.auth.rol() ?? '')));

    constructor() {
    this.auth.refrescar();
    }
}