import { HttpClient } from '@angular/common/http';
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

@Injectable({ providedIn: 'root' })
export class ClientesService {
    private http = inject(HttpClient);
    private base = `${API_URL}/clientes`;

    listar(): Observable<Cliente[]> {
        return this.http.get<Cliente[]>(`${this.base}/clientes/`);
    }

    crear(datos: DatosCliente): Observable<Cliente> {
        return this.http.post<Cliente>(`${this.base}/clientes/`, datos);
    }
}