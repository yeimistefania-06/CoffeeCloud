from django.contrib import admin
from .models import Compra, DetalleCompra, Gasto

admin.site.register(Compra)
admin.site.register(DetalleCompra)
admin.site.register(Gasto)