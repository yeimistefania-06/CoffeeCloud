import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';

// El servidor envía los montos como texto ("2500.00"); la pantalla los formatea.
export interface Caja {
    id: number;
    usuario: number;
    fecha_apertura: string;
    fecha_cierre: string | null;
    saldo_inicial: string;
    saldo_final: string | null;
    estado: string;
}

export interface FilaCuenta {
    metodo_id: number;
    metodo: string;
    es_efectivo: boolean;
    tipo: string;
    ventas: string;
    abonos: string;
    aportes_fondos: string;
    pagos_proveedores: string;
    gastos: string;
    pagos_nomina: string;
    retiros_fondos: string;
    traslados_recibidos: string;
    traslados_enviados: string;
    entradas: string;
    salidas: string;
    traslados: string;
    neto: string;
}

export interface Subtotal {
    entradas: string;
    salidas: string;
    traslados: string;
    neto: string;
    }

export interface ResumenCaja {
    caja: number;
    estado: string;
    saldo_inicial: string;
    ventas_efectivo: string;
    abonos_efectivo: string;
    gastos: string;
    pagos_proveedores: string;
    traslados_efectivo: string;
    saldo_esperado: string;
    neto_otros_metodos: string;
    ventas_a_credito: string;
    totales: { efectivo: Subtotal; transferencias: Subtotal; general: Subtotal };
    por_metodo: FilaCuenta[];
    }

export interface CierreCaja extends ResumenCaja {
    saldo_contado: string;
    diferencia: string; // negativo = faltante
}

@Injectable({ providedIn: 'root' })
export class CajaService {
    private http = inject(HttpClient);
    private base = `${API_URL}/ventas/cajas`;

  /** La caja abierta del usuario con su resumen. Responde 404 si no tiene una. */
    actual(): Observable<{ caja: Caja; resumen: ResumenCaja }> {
        return this.http.get<{ caja: Caja; resumen: ResumenCaja }>(`${this.base}/actual/`);
    }

    abrir(saldoInicial: number): Observable<Caja> {
        return this.http.post<Caja>(`${this.base}/`, { saldo_inicial: saldoInicial });
    }

    cerrar(id: number, saldoFinal: number): Observable<CierreCaja> {
        return this.http.post<CierreCaja>(`${this.base}/${id}/cerrar/`, { saldo_final: saldoFinal });
    }
    }