const formato = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

/** Da formato de pesos colombianos: 2500 → "$ 2.500". */
export function peso(valor: string | number | null | undefined): string {
    return formato.format(Number(valor ?? 0));
}

/** Fecha local en formato AAAA-MM-DD, sumando días (sin desfases de zona horaria). */
export function fechaLocal(dias = 0): string {
    const d = new Date();
    d.setDate(d.getDate() + dias);
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mes}-${dia}`;
}

export type EstadoCredito = 'pendiente' | 'vencido' | 'pagado' | 'anulado';

/** El estado «vencido» se calcula con la fecha: el servidor no lo cambia solo. */
export function estadoCredito(
    c: { estado: string; saldo: string; fecha_vencimiento: string | null },
    hoy: string,
): EstadoCredito {
    if (c.estado === 'anulado') return 'anulado';
    if (c.estado === 'pagado' || Number(c.saldo) <= 0) return 'pagado';
    if (c.fecha_vencimiento && c.fecha_vencimiento < hoy) return 'vencido';
    return 'pendiente';
    }