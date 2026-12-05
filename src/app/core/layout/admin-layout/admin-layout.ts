import { Component, HostListener, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.css'
})
export class AdminLayout {
  public authService = inject(AuthService);
  private apiService = inject(ApiService);

  menuPerfilAbierto = signal(false);

  modalMiClaveAbierto = signal(false);
  guardandoMiClave = signal(false);
  verClaves = signal(false);
  passwordActualInput = '';
  nuevaPasswordInput = '';
  confirmarPasswordInput = '';
  mensajeMiClave = signal('');
  errorMiClave = signal('');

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

  obtenerIniciales(nombre?: string): string {
    if (!nombre) return 'US';
    const partes = nombre.trim().split(/\s+/);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[1][0]).toUpperCase();
  }

  abrirModalMiClave(): void {
    this.menuPerfilAbierto.set(false);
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

  cerrarSesion(): void {
    this.menuPerfilAbierto.set(false);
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
