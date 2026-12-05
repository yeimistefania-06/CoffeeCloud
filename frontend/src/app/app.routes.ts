import { Routes } from '@angular/router';
import { authGuard, rolGuard } from './core/auth.guard';
import { LayoutPage } from './layout/layout.page';
import { CajaPage } from './pages/caja.page';
import { InicioPage } from './pages/inicio.page';
import { LoginPage } from './pages/login.page';
import { ProductoFormPage } from './pages/producto-form.page';
import { ProductosPage } from './pages/productos.page';
import { VenderPage } from './pages/vender.page';

export const routes: Routes = [
  { path: 'login', component: LoginPage },
  {
    path: '',
    component: LayoutPage,
    canActivate: [authGuard],
    children: [
      { path: '', component: InicioPage },
      {
        path: 'vender',
        component: VenderPage,
        canActivate: [rolGuard('administrador', 'cajero')],
      },
      {
        path: 'productos',
        component: ProductosPage,
        canActivate: [rolGuard('administrador', 'cajero', 'inventario')],
      },
      {
        path: 'productos/nuevo',
        component: ProductoFormPage,
        canActivate: [rolGuard('administrador', 'inventario')],
      },
      {
        path: 'productos/:id/editar',
        component: ProductoFormPage,
        canActivate: [rolGuard('administrador', 'inventario')],
      },
      {
        path: 'caja',
        component: CajaPage,
        canActivate: [rolGuard('administrador', 'cajero')],
      },
      // aquí irán clientes, compras...
    ],
  },
  { path: '**', redirectTo: '' },
];