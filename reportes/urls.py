from rest_framework.routers import DefaultRouter
from .views import ReporteViewSet, EstadisticaViewSet

router = DefaultRouter()
router.register('reportes', ReporteViewSet)
router.register('estadisticas', EstadisticaViewSet)

urlpatterns = router.urls