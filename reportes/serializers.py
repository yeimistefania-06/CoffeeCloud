from django.db import transaction
from rest_framework import serializers

from .generadores import GENERADORES
from .models import Reporte, Estadistica


class EstadisticaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Estadistica
        fields = '__all__'


class ReporteSerializer(serializers.ModelSerializer):
    estadisticas = EstadisticaSerializer(many=True, read_only=True)

    class Meta:
        model = Reporte
        fields = [
            'id', 'usuario', 'nombre', 'tipo', 'fecha_generacion',
            'fecha_inicio', 'fecha_fin', 'cliente', 'empleado',
            'producto', 'proveedor', 'descripcion', 'estadisticas',
        ]
        read_only_fields = ['usuario', 'fecha_generacion']

    def validate(self, data):
        if data['fecha_fin'] < data['fecha_inicio']:
            raise serializers.ValidationError('La fecha final no puede ser anterior a la inicial.')
        return data

    @transaction.atomic
    def create(self, validated_data):
        reporte = super().create(validated_data)
        filas = GENERADORES[reporte.tipo](reporte)
        Estadistica.objects.bulk_create(
            [Estadistica(reporte=reporte, **fila) for fila in filas]
        )
        return reporte