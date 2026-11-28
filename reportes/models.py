from django.conf import settings
from django.db import models


class Reporte(models.Model):
    TIPOS = [
        ('ventas', 'Ventas'),
        ('inventario', 'Inventario'),
        ('fiado', 'Fiado'),
        ('compras', 'Compras'),
        ('gastos', 'Gastos'),
        ('nomina', 'Nómina'),
        ('asistencia', 'Asistencia'),
        ('caja', 'Caja'),
    ]

    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    nombre = models.CharField(max_length=100)
    tipo = models.CharField(max_length=20, choices=TIPOS)
    fecha_generacion = models.DateTimeField(auto_now_add=True)
    fecha_inicio = models.DateField()
    fecha_fin = models.DateField()

    # filtros opcionales
    cliente = models.ForeignKey('clientes.Cliente', null=True, blank=True, on_delete=models.SET_NULL)
    empleado = models.ForeignKey('empleados.Empleado', null=True, blank=True, on_delete=models.SET_NULL)
    producto = models.ForeignKey('inventario.Producto', null=True, blank=True, on_delete=models.SET_NULL)
    proveedor = models.ForeignKey('inventario.Proveedor', null=True, blank=True, on_delete=models.SET_NULL)

    descripcion = models.CharField(max_length=200, blank=True)

    def __str__(self):
        return f"{self.nombre} ({self.get_tipo_display()})"


class Estadistica(models.Model):
    reporte = models.ForeignKey(Reporte, on_delete=models.CASCADE, related_name='estadisticas')
    metrica = models.CharField(max_length=60)
    etiqueta = models.CharField(max_length=100, blank=True)
    valor = models.DecimalField(max_digits=14, decimal_places=2)
    porcentaje = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    fecha = models.DateTimeField(auto_now_add=True)
    descripcion = models.CharField(max_length=300, blank=True)

    def __str__(self):
        return f"{self.metrica}: {self.valor}"