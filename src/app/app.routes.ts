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
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./core/layout/admin-layout/admin-layout').then((m) => m.AdminLayout),
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'capacitaciones'
      },
      {
        path: 'capacitaciones',
        loadComponent: () =>
          import('./features/capacitaciones/pages/capacitacion/capacitacion').then(
            (m) => m.Capacitacion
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
      }
    ]
  },
  {
    path: '**',
    redirectTo: 'capacitaciones'
  }
];
