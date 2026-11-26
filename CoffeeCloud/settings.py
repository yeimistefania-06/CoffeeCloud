from rest_framework import viewsets
from rest_framework.permissions import AllowAny
from .models import Empleado
from .serializers import EmpleadoSerializer


class EmpleadoViewSet(viewsets.ModelViewSet):
    queryset = Empleado.objects.all()
    serializer_class = EmpleadoSerializer
    permission_classes = [AllowAny]  # temporal: quitar cuando exista el login
    