from rest_framework.routers import DefaultRouter
from .views import (
    EmpleadoViewSet, HorarioViewSet, AsistenciaViewSet,
    NominaViewSet, PagoNominaViewSet,
)

router = DefaultRouter()
router.register('empleados', EmpleadoViewSet)
router.register('horarios', HorarioViewSet)
router.register('asistencias', AsistenciaViewSet)
router.register('nominas', NominaViewSet)
router.register('pagos-nomina', PagoNominaViewSet)

urlpatterns = router.urls