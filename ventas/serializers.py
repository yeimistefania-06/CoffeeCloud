from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from clientes.models import Credito
from inventario.models import Producto
from .models import MetodoPago, Caja, Venta, DetalleVenta, MovimientoCuenta
from .services import caja_abierta_de, metodo_fiado, saldo_disponible, validar_referencia


class MetodoPagoSerializer(serializers.ModelSerializer):
    tipo = serializers.CharField(read_only=True)

    class Meta:
        model = MetodoPago
        fields = '__all__'


class CajaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Caja
        fields = '__all__'
        read_only_fields = ['usuario', 'fecha_apertura', 'fecha_cierre', 'saldo_final', 'estado']

    def validate_saldo_inicial(self, valor):
        if valor < 0:
            raise serializers.ValidationError('El saldo inicial no puede ser negativo.')
        return valor

    def validate(self, data):
        if caja_abierta_de(self.context['request'].user):
            raise serializers.ValidationError('Ya tiene una caja abierta. Ciérrela antes de abrir otra.')
        return data


class CierreCajaSerializer(serializers.Serializer):
    saldo_final = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)


class AnulacionSerializer(serializers.Serializer):
    motivo = serializers.CharField(max_length=200)


class DetalleVentaSerializer(serializers.ModelSerializer):
    class Meta:
        model = DetalleVenta
        fields = ['id', 'producto', 'cantidad', 'precio_unitario', 'descuento', 'subtotal']
        read_only_fields = ['subtotal']
        extra_kwargs = {
            'precio_unitario': {'required': False},
            'cantidad': {'min_value': 1},
        }


class VentaSerializer(serializers.ModelSerializer):
    detalles = DetalleVentaSerializer(many=True)
    fecha_vencimiento = serializers.DateField(write_only=True, required=False)

    class Meta:
        model = Venta
        fields = ['id', 'cliente', 'usuario', 'caja', 'metodo_pago', 'referencia_pago',
                  'fecha', 'subtotal', 'descuento', 'total', 'estado', 'detalles',
                  'fecha_vencimiento', 'motivo_anulacion', 'fecha_anulacion']
        read_only_fields = ['usuario', 'caja', 'fecha', 'subtotal', 'total',
                            'motivo_anulacion', 'fecha_anulacion']
        extra_kwargs = {'metodo_pago': {'required': False}}

    def validate_descuento(self, valor):
        if valor < 0:
            raise serializers.ValidationError('El descuento no puede ser negativo.')
        return valor

    def validate(self, data):
        estado = data.get('estado', 'pagada')
        if estado not in ('pagada', 'credito'):
            raise serializers.ValidationError('La venta solo puede crearse como pagada o a crédito.')

        cliente = data.get('cliente')
        if estado == 'credito' and not cliente:
            raise serializers.ValidationError('Una venta a crédito necesita un cliente.')
        if cliente and not cliente.estado:
            raise serializers.ValidationError('El cliente está inactivo.')

        if estado == 'credito':
            # el fiado no es una forma de pago: el sistema asigna el método interno
            data['metodo_pago'] = metodo_fiado()
            data['referencia_pago'] = ''
        else:
            metodo = data.get('metodo_pago')
            if not metodo:
                raise serializers.ValidationError('Indique la forma de pago: efectivo o transferencia.')
            if not metodo.estado:
                raise serializers.ValidationError('El método de pago está inactivo.')
            data['referencia_pago'] = validar_referencia(metodo, data.get('referencia_pago'))

        if not data.get('detalles'):
            raise serializers.ValidationError('La venta debe tener al menos un producto.')

        vencimiento = data.get('fecha_vencimiento')
        if vencimiento and vencimiento < timezone.localdate():
            raise serializers.ValidationError('La fecha de vencimiento no puede ser pasada.')

        caja = caja_abierta_de(self.context['request'].user)
        if not caja:
            raise serializers.ValidationError('Debe abrir una caja antes de vender.')
        data['caja'] = caja
        return data

    @transaction.atomic
    def create(self, validated_data):
        detalles = validated_data.pop('detalles')
        vencimiento = validated_data.pop('fecha_vencimiento', None)
        descuento = validated_data.get('descuento', 0)
        venta = Venta.objects.create(**validated_data)

        subtotal = 0
        for item in detalles:
            producto = Producto.objects.select_for_update().get(pk=item['producto'].pk)
            cantidad = item['cantidad']
            if not producto.estado:
                raise serializers.ValidationError(f'El producto "{producto.nombre}" está inactivo.')
            if producto.stock_actual < cantidad:
                raise serializers.ValidationError(
                    f'Stock insuficiente de "{producto.nombre}" (hay {producto.stock_actual}).')

            precio = item.get('precio_unitario', producto.precio_venta)
            desc = item.get('descuento', 0)
            sub = precio * cantidad - desc
            if sub < 0:
                raise serializers.ValidationError(
                    f'El descuento de "{producto.nombre}" supera el valor de la línea.')

            DetalleVenta.objects.create(
                venta=venta, producto=producto, cantidad=cantidad,
                precio_unitario=precio, descuento=desc, subtotal=sub)
            producto.stock_actual -= cantidad
            producto.save(update_fields=['stock_actual'])
            subtotal += sub

        if descuento > subtotal:
            raise serializers.ValidationError('El descuento no puede superar el subtotal.')
        venta.subtotal = subtotal
        venta.total = subtotal - descuento
        if venta.total <= 0:
            raise serializers.ValidationError('El total de la venta debe ser mayor que cero.')
        venta.save(update_fields=['subtotal', 'total'])

        if venta.estado == 'credito':
            Credito.objects.create(
                cliente=venta.cliente, venta=venta,
                monto=venta.total, saldo=venta.total,
                fecha_vencimiento=vencimiento or (timezone.localdate() + timedelta(days=30)))
        return venta


