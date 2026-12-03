from django.contrib import admin
from .models import MetodoPago, Caja, Venta, DetalleVenta, MovimientoCuenta

admin.site.register(MetodoPago)
admin.site.register(Caja)
admin.site.register(Venta)
admin.site.register(DetalleVenta)
admin.site.register(MovimientoCuenta)