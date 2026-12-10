import { Routes } from '@angular/router';
import { authGuard, rolGuard } from './core/auth.guard';
import { LayoutPage } from './layout/layout.page';
import { CajaPage } from './pages/caja.page';
import { ClienteDetallePage } from './pages/cliente-detalle.page';
import { ClienteFormPage } from './pages/cliente-form.page';
import { ClientesPage } from './pages/clientes.page';
import { CompraDetallePage } from './pages/compra-detalle.page';
import { CompraFormPage } from './pages/compra-form.page';
import { ComprasPage } from './pages/compras.page';
import { CuentasPage } from './pages/cuentas.page';
import { EmpleadoDetallePage } from './pages/empleado-detalle.page';
import { EmpleadoFormPage } from './pages/empleado-form.page';
import { EmpleadosPage } from './pages/empleados.page';
import { InicioPage } from './pages/inicio.page';
import { LoginPage } from './pages/login.page';
import { ProductoFormPage } from './pages/producto-form.page';
import { ProductosPage } from './pages/productos.page';
import { ReporteDetallePage } from './pages/reporte-detalle.page';
import { ReportesPage } from './pages/reportes.page';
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
        path: 'compras',
        component: ComprasPage,
        canActivate: [rolGuard('administrador', 'inventario')],
      },
      {
        path: 'compras/nueva',
        component: CompraFormPage,
        canActivate: [rolGuard('administrador', 'inventario')],
      },
      {
        path: 'compras/:id',
        component: CompraDetallePage,
        canActivate: [rolGuard('administrador', 'inventario')],
      },
      {
        path: 'clientes',
        component: ClientesPage,
        canActivate: [rolGuard('administrador', 'cajero')],
      },
      {
        path: 'clientes/nuevo',
        component: ClienteFormPage,
        canActivate: [rolGuard('administrador', 'cajero')],
      },
      {
        path: 'clientes/:id/editar',
        component: ClienteFormPage,
        canActivate: [rolGuard('administrador', 'cajero')],
      },
      {
        path: 'clientes/:id',
        component: ClienteDetallePage,
        canActivate: [rolGuard('administrador', 'cajero')],
      },
      {
        path: 'caja',
        component: CajaPage,
        canActivate: [rolGuard('administrador', 'cajero')],
      },
      {
        path: 'cuentas',
        component: CuentasPage,
        canActivate: [rolGuard('administrador')],
      },
      {
        path: 'empleados',
        component: EmpleadosPage,
        canActivate: [rolGuard('administrador')],
      },
      {
        path: 'empleados/nuevo',
        component: EmpleadoFormPage,
        canActivate: [rolGuard('administrador')],
      },
      {
        path: 'empleados/:id/editar',
        component: EmpleadoFormPage,
        canActivate: [rolGuard('administrador')],
      },
      {
        path: 'empleados/:id',
        component: EmpleadoDetallePage,
        canActivate: [rolGuard('administrador')],
      },
      {
        path: 'reportes',
        component: ReportesPage,
        canActivate: [rolGuard('administrador')],
      },
      {
        path: 'reportes/:id',
        component: ReporteDetallePage,
        canActivate: [rolGuard('administrador')],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];