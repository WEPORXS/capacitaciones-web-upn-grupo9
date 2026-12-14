import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import {
  AsistenciaRegistro,
  AsistenciaSesion,
  ConsolidadoAsistencia,
  CrearAsistenciaSesionRequest,
  RegistrarAsistenciaPayload,
  ValidarDniResponse
} from '../models/asistencia.models';

@Injectable({
  providedIn: 'root'
})
export class AsistenciaApiService {
  private readonly http = inject(HttpClient);
  private readonly apiService = inject(ApiService);

  private get base(): string {
    return `${this.apiService.getBaseUrl()}/asistencia`;
  }

  crearSesion(payload: CrearAsistenciaSesionRequest): Observable<AsistenciaSesion> {
    return this.http.post<AsistenciaSesion>(`${this.base}/sesiones`, payload);
  }

  cambiarEstadoSesion(sesionId: number, abierta: boolean): Observable<AsistenciaSesion> {
    const params = new HttpParams().set('abierta', abierta);
    return this.http.put<AsistenciaSesion>(`${this.base}/sesiones/${sesionId}/estado`, null, { params });
  }

  listarSesiones(capacitacionId?: number | null): Observable<AsistenciaSesion[]> {
    let params = new HttpParams();
    if (capacitacionId) {
      params = params.set('capacitacionId', capacitacionId);
    }
    return this.http.get<AsistenciaSesion[]>(`${this.base}/sesiones`, { params });
  }

  obtenerDetalleSesion(sesionId: number): Observable<AsistenciaSesion> {
    return this.http.get<AsistenciaSesion>(`${this.base}/sesiones/${sesionId}`);
  }

  registrarManual(sesionId: number, payload: RegistrarAsistenciaPayload): Observable<AsistenciaRegistro> {
    return this.http.post<AsistenciaRegistro>(`${this.base}/sesiones/${sesionId}/manual`, payload);
  }

  obtenerConsolidado(capacitacionId: number): Observable<ConsolidadoAsistencia> {
    const params = new HttpParams().set('capacitacionId', capacitacionId);
    return this.http.get<ConsolidadoAsistencia>(`${this.base}/consolidado`, { params });
  }

  // Públicos (sin JWT)
  validarPublico(codigo: string, dni?: string): Observable<ValidarDniResponse> {
    let params = new HttpParams().set('codigo', codigo.trim());
    if (dni && dni.trim()) {
      params = params.set('dni', dni.trim());
    }
    return this.http.get<ValidarDniResponse>(`${this.base}/public/validar`, { params });
  }

  registrarPublico(payload: RegistrarAsistenciaPayload): Observable<AsistenciaRegistro> {
    return this.http.post<AsistenciaRegistro>(`${this.base}/public/registrar`, payload);
  }
}
