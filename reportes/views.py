from rest_framework import viewsets

from .models import Reporte, Estadistica
from .serializers import ReporteSerializer, EstadisticaSerializer


class ReporteViewSet(viewsets.ModelViewSet):
    queryset = Reporte.objects.prefetch_related('estadisticas').all()
    serializer_class = ReporteSerializer
    # un reporte no se edita: se genera uno nuevo o se borra
    http_method_names = ['get', 'post', 'delete', 'head', 'options']

    def perform_create(self, serializer):
        serializer.save(usuario=self.request.user)


class EstadisticaViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Estadistica.objects.all()
    serializer_class = EstadisticaSerializer