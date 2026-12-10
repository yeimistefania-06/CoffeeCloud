import calendar
from datetime import date
from decimal import ROUND_UP, Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework import serializers

from ventas.services import caja_abierta_de, validar_referencia
from .models import Cliente, Credito, Abono, ComprobantePago, AcuerdoPago, EstadoCuenta


def sumar_meses(fecha, meses):
    mes = fecha.month - 1 + meses
    anio = fecha.year + mes // 12
    mes = mes % 12 + 1
    dia = min(fecha.day, calendar.monthrange(anio, mes)[1])
    return date(anio, mes, dia)


class ClienteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Cliente
        fields = '__all__'


class CreditoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Credito
        fields = '__all__'
        # el crédito nace de una venta; solo se puede mover la fecha de vencimiento
        read_only_fields = ['cliente', 'venta', 'fecha', 'monto', 'saldo', 'estado']


class AbonoSerializer(serializers.ModelSerializer):
    comprobante = serializers.CharField(source='comprobante.numero_comprobante', read_only=True)

    class Meta:
        model = Abono
        fields = ['id', 'credito', 'usuario', 'metodo_pago', 'referencia', 'caja', 'fecha',
                    'monto', 'observacion', 'comprobante']
        read_only_fields = ['usuario', 'caja', 'fecha']

    def validate(self, data):
        credito = data['credito']
        if credito.estado in ('pagado', 'anulado'):
            raise serializers.ValidationError(f'Este crédito está {credito.estado}.')
        if data['monto'] <= 0:
            raise serializers.ValidationError('El monto debe ser mayor que cero.')
        if data['monto'] > credito.saldo:
            raise serializers.ValidationError(
                f'El abono supera el saldo pendiente ({credito.saldo}).')

        metodo = data['metodo_pago']
        if not metodo.estado:
            raise serializers.ValidationError('El método de pago está inactivo.')
        data['referencia'] = validar_referencia(metodo, data.get('referencia'))

        # la caja abierta se asocia siempre, para que el cierre muestre las transferencias
        caja = caja_abierta_de(self.context['request'].user)
        if metodo.es_efectivo and not caja:
            raise serializers.ValidationError('Para recibir efectivo debe tener una caja abierta.')
        data['caja'] = caja
        return data

    @transaction.atomic
    def create(self, validated_data):
        credito = Credito.objects.select_for_update().get(pk=validated_data['credito'].pk)
        if validated_data['monto'] > credito.saldo:
            raise serializers.ValidationError(f'El abono supera el saldo pendiente ({credito.saldo}).')

        abono = Abono.objects.create(**validated_data)
        credito.saldo -= abono.monto
        if credito.saldo == 0:
            credito.estado = 'pagado'
            credito.acuerdos.filter(estado='activo').update(estado='cumplido')
        credito.save(update_fields=['saldo', 'estado'])

        ComprobantePago.objects.create(
            abono=abono, numero_comprobante=f'CP-{abono.pk:06d}',
            monto=abono.monto, observacion=abono.observacion)
        return abono


class ComprobantePagoSerializer(serializers.ModelSerializer):
    class Meta:
        model = ComprobantePago
        fields = '__all__'


class AcuerdoPagoSerializer(serializers.ModelSerializer):
    pagado_desde_acuerdo = serializers.SerializerMethodField()
    cuotas_cubiertas = serializers.SerializerMethodField()
    cuotas_vencidas = serializers.SerializerMethodField()
    al_dia = serializers.SerializerMethodField()

    class Meta:
        model = AcuerdoPago
        fields = '__all__'
        read_only_fields = ['fecha_acuerdo', 'valor_cuota', 'fecha_fin', 'estado']
        extra_kwargs = {'numero_cuotas': {'min_value': 1, 'max_value': 60}}

    def get_pagado_desde_acuerdo(self, obj):
        abonos = obj.credito.abonos.filter(fecha__date__gte=obj.fecha_acuerdo)
        return abonos.aggregate(t=Sum('monto'))['t'] or Decimal('0')

    def get_cuotas_cubiertas(self, obj):
        if not obj.valor_cuota:
            return 0
        return min(int(self.get_pagado_desde_acuerdo(obj) // obj.valor_cuota), obj.numero_cuotas)

    def get_cuotas_vencidas(self, obj):
        hoy = timezone.localdate()
        return sum(1 for k in range(obj.numero_cuotas)
                    if sumar_meses(obj.fecha_inicio, k) <= hoy)

    def get_al_dia(self, obj):
        return self.get_cuotas_cubiertas(obj) >= self.get_cuotas_vencidas(obj)

    def validate(self, data):
        credito = data['credito']
        if credito.estado in ('pagado', 'anulado'):
            raise serializers.ValidationError(f'El crédito está {credito.estado}.')
        if credito.acuerdos.filter(estado='activo').exists():
            raise serializers.ValidationError('Este crédito ya tiene un acuerdo de pago activo.')
        if data['monto_acordado'] <= 0 or data['monto_acordado'] > credito.saldo:
            raise serializers.ValidationError(
                f'El monto acordado debe ser mayor que cero y no superar el saldo ({credito.saldo}).')
        if data['fecha_inicio'] < timezone.localdate():
            raise serializers.ValidationError('La fecha de inicio no puede ser pasada.')
        return data

    def create(self, validated_data):
        n = validated_data['numero_cuotas']
        validated_data['fecha_acuerdo'] = timezone.localdate()
        validated_data['valor_cuota'] = (validated_data['monto_acordado'] / n).quantize(
            Decimal('0.01'), rounding=ROUND_UP)
        validated_data['fecha_fin'] = sumar_meses(validated_data['fecha_inicio'], n - 1)
        return super().create(validated_data)


class EstadoCuentaSerializer(serializers.ModelSerializer):
    class Meta:
        model = EstadoCuenta
        fields = '__all__'