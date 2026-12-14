import { Component, DestroyRef, HostListener, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { ApiService } from '../../services/api.service';
import { AvisoPrivacidadModal } from '../../../shared/components/aviso-privacidad-modal/aviso-privacidad-modal';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterOutlet, RouterLink, RouterLinkActive, AvisoPrivacidadModal],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.css'
})
export class AdminLayout {
  public authService = inject(AuthService);
  private apiService = inject(ApiService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  menuPerfilAbierto = signal(false);
  menuMovilAbierto = signal(false);
  sidebarColapsado = signal(false);
  rutaActual = signal(this.router.url);

  modalMiClaveAbierto = signal(false);
  modalPrivacidadAbierto = signal(false);
  guardandoMiClave = signal(false);
  verClaves = signal(false);
  passwordActualInput = '';
  nuevaPasswordInput = '';
  confirmarPasswordInput = '';
  mensajeMiClave = signal('');
  errorMiClave = signal('');

  constructor() {
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((e) => {
        this.rutaActual.set(e.urlAfterRedirects || e.url);
        this.menuMovilAbierto.set(false);
        this.menuPerfilAbierto.set(false);
      });
  }

  @HostListener('document:click')
  cerrarMenuAlHacerClicFuera(): void {
    if (this.menuPerfilAbierto()) {
      this.menuPerfilAbierto.set(false);
    }
  }

  alternarMenuPerfil(event: Event): void {
    event.stopPropagation();
    this.menuPerfilAbierto.update((v) => !v);
  }

  alternarSidebarColapsado(): void {
    this.sidebarColapsado.update((v) => !v);
  }

  obtenerNombreSeccionActiva(): string {
    const url = this.rutaActual();
    if (url.includes('/inicio')) {
      return 'Inicio';
    }
    if (url.includes('/calendario')) {
      return 'Calendario';
    }
    if (url.includes('/quiz-vivo')) {
      return 'Quiz en Vivo';
    }
    if (url.includes('/evaluaciones')) {
      return 'Evaluaciones';
    }
    if (url.includes('/perfiles')) {
      return this.authService.hasRole('ADMIN') ? 'Usuarios y Grupos' : 'Mis Alumnos y Grupos';
    }
    if (url.includes('/asistencia')) {
      return 'Asistencia QR';
    }
    if (url.includes('/reportes')) {
      return 'Reportes';
    }
    return 'Capacitaciones';
  }

  obtenerEtiquetaRol(rol?: string): string {
    if (rol === 'ADMIN') return 'Administrador';
    if (rol === 'CREADOR') return 'Creador';
    if (rol === 'ALUMNO') return 'Alumno';
    return rol || 'Usuario';
  }

  obtenerIniciales(nombre?: string): string {
    if (!nombre) return 'US';
    const partes = nombre.trim().split(/\s+/);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[1][0]).toUpperCase();
  }

  abrirModalMiClave(): void {
    this.menuPerfilAbierto.set(false);
    this.menuMovilAbierto.set(false);
    this.passwordActualInput = '';
    this.nuevaPasswordInput = '';
    this.confirmarPasswordInput = '';
    this.verClaves.set(false);
    this.mensajeMiClave.set('');
    this.errorMiClave.set('');
    this.modalMiClaveAbierto.set(true);
  }

  cerrarModalMiClave(): void {
    if (this.guardandoMiClave()) return;
    this.modalMiClaveAbierto.set(false);
  }

  abrirModalPrivacidad(): void {
    this.menuPerfilAbierto.set(false);
    this.menuMovilAbierto.set(false);
    this.modalPrivacidadAbierto.set(true);
  }

  cerrarSesion(): void {
    this.menuPerfilAbierto.set(false);
    this.menuMovilAbierto.set(false);
    this.authService.logout();
  }

  guardarMiNuevaClave(): void {
    this.mensajeMiClave.set('');
    this.errorMiClave.set('');

    if (!this.passwordActualInput || !this.nuevaPasswordInput) {
      this.errorMiClave.set('Complete su contraseña actual y la nueva contraseña.');
      return;
    }
    if (this.nuevaPasswordInput !== this.confirmarPasswordInput) {
      this.errorMiClave.set('La confirmación de la nueva contraseña no coincide.');
      return;
    }

    this.guardandoMiClave.set(true);
    this.apiService
      .cambiarMiPassword({
        passwordActual: this.passwordActualInput,
        nuevaPassword: this.nuevaPasswordInput
      })
      .subscribe({
        next: (res) => {
          this.guardandoMiClave.set(false);
          this.mensajeMiClave.set(res.message || 'Su contraseña se actualizó correctamente.');
          this.passwordActualInput = '';
          this.nuevaPasswordInput = '';
          this.confirmarPasswordInput = '';
        },
        error: (err) => {
          this.guardandoMiClave.set(false);
          this.errorMiClave.set(
            err.error?.message ||
              'Verifique su clave actual y que la nueva tenga mín. 8 caracteres, mayúscula, minúscula, número y símbolo.'
          );
        }
      });
  }
}
