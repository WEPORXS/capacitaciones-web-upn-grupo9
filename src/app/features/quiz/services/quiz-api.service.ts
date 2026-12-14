import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import {
  QuizEstadoVivo,
  QuizPregunta,
  QuizReporteSesion,
  QuizResponderRequest,
  QuizResponderResponse,
  QuizUnirseRequest,
  QuizUnirseResponse
} from '../models/quiz.models';

@Injectable({
  providedIn: 'root'
})
export class QuizApiService {
  private readonly http = inject(HttpClient);
  private readonly apiService = inject(ApiService);

  private get quizBase(): string {
    return `${this.apiService.getBaseUrl()}/quiz`;
  }

  // ===== CRUD PREGUNTAS =====
  listarPreguntas(capacitacionId: number): Observable<QuizPregunta[]> {
    const params = new HttpParams().set('capacitacionId', capacitacionId);
    return this.http.get<QuizPregunta[]>(`${this.quizBase}/preguntas`, { params });
  }

  crearPregunta(payload: QuizPregunta): Observable<QuizPregunta> {
    return this.http.post<QuizPregunta>(`${this.quizBase}/preguntas`, payload);
  }

  actualizarPregunta(id: number, payload: QuizPregunta): Observable<QuizPregunta> {
    return this.http.put<QuizPregunta>(`${this.quizBase}/preguntas/${id}`, payload);
  }

  eliminarPregunta(id: number): Observable<void> {
    return this.http.delete<void>(`${this.quizBase}/preguntas/${id}`);
  }

  // ===== SESIONES EN VIVO (CREADOR / PROYECTOR) =====
  crearSesion(capacitacionId: number, nombreTurno?: string | null): Observable<QuizEstadoVivo> {
    let params = new HttpParams().set('capacitacionId', capacitacionId);
    if (nombreTurno && nombreTurno.trim()) {
      params = params.set('nombreTurno', nombreTurno.trim());
    }
    return this.http.post<QuizEstadoVivo>(`${this.quizBase}/sesiones`, null, { params });
  }

  siguientePregunta(pin: string): Observable<QuizEstadoVivo> {
    return this.http.post<QuizEstadoVivo>(`${this.quizBase}/sesiones/${encodeURIComponent(pin)}/siguiente`, null);
  }

  mostrarResultado(pin: string): Observable<QuizEstadoVivo> {
    return this.http.post<QuizEstadoVivo>(`${this.quizBase}/sesiones/${encodeURIComponent(pin)}/mostrar-resultado`, null);
  }

  finalizarSesion(pin: string): Observable<QuizEstadoVivo> {
    return this.http.post<QuizEstadoVivo>(`${this.quizBase}/sesiones/${encodeURIComponent(pin)}/finalizar`, null);
  }

  // ===== ANALÍTICA Y REPORTES =====
  listarSesiones(capacitacionId?: number | null): Observable<QuizReporteSesion[]> {
    let params = new HttpParams();
    if (capacitacionId) {
      params = params.set('capacitacionId', capacitacionId);
    }
    return this.http.get<QuizReporteSesion[]>(`${this.quizBase}/sesiones`, { params });
  }

  obtenerReporteSesion(sesionId: number): Observable<QuizReporteSesion> {
    return this.http.get<QuizReporteSesion>(`${this.quizBase}/sesiones/${sesionId}/reporte`);
  }

  descargarReporteCsv(sesionId: number): Observable<Blob> {
    return this.http.get(`${this.quizBase}/sesiones/${sesionId}/reporte/csv`, {
      responseType: 'blob'
    });
  }

  // ===== ACCESO PÚBLICO MÓVIL =====
  obtenerEstadoPublico(pin: string): Observable<QuizEstadoVivo> {
    return this.http.get<QuizEstadoVivo>(`${this.quizBase}/public/sesiones/${encodeURIComponent(pin)}`);
  }

  unirse(payload: QuizUnirseRequest): Observable<QuizUnirseResponse> {
    return this.http.post<QuizUnirseResponse>(`${this.quizBase}/public/unirse`, payload);
  }

  responder(pin: string, payload: QuizResponderRequest): Observable<QuizResponderResponse> {
    return this.http.post<QuizResponderResponse>(
      `${this.quizBase}/public/sesiones/${encodeURIComponent(pin)}/responder`,
      payload
    );
  }
}
