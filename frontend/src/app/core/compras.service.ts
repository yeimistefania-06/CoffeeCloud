import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';

export interface Proveedor {
    id: number;
    nombre: string;
    documento: string | null;
    telefono: string;
    correo: string;
    direccion: string;
    estado: boolean;
}

export interface DatosProveedor {
    nombre: string;
    documento: string | null;
    telefono: string;
    correo: string;
    direccion: string;
    estado: boolean;
}

// El servidor envía los montos como texto ("2500.00"); la pantalla los formatea.
export interface DetalleCompra {
    id: number;
    producto: number;
    producto_nombre: string;
    cantidad: number;
    precio_unitario: string;
    subtotal: string;
}

export interface Compra {
    id: number;
    proveedor: number;
    proveedor_nombre: string;
    usuario: number;
    usuario_nombre: string;
    fecha: string;
    subtotal: string;
    total: string;
    deuda: string;
    estado: string; // pendiente, pagada, anulada
    detalles: DetalleCompra[];
    motivo_anulacion: string;
    fecha_anulacion: string | null;
}

export interface CompraNueva {
    proveedor: number;
    estado: 'pendiente' | 'pagada';
    detalles: { producto: number; cantidad: number; precio_unitario: number }[];
}

export interface PagoCompra {
    id: number;
    compra: number;
    usuario_nombre: string;
    metodo_pago: number;
    metodo_nombre: string;
    referencia: string;
    fecha: string;
    monto: string;
    observacion: string;
}

export interface PagoNuevo {
    compra: number;
    metodo_pago: number;
    referencia: string;
    monto: number;
    observacion: string;
}

export interface ComprobantePagoCompra {
    negocio: string;
    tipo: string;
    numero: string;
    fecha: string;
    proveedor: string;
    compra: number;
    pagado_por: string;
    total_compra: string;
    valor_pago: string;
    deuda_despues_del_pago: string;
    metodo_pago: string;
    referencia: string;
    observacion: string;
}

@Injectable({ providedIn: 'root' })
export class ComprasService {
    private http = inject(HttpClient);
    private base = `${API_URL}/compras`;

    compras(): Observable<Compra[]> {
        return this.http.get<Compra[]>(`${this.base}/compras/`);
    }

    obtener(id: number): Observable<Compra> {
        return this.http.get<Compra>(`${this.base}/compras/${id}/`);
    }

    crear(datos: CompraNueva): Observable<Compra> {
        return this.http.post<Compra>(`${this.base}/compras/`, datos);
    }

    anular(id: number, motivo: string): Observable<Compra> {
        return this.http.post<Compra>(`${this.base}/compras/${id}/anular/`, { motivo });
    }

    // ---- pagos a proveedores (solo administrador)
    pagos(compraId: number): Observable<PagoCompra[]> {
        const params = new HttpParams().set('compra', String(compraId));
        return this.http.get<PagoCompra[]>(`${this.base}/pagos-compra/`, { params });
    }

    pagar(datos: PagoNuevo): Observable<PagoCompra> {
        return this.http.post<PagoCompra>(`${this.base}/pagos-compra/`, datos);
    }

    comprobante(pagoId: number): Observable<ComprobantePagoCompra> {
        return this.http.get<ComprobantePagoCompra>(`${this.base}/pagos-compra/${pagoId}/comprobante/`);
    }

    // ---- proveedores
    proveedores(): Observable<Proveedor[]> {
        return this.http.get<Proveedor[]>(`${API_URL}/inventario/proveedores/`);
    }

    crearProveedor(datos: DatosProveedor): Observable<Proveedor> {
        return this.http.post<Proveedor>(`${API_URL}/inventario/proveedores/`, datos);
    }
}