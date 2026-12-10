from django.db import transaction
from rest_framework import serializers

from .generadores import GENERADORES
from .models import Reporte, Estadistica

# Filtros que usa cada tipo de reporte. Los demás se descartan para que
# el reporte guardado diga exactamente lo que calculó.
FILTROS_POR_TIPO = {
    'ventas': {'cliente', 'producto'},
    'inventario': {'producto'},
    'fiado': {'cliente'},
    'compras': {'proveedor'},
    'gastos': set(),
    'nomina': {'empleado'},
    'asistencia': {'empleado'},
    'caja': set(),
}

CAMPOS = [
    'id', 'usuario', 'usuario_nombre', 'nombre', 'tipo', 'tipo_nombre',
    'fecha_generacion', 'fecha_inicio', 'fecha_fin',
    'cliente', 'cliente_nombre', 'empleado', 'empleado_nombre',
    'producto', 'producto_nombre', 'proveedor', 'proveedor_nombre',
    'descripcion',
]


class EstadisticaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Estadistica
        fields = '__all__'


class ReporteListaSerializer(serializers.ModelSerializer):
    """Versión liviana para el listado: sin las estadísticas."""
    usuario_nombre = serializers.CharField(source='usuario.username', read_only=True)
    tipo_nombre = serializers.CharField(source='get_tipo_display', read_only=True)
    cliente_nombre = serializers.SerializerMethodField()
    empleado_nombre = serializers.SerializerMethodField()
    producto_nombre = serializers.SerializerMethodField()
    proveedor_nombre = serializers.SerializerMethodField()

    class Meta:
        model = Reporte
        fields = CAMPOS
        read_only_fields = ['usuario', 'fecha_generacion']

    def get_cliente_nombre(self, obj):
        return obj.cliente.nombre if obj.cliente_id else None

    def get_empleado_nombre(self, obj):
        return obj.empleado.nombre if obj.empleado_id else None

    def get_producto_nombre(self, obj):
        return obj.producto.nombre if obj.producto_id else None

    def get_proveedor_nombre(self, obj):
        return obj.proveedor.nombre if obj.proveedor_id else None


class ReporteSerializer(ReporteListaSerializer):
    estadisticas = EstadisticaSerializer(many=True, read_only=True)

    class Meta(ReporteListaSerializer.Meta):
        fields = CAMPOS + ['estadisticas']

    def validate(self, data):
        if data['fecha_fin'] < data['fecha_inicio']:
            raise serializers.ValidationError('La fecha final no puede ser anterior a la inicial.')
        permitidos = FILTROS_POR_TIPO[data['tipo']]
        for campo in ('cliente', 'empleado', 'producto', 'proveedor'):
            if campo not in permitidos:
                data[campo] = None
        return data

    @transaction.atomic
    def create(self, validated_data):
        reporte = super().create(validated_data)
        filas = GENERADORES[reporte.tipo](reporte)
        Estadistica.objects.bulk_create(
            [Estadistica(reporte=reporte, **fila) for fila in filas]
        )
        return reporte