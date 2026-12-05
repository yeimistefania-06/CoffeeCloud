from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from seguridad.permisos import EsAdministrador
from ventas.comprobantes import comprobante_abono
from .models import Cliente, Credito, Abono, ComprobantePago, AcuerdoPago, EstadoCuenta
from .serializers import (
    ClienteSerializer, CreditoSerializer, AbonoSerializer,
    ComprobantePagoSerializer, AcuerdoPagoSerializer, EstadoCuentaSerializer,
)
from .services import calcular_estado_cuenta, periodo_por_defecto


def _fecha(valor, nombre):
    if not valor:
        return None
    fecha = parse_date(str(valor))
    if fecha is None:
        raise ValidationError({nombre: 'Use el formato AAAA-MM-DD.'})
    return fecha


class ClienteViewSet(viewsets.ModelViewSet):
    queryset = Cliente.objects.all()
    serializer_class = ClienteSerializer
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']

    def _periodo(self, cliente, desde_txt, hasta_txt):
        hoy = timezone.localdate()
        hasta = _fecha(hasta_txt, 'hasta') or hoy
        if hasta > hoy:
            raise ValidationError({'hasta': 'No puede ser una fecha futura.'})
        desde = _fecha(desde_txt, 'desde') or periodo_por_defecto(cliente, hasta)
        if desde > hasta:
            raise ValidationError('La fecha inicial no puede ser posterior a la final.')
        return desde, hasta

    @action(detail=True, methods=['get'], url_path='estado-cuenta')
    def estado_cuenta(self, request, pk=None):
        """Estado de cuenta en vivo. Parámetros opcionales: ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD"""
        cliente = self.get_object()
        desde, hasta = self._periodo(cliente, request.query_params.get('desde'),
                                        request.query_params.get('hasta'))
        return Response(calcular_estado_cuenta(cliente, desde, hasta))

    @action(detail=True, methods=['post'], url_path='generar-corte',
            permission_classes=[EsAdministrador])
    def generar_corte(self, request, pk=None):
        """Guarda una copia del estado de cuenta (por ejemplo, el cierre de mes)."""
        cliente = self.get_object()
        desde, hasta = self._periodo(cliente, None, request.data.get('hasta'))
        datos = calcular_estado_cuenta(cliente, desde, hasta)
        EstadoCuenta.objects.update_or_create(
            cliente=cliente, fecha_corte=hasta,
            defaults={
                'saldo_anterior': datos['saldo_anterior'],
                'total_creditos': datos['total_creditos'],
                'total_abonos': datos['total_abonos'],
                'saldo_actual': datos['saldo_actual'],
            })
        return Response(datos, status=201)


class CreditoViewSet(viewsets.ModelViewSet):
    queryset = Credito.objects.select_related('cliente').all()
    serializer_class = CreditoSerializer
    http_method_names = ['get', 'patch', 'head', 'options']

    def get_queryset(self):
        """Filtro opcional: ?cliente=<id>"""
        qs = super().get_queryset().order_by('-fecha')
        cliente = self.request.query_params.get('cliente')
        if cliente and cliente.isdigit():
            qs = qs.filter(cliente_id=int(cliente))
        return qs


class AbonoViewSet(viewsets.ModelViewSet):
    queryset = Abono.objects.select_related('comprobante').all()
    serializer_class = AbonoSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def perform_create(self, serializer):
        serializer.save(usuario=self.request.user)

    @action(detail=True, methods=['get'])
    def comprobante(self, request, pk=None):
        return Response(comprobante_abono(self.get_object()))


class ComprobantePagoViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = ComprobantePago.objects.all()
    serializer_class = ComprobantePagoSerializer


class AcuerdoPagoViewSet(viewsets.ModelViewSet):
    queryset = AcuerdoPago.objects.all()
    serializer_class = AcuerdoPagoSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        """Filtro opcional: ?cliente=<id>"""
        qs = super().get_queryset().select_related('credito').order_by('-id')
        cliente = self.request.query_params.get('cliente')
        if cliente and cliente.isdigit():
            qs = qs.filter(credito__cliente_id=int(cliente))
        return qs

    @action(detail=True, methods=['post'], url_path='marcar-incumplido')
    def marcar_incumplido(self, request, pk=None):
        acuerdo = self.get_object()
        if acuerdo.estado != 'activo':
            return Response({'detail': f'El acuerdo está {acuerdo.estado}.'}, status=400)
        acuerdo.estado = 'incumplido'
        acuerdo.save(update_fields=['estado'])
        return Response(AcuerdoPagoSerializer(acuerdo).data)


class EstadoCuentaViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = EstadoCuenta.objects.all()
    serializer_class = EstadoCuentaSerializer

    def get_queryset(self):
        """Filtro opcional: ?cliente=<id>"""
        qs = super().get_queryset().order_by('-fecha_corte')
        cliente = self.request.query_params.get('cliente')
        if cliente and cliente.isdigit():
            qs = qs.filter(cliente_id=int(cliente))
        return qs