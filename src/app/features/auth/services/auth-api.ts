import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { LoginRequest, LoginResponse } from '../models/auth-model';

@Injectable({
  providedIn: 'root'
})
export class AuthApi {
  private authService = inject(AuthService);

  login(credentials: LoginRequest): Observable<LoginResponse> {
    return this.authService.login(credentials);
  }

  logout(): void {
    this.authService.logout();
  }
}
