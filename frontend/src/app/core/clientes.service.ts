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

export interface Acuerdo {
    id: number;
    credito: number;
    fecha_acuerdo: string;
    monto_acordado: string;
    numero_cuotas: number;
    valor_cuota: string;
    fecha_inicio: string;
    fecha_fin: string;
    estado: string; // activo, cumplido, incumplido
    pagado_desde_acuerdo: string;
    cuotas_cubiertas: number;
    cuotas_vencidas: number;
    al_dia: boolean;
}

export interface AcuerdoNuevo {
    credito: number;
    monto_acordado: number;
    numero_cuotas: number;
    fecha_inicio: string;
}

export interface MovimientoEstado {
    fecha: string;
    tipo: 'credito' | 'abono';
    referencia: string;
    valor: string;
}

export interface EstadoCuentaDatos {
    cliente: string;
    desde: string;
    hasta: string;
    saldo_anterior: string;
    total_creditos: string;
    total_abonos: string;
    saldo_actual: string;
    movimientos: MovimientoEstado[];
}

export interface Corte {
    id: number;
    cliente: number;
    fecha_corte: string;
    saldo_anterior: string;
    total_creditos: string;
    total_abonos: string;
    saldo_actual: string;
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

    // ---- acuerdos de pago
    acuerdos(clienteId: number): Observable<Acuerdo[]> {
        const params = new HttpParams().set('cliente', String(clienteId));
        return this.http.get<Acuerdo[]>(`${this.base}/acuerdos-pago/`, { params });
    }

    crearAcuerdo(datos: AcuerdoNuevo): Observable<Acuerdo> {
        return this.http.post<Acuerdo>(`${this.base}/acuerdos-pago/`, datos);
    }

    marcarIncumplido(id: number): Observable<Acuerdo> {
        return this.http.post<Acuerdo>(`${this.base}/acuerdos-pago/${id}/marcar-incumplido/`, {});
    }

    // ---- estado de cuenta
    estadoCuenta(clienteId: number, desde?: string, hasta?: string): Observable<EstadoCuentaDatos> {
        let params = new HttpParams();
        if (desde) params = params.set('desde', desde);
        if (hasta) params = params.set('hasta', hasta);
        return this.http.get<EstadoCuentaDatos>(`${this.base}/clientes/${clienteId}/estado-cuenta/`, { params });
    }

    generarCorte(clienteId: number, hasta?: string): Observable<EstadoCuentaDatos> {
        return this.http.post<EstadoCuentaDatos>(
        `${this.base}/clientes/${clienteId}/generar-corte/`,
        hasta ? { hasta } : {},
        );
    }

    cortes(clienteId: number): Observable<Corte[]> {
        const params = new HttpParams().set('cliente', String(clienteId));
        return this.http.get<Corte[]>(`${this.base}/estados-cuenta/`, { params });
    }
}