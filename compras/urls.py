from rest_framework.routers import DefaultRouter
from .views import CompraViewSet, GastoViewSet, PagoCompraViewSet

router = DefaultRouter()
router.register('compras', CompraViewSet)
router.register('pagos-compra', PagoCompraViewSet)
router.register('gastos', GastoViewSet)

urlpatterns = router.urls