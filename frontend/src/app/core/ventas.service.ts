import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';

    export interface MetodoCobro {
    id: number;
    nombre: string;
    requiere_referencia: boolean;
    }

    export interface MetodosAgrupados {
    efectivo: MetodoCobro[];
    transferencia: MetodoCobro[];
    }

    export interface VentaNueva {
    cliente?: number | null;
    metodo_pago?: number;
    referencia_pago?: string;
    estado: 'pagada' | 'credito';
    descuento: number;
    fecha_vencimiento?: string;
    detalles: { producto: number; cantidad: number }[];
    }

    export interface VentaCreada {
    id: number;
    total: string;
    estado: string;
    }

    export interface LineaComprobante {
    producto: string;
    cantidad: number;
    precio_unitario: string;
    descuento: string;
    subtotal: string;
    }

    export interface Comprobante {
    negocio: string;
    tipo: string;
    numero: string;
    fecha: string;
    estado: string;
    cliente: string;
    atendido_por: string;
    lineas: LineaComprobante[];
    subtotal: string;
    descuento: string;
    total: string;
    metodo_pago: string;
    referencia: string;
    saldo_pendiente?: string;
    fecha_vencimiento?: string | null;
    motivo_anulacion?: string;
    }

    @Injectable({ providedIn: 'root' })
    export class VentasService {
    private http = inject(HttpClient);
    private base = `${API_URL}/ventas`;

    /** Métodos de pago activos, separados en efectivo y transferencia (sin «Fiado»). */
    metodos(): Observable<MetodosAgrupados> {
        return this.http.get<MetodosAgrupados>(`${this.base}/metodos-pago/agrupados/`);
    }

    crear(venta: VentaNueva): Observable<VentaCreada> {
        return this.http.post<VentaCreada>(`${this.base}/ventas/`, venta);
    }

    comprobante(id: number): Observable<Comprobante> {
        return this.http.get<Comprobante>(`${this.base}/ventas/${id}/comprobante/`);
    }
    }