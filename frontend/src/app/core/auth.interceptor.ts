import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { API_URL } from './config';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
    const auth = inject(AuthService);
    const token = auth.token();
    const esLogin = req.url.includes('/auth/login/');

    const peticion =
    token && req.url.startsWith(API_URL) && !esLogin
        ? req.clone({ setHeaders: { Authorization: `Token ${token}` } })
        : req;

    return next(peticion).pipe(
    catchError((error: HttpErrorResponse) => {
      // 401 = token vencido o inválido. Un 403 solo significa «sin permiso»: no cierra la sesión.
        if (error.status === 401 && !esLogin) {
        auth.logout(false);
        }
        return throwError(() => error);
    }),
    );
};