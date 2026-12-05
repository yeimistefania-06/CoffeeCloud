import { HttpErrorResponse } from '@angular/common/http';

    /** Convierte cualquier forma de error del servidor en una lista de textos. */
    function aplanar(valor: unknown): string[] {
    if (valor === null || valor === undefined) return [];
    if (typeof valor === 'string') return [valor];
    if (Array.isArray(valor)) return valor.flatMap(aplanar);
    if (typeof valor === 'object') {
        return Object.entries(valor as Record<string, unknown>).flatMap(([campo, v]) => {
        const mensajes = aplanar(v);
        const sinEtiqueta = campo === 'non_field_errors' || campo === 'detail' || /^\d+$/.test(campo);
        return sinEtiqueta ? mensajes : mensajes.map((m) => `${campo}: ${m}`);
        });
    }
    return [String(valor)];
    }

    /** Convierte el error del servidor en un texto legible. */
    export function textoError(e: HttpErrorResponse): string {
    if (e.status === 0) return 'No se pudo conectar con el servidor.';
    if (e.status >= 500) return 'Error en el servidor. Revise la terminal del backend.';
    const mensajes = aplanar(e.error);
    if (mensajes.length) return mensajes.join(' · ');
    if (e.status === 403) return 'Su rol no tiene permiso para esto.';
    return 'Ocurrió un error inesperado.';
    }