from datetime import date
from decimal import Decimal

from django.db import transaction
from django.db.models import F, Sum
from django.utils import timezone
from rest_framework.serializers import ValidationError

from clientes.models import Abono
from compras.models import Gasto, PagoCompra
from empleados.models import PagoNomina
from inventario.models import Producto
from .models import Caja, MetodoPago, MovimientoCuenta, Venta

CERO = Decimal('0')


def _suma(queryset, campo):
    return queryset.aggregate(t=Sum(campo))['t'] or CERO


def caja_abierta_de(usuario):
    """La caja abierta del usuario, o None."""
    return (Caja.objects.filter(usuario=usuario, estado='abierta')
            .order_by('-fecha_apertura').first())


def metodo_fiado():
    """Método interno que se asigna a las ventas a crédito. Se crea solo si no existe."""
    metodo = (MetodoPago.objects.filter(es_credito=True).order_by('pk').first()
                or MetodoPago.objects.filter(nombre__iexact='Fiado').first())
    if metodo is None:
        return MetodoPago.objects.create(
            nombre='Fiado', es_credito=True, es_efectivo=False,
            requiere_referencia=False, descripcion='Venta a crédito')
    if not metodo.es_credito:
        metodo.es_credito = True
        metodo.save(update_fields=['es_credito'])
    return metodo


def referencia_en_uso(metodo, referencia, entrada=True):
    """True si esa referencia ya se registró con ese método.
    entrada=True revisa ingresos (ventas y abonos); False revisa egresos."""
    if entrada:
        return (Venta.objects.filter(metodo_pago=metodo, referencia_pago__iexact=referencia).exists()
                or Abono.objects.filter(metodo_pago=metodo, referencia__iexact=referencia).exists())
    return (PagoCompra.objects.filter(metodo_pago=metodo, referencia__iexact=referencia).exists()
            or Gasto.objects.filter(metodo_pago=metodo, referencia__iexact=referencia).exists()
            or PagoNomina.objects.filter(metodo_pago=metodo, referencia__iexact=referencia).exists())


def validar_referencia(metodo, referencia, entrada=True):
    """Rechaza el método de crédito, exige la referencia si el método la pide
    y evita registrarla dos veces."""
    if metodo.es_credito:
        raise ValidationError('«Fiado» no es una forma de pago: elija efectivo o una transferencia.')
    referencia = (referencia or '').strip()
    if metodo.requiere_referencia and not referencia:
        raise ValidationError(
            f'El método "{metodo.nombre}" exige el número de referencia de la transferencia.')
    if referencia and referencia_en_uso(metodo, referencia, entrada):
        raise ValidationError(
            f'La referencia "{referencia}" ya fue registrada con {metodo.nombre}.')
    return referencia


def _nueva_fila(id_metodo, nombre, es_efectivo):
    return {
        'metodo_id': id_metodo,
        'metodo': nombre,
        'es_efectivo': es_efectivo,
        'tipo': 'efectivo' if es_efectivo else 'transferencia',
        'ventas': CERO, 'abonos': CERO, 'aportes_fondos': CERO,
        'pagos_proveedores': CERO, 'gastos': CERO, 'pagos_nomina': CERO,
        'retiros_fondos': CERO,
        'traslados_recibidos': CERO, 'traslados_enviados': CERO,
    }


def _fila_de(filas, metodo):
    return filas.setdefault(metodo.pk, _nueva_fila(metodo.pk, metodo.nombre, metodo.es_efectivo))


def _acumular(filas, queryset, monto, clave, base):
    """Suma `monto` por método de pago dentro de `filas`.
    Un movimiento sin método (gastos antiguos) se considera efectivo."""
    agrupado = (queryset
                .values('metodo_pago_id', 'metodo_pago__nombre', 'metodo_pago__es_efectivo')
                .annotate(t=Sum(monto)))
    for f in agrupado:
        if f['metodo_pago_id'] is None:
            id_m, nombre, es_ef = (base.pk, base.nombre, True) if base else (0, 'Efectivo', True)
        else:
            id_m = f['metodo_pago_id']
            nombre = f['metodo_pago__nombre']
            es_ef = f['metodo_pago__es_efectivo']
        fila = filas.setdefault(id_m, _nueva_fila(id_m, nombre, es_ef))
        fila[clave] += f['t']


