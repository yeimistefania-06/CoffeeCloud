import { Component, inject } from '@angular/core';
import { AuthService } from '../core/auth.service';

@Component({
    selector: 'app-inicio-page',
    standalone: true,
    template: `
    <h1>Hola, {{ auth.usuario()?.nombre }}</h1>
    @if (!auth.rol()) {
        <p class="aviso">Su usuario no tiene un rol asignado. Pídale al administrador que se lo asigne.</p>
    } @else {
        <div class="tarjeta">
        <p>
            Sesión iniciada con el rol <strong>{{ auth.rol() }}</strong>. Las pantallas se irán habilitando
            según su rol.
        </p>
        </div>
    }
    `,
})
export class InicioPage {
    auth = inject(AuthService);
} 