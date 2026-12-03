from decimal import Decimal

from django.db.models import DecimalField, ExpressionWrapper, F, Sum
from django.utils import timezone

from clientes.models import Abono, Credito
from compras.models import Compra, Gasto
from empleados.models import Asistencia, Nomina
from inventario.models import Producto
from ventas.models import Caja, DetalleVenta, Venta
from ventas.services import resumen_caja

CERO = Decimal('0')
DINERO = DecimalField(max_digits=16, decimal_places=2)


def _suma(queryset, campo):
    """Suma un campo; devuelve 0 si no hay registros."""
    return queryset.aggregate(t=Sum(campo))['t'] or CERO


def _pct(parte, total):
    """Porcentaje con dos decimales; None si el total es cero."""
    if not total:
        return None
    return round(Decimal(parte) / Decimal(total) * 100, 2)


def _est(metrica, valor, etiqueta='', porcentaje=None, descripcion=''):
    return {
        'metrica': metrica,
        'etiqueta': etiqueta,
        'valor': Decimal(valor),
        'porcentaje': porcentaje,
        'descripcion': descripcion,
    }


def reporte_ventas(r):
    ventas = (Venta.objects
              .filter(fecha__date__range=(r.fecha_inicio, r.fecha_fin))
              .exclude(estado='anulada'))
    if r.cliente_id:
        ventas = ventas.filter(cliente_id=r.cliente_id)

    detalles = DetalleVenta.objects.filter(venta__in=ventas)
    if r.producto_id:
        detalles = detalles.filter(producto_id=r.producto_id)
        total = _suma(detalles, 'subtotal')
        numero = detalles.values('venta').distinct().count()
    else:
        total = _suma(ventas, 'total')
        numero = ventas.count()

    ganancia = detalles.aggregate(g=Sum(ExpressionWrapper(
        (F('precio_unitario') - F('producto__precio_compra')) * F('cantidad') - F('descuento'),
        output_field=DINERO,
    )))['g'] or CERO

    salida = [
        _est('numero_ventas', numero),
        _est('total_ventas', total),
        _est('ganancia_estimada', ganancia, porcentaje=_pct(ganancia, total),
             descripcion='Usa el precio de compra actual de cada producto'),
    ]
    top = (detalles.values('producto__nombre')
           .annotate(u=Sum('cantidad')).order_by('-u')[:5])
    for fila in top:
        salida.append(_est('producto_mas_vendido', fila['u'], fila['producto__nombre'],
                           descripcion='Unidades vendidas'))
    return salida


def reporte_inventario(r):
    # foto del inventario al momento de generar el reporte
    productos = Producto.objects.filter(estado=True)
    if r.producto_id:
        productos = productos.filter(pk=r.producto_id)

    valor = productos.aggregate(v=Sum(ExpressionWrapper(
        F('stock_actual') * F('precio_compra'), output_field=DINERO,
    )))['v'] or CERO
    bajos = productos.filter(stock_actual__lte=F('stock_minimo')).order_by('stock_actual')

    salida = [
        _est('total_productos', productos.count()),
        _est('valor_inventario', valor, descripcion='Stock actual por precio de compra'),
        _est('productos_stock_bajo', bajos.count()),
    ]
    for p in bajos[:20]:
        salida.append(_est('stock_bajo', p.stock_actual, p.nombre,
                           descripcion=f'Stock mínimo: {p.stock_minimo}'))
    return salida


def reporte_fiado(r):
    rango = (r.fecha_inicio, r.fecha_fin)
    creditos = Credito.objects.exclude(estado='anulado')
    abonos = Abono.objects.filter(fecha__date__range=rango)
    if r.cliente_id:
        creditos = creditos.filter(cliente_id=r.cliente_id)
        abonos = abonos.filter(credito__cliente_id=r.cliente_id)

    otorgados = creditos.filter(fecha__date__range=rango)
    abiertos = creditos.filter(saldo__gt=0)
    vencidos = abiertos.filter(fecha_vencimiento__lt=timezone.localdate())
    pendiente = _suma(abiertos, 'saldo')
    vencida = _suma(vencidos, 'saldo')

    salida = [
        _est('creditos_otorgados', _suma(otorgados, 'monto'),
             descripcion=f'{otorgados.count()} créditos en el periodo'),
        _est('abonos_recibidos', _suma(abonos, 'monto'),
             descripcion=f'{abonos.count()} abonos en el periodo'),
        _est('cartera_pendiente', pendiente, descripcion='Saldo total pendiente a hoy'),
        _est('cartera_vencida', vencida, porcentaje=_pct(vencida, pendiente),
             descripcion=f'{vencidos.count()} créditos con fecha de vencimiento pasada'),
    ]
    deudores = (abiertos.values('cliente__nombre')
                .annotate(s=Sum('saldo')).order_by('-s')[:5])
    for fila in deudores:
        salida.append(_est('mayor_deudor', fila['s'], fila['cliente__nombre']))
    return salida


