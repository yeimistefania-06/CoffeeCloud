import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';

export interface Reporte {
    id: number;
    usuario: number;
    usuario_nombre: string;
    nombre: string;
    tipo: string;
    tipo_nombre: string;
    fecha_generacion: string;
    fecha_inicio: string;
    fecha_fin: string;
    cliente: number | null;
    cliente_nombre: string | null;
    empleado: number | null;
    empleado_nombre: string | null;
    producto: number | null;
    producto_nombre: string | null;
    proveedor: number | null;
    proveedor_nombre: string | null;
    descripcion: string;
}

// El servidor envía los valores como texto ("1540000.00"); la pantalla los formatea.
export interface Estadistica {
    id: number;
    reporte: number;
    metrica: string;
    etiqueta: string;
    valor: string;
    porcentaje: string | null;
    fecha: string;
    descripcion: string;
}

export interface ReporteDetalle extends Reporte {
    estadisticas: Estadistica[];
}

export interface ReporteNuevo {
    nombre: string;
    tipo: string;
    fecha_inicio: string;
    fecha_fin: string;
    cliente: number | null;
    empleado: number | null;
    producto: number | null;
    proveedor: number | null;
    descripcion: string;
}

export interface EmpleadoLista {
    id: number;
    nombre: string;
    documento: string;
    estado: boolean;
}

@Injectable({ providedIn: 'root' })
export class ReportesService {
    private http = inject(HttpClient);
    private base = `${API_URL}/reportes`;

    lista(): Observable<Reporte[]> {
        return this.http.get<Reporte[]>(`${this.base}/reportes/`);
    }

    obtener(id: number): Observable<ReporteDetalle> {
        return this.http.get<ReporteDetalle>(`${this.base}/reportes/${id}/`);
    }

    generar(datos: ReporteNuevo): Observable<ReporteDetalle> {
        return this.http.post<ReporteDetalle>(`${this.base}/reportes/`, datos);
    }

    eliminar(id: number): Observable<void> {
        return this.http.delete<void>(`${this.base}/reportes/${id}/`);
    }

    /** Para el filtro por empleado. */
    empleados(): Observable<EmpleadoLista[]> {
        return this.http.get<EmpleadoLista[]>(`${API_URL}/empleados/empleados/`);
    }
}