from rest_framework.permissions import BasePermission, SAFE_METHODS

ADMIN = 'administrador'
CAJERO = 'cajero'
INVENTARIO = 'inventario'

# Recurso = nombre del modelo en minúscula. Lo que no aparece aquí
# queda solo para el administrador.
LECTURA = {
    CAJERO: {
        'producto', 'categoria', 'metodopago', 'caja', 'venta', 'cliente',
        'credito', 'abono', 'comprobantepago', 'acuerdopago', 'estadocuenta',
    },
    INVENTARIO: {'producto', 'categoria', 'proveedor', 'compra'},
}

ESCRITURA = {
    CAJERO: {'caja', 'venta', 'cliente', 'abono'},
    INVENTARIO: {'producto', 'categoria', 'proveedor', 'compra'},
}


def rol_de(user):
    """Devuelve el rol del usuario en minúscula, o None si no tiene."""
    if user.is_superuser:
        return ADMIN
    rol = getattr(user, 'rol', None)
    return rol.nombre.strip().lower() if rol else None


class PermisoPorRol(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False

        rol = rol_de(user)
        if rol == ADMIN:
            return True
        if rol is None:
            return False

        es_lectura = request.method in SAFE_METHODS
        recurso = getattr(view, 'basename', None)
        if recurso is None:
            return es_lectura

        tabla = LECTURA if es_lectura else ESCRITURA
        return recurso in tabla.get(rol, set())


class EsAdministrador(BasePermission):
    """Para acciones que solo el administrador puede hacer (anular, etc.)."""

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and rol_de(user) == ADMIN)