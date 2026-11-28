from rest_framework import viewsets

from .models import Empleado, Horario, Asistencia, Nomina, PagoNomina
from .serializers import (
    EmpleadoSerializer, HorarioSerializer, AsistenciaSerializer,
    NominaSerializer, PagoNominaSerializer,
)


class EmpleadoViewSet(viewsets.ModelViewSet):
    queryset = Empleado.objects.all()
    serializer_class = EmpleadoSerializer


class HorarioViewSet(viewsets.ModelViewSet):
    queryset = Horario.objects.all()
    serializer_class = HorarioSerializer


class AsistenciaViewSet(viewsets.ModelViewSet):
    queryset = Asistencia.objects.all()
    serializer_class = AsistenciaSerializer


class NominaViewSet(viewsets.ModelViewSet):
    queryset = Nomina.objects.prefetch_related('bonificaciones', 'descuentos').all()
    serializer_class = NominaSerializer
    # el serializer anida datos, así que solo se permite consultar y crear
    http_method_names = ['get', 'post', 'head', 'options']


class PagoNominaViewSet(viewsets.ModelViewSet):
    queryset = PagoNomina.objects.all()
    serializer_class = PagoNominaSerializer   