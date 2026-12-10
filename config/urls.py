from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api-auth/', include('rest_framework.urls')),
    path('api/clientes/', include('clientes.urls')),
    path('api/ventas/', include('ventas.urls')),
    
    path('api/compras/', include('compras.urls')),
    path('api/empleados/', include('empleados.urls')),
    path('api/reportes/', include('reportes.urls')),
    path('api/inventario/', include('inventario.urls')),
    path('api/auth/', include('seguridad.urls')),


]
