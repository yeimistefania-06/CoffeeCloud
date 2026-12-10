from django.urls import path

from .views import LoginView, LogoutView, YoView

urlpatterns = [
    path('login/', LoginView.as_view()),
    path('logout/', LogoutView.as_view()),
    path('yo/', YoView.as_view()),
]