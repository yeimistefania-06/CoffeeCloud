from rest_framework.routers import DefaultRouter
from .views import CajaViewSet, MetodoPagoViewSet, MovimientoCuentaViewSet, VentaViewSet

router = DefaultRouter()
router.register('metodos-pago', MetodoPagoViewSet)
router.register('cajas', CajaViewSet)
router.register('ventas', VentaViewSet)
router.register('movimientos-cuenta', MovimientoCuentaViewSet)

urlpatterns = router.urls