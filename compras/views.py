from rest_framework import viewsets

from .models import Compra, Gasto
from .serializers import CompraSerializer, GastoSerializer


class CompraViewSet(viewsets.ModelViewSet):
    queryset = Compra.objects.prefetch_related('detalles').all()
    serializer_class = CompraSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def perform_create(self, serializer):
        serializer.save(usuario=self.request.user)


class GastoViewSet(viewsets.ModelViewSet):
    queryset = Gasto.objects.all()
    serializer_class = GastoSerializer

    def perform_create(self, serializer):
        serializer.save(usuario=self.request.user)