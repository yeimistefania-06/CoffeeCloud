from django.db import transaction
from rest_framework import serializers

from .models import Compra, DetalleCompra, Gasto


class DetalleCompraSerializer(serializers.ModelSerializer):
    class Meta:
        model = DetalleCompra
        fields = ['id', 'producto', 'cantidad', 'precio_unitario', 'subtotal']
        read_only_fields = ['subtotal']


class CompraSerializer(serializers.ModelSerializer):
    detalles = DetalleCompraSerializer(many=True)

    class Meta:
        model = Compra
        fields = ['id', 'proveedor', 'usuario', 'fecha', 'subtotal', 'total',
                    'deuda', 'estado', 'detalles']
        read_only_fields = ['usuario', 'subtotal', 'total', 'deuda']

    def validate(self, data):
        if not data.get('detalles'):
            raise serializers.ValidationError('La compra debe tener al menos un producto.')
        if data.get('estado') == 'anulada':
            raise serializers.ValidationError('No se puede crear una compra ya anulada.')
        return data

    @transaction.atomic
    def create(self, validated_data):
        detalles = validated_data.pop('detalles')
        compra = Compra.objects.create(**validated_data)

        subtotal = 0
        for item in detalles:
            producto = item['producto']
            cantidad = item['cantidad']
            precio = item['precio_unitario']
            sub = precio * cantidad

            DetalleCompra.objects.create(
                compra=compra, producto=producto, cantidad=cantidad,
                precio_unitario=precio, subtotal=sub,
            )
            producto.stock_actual += cantidad
            producto.save(update_fields=['stock_actual'])
            subtotal += sub

        compra.subtotal = subtotal
        compra.total = subtotal
        compra.deuda = subtotal if compra.estado == 'pendiente' else 0
        compra.save(update_fields=['subtotal', 'total', 'deuda'])
        return compra


class GastoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Gasto
        fields = '__all__'
        read_only_fields = ['usuario']

    def validate(self, data):
        if data['valor'] <= 0:
            raise serializers.ValidationError('El valor debe ser mayor que cero.')
        caja = data.get('caja')
        if caja and caja.estado != 'abierta':
            raise serializers.ValidationError('La caja seleccionada está cerrada.')
        return data