from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from seguridad.permisos import EsAdministrador
from ventas.comprobantes import comprobante_pago_compra
from .models import Compra, Gasto, PagoCompra
from .serializers import (
    CompraSerializer, GastoSerializer, PagoCompraSerializer, AnulacionSerializer,
)
from .services import anular_compra
from django.utils.dateparse import parse_date


class CompraViewSet(viewsets.ModelViewSet):
    queryset = (Compra.objects
                .select_related('proveedor', 'usuario')
                .prefetch_related('detalles__producto')
                .order_by('-fecha', '-id'))
    serializer_class = CompraSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def perform_create(self, serializer):
        serializer.save(usuario=self.request.user)

    @action(detail=True, methods=['post'], permission_classes=[EsAdministrador])
    def anular(self, request, pk=None):
        entrada = AnulacionSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        compra = anular_compra(self.get_object(), request.user, entrada.validated_data['motivo'])
        return Response(CompraSerializer(compra).data)


class PagoCompraViewSet(viewsets.ModelViewSet):
    # solo el administrador: no está en las listas de permisos de otros roles
    queryset = PagoCompra.objects.select_related('metodo_pago', 'usuario').all()
    serializer_class = PagoCompraSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        """Filtro opcional: ?compra=<id>"""
        qs = super().get_queryset().order_by('-fecha', '-id')
        compra = self.request.query_params.get('compra')
        if compra and compra.isdigit():
            qs = qs.filter(compra_id=int(compra))
        return qs

    def perform_create(self, serializer):
        serializer.save(usuario=self.request.user)

    @action(detail=True, methods=['get'])
    def comprobante(self, request, pk=None):
        return Response(comprobante_pago_compra(self.get_object()))


class GastoViewSet(viewsets.ModelViewSet):
    queryset = Gasto.objects.select_related('metodo_pago').all()
    serializer_class = GastoSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        """Filtros opcionales: ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD"""
        qs = super().get_queryset().order_by('-fecha', '-id')
        desde = parse_date(self.request.query_params.get('desde', ''))
        hasta = parse_date(self.request.query_params.get('hasta', ''))
        if desde:
            qs = qs.filter(fecha__date__gte=desde)
        if hasta:
            qs = qs.filter(fecha__date__lte=hasta)
        return qs

    def perform_create(self, serializer):
        serializer.save(usuario=self.request.user)