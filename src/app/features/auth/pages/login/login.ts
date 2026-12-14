import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { email, form, FormField, FormRoot, required, submit } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { AuthApi } from '../../services/auth-api';
import { LoginRequest } from '../../models/auth-model';
import { AvisoPrivacidadModal } from '../../../../shared/components/aviso-privacidad-modal/aviso-privacidad-modal';

@Component({
  selector: 'app-login',
  imports: [FormField, FormRoot, AvisoPrivacidadModal],
  templateUrl: './login.html',
  styleUrl: './login.css'
})
export class Login {
  private readonly authApi = inject(AuthApi);
  private readonly router = inject(Router);

  private readonly ESTADO_INICIAL: LoginRequest = {
    email: '',
    password: ''
  };

  protected readonly credenciales = signal<LoginRequest>({ ...this.ESTADO_INICIAL });

  protected readonly formularioLogin = form(this.credenciales, (schemaPath) => {
    required(schemaPath.email, { message: 'El correo corporativo es obligatorio' });
    email(schemaPath.email, { message: 'Ingrese un formato de correo válido' });
    required(schemaPath.password, { message: 'Ingrese su contraseña' });
  });

  errorMsg = signal('');
  modalPrivacidadAbierto = signal(false);

  usarDemo(correoDemo: string): void {
    this.credenciales.set({
      email: correoDemo,
      password: 'Upn2026*'
    });
    this.errorMsg.set('');
  }

  async iniciarSesion(): Promise<void> {
    this.errorMsg.set('');
    await submit(this.formularioLogin, async (field) => {
      try {
        await firstValueFrom(this.authApi.login(field().value()));
        await this.router.navigate(['/inicio']);
        return;
      } catch (err: any) {
        const msg = err?.error?.message || 'Credenciales incorrectas o servicio no disponible en este momento.';
        this.errorMsg.set(msg);
        return {
          kind: 'authError',
          message: msg
        };
      }
    });
  }
}
