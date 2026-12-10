import { peso } from './utils';

export type Filtro = 'cliente' | 'empleado' | 'producto' | 'proveedor';
export type Formato = 'dinero' | 'cantidad' | 'unidades';

export interface InfoTipo {
    codigo: string;
    nombre: string;
    ayuda: string;
    filtros: Filtro[];
}

export const TIPOS: InfoTipo[] = [
    {
        codigo: 'ventas',
        nombre: 'Ventas',
        ayuda: 'Ventas del periodo (sin las anuladas): cantidad, total, ganancia estimada y los productos más vendidos.',
        filtros: ['cliente', 'producto'],
    },
    {
        codigo: 'inventario',
        nombre: 'Inventario',
        ayuda:
        'Foto del inventario al momento de generarlo: valor en bodega y productos con stock bajo. Las fechas solo quedan como referencia.',
        filtros: ['producto'],
    },
    {
        codigo: 'fiado',
        nombre: 'Fiado',
        ayuda:
        'Créditos otorgados y abonos recibidos en el periodo, y la cartera pendiente y vencida a hoy, con los mayores deudores.',
        filtros: ['cliente'],
    },
    {
        codigo: 'compras',
        nombre: 'Compras',
        ayuda: 'Compras a proveedores del periodo (sin las anuladas) y la deuda pendiente.',
        filtros: ['proveedor'],
    },
    {
        codigo: 'gastos',
        nombre: 'Gastos',
        ayuda: 'Gastos del negocio en el periodo, con su desglose por tipo.',
        filtros: [],
    },
    {
        codigo: 'nomina',
        nombre: 'Nómina',
        ayuda: 'Nóminas cuyo periodo está dentro de las fechas elegidas: total, bonificaciones, descuentos y pendientes.',
        filtros: ['empleado'],
    },
    {
        codigo: 'asistencia',
        nombre: 'Asistencia',
        ayuda: 'Asistencia del personal en el periodo, por estado.',
        filtros: ['empleado'],
    },
    {
        codigo: 'caja',
        nombre: 'Caja',
        ayuda: 'Cajas abiertas en el periodo: efectivo esperado y diferencia en el cierre.',
        filtros: [],
    },
];

export const METRICAS: Record<string, { nombre: string; formato: Formato }> = {
     // ventas
    numero_ventas: { nombre: 'Número de ventas', formato: 'cantidad' },
    total_ventas: { nombre: 'Total vendido', formato: 'dinero' },
    ganancia_estimada: { nombre: 'Ganancia estimada', formato: 'dinero' },
    producto_mas_vendido: { nombre: 'Productos más vendidos', formato: 'unidades' },
    // inventario
    total_productos: { nombre: 'Productos activos', formato: 'cantidad' },
    valor_inventario: { nombre: 'Valor del inventario', formato: 'dinero' },
    productos_stock_bajo: { nombre: 'Productos con stock bajo', formato: 'cantidad' },
    stock_bajo: { nombre: 'Detalle de stock bajo', formato: 'unidades' },
    // fiado
    creditos_otorgados: { nombre: 'Créditos otorgados', formato: 'dinero' },
    abonos_recibidos: { nombre: 'Abonos recibidos', formato: 'dinero' },
    cartera_pendiente: { nombre: 'Cartera pendiente', formato: 'dinero' },
    cartera_vencida: { nombre: 'Cartera vencida', formato: 'dinero' },
    mayor_deudor: { nombre: 'Mayores deudores', formato: 'dinero' },
    // compras
    numero_compras: { nombre: 'Número de compras', formato: 'cantidad' },
    total_compras: { nombre: 'Total comprado', formato: 'dinero' },
    deuda_proveedores: { nombre: 'Deuda con proveedores', formato: 'dinero' },
    // gastos
    total_gastos: { nombre: 'Total de gastos', formato: 'dinero' },
    gasto_por_tipo: { nombre: 'Gastos por tipo', formato: 'dinero' },
    // nómina
    total_nomina: { nombre: 'Total de nómina', formato: 'dinero' },
    total_bonificaciones: { nombre: 'Bonificaciones', formato: 'dinero' },
    total_descuentos: { nombre: 'Descuentos', formato: 'dinero' },
    nominas_pendientes: { nombre: 'Nóminas pendientes de pago', formato: 'cantidad' },
    // asistencia
    total_registros: { nombre: 'Registros de asistencia', formato: 'cantidad' },
    asistencia_por_estado: { nombre: 'Asistencia por estado', formato: 'cantidad' },
    // caja
    numero_cajas: { nombre: 'Cajas del periodo', formato: 'cantidad' },
    saldo_esperado: { nombre: 'Efectivo esperado por caja', formato: 'dinero' },
    diferencia_cierre: { nombre: 'Diferencia en el cierre (negativo = faltante)', formato: 'dinero' },
};

export function infoMetrica(codigo: string): { nombre: string; formato: Formato } {
    return METRICAS[codigo] ?? { nombre: codigo.replace(/_/g, ' '), formato: 'cantidad' };
}

const enteros = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
const decimales = new Intl.NumberFormat('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function formatear(valor: string | number, formato: Formato): string {
    const n = Number(valor);
    if (formato === 'dinero') return peso(n);
    const texto = enteros.format(n);
    return formato === 'unidades' ? `${texto} uds` : texto;
}

export function porcentaje(valor: string | number | null | undefined): string {
    return valor === null || valor === undefined ? '' : `${decimales.format(Number(valor))} %`;
}