from django.contrib import admin
from .models import (
    Empleado, Horario, Asistencia, Nomina,
    Bonificacion, DescuentoNomina, PagoNomina,
)

admin.site.register(Empleado)
admin.site.register(Horario)
admin.site.register(Asistencia)
admin.site.register(Nomina)
admin.site.register(Bonificacion)
admin.site.register(DescuentoNomina)
admin.site.register(PagoNomina)