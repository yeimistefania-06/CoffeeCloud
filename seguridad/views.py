from django.contrib.auth import authenticate
from rest_framework.authtoken.models import Token
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .permisos import rol_de


def _datos_usuario(user):
    return {
        'id': user.pk,
        'username': user.get_username(),
        'nombre': user.get_full_name() or user.get_username(),
        'rol': rol_de(user),
    }


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        usuario = authenticate(
            request,
            username=request.data.get('username', ''),
            password=request.data.get('password', ''),
        )
        if usuario is None or not usuario.is_active:
            return Response({'detail': 'Usuario o contraseña incorrectos.'}, status=400)
        token, _ = Token.objects.get_or_create(user=usuario)
        return Response({'token': token.key, 'usuario': _datos_usuario(usuario)})


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response(status=204)


class YoView(APIView):
    """Datos del usuario con sesión iniciada (Angular lo usa para mostrar el menú según el rol)."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(_datos_usuario(request.user))
