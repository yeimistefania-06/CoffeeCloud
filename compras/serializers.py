from decimal import Decimal

from django.db import transaction
from rest_framework import serializers

from ventas.services import caja_abierta_de, validar_referencia
from .models import Compra, DetalleCompra, Gasto, PagoCompra


class AnulacionSerializer(serializers.Serializer):
    motivo = serializers.CharField(max_length=200)


class DetalleCompraSerializer(serializers.ModelSerializer):
    producto_nombre = serializers.CharField(source='producto.nombre', read_only=True)

    class Meta:
        model = DetalleCompra
        fields = ['id', 'producto', 'producto_nombre', 'cantidad', 'precio_unitario', 'subtotal']
        read_only_fields = ['subtotal']
        extra_kwargs = {
            'cantidad': {'min_value': 1},
            'precio_unitario': {'min_value': Decimal('0.01')},
        }


class CompraSerializer(serializers.ModelSerializer):
    detalles = DetalleCompraSerializer(many=True)
    proveedor_nombre = serializers.CharField(source='proveedor.nombre', read_only=True)
    usuario_nombre = serializers.CharField(source='usuario.username', read_only=True)

    class Meta:
        model = Compra
        fields = ['id', 'proveedor', 'proveedor_nombre', 'usuario', 'usuario_nombre', 'fecha',
                    'subtotal', 'total', 'deuda', 'estado', 'detalles',
                    'motivo_anulacion', 'fecha_anulacion']
        read_only_fields = ['usuario', 'fecha', 'subtotal', 'total', 'deuda',
                            'motivo_anulacion', 'fecha_anulacion']

    def validate(self, data):
        if data.get('estado', 'pagada') not in ('pagada', 'pendiente'):
            raise serializers.ValidationError('La compra solo puede crearse como pagada o pendiente.')
        if not data['proveedor'].estado:
            raise serializers.ValidationError('El proveedor está inactivo.')
        if not data.get('detalles'):
            raise serializers.ValidationError('La compra debe tener al menos un producto.')
        return data

    @transaction.atomic
    def create(self, validated_data):
        detalles = validated_data.pop('detalles')
        compra = Compra.objects.create(**validated_data)

        subtotal = 0
        for item in detalles:
            producto = item['producto']
            sub = item['precio_unitario'] * item['cantidad']
            DetalleCompra.objects.create(
                compra=compra, producto=producto, cantidad=item['cantidad'],
                precio_unitario=item['precio_unitario'], subtotal=sub)
            producto.stock_actual += item['cantidad']
            producto.save(update_fields=['stock_actual'])
            subtotal += sub

        compra.subtotal = subtotal
        compra.total = subtotal
        compra.deuda = subtotal if compra.estado == 'pendiente' else 0
        compra.save(update_fields=['subtotal', 'total', 'deuda'])
        return compra


class PagoCompraSerializer(serializers.ModelSerializer):
    metodo_nombre = serializers.CharField(source='metodo_pago.nombre', read_only=True)
    usuario_nombre = serializers.CharField(source='usuario.username', read_only=True)

    class Meta:
        model = PagoCompra
        fields = '__all__'
        read_only_fields = ['usuario', 'caja', 'fecha']

    def validate(self, data):
        compra = data['compra']
        if compra.estado != 'pendiente':
            raise serializers.ValidationError(
                f'La compra está {compra.estado}; no tiene deuda por pagar.')
        if data['monto'] <= 0:
            raise serializers.ValidationError('El monto debe ser mayor que cero.')
        if data['monto'] > compra.deuda:
            raise serializers.ValidationError(f'El pago supera la deuda ({compra.deuda}).')

        metodo = data['metodo_pago']
        if not metodo.estado:
            raise serializers.ValidationError('El método de pago está inactivo.')
        data['referencia'] = validar_referencia(metodo, data.get('referencia'), entrada=False)

        caja = caja_abierta_de(self.context['request'].user)
        if metodo.es_efectivo and not caja:
            raise serializers.ValidationError('Para pagar en efectivo debe tener una caja abierta.')
        data['caja'] = caja
        return data

    @transaction.atomic
    def create(self, validated_data):
        compra = Compra.objects.select_for_update().get(pk=validated_data['compra'].pk)
        if validated_data['monto'] > compra.deuda:
            raise serializers.ValidationError(f'El pago supera la deuda ({compra.deuda}).')

        pago = PagoCompra.objects.create(**validated_data)
        compra.deuda -= pago.monto
        if compra.deuda == 0:
            compra.estado = 'pagada'
        compra.save(update_fields=['deuda', 'estado'])
        return pago


class GastoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Gasto
        fields = '__all__'
        read_only_fields = ['usuario', 'caja']

    def validate(self, data):
        if data['valor'] <= 0:
            raise serializers.ValidationError('El valor debe ser mayor que cero.')

        metodo = data.get('metodo_pago')
        if metodo:
            if not metodo.estado:
                raise serializers.ValidationError('El método de pago está inactivo.')
            data['referencia'] = validar_referencia(metodo, data.get('referencia'), entrada=False)
        else:
            data['referencia'] = ''  # sin método se asume efectivo

        # la caja abierta se asocia siempre, para que el cierre muestre también las transferencias
        caja = caja_abierta_de(self.context['request'].user)
        if (metodo is None or metodo.es_efectivo) and not caja:
            raise serializers.ValidationError('Para pagar un gasto en efectivo debe tener una caja abierta.')
        data['caja'] = caja
        return data