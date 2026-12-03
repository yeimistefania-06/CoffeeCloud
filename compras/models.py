from django.conf import settings
from django.db import models
from django.utils import timezone


class Compra(models.Model):
    ESTADOS = [('pagada', 'Pagada'), ('pendiente', 'Pendiente'), ('anulada', 'Anulada')]

    proveedor = models.ForeignKey('inventario.Proveedor', on_delete=models.PROTECT, related_name='compras')
    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    fecha = models.DateTimeField(default=timezone.now)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    deuda = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    estado = models.CharField(max_length=10, choices=ESTADOS, default='pagada')

    motivo_anulacion = models.CharField(max_length=200, blank=True)
    fecha_anulacion = models.DateTimeField(null=True, blank=True)
    anulada_por = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                    on_delete=models.PROTECT, related_name='compras_anuladas')

    def __str__(self):
        return f"Compra #{self.pk} - {self.proveedor}"


class DetalleCompra(models.Model):
    compra = models.ForeignKey(Compra, on_delete=models.CASCADE, related_name='detalles')
    producto = models.ForeignKey('inventario.Producto', on_delete=models.PROTECT)
    cantidad = models.PositiveIntegerField()
    precio_unitario = models.DecimalField(max_digits=12, decimal_places=2)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2)

    def __str__(self):
        return f"{self.producto} x {self.cantidad}"


class PagoCompra(models.Model):
    compra = models.ForeignKey(Compra, on_delete=models.PROTECT, related_name='pagos')
    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    metodo_pago = models.ForeignKey('ventas.MetodoPago', on_delete=models.PROTECT)
    referencia = models.CharField(max_length=60, blank=True)
    caja = models.ForeignKey('ventas.Caja', null=True, blank=True, on_delete=models.PROTECT)
    fecha = models.DateTimeField(default=timezone.now)
    monto = models.DecimalField(max_digits=12, decimal_places=2)
    observacion = models.CharField(max_length=200, blank=True)

    def __str__(self):
        return f"Pago #{self.pk} - compra {self.compra_id} - {self.monto}"


class Gasto(models.Model):
    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    caja = models.ForeignKey('ventas.Caja', null=True, blank=True, on_delete=models.SET_NULL)
    metodo_pago = models.ForeignKey(
        'ventas.MetodoPago', null=True, blank=True, on_delete=models.PROTECT,
        help_text='Si se deja vacío se asume efectivo')
    referencia = models.CharField(max_length=60, blank=True)
    tipo_gasto = models.CharField(max_length=60)
    valor = models.DecimalField(max_digits=12, decimal_places=2)
    fecha = models.DateTimeField(default=timezone.now)
    descripcion = models.CharField(max_length=200, blank=True)

    def __str__(self):
        return f"{self.tipo_gasto} - {self.valor}"