import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { LayoutPage } from './layout/layout.page';
import { InicioPage } from './pages/inicio.page';
import { LoginPage } from './pages/login.page';

export const routes: Routes = [
    { path: 'login', component: LoginPage },
    {
    path: '',
    component: LayoutPage,
    canActivate: [authGuard],
    children: [
        { path: '', component: InicioPage },
      // aquí irán productos, caja, ventas...
    ],
    },
    { path: '**', redirectTo: '' },
];