def reporte_compras(r):
    compras = (Compra.objects
               .filter(fecha__date__range=(r.fecha_inicio, r.fecha_fin))
               .exclude(estado='anulada'))
    if r.proveedor_id:
        compras = compras.filter(proveedor_id=r.proveedor_id)

    return [
        _est('numero_compras', compras.count()),
        _est('total_compras', _suma(compras, 'total')),
        _est('deuda_proveedores', _suma(compras, 'deuda'),
             descripcion='Compras pendientes de pago en el periodo'),
    ]


def reporte_gastos(r):
    gastos = Gasto.objects.filter(fecha__date__range=(r.fecha_inicio, r.fecha_fin))
    total = _suma(gastos, 'valor')

    salida = [_est('total_gastos', total, descripcion=f'{gastos.count()} gastos')]
    por_tipo = gastos.values('tipo_gasto').annotate(s=Sum('valor')).order_by('-s')
    for fila in por_tipo:
        salida.append(_est('gasto_por_tipo', fila['s'], fila['tipo_gasto'],
                           porcentaje=_pct(fila['s'], total)))
    return salida


def reporte_nomina(r):
    nominas = (Nomina.objects
               .filter(periodo_inicio__gte=r.fecha_inicio, periodo_fin__lte=r.fecha_fin)
               .exclude(estado='anulada'))
    if r.empleado_id:
        nominas = nominas.filter(empleado_id=r.empleado_id)

    return [
        _est('total_nomina', _suma(nominas, 'salario_neto'),
             descripcion=f'{nominas.count()} nóminas'),
        _est('total_bonificaciones', _suma(nominas, 'total_bonificaciones')),
        _est('total_descuentos', _suma(nominas, 'total_descuentos')),
        _est('nominas_pendientes', nominas.filter(estado='pendiente').count(),
             descripcion='Nóminas aún sin pagar'),
    ]


def reporte_asistencia(r):
    asistencias = Asistencia.objects.filter(fecha__range=(r.fecha_inicio, r.fecha_fin))
    if r.empleado_id:
        asistencias = asistencias.filter(empleado_id=r.empleado_id)

    total = asistencias.count()
    salida = [_est('total_registros', total)]
    for codigo, nombre in Asistencia.ESTADOS:
        n = asistencias.filter(estado=codigo).count()
        salida.append(_est('asistencia_por_estado', n, nombre, porcentaje=_pct(n, total)))
    return salida


def reporte_caja(r):
    cajas = Caja.objects.filter(
        fecha_apertura__date__range=(r.fecha_inicio, r.fecha_fin)
    ).order_by('fecha_apertura')

    salida = [_est('numero_cajas', cajas.count())]
    for c in cajas:
        res = resumen_caja(c)
        etiqueta = f'Caja #{c.pk}'
        salida.append(_est(
            'saldo_esperado', res['saldo_esperado'], etiqueta,
            descripcion=(f"Inicial {res['saldo_inicial']} + ventas en efectivo {res['ventas_efectivo']} "
                         f"+ abonos {res['abonos_efectivo']} - gastos {res['gastos']} "
                         f"- pagos a proveedores {res['pagos_proveedores']} "
                         f"+ traslados {res['traslados_efectivo']}")))
        if c.saldo_final is not None:
            salida.append(_est(
                'diferencia_cierre', c.saldo_final - res['saldo_esperado'], etiqueta,
                descripcion='Contado menos esperado; negativo = faltante'))
    return salida


GENERADORES = {
    'ventas': reporte_ventas,
    'inventario': reporte_inventario,
    'fiado': reporte_fiado,
    'compras': reporte_compras,
    'gastos': reporte_gastos,
    'nomina': reporte_nomina,
    'asistencia': reporte_asistencia,
    'caja': reporte_caja,
}