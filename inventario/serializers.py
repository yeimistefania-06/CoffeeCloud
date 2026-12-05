from rest_framework import serializers

from seguridad.permisos import ADMIN, INVENTARIO, rol_de
from .models import Categoria, Producto, Proveedor


class CategoriaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Categoria
        fields = '__all__'


class ProveedorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Proveedor
        fields = '__all__'


class ProductoSerializer(serializers.ModelSerializer):
    categoria_nombre = serializers.CharField(source='categoria.nombre', read_only=True)

    class Meta:
        model = Producto
        fields = '__all__'
        

    def validate(self, data):
        for campo in ('precio_compra', 'precio_venta', 'stock_actual', 'stock_minimo'):
            if data.get(campo) is not None and data[campo] < 0:
                raise serializers.ValidationError(f'{campo} no puede ser negativo.')
        return data

    def update(self, instance, validated_data):
        # el stock solo cambia con compras y ventas: al editar se ignora
        validated_data.pop('stock_actual', None)
        return super().update(instance, validated_data)

    def to_representation(self, instance):
        datos = super().to_representation(instance)
        request = self.context.get('request')
        # el precio de compra solo lo ven el administrador y el encargado de inventario
        if request is None or rol_de(request.user) not in (ADMIN, INVENTARIO):
            datos.pop('precio_compra', None)
        return datos