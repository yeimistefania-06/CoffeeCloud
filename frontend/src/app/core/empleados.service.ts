import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';

// El servidor envía el salario como texto ("1500000.00") y las horas como "08:00:00".
export interface Empleado {
    id: number;
    usuario: number | null;
    nombre: string;
    documento: string;
    telefono: string;
    cargo: string;
    salario_base: string;
    fecha_ingreso: string;
    estado: boolean;
}

export interface DatosEmpleado {
    nombre: string;
    documento: string;
    telefono: string;
    cargo: string;
    salario_base: number;
    fecha_ingreso: string;
    estado: boolean;
}

export interface Horario {
    id: number;
    empleado: number;
    dia: string;
    hora_entrada: string;
    hora_salida: string;
}

export interface HorarioNuevo {
    empleado: number;
    dia: string;
    hora_entrada: string;
    hora_salida: string;
}

export interface Asistencia {
    id: number;
    empleado: number;
    fecha: string;
    hora_entrada: string | null;
    hora_salida: string | null;
    estado: string; // presente, tarde, ausente, permiso
    observacion: string;
}

export interface AsistenciaDatos {
    empleado: number;
    fecha: string;
    hora_entrada: string | null;
    hora_salida: string | null;
    estado: string;
    observacion: string;
}

@Injectable({ providedIn: 'root' })
export class EmpleadosService {
    private http = inject(HttpClient);
    private base = `${API_URL}/empleados`;

    listar(): Observable<Empleado[]> {
        return this.http.get<Empleado[]>(`${this.base}/empleados/`);
    }

    obtener(id: number): Observable<Empleado> {
        return this.http.get<Empleado>(`${this.base}/empleados/${id}/`);
    }

    crear(datos: DatosEmpleado): Observable<Empleado> {
        return this.http.post<Empleado>(`${this.base}/empleados/`, datos);
    }

    actualizar(id: number, datos: Partial<DatosEmpleado>): Observable<Empleado> {
        return this.http.patch<Empleado>(`${this.base}/empleados/${id}/`, datos);
    }

    // ---- horarios
    horarios(empleadoId: number): Observable<Horario[]> {
        const params = new HttpParams().set('empleado', String(empleadoId));
        return this.http.get<Horario[]>(`${this.base}/horarios/`, { params });
    }

    crearHorario(datos: HorarioNuevo): Observable<Horario> {
        return this.http.post<Horario>(`${this.base}/horarios/`, datos);
    }

    actualizarHorario(id: number, datos: Partial<HorarioNuevo>): Observable<Horario> {
        return this.http.patch<Horario>(`${this.base}/horarios/${id}/`, datos);
    }

    borrarHorario(id: number): Observable<void> {
        return this.http.delete<void>(`${this.base}/horarios/${id}/`);
    }

    // ---- asistencia
    asistencias(empleadoId: number, desde: string, hasta: string): Observable<Asistencia[]> {
        const params = new HttpParams()
        .set('empleado', String(empleadoId))
        .set('desde', desde)
        .set('hasta', hasta);
        return this.http.get<Asistencia[]>(`${this.base}/asistencias/`, { params });
    }

    crearAsistencia(datos: AsistenciaDatos): Observable<Asistencia> {
        return this.http.post<Asistencia>(`${this.base}/asistencias/`, datos);
    }

    actualizarAsistencia(id: number, datos: Partial<AsistenciaDatos>): Observable<Asistencia> {
        return this.http.patch<Asistencia>(`${this.base}/asistencias/${id}/`, datos);
    }
}