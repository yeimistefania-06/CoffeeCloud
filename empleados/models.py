from django.conf import settings
from django.db import models
from django.utils import timezone


class Empleado(models.Model):
    usuario = models.OneToOneField(
        settings.AUTH_USER_MODEL, null=True, blank=True,
        on_delete=models.SET_NULL, related_name='empleado',
    )  # no todo empleado tiene acceso al sistema
    nombre = models.CharField(max_length=100)
    documento = models.CharField(max_length=30, unique=True)
    telefono = models.CharField(max_length=20, blank=True)
    cargo = models.CharField(max_length=60, blank=True)
    salario_base = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    fecha_ingreso = models.DateField()
    estado = models.BooleanField(default=True)

    def __str__(self):
        return self.nombre


class Horario(models.Model):
    DIAS = [
        ('lunes', 'Lunes'), ('martes', 'Martes'), ('miercoles', 'Miércoles'),
        ('jueves', 'Jueves'), ('viernes', 'Viernes'), ('sabado', 'Sábado'),
        ('domingo', 'Domingo'),
    ]

    empleado = models.ForeignKey(Empleado, on_delete=models.CASCADE, related_name='horarios')
    dia = models.CharField(max_length=10, choices=DIAS)
    hora_entrada = models.TimeField()
    hora_salida = models.TimeField()

    class Meta:
        unique_together = ('empleado', 'dia')

    def __str__(self):
        return f"{self.empleado} - {self.dia}"


class Asistencia(models.Model):
    ESTADOS = [
        ('presente', 'Presente'), ('tarde', 'Tarde'),
        ('ausente', 'Ausente'), ('permiso', 'Permiso'),
    ]

    empleado = models.ForeignKey(Empleado, on_delete=models.CASCADE, related_name='asistencias')
    fecha = models.DateField(default=timezone.localdate)
    hora_entrada = models.TimeField(null=True, blank=True)
    hora_salida = models.TimeField(null=True, blank=True)
    estado = models.CharField(max_length=10, choices=ESTADOS, default='presente')
    observacion = models.CharField(max_length=200, blank=True)

    class Meta:
        unique_together = ('empleado', 'fecha')  # una asistencia por empleado y día

    def __str__(self):
        return f"{self.empleado} - {self.fecha} ({self.estado})"


class Nomina(models.Model):
    ESTADOS = [('pendiente', 'Pendiente'), ('pagada', 'Pagada'), ('anulada', 'Anulada')]

    empleado = models.ForeignKey(Empleado, on_delete=models.PROTECT, related_name='nominas')
    periodo_inicio = models.DateField()
    periodo_fin = models.DateField()
    salario_base = models.DecimalField(max_digits=12, decimal_places=2)
    total_bonificaciones = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_descuentos = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    salario_neto = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    estado = models.CharField(max_length=10, choices=ESTADOS, default='pendiente')

    def __str__(self):
        return f"Nómina #{self.pk} - {self.empleado} ({self.periodo_inicio} a {self.periodo_fin})"


class Bonificacion(models.Model):
    nomina = models.ForeignKey(Nomina, on_delete=models.CASCADE, related_name='bonificaciones')
    tipo = models.CharField(max_length=60)  # horas extra, comisión, transporte...
    valor = models.DecimalField(max_digits=12, decimal_places=2)
    descripcion = models.CharField(max_length=200, blank=True)

    def __str__(self):
        return f"{self.tipo}: {self.valor}"


class DescuentoNomina(models.Model):
    nomina = models.ForeignKey(Nomina, on_delete=models.CASCADE, related_name='descuentos')
    tipo = models.CharField(max_length=60)  # salud, pensión, préstamo, falta...
    valor = models.DecimalField(max_digits=12, decimal_places=2)
    descripcion = models.CharField(max_length=200, blank=True)

    def __str__(self):
        return f"{self.tipo}: {self.valor}"


class PagoNomina(models.Model):
    ESTADOS = [('pagado', 'Pagado'), ('anulado', 'Anulado')]

    nomina = models.ForeignKey(Nomina, on_delete=models.PROTECT, related_name='pagos')
    metodo_pago = models.ForeignKey('ventas.MetodoPago', on_delete=models.PROTECT)
    referencia = models.CharField(max_length=60, blank=True)
    fecha_pago = models.DateTimeField(default=timezone.now)
    valor_pagado = models.DecimalField(max_digits=12, decimal_places=2)
    estado = models.CharField(max_length=10, choices=ESTADOS, default='pagado')
    observacion = models.CharField(max_length=200, blank=True)

    def __str__(self):
        return f"Pago #{self.pk} - {self.valor_pagado}"