from django.contrib import admin
from .models import Compra, DetalleCompra, Gasto, PagoCompra

admin.site.register(Compra)
admin.site.register(DetalleCompra)
admin.site.register(PagoCompra)
admin.site.register(Gasto)