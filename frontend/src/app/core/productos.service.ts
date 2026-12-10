import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';

export interface Categoria {
    id: number;
    nombre: string;
    descripcion?: string;
    estado: boolean;
}

export interface DatosCategoria {
    nombre: string;
    descripcion: string;
    estado: boolean;
}

export interface Producto {
    id: number;
    categoria: number;
    categoria_nombre: string;
    nombre: string;
    descripcion: string;
    precio_compra?: string; // el cajero no lo recibe
    precio_venta: string;
    stock_actual: number;
    stock_minimo: number;
    estado: boolean;
}

export interface DatosProducto {
    nombre: string;
    categoria: number;
    descripcion: string;
    precio_compra: number;
    precio_venta: number;
    stock_actual: number;
    stock_minimo: number;
    estado: boolean;
}

@Injectable({ providedIn: 'root' })
export class ProductosService {
    private http = inject(HttpClient);
    private base = `${API_URL}/inventario`;

    listar(): Observable<Producto[]> {
        return this.http.get<Producto[]>(`${this.base}/productos/`);
    }

    obtener(id: number): Observable<Producto> {
        return this.http.get<Producto>(`${this.base}/productos/${id}/`);
    }

    crear(datos: DatosProducto): Observable<Producto> {
        return this.http.post<Producto>(`${this.base}/productos/`, datos);
    }

    actualizar(id: number, datos: Partial<DatosProducto>): Observable<Producto> {
        return this.http.patch<Producto>(`${this.base}/productos/${id}/`, datos);
    }

    categorias(): Observable<Categoria[]> {
        return this.http.get<Categoria[]>(`${this.base}/categorias/`);
    }

    crearCategoria(datos: DatosCategoria): Observable<Categoria> {
        return this.http.post<Categoria>(`${this.base}/categorias/`, datos);
    }
}