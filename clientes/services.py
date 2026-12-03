from datetime import timedelta
from decimal import Decimal

from django.db.models import Sum
from django.utils import timezone

from .models import Abono, Credito, EstadoCuenta

CERO = Decimal('0')


def _suma(queryset, campo):
    return queryset.aggregate(t=Sum(campo))['t'] or CERO


def periodo_por_defecto(cliente, hasta):
    """Desde el día siguiente al corte anterior; si no hay, desde el primer crédito."""
    ultimo = (EstadoCuenta.objects.filter(cliente=cliente, fecha_corte__lt=hasta)
              .order_by('-fecha_corte').first())
    if ultimo:
        return ultimo.fecha_corte + timedelta(days=1)
    primera = (Credito.objects.filter(cliente=cliente)
               .order_by('fecha').values_list('fecha', flat=True).first())
    return timezone.localtime(primera).date() if primera else hasta


def calcular_estado_cuenta(cliente, desde, hasta):
    creditos = Credito.objects.filter(cliente=cliente).exclude(estado='anulado')
    abonos = Abono.objects.filter(credito__cliente=cliente).exclude(credito__estado='anulado')

    saldo_anterior = (_suma(creditos.filter(fecha__date__lt=desde), 'monto')
                      - _suma(abonos.filter(fecha__date__lt=desde), 'monto'))
    creditos_periodo = creditos.filter(fecha__date__range=(desde, hasta))
    abonos_periodo = abonos.filter(fecha__date__range=(desde, hasta))
    total_creditos = _suma(creditos_periodo, 'monto')
    total_abonos = _suma(abonos_periodo, 'monto')

    movimientos = [
        {'fecha': c.fecha, 'tipo': 'credito', 'referencia': f'Venta #{c.venta_id}', 'valor': c.monto}
        for c in creditos_periodo
    ] + [
        {'fecha': a.fecha, 'tipo': 'abono', 'referencia': f'Abono #{a.pk}', 'valor': a.monto}
        for a in abonos_periodo
    ]
    movimientos.sort(key=lambda m: m['fecha'])

    return {
        'cliente': cliente.nombre,
        'desde': desde,
        'hasta': hasta,
        'saldo_anterior': saldo_anterior,
        'total_creditos': total_creditos,
        'total_abonos': total_abonos,
        'saldo_actual': saldo_anterior + total_creditos - total_abonos,
        'movimientos': movimientos,
    }