from decimal import Decimal

from django.db import transaction
from rest_framework import serializers

from ventas.services import validar_referencia
from .models import (
    Empleado, Horario, Asistencia, Nomina,
    Bonificacion, DescuentoNomina, PagoNomina,
)


class EmpleadoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Empleado
        fields = '__all__'

    def validate_nombre(self, valor):
        valor = valor.strip()
        if not valor:
            raise serializers.ValidationError('Escriba el nombre.')
        return valor

    def validate_documento(self, valor):
        valor = valor.strip()
        if not valor:
            raise serializers.ValidationError('Escriba el documento.')
        return valor

    def validate_salario_base(self, valor):
        if valor < 0:
            raise serializers.ValidationError('El salario no puede ser negativo.')
        return valor

class HorarioSerializer(serializers.ModelSerializer):
    class Meta:
        model = Horario
        fields = '__all__'

    def validate(self, data):
        if data['hora_salida'] <= data['hora_entrada']:
            raise serializers.ValidationError('La hora de salida debe ser posterior a la de entrada.')
        return data


class AsistenciaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Asistencia
        fields = '__all__'

    def validate(self, data):
        entrada = data.get('hora_entrada')
        salida = data.get('hora_salida')
        if entrada and salida and salida <= entrada:
            raise serializers.ValidationError('La hora de salida debe ser posterior a la de entrada.')
        return data


class BonificacionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Bonificacion
        fields = ['id', 'tipo', 'valor', 'descripcion']

    def validate_valor(self, valor):
        if valor <= 0:
            raise serializers.ValidationError('El valor debe ser mayor que cero.')
        return valor


class DescuentoNominaSerializer(serializers.ModelSerializer):
    class Meta:
        model = DescuentoNomina
        fields = ['id', 'tipo', 'valor', 'descripcion']

    def validate_valor(self, valor):
        if valor <= 0:
            raise serializers.ValidationError('El valor debe ser mayor que cero.')
        return valor


class NominaSerializer(serializers.ModelSerializer):
    bonificaciones = BonificacionSerializer(many=True, required=False)
    descuentos = DescuentoNominaSerializer(many=True, required=False)

    class Meta:
        model = Nomina
        fields = [
            'id', 'empleado', 'periodo_inicio', 'periodo_fin', 'salario_base',
            'total_bonificaciones', 'total_descuentos', 'salario_neto', 'estado',
            'bonificaciones', 'descuentos',
        ]
        read_only_fields = ['total_bonificaciones', 'total_descuentos', 'salario_neto', 'estado']
        extra_kwargs = {'salario_base': {'required': False}}

    def validate(self, data):
        empleado = data['empleado']
        inicio, fin = data['periodo_inicio'], data['periodo_fin']

        if fin < inicio:
            raise serializers.ValidationError('El periodo final no puede ser anterior al inicial.')
        if not empleado.estado:
            raise serializers.ValidationError('El empleado está inactivo.')

        solapadas = Nomina.objects.filter(
            empleado=empleado, periodo_inicio__lte=fin, periodo_fin__gte=inicio,
        ).exclude(estado='anulada')
        if solapadas.exists():
            raise serializers.ValidationError('Ya existe una nómina de este empleado en ese periodo.')
        return data

    @transaction.atomic
    def create(self, validated_data):
        bonificaciones = validated_data.pop('bonificaciones', [])
        descuentos = validated_data.pop('descuentos', [])
        empleado = validated_data['empleado']

        # si no se envía salario base, se usa el del empleado
        validated_data.setdefault('salario_base', empleado.salario_base)
        nomina = Nomina.objects.create(**validated_data)

        total_bon = Decimal('0')
        for b in bonificaciones:
            Bonificacion.objects.create(nomina=nomina, **b)
            total_bon += b['valor']

        total_desc = Decimal('0')
        for d in descuentos:
            DescuentoNomina.objects.create(nomina=nomina, **d)
            total_desc += d['valor']

        neto = nomina.salario_base + total_bon - total_desc
        if neto < 0:
            raise serializers.ValidationError('Los descuentos superan el salario: el neto no puede ser negativo.')

        nomina.total_bonificaciones = total_bon
        nomina.total_descuentos = total_desc
        nomina.salario_neto = neto
        nomina.save(update_fields=['total_bonificaciones', 'total_descuentos', 'salario_neto'])
        return nomina


class PagoNominaSerializer(serializers.ModelSerializer):
    class Meta:
        model = PagoNomina
        fields = '__all__'
        read_only_fields = ['estado']

    def validate(self, data):
        nomina = data['nomina']
        if nomina.estado != 'pendiente':
            raise serializers.ValidationError(f'Esta nómina está {nomina.estado}, no se puede pagar.')
        if data['valor_pagado'] != nomina.salario_neto:
            raise serializers.ValidationError(
                f'El pago debe ser igual al salario neto ({nomina.salario_neto}).')

        metodo = data['metodo_pago']
        if not metodo.estado:
            raise serializers.ValidationError('El método de pago está inactivo.')
        data['referencia'] = validar_referencia(metodo, data.get('referencia'), entrada=False)
        return data

    @transaction.atomic
    def create(self, validated_data):
        pago = super().create(validated_data)
        nomina = pago.nomina
        nomina.estado = 'pagada'
        nomina.save(update_fields=['estado'])
        return pago