from collections import Counter

from django.db import transaction
from django.db.models import F
from django.utils import timezone
from rest_framework.serializers import ValidationError

from inventario.models import Producto
from .models import Compra


@transaction.atomic
def anular_compra(compra, usuario, motivo):
    compra = Compra.objects.select_for_update().get(pk=compra.pk)

    if compra.estado == 'anulada':
        raise ValidationError('La compra ya está anulada.')
    if compra.pagos.exists():
        raise ValidationError('Esta compra ya tiene pagos registrados; no se puede anular.')

    # lo que la compra sumó al stock, por producto
    sumado = Counter()
    for d in compra.detalles.all():
        sumado[d.producto_id] += d.cantidad

    for producto in Producto.objects.select_for_update().filter(pk__in=sumado):
        if producto.stock_actual < sumado[producto.pk]:
            raise ValidationError(
                f'No se puede anular: de "{producto.nombre}" ya se vendieron unidades '
                f'(stock actual {producto.stock_actual}, la compra sumó {sumado[producto.pk]}).')

    for producto_id, cantidad in sumado.items():
        Producto.objects.filter(pk=producto_id).update(stock_actual=F('stock_actual') - cantidad)

    compra.estado = 'anulada'
    compra.deuda = 0
    compra.motivo_anulacion = motivo
    compra.fecha_anulacion = timezone.now()
    compra.anulada_por = usuario
    compra.save(update_fields=['estado', 'deuda', 'motivo_anulacion',
                                'fecha_anulacion', 'anulada_por'])
    return compra