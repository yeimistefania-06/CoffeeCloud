from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from seguridad.permisos import ADMIN, EsAdministrador, rol_de
from .comprobantes import comprobante_movimiento, comprobante_venta
from .models import MetodoPago, Caja, Venta, MovimientoCuenta
from .serializers import (
    MetodoPagoSerializer, CajaSerializer, VentaSerializer,
    CierreCajaSerializer, AnulacionSerializer, MovimientoCuentaSerializer,
)
from .services import (
    anular_venta, caja_abierta_de, resumen_caja, resumen_cuentas, saldos_cuentas,
)


def _fecha(valor, nombre):
    if not valor:
        return None
    fecha = parse_date(str(valor))
    if fecha is None:
        raise ValidationError({nombre: 'Use el formato AAAA-MM-DD.'})
    return fecha


class MetodoPagoViewSet(viewsets.ModelViewSet):
    queryset = MetodoPago.objects.all()
    serializer_class = MetodoPagoSerializer
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']

    @action(detail=False, methods=['get'])
    def agrupados(self, request):
        """Para la pantalla de cobro: primero efectivo o transferencia, luego la cuenta."""
        datos = {'efectivo': [], 'transferencia': []}
        activos = MetodoPago.objects.filter(estado=True, es_credito=False).order_by('nombre')
        for m in activos:
            datos[m.tipo].append({
                'id': m.pk,
                'nombre': m.nombre,
                'requiere_referencia': m.requiere_referencia,
            })
        return Response(datos)

    @action(detail=False, methods=['get'], permission_classes=[EsAdministrador])
    def resumen(self, request):
        """Cuentas claras: ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD (por defecto, el mes en curso)."""
        hoy = timezone.localdate()
        hasta = _fecha(request.query_params.get('hasta'), 'hasta') or hoy
        desde = _fecha(request.query_params.get('desde'), 'desde') or hoy.replace(day=1)
        if desde > hasta:
            raise ValidationError('La fecha inicial no puede ser posterior a la final.')
        return Response(resumen_cuentas(desde, hasta))

    @action(detail=False, methods=['get'], permission_classes=[EsAdministrador])
    def saldos(self, request):
        """Cuánto debería haber hoy en cada cuenta de transferencia."""
        return Response(saldos_cuentas())


class CajaViewSet(viewsets.ModelViewSet):
    queryset = Caja.objects.all()
    serializer_class = CajaSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def perform_create(self, serializer):
        serializer.save(usuario=self.request.user)

    @action(detail=False, methods=['get'])
    def actual(self, request):
        """La caja abierta del usuario con su resumen en vivo."""
        caja = caja_abierta_de(request.user)
        if not caja:
            return Response({'detail': 'No tiene una caja abierta.'}, status=404)
        return Response({'caja': CajaSerializer(caja).data, 'resumen': resumen_caja(caja)})

    @action(detail=True, methods=['get'])
    def resumen(self, request, pk=None):
        return Response(resumen_caja(self.get_object()))

    @action(detail=True, methods=['post'])
    def cerrar(self, request, pk=None):
        caja = self.get_object()
        if caja.estado != 'abierta':
            return Response({'detail': 'Esta caja ya está cerrada.'}, status=400)
        if caja.usuario_id != request.user.id and rol_de(request.user) != ADMIN:
            return Response({'detail': 'Solo quien abrió la caja o el administrador puede cerrarla.'},
                            status=403)

        entrada = CierreCajaSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        contado = entrada.validated_data['saldo_final']

        resumen = resumen_caja(caja)
        caja.saldo_final = contado
        caja.fecha_cierre = timezone.now()
        caja.estado = 'cerrada'
        caja.save(update_fields=['saldo_final', 'fecha_cierre', 'estado'])

        resumen['estado'] = 'cerrada'
        resumen['saldo_contado'] = contado
        resumen['diferencia'] = contado - resumen['saldo_esperado']  # negativo = faltante
        return Response(resumen)


class VentaViewSet(viewsets.ModelViewSet):
    queryset = Venta.objects.prefetch_related('detalles').all()
    serializer_class = VentaSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def perform_create(self, serializer):
        serializer.save(usuario=self.request.user)

    @action(detail=True, methods=['get'])
    def comprobante(self, request, pk=None):
        return Response(comprobante_venta(self.get_object()))

    @action(detail=True, methods=['post'], permission_classes=[EsAdministrador])
    def anular(self, request, pk=None):
        entrada = AnulacionSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        venta = anular_venta(self.get_object(), request.user, entrada.validated_data['motivo'])
        return Response(VentaSerializer(venta).data)


class MovimientoCuentaViewSet(viewsets.ModelViewSet):
    # solo el administrador: no está en las listas de permisos de otros roles
    queryset = MovimientoCuenta.objects.select_related('cuenta_origen', 'cuenta_destino').all()
    serializer_class = MovimientoCuentaSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        """Filtros opcionales: ?tipo=retiro&desde=AAAA-MM-DD&hasta=AAAA-MM-DD"""
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get('tipo'):
            qs = qs.filter(tipo=p['tipo'])
        desde = _fecha(p.get('desde'), 'desde')
        hasta = _fecha(p.get('hasta'), 'hasta')
        if desde:
            qs = qs.filter(fecha__date__gte=desde)
        if hasta:
            qs = qs.filter(fecha__date__lte=hasta)
        return qs.order_by('-fecha')

    def perform_create(self, serializer):
        serializer.save(usuario=self.request.user)

    @action(detail=True, methods=['get'])
    def comprobante(self, request, pk=None):
        return Response(comprobante_movimiento(self.get_object()))