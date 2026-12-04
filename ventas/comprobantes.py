from decimal import Decimal

from django.conf import settings
from django.db.models import Sum

CERO = Decimal('0')


def _negocio():
    return getattr(settings, 'NOMBRE_NEGOCIO', 'CoffeeCloud')


def _forma_pago(metodo, referencia):
    return {
        'metodo_pago': metodo.nombre if metodo else 'Efectivo',
        'referencia': referencia or '',
    }


def comprobante_venta(venta):
    credito = getattr(venta, 'credito', None)
    datos = {
        'negocio': _negocio(),
        'tipo': 'Comprobante de venta',
        'numero': f'V-{venta.pk:06d}',
        'fecha': venta.fecha,
        'estado': venta.estado,
        'cliente': venta.cliente.nombre if venta.cliente else 'Cliente general',
        'atendido_por': venta.usuario.get_username(),
        'lineas': [
            {'producto': d.producto.nombre, 'cantidad': d.cantidad,
                'precio_unitario': d.precio_unitario, 'descuento': d.descuento,
                'subtotal': d.subtotal}
            for d in venta.detalles.select_related('producto')
        ],
        'subtotal': venta.subtotal,
        'descuento': venta.descuento,
        'total': venta.total,
        **_forma_pago(venta.metodo_pago, venta.referencia_pago),
    }
    if credito:
        datos['saldo_pendiente'] = credito.saldo
        datos['fecha_vencimiento'] = credito.fecha_vencimiento
    if venta.estado == 'anulada':
        datos['motivo_anulacion'] = venta.motivo_anulacion
    return datos


def comprobante_abono(abono):
    credito = abono.credito
    pagado = credito.abonos.filter(pk__lte=abono.pk).aggregate(t=Sum('monto'))['t'] or CERO
    comp = getattr(abono, 'comprobante', None)
    return {
        'negocio': _negocio(),
        'tipo': 'Comprobante de abono',
        'numero': comp.numero_comprobante if comp else f'CP-{abono.pk:06d}',
        'fecha': abono.fecha,
        'estado': comp.estado if comp else 'vigente',
        'cliente': credito.cliente.nombre,
        'credito': credito.pk,
        'venta': credito.venta_id,
        'recibido_por': abono.usuario.get_username(),
        'valor_credito': credito.monto,
        'valor_abono': abono.monto,
        'saldo_despues_del_abono': credito.monto - pagado,
        **_forma_pago(abono.metodo_pago, abono.referencia),
        'observacion': abono.observacion,
    }


def comprobante_pago_compra(pago):
    compra = pago.compra
    pagado = compra.pagos.filter(pk__lte=pago.pk).aggregate(t=Sum('monto'))['t'] or CERO
    return {
        'negocio': _negocio(),
        'tipo': 'Comprobante de pago a proveedor',
        'numero': f'PC-{pago.pk:06d}',
        'fecha': pago.fecha,
        'proveedor': compra.proveedor.nombre,
        'compra': compra.pk,
        'pagado_por': pago.usuario.get_username(),
        'total_compra': compra.total,
        'valor_pago': pago.monto,
        'deuda_despues_del_pago': compra.total - pagado,
        **_forma_pago(pago.metodo_pago, pago.referencia),
        'observacion': pago.observacion,
    }


def comprobante_pago_nomina(pago):
    nomina = pago.nomina
    return {
        'negocio': _negocio(),
        'tipo': 'Comprobante de pago de nómina',
        'numero': f'PN-{pago.pk:06d}',
        'fecha': pago.fecha_pago,
        'estado': pago.estado,
        'empleado': nomina.empleado.nombre,
        'documento': nomina.empleado.documento,
        'periodo': f'{nomina.periodo_inicio} a {nomina.periodo_fin}',
        'salario_base': nomina.salario_base,
        'bonificaciones': nomina.total_bonificaciones,
        'descuentos': nomina.total_descuentos,
        'salario_neto': nomina.salario_neto,
        'valor_pagado': pago.valor_pagado,
        **_forma_pago(pago.metodo_pago, pago.referencia),
        'observacion': pago.observacion,
    }


def comprobante_movimiento(mov):
    titulos = {
        'retiro': 'Comprobante de retiro de fondos',
        'aporte': 'Comprobante de ingreso de fondos',
        'traslado': 'Comprobante de traslado entre cuentas',
    }
    return {
        'negocio': _negocio(),
        'tipo': titulos[mov.tipo],
        'numero': f'MC-{mov.pk:06d}',
        'fecha': mov.fecha,
        'registrado_por': mov.usuario.get_username(),
        'cuenta_origen': mov.cuenta_origen.nombre if mov.cuenta_origen else '',
        'cuenta_destino': mov.cuenta_destino.nombre if mov.cuenta_destino else '',
        'monto': mov.monto,
        'motivo': mov.motivo,
        'referencia': mov.referencia,
        'observacion': mov.observacion,
    }