def _acumular_movimientos(filas, queryset):
    """Retiros, ingresos de fondos y traslados sobre cada cuenta."""
    for m in queryset.select_related('cuenta_origen', 'cuenta_destino'):
        if m.cuenta_origen_id:
            clave = 'retiros_fondos' if m.tipo == 'retiro' else 'traslados_enviados'
            _fila_de(filas, m.cuenta_origen)[clave] += m.monto
        if m.cuenta_destino_id:
            clave = 'aportes_fondos' if m.tipo == 'aporte' else 'traslados_recibidos'
            _fila_de(filas, m.cuenta_destino)[clave] += m.monto


def _consolidar(filas):
    """Entradas, salidas, traslados y neto por cuenta, y totales por tipo y general."""
    grupo_de = {'efectivo': 'efectivo', 'transferencia': 'transferencias'}
    totales = {k: {'entradas': CERO, 'salidas': CERO, 'traslados': CERO, 'neto': CERO}
                for k in ('efectivo', 'transferencias')}

    cuentas = sorted(filas.values(), key=lambda f: (not f['es_efectivo'], f['metodo']))
    for f in cuentas:
        f['entradas'] = f['ventas'] + f['abonos'] + f['aportes_fondos']
        f['salidas'] = (f['pagos_proveedores'] + f['gastos'] + f['pagos_nomina']
                        + f['retiros_fondos'])
        f['traslados'] = f['traslados_recibidos'] - f['traslados_enviados']
        f['neto'] = f['entradas'] - f['salidas'] + f['traslados']
        grupo = totales[grupo_de[f['tipo']]]
        for k in ('entradas', 'salidas', 'traslados', 'neto'):
            grupo[k] += f[k]

    totales['general'] = {
        k: totales['efectivo'][k] + totales['transferencias'][k]
        for k in ('entradas', 'salidas', 'traslados', 'neto')
    }  # los traslados se compensan: el general solo cambia con ventas, gastos, retiros e ingresos
    return cuentas, totales


def resumen_caja(caja):
    """Saldo esperado en efectivo, más el desglose por cuenta y los totales."""
    base = MetodoPago.objects.filter(es_efectivo=True).order_by('pk').first()
    filas = {}
    _acumular(filas, Venta.objects.filter(caja=caja, estado='pagada'), 'total', 'ventas', base)
    _acumular(filas, Abono.objects.filter(caja=caja), 'monto', 'abonos', base)
    _acumular(filas, PagoCompra.objects.filter(caja=caja), 'monto', 'pagos_proveedores', base)
    _acumular(filas, Gasto.objects.filter(caja=caja), 'valor', 'gastos', base)
    _acumular_movimientos(filas, MovimientoCuenta.objects.filter(caja=caja))
    cuentas, totales = _consolidar(filas)

    efectivo = [f for f in cuentas if f['es_efectivo']]

    def suma(clave):
        return sum((f[clave] for f in efectivo), CERO)

    return {
        'caja': caja.pk,
        'estado': caja.estado,
        'saldo_inicial': caja.saldo_inicial,
        'ventas_efectivo': suma('ventas'),
        'abonos_efectivo': suma('abonos'),
        'gastos': suma('gastos'),
        'pagos_proveedores': suma('pagos_proveedores'),
        'traslados_efectivo': suma('traslados'),
        'saldo_esperado': caja.saldo_inicial + totales['efectivo']['neto'],
        # informativos: no entran al cajón
        'neto_otros_metodos': totales['transferencias']['neto'],
        'ventas_a_credito': _suma(Venta.objects.filter(caja=caja, estado='credito'), 'total'),
        'totales': totales,
        'por_metodo': cuentas,
    }


def resumen_cuentas(desde, hasta):
    """Movimientos de todas las cuentas en un rango de fechas, sin depender de la caja.
    Incluye pagos de nómina, retiros e ingresos de fondos y traslados."""
    rango = (desde, hasta)
    base = MetodoPago.objects.filter(es_efectivo=True).order_by('pk').first()
    filas = {}
    _acumular(filas, Venta.objects.filter(estado='pagada', fecha__date__range=rango),
                'total', 'ventas', base)
    _acumular(filas, Abono.objects.filter(fecha__date__range=rango),
                'monto', 'abonos', base)
    _acumular(filas, PagoCompra.objects.filter(fecha__date__range=rango),
                'monto', 'pagos_proveedores', base)
    _acumular(filas, Gasto.objects.filter(fecha__date__range=rango),
                'valor', 'gastos', base)
    _acumular(filas, PagoNomina.objects.filter(estado='pagado', fecha_pago__date__range=rango),
                'valor_pagado', 'pagos_nomina', base)
    _acumular_movimientos(filas, MovimientoCuenta.objects.filter(fecha__date__range=rango))
    cuentas, totales = _consolidar(filas)
    return {
        'desde': desde,
        'hasta': hasta,
        'retiros_de_fondos': sum((c['retiros_fondos'] for c in cuentas), CERO),
        'ingresos_de_fondos': sum((c['aportes_fondos'] for c in cuentas), CERO),
        'totales': totales,
        'cuentas': cuentas,
    }


def saldos_cuentas():
    """Cuánto debería haber hoy en cada cuenta de transferencia:
    saldo inicial + todos sus movimientos desde que se usa el sistema."""
    datos = resumen_cuentas(date(2000, 1, 1), timezone.localdate())
    por_id = {c['metodo_id']: c for c in datos['cuentas']}
    saldos = []
    for m in MetodoPago.objects.filter(es_efectivo=False, es_credito=False).order_by('nombre'):
        fila = por_id.get(m.pk)
        neto = fila['neto'] if fila else CERO
        saldos.append({
            'cuenta': m.nombre,
            'activa': m.estado,
            'saldo_inicial': m.saldo_inicial,
            'movimientos_netos': neto,
            'saldo': m.saldo_inicial + neto,
        })
    return saldos


def saldo_disponible(cuenta, caja=None):
    """Cuánto hay hoy en una cuenta. Efectivo: saldo esperado de la caja.
    Transferencia: saldo calculado (saldo inicial + movimientos)."""
    if cuenta.es_efectivo:
        return resumen_caja(caja)['saldo_esperado'] if caja else CERO
    for s in saldos_cuentas():
        if s['cuenta'] == cuenta.nombre:
            return s['saldo']
    return CERO


@transaction.atomic
def anular_venta(venta, usuario, motivo):
    venta = Venta.objects.select_for_update().get(pk=venta.pk)

    if venta.estado == 'anulada':
        raise ValidationError('La venta ya está anulada.')
    if venta.caja.estado != 'abierta':
        raise ValidationError('La caja de esta venta ya está cerrada; no se puede anular.')

    credito = getattr(venta, 'credito', None)
    if credito:
        if credito.abonos.exists():
            raise ValidationError(
                'El crédito de esta venta ya tiene abonos. Resuélvalos antes de anular.')
        if credito.acuerdos.filter(estado='activo').exists():
            raise ValidationError('El crédito tiene un acuerdo de pago activo.')
        credito.estado = 'anulado'
        credito.saldo = CERO
        credito.save(update_fields=['estado', 'saldo'])

    for d in venta.detalles.all():
        Producto.objects.filter(pk=d.producto_id).update(
            stock_actual=F('stock_actual') + d.cantidad)

    venta.estado = 'anulada'
    venta.motivo_anulacion = motivo
    venta.fecha_anulacion = timezone.now()
    venta.anulada_por = usuario
    venta.save(update_fields=['estado', 'motivo_anulacion', 'fecha_anulacion', 'anulada_por'])
    return venta