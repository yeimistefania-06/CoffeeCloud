from rest_framework.routers import DefaultRouter
from .views import CompraViewSet, GastoViewSet

router = DefaultRouter()
router.register('compras', CompraViewSet)
router.register('gastos', GastoViewSet)

urlpatterns = router.urls