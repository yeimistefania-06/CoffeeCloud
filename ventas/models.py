from django.conf import settings
from django.db import models
from django.utils import timezone


class MetodoPago(models.Model):
    nombre = models.CharField(max_length=50, unique=True)
    descripcion = models.CharField(max_length=150, blank=True)
    es_efectivo = models.BooleanField(
        default=False, help_text='Marcar si el dinero entra físicamente a la caja')
    es_credito = models.BooleanField(
        default=False, help_text='Uso interno: método que se asigna a las ventas a crédito (Fiado)')
    requiere_referencia = models.BooleanField(
        default=False, help_text='Marcar si se debe anotar el número de la transferencia o voucher')
    saldo_inicial = models.DecimalField(
        max_digits=14, decimal_places=2, default=0,
        help_text='Para cuentas de transferencia: lo que había en el banco el día que empezó a usar el sistema')
    estado = models.BooleanField(default=True)

    @property
    def tipo(self):
        if self.es_credito:
            return 'credito'
        return 'efectivo' if self.es_efectivo else 'transferencia'

    def __str__(self):
        return self.nombre


class Caja(models.Model):
    ESTADOS = [('abierta', 'Abierta'), ('cerrada', 'Cerrada')]

    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    fecha_apertura = models.DateTimeField(default=timezone.now)
    fecha_cierre = models.DateTimeField(null=True, blank=True)
    saldo_inicial = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    saldo_final = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    estado = models.CharField(max_length=10, choices=ESTADOS, default='abierta')

    def __str__(self):
        return f"Caja #{self.pk} ({self.estado})"


class Venta(models.Model):
    ESTADOS = [('pagada', 'Pagada'), ('credito', 'A crédito'), ('anulada', 'Anulada')]

    cliente = models.ForeignKey('clientes.Cliente', null=True, blank=True,
                                on_delete=models.PROTECT, related_name='ventas')
    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    caja = models.ForeignKey(Caja, on_delete=models.PROTECT, related_name='ventas')
    metodo_pago = models.ForeignKey(MetodoPago, on_delete=models.PROTECT)
    referencia_pago = models.CharField(max_length=60, blank=True)
    fecha = models.DateTimeField(default=timezone.now)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    descuento = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    estado = models.CharField(max_length=10, choices=ESTADOS, default='pagada')

    motivo_anulacion = models.CharField(max_length=200, blank=True)
    fecha_anulacion = models.DateTimeField(null=True, blank=True)
    anulada_por = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                    on_delete=models.PROTECT, related_name='ventas_anuladas')

    def __str__(self):
        return f"Venta #{self.pk} - {self.total}"


class DetalleVenta(models.Model):
    venta = models.ForeignKey(Venta, on_delete=models.CASCADE, related_name='detalles')
    producto = models.ForeignKey('inventario.Producto', on_delete=models.PROTECT)
    cantidad = models.PositiveIntegerField()
    precio_unitario = models.DecimalField(max_digits=12, decimal_places=2)
    descuento = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2)

    def __str__(self):
        return f"{self.producto} x {self.cantidad}"


class MovimientoCuenta(models.Model):
    TIPOS = [
        ('retiro', 'Retiro de fondos'),
        ('aporte', 'Ingreso de fondos'),
        ('traslado', 'Traslado entre cuentas'),
    ]

    tipo = models.CharField(max_length=20, choices=TIPOS)
    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    caja = models.ForeignKey(Caja, null=True, blank=True,
                                on_delete=models.PROTECT, related_name='movimientos')
    cuenta_origen = models.ForeignKey(MetodoPago, null=True, blank=True, on_delete=models.PROTECT,
                                        related_name='movimientos_salida')
    cuenta_destino = models.ForeignKey(MetodoPago, null=True, blank=True, on_delete=models.PROTECT,
                                        related_name='movimientos_entrada')
    monto = models.DecimalField(max_digits=12, decimal_places=2)
    motivo = models.CharField(max_length=200, blank=True, default='')
    referencia = models.CharField(max_length=60, blank=True)
    fecha = models.DateTimeField(default=timezone.now)
    observacion = models.CharField(max_length=200, blank=True)

    def __str__(self):
        return f"{self.get_tipo_display()} - {self.monto}"