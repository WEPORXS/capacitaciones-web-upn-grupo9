import { Routes } from '@angular/router';
import { authGuard, gestorPerfilesGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/pages/login/login').then((m) => m.Login)
  },
  {
    path: 'quiz/unirse',
    loadComponent: () =>
      import('./features/quiz/pages/quiz-unirse/quiz-unirse').then((m) => m.QuizUnirse)
  },
  {
    path: 'asistencia/registrar',
    loadComponent: () =>
      import('./features/asistencia/pages/asistencia-registrar/asistencia-registrar').then(
        (m) => m.AsistenciaRegistrar
      )
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./core/layout/admin-layout/admin-layout').then((m) => m.AdminLayout),
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'inicio'
      },
      {
        path: 'inicio',
        loadComponent: () =>
          import('./features/inicio/pages/inicio/inicio').then((m) => m.Inicio)
      },
      {
        path: 'capacitaciones',
        loadComponent: () =>
          import('./features/capacitaciones/pages/capacitacion/capacitacion').then(
            (m) => m.Capacitacion
          )
      },
      {
        path: 'calendario',
        loadComponent: () =>
          import('./features/calendario/pages/calendario/calendario').then(
            (m) => m.Calendario
          )
      },
      {
        path: 'evaluaciones',
        loadComponent: () =>
          import('./features/evaluaciones/pages/evaluacion/evaluacion').then(
            (m) => m.Evaluacion
          )
      },
      {
        path: 'quiz-vivo',
        loadComponent: () =>
          import('./features/quiz/pages/quiz-vivo/quiz-vivo').then(
            (m) => m.QuizVivo
          )
      },
      {
        path: 'perfiles',
        canActivate: [gestorPerfilesGuard],
        loadComponent: () =>
          import('./features/perfiles/pages/perfil/perfil').then((m) => m.Perfil)
      },
      {
        path: 'asistencia',
        canActivate: [gestorPerfilesGuard],
        loadComponent: () =>
          import('./features/asistencia/pages/asistencia-panel/asistencia-panel').then(
            (m) => m.AsistenciaPanel
          )
      },
      {
        path: 'reportes',
        canActivate: [gestorPerfilesGuard],
        loadComponent: () =>
          import('./features/reportes/pages/reportes/reportes').then((m) => m.Reportes)
      }
    ]
  },
  {
    path: '**',
    redirectTo: 'inicio'
  }
];
