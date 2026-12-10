from django.utils.dateparse import parse_date
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from ventas.comprobantes import comprobante_pago_nomina
from .models import Empleado, Horario, Asistencia, Nomina, PagoNomina
from .serializers import (
    EmpleadoSerializer, HorarioSerializer, AsistenciaSerializer,
    NominaSerializer, PagoNominaSerializer,
)


class EmpleadoViewSet(viewsets.ModelViewSet):
    queryset = Empleado.objects.all().order_by('nombre')
    serializer_class = EmpleadoSerializer
    # los empleados no se borran: se desactivan, para conservar su historial
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']


class HorarioViewSet(viewsets.ModelViewSet):
    queryset = Horario.objects.all()
    serializer_class = HorarioSerializer
    http_method_names = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']

    def get_queryset(self):
        """Filtro opcional: ?empleado=<id>"""
        qs = super().get_queryset()
        empleado = self.request.query_params.get('empleado')
        if empleado and empleado.isdigit():
            qs = qs.filter(empleado_id=int(empleado))
        return qs


class AsistenciaViewSet(viewsets.ModelViewSet):
    queryset = Asistencia.objects.all()
    serializer_class = AsistenciaSerializer
    # un registro de asistencia no se borra: se corrige
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']

    def get_queryset(self):
        """Filtros opcionales: ?empleado=<id>&desde=AAAA-MM-DD&hasta=AAAA-MM-DD"""
        qs = super().get_queryset().order_by('-fecha')
        p = self.request.query_params
        empleado = p.get('empleado')
        if empleado and empleado.isdigit():
            qs = qs.filter(empleado_id=int(empleado))
        desde = parse_date(p.get('desde', ''))
        hasta = parse_date(p.get('hasta', ''))
        if desde:
            qs = qs.filter(fecha__gte=desde)
        if hasta:
            qs = qs.filter(fecha__lte=hasta)
        return qs


class NominaViewSet(viewsets.ModelViewSet):
    queryset = Nomina.objects.prefetch_related('bonificaciones', 'descuentos').all()
    serializer_class = NominaSerializer
    # el serializer anida datos, así que solo se permite consultar y crear
    http_method_names = ['get', 'post', 'head', 'options']


class PagoNominaViewSet(viewsets.ModelViewSet):
    queryset = PagoNomina.objects.all()
    serializer_class = PagoNominaSerializer

    @action(detail=True, methods=['get'])
    def comprobante(self, request, pk=None):
        return Response(comprobante_pago_nomina(self.get_object()))