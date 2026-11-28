from rest_framework import serializers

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
        # el stock cambia solo con compras y ventas, para que siempre cuadre
        read_only_fields = ['stock_actual']

    def validate(self, data):
        for campo in ('precio_compra', 'precio_venta', 'stock_minimo'):
            if data.get(campo) is not None and data[campo] < 0:
                raise serializers.ValidationError(f'{campo} no puede ser negativo.')
        return data