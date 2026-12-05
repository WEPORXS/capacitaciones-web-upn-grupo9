import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import {
  PerfilUsuario,
  CambioPasswordRequest,
  GrupoRequest,
  GrupoEstudio
} from '../models/perfil-model';

@Injectable({
  providedIn: 'root'
})
export class PerfilApi {
  private api = inject(ApiService);

  listarPerfiles(): Observable<PerfilUsuario[]> {
    return this.api.listarPerfiles();
  }

  crearPerfil(data: PerfilUsuario): Observable<PerfilUsuario> {
    return this.api.crearPerfil(data);
  }

  cambiarEstadoPerfil(id: number, activo: boolean): Observable<PerfilUsuario> {
    return this.api.cambiarEstadoPerfil(id, activo);
  }

  cambiarPasswordUsuario(id: number, nuevaPassword: string): Observable<{ message: string }> {
    const payload: CambioPasswordRequest = { nuevaPassword };
    return this.api.cambiarPasswordUsuario(id, payload);
  }

  cambiarMiPassword(passwordActual: string, nuevaPassword: string): Observable<{ message: string }> {
    return this.api.cambiarMiPassword({ passwordActual, nuevaPassword });
  }

  eliminarPerfil(id: number): Observable<void> {
    return this.api.eliminarPerfil(id);
  }

  listarGrupos(): Observable<GrupoEstudio[]> {
    return this.api.listarGrupos();
  }

  crearGrupo(data: GrupoRequest): Observable<GrupoEstudio> {
    return this.api.crearGrupo(data);
  }

  actualizarGrupo(id: number, data: GrupoRequest): Observable<GrupoEstudio> {
    return this.api.actualizarGrupo(id, data);
  }

  eliminarGrupo(id: number): Observable<void> {
    return this.api.eliminarGrupo(id);
  }
}
