import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';

/** Según el endpoint, el servidor envía los montos como texto o como número. */
export type Monto = string | number;

export interface MetodoCuenta {
    id: number;
    nombre: string;
    es_efectivo: boolean;
    es_credito: boolean;
    requiere_referencia: boolean;
    saldo_inicial: Monto;
    estado: boolean;
    tipo: string;
}

export interface SaldoCuenta {
    cuenta: string;
    activa: boolean;
    saldo_inicial: Monto;
    movimientos_netos: Monto;
    saldo: Monto;
}

export interface FilaResumen {
    metodo_id: number;
    metodo: string;
    es_efectivo: boolean;
    tipo: string;
    ventas: Monto;
    abonos: Monto;
    aportes_fondos: Monto;
    pagos_proveedores: Monto;
    gastos: Monto;
    pagos_nomina: Monto;
    retiros_fondos: Monto;
    traslados: Monto;
    entradas: Monto;
    salidas: Monto;
    neto: Monto;
}

export interface TotalesGrupo {
    entradas: Monto;
    salidas: Monto;
    traslados: Monto;
    neto: Monto;
}

export interface ResumenCuentas {
    desde: string;
    hasta: string;
    retiros_de_fondos: Monto;
    ingresos_de_fondos: Monto;
    totales: { efectivo: TotalesGrupo; transferencias: TotalesGrupo; general: TotalesGrupo };
    cuentas: FilaResumen[];
}

export type TipoMovimiento = 'retiro' | 'aporte' | 'traslado';

export interface Movimiento {
    id: number;
    tipo: TipoMovimiento;
    caja: number | null;
    cuenta_origen: number | null;
    cuenta_destino: number | null;
    monto: Monto;
    motivo: string;
    referencia: string;
    fecha: string;
    observacion: string;
}

export interface MovimientoNuevo {
    tipo: TipoMovimiento;
    cuenta_origen: number | null;
    cuenta_destino: number | null;
    monto: number;
    motivo: string;
    referencia: string;
    observacion: string;
}

export interface ComprobanteMovimiento {
    negocio: string;
    tipo: string;
    numero: string;
    fecha: string;
    registrado_por: string;
    cuenta_origen: string;
    cuenta_destino: string;
    monto: Monto;
    motivo: string;
    referencia: string;
    observacion: string;
}

export interface Gasto {
    id: number;
    usuario: number;
    caja: number | null;
    metodo_pago: number | null;
    referencia: string;
    tipo_gasto: string;
    valor: Monto;
    fecha: string;
    descripcion: string;
    }

export interface GastoNuevo {
    tipo_gasto: string;
    valor: number;
    metodo_pago: number;
    referencia: string;
    descripcion: string;
}

export interface FiltroMovimientos {
    tipo?: string;
    desde?: string;
    hasta?: string;
}

@Injectable({ providedIn: 'root' })
export class CuentasService {
    private http = inject(HttpClient);
    private ventas = `${API_URL}/ventas`;

    /** Todos los métodos de pago (incluye inactivos): sirve para ponerle nombre a cada cuenta. */
    metodos(): Observable<MetodoCuenta[]> {
        return this.http.get<MetodoCuenta[]>(`${this.ventas}/metodos-pago/`);
    }

    /** Cuánto debería haber hoy en cada cuenta de transferencia. */
    saldos(): Observable<SaldoCuenta[]> {
        return this.http.get<SaldoCuenta[]>(`${this.ventas}/metodos-pago/saldos/`);
    }

    resumen(desde: string, hasta: string): Observable<ResumenCuentas> {
        const params = new HttpParams().set('desde', desde).set('hasta', hasta);
        return this.http.get<ResumenCuentas>(`${this.ventas}/metodos-pago/resumen/`, { params });
    }

    movimientos(filtros: FiltroMovimientos = {}): Observable<Movimiento[]> {
        let params = new HttpParams();
        if (filtros.tipo) params = params.set('tipo', filtros.tipo);
        if (filtros.desde) params = params.set('desde', filtros.desde);
        if (filtros.hasta) params = params.set('hasta', filtros.hasta);
        return this.http.get<Movimiento[]>(`${this.ventas}/movimientos-cuenta/`, { params });
    }

    crearMovimiento(datos: MovimientoNuevo): Observable<Movimiento> {
        return this.http.post<Movimiento>(`${this.ventas}/movimientos-cuenta/`, datos);
    }

    comprobanteMovimiento(id: number): Observable<ComprobanteMovimiento> {
        return this.http.get<ComprobanteMovimiento>(`${this.ventas}/movimientos-cuenta/${id}/comprobante/`);
    }

    gastos(desde?: string, hasta?: string): Observable<Gasto[]> {
        let params = new HttpParams();
        if (desde) params = params.set('desde', desde);
        if (hasta) params = params.set('hasta', hasta);
        return this.http.get<Gasto[]>(`${API_URL}/compras/gastos/`, { params });
    }

    crearGasto(datos: GastoNuevo): Observable<Gasto> {
        return this.http.post<Gasto>(`${API_URL}/compras/gastos/`, datos);
    }
}