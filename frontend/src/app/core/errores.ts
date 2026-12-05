import { HttpErrorResponse } from '@angular/common/http';

/** Convierte el error del servidor en un texto legible. */
export function textoError(e: HttpErrorResponse): string {
    if (e.status === 0) return 'No se pudo conectar con el servidor.';
    if (e.status === 403) return 'Su rol no tiene permiso para esto.';
    const cuerpo = e.error;
    if (cuerpo && typeof cuerpo === 'object') {
    return Object.entries(cuerpo)
        .map(([campo, valor]) => {
        const mensaje = Array.isArray(valor) ? valor.join(' ') : String(valor);
        return campo === 'non_field_errors' || campo === 'detail' ? mensaje : `${campo}: ${mensaje}`;
        })
        .join(' · ');
    }
    return 'Ocurrió un error inesperado.';
}