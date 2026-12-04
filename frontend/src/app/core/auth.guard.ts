import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Solo deja pasar a quien tiene sesión iniciada. */
export const authGuard: CanActivateFn = () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    return auth.autenticado() ? true : router.createUrlTree(['/login']);
};

/** Solo deja pasar a los roles indicados. */
export const rolGuard = (...roles: string[]): CanActivateFn => () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const rol = auth.rol();
    return rol && roles.includes(rol) ? true : router.createUrlTree(['/']);
};