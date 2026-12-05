import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';

export interface Cliente {
    id: number;
    nombre: string;
    documento: string | null;
    telefono: string;
    correo: string;
    direccion: string;
    estado: boolean;
}

export interface DatosCliente {
    nombre: string;
    documento: string | null;
    telefono: string;
    correo: string;
    direccion: string;
    estado: boolean;
}

// El servidor envía los montos como texto ("2500.00"); la pantalla los formatea.
export interface Credito {
    id: number;
    cliente: number;
    venta: number;
    fecha: string;
    monto: string;
    saldo: string;
    fecha_vencimiento: string | null;
    estado: string;
}

export interface Abono {
    id: number;
    credito: number;
    metodo_pago: number;
    referencia: string;
    fecha: string;
    monto: string;
    observacion: string;
    comprobante: string | null;
}

export interface AbonoNuevo {
    credito: number;
    metodo_pago: number;
    referencia: string;
    monto: number;
    observacion: string;
}

export interface ComprobanteAbono {
    negocio: string;
    tipo: string;
    numero: string;
    fecha: string;
    estado: string;
    cliente: string;
    credito: number;
    venta: number;
    recibido_por: string;
    valor_credito: string;
    valor_abono: string;
    saldo_despues_del_abono: string;
    metodo_pago: string;
    referencia: string;
    observacion: string;
}

@Injectable({ providedIn: 'root' })
export class ClientesService {
    private http = inject(HttpClient);
    private base = `${API_URL}/clientes`;

    listar(): Observable<Cliente[]> {
        return this.http.get<Cliente[]>(`${this.base}/clientes/`);
    }

    obtener(id: number): Observable<Cliente> {
        return this.http.get<Cliente>(`${this.base}/clientes/${id}/`);
    }

    crear(datos: DatosCliente): Observable<Cliente> {
        return this.http.post<Cliente>(`${this.base}/clientes/`, datos);
    }

    actualizar(id: number, datos: Partial<DatosCliente>): Observable<Cliente> {
        return this.http.patch<Cliente>(`${this.base}/clientes/${id}/`, datos);
    }

    /** Todos los créditos, o solo los de un cliente. */
    creditos(clienteId?: number): Observable<Credito[]> {
        const params = clienteId ? new HttpParams().set('cliente', String(clienteId)) : undefined;
        return this.http.get<Credito[]>(`${this.base}/creditos/`, { params });
    }

    abonar(datos: AbonoNuevo): Observable<Abono> {
        return this.http.post<Abono>(`${this.base}/abonos/`, datos);
    }

    comprobanteAbono(abonoId: number): Observable<ComprobanteAbono> {
        return this.http.get<ComprobanteAbono>(`${this.base}/abonos/${abonoId}/comprobante/`);
    }
}