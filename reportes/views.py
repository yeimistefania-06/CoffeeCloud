from rest_framework import viewsets

from .models import Reporte, Estadistica
from .serializers import (
    ReporteSerializer, ReporteListaSerializer, EstadisticaSerializer,
)


class ReporteViewSet(viewsets.ModelViewSet):
    queryset = (Reporte.objects
                .select_related('usuario', 'cliente', 'empleado', 'producto', 'proveedor')
                .order_by('-fecha_generacion', '-id'))
    serializer_class = ReporteSerializer
    # un reporte no se edita: se genera uno nuevo o se borra
    http_method_names = ['get', 'post', 'delete', 'head', 'options']

    def get_queryset(self):
        qs = super().get_queryset()
        if self.action != 'list':
            qs = qs.prefetch_related('estadisticas')
        return qs

    def get_serializer_class(self):
        return ReporteListaSerializer if self.action == 'list' else ReporteSerializer

    def perform_create(self, serializer):
        serializer.save(usuario=self.request.user)


class EstadisticaViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Estadistica.objects.all()
    serializer_class = EstadisticaSerializer