class MovimientoCuentaSerializer(serializers.ModelSerializer):
    class Meta:
        model = MovimientoCuenta
        fields = '__all__'
        read_only_fields = ['usuario', 'fecha']

    def validate(self, data):
        tipo = data['tipo']
        origen = data.get('cuenta_origen')
        destino = data.get('cuenta_destino')
        motivo = (data.get('motivo') or '').strip()

        if data['monto'] <= 0:
            raise serializers.ValidationError('El monto debe ser mayor que cero.')

        if tipo == 'traslado':
            if not origen or not destino:
                raise serializers.ValidationError('Un traslado necesita cuenta de origen y de destino.')
            if origen == destino:
                raise serializers.ValidationError('El origen y el destino no pueden ser la misma cuenta.')
        elif tipo == 'retiro':
            if not origen or destino:
                raise serializers.ValidationError(
                    'Un retiro de fondos solo lleva cuenta de origen (de dónde sale el dinero).')
            if not motivo:
                raise serializers.ValidationError('Escriba el motivo del retiro.')
        else:  # aporte
            if not destino or origen:
                raise serializers.ValidationError(
                    'Un ingreso de fondos solo lleva cuenta de destino (a dónde entra el dinero).')
            if not motivo:
                raise serializers.ValidationError('Escriba el origen o motivo del ingreso.')
        data['motivo'] = motivo

        cuentas = [c for c in (origen, destino) if c]
        for c in cuentas:
            if c.es_credito:
                raise serializers.ValidationError('«Fiado» no es una cuenta de dinero.')
            if not c.estado:
                raise serializers.ValidationError(f'La cuenta "{c.nombre}" está inactiva.')

        referencia = (data.get('referencia') or '').strip()
        if any(c.requiere_referencia for c in cuentas) and not referencia:
            raise serializers.ValidationError('Anote el número de referencia de la operación bancaria.')
        if referencia and MovimientoCuenta.objects.filter(referencia__iexact=referencia).exists():
            raise serializers.ValidationError(
                f'La referencia "{referencia}" ya fue registrada en otro movimiento.')
        data['referencia'] = referencia

        if any(c.es_efectivo for c in cuentas):
            # si toca efectivo, queda amarrado a una caja abierta
            caja = data.get('caja') or caja_abierta_de(self.context['request'].user)
            if not caja:
                raise serializers.ValidationError(
                    'Para mover efectivo debe haber una caja abierta (abra una o indique la caja).')
            if caja.estado != 'abierta':
                raise serializers.ValidationError('La caja seleccionada está cerrada.')
            data['caja'] = caja
        else:
            data['caja'] = None

        # no se puede sacar más de lo que hay
        if origen:
            disponible = saldo_disponible(origen, data['caja'])
            if data['monto'] > disponible:
                raise serializers.ValidationError(
                    f'No hay saldo suficiente en "{origen.nombre}": disponible {disponible}.')
        return data