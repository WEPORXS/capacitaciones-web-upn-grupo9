import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  Pagina,
  Capacitacion,
  Modulo,
  Submodulo,
  ArchivoAdjunto,
  Pregunta,
  PracticaModuloResponse,
  EvaluacionRequest,
  EvaluacionResponse,
  PerfilUsuario,
  EmpresaPlanilla,
  CambioPasswordRequest,
  GrupoRequest,
  GrupoEstudio,
  ReporteCapacitacion,
  GenerarPreguntasIaRequest,
  GenerarPreguntasIaResponse
} from '../models/api.models';

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private http = inject(HttpClient);
  private baseUrl = 'https://capacitaciones-api-upn-grupo9-production.up.railway.app/api/v1'

  getBaseUrl(): string {
    return this.baseUrl;
  }

  // ==========================================
  // 1. MÓDULO CAPACITACIONES (/api/v1/capacitaciones)
  // ==========================================
  listarCapacitaciones(): Observable<Capacitacion[]> {
    return this.http.get<Capacitacion[]>(`${this.baseUrl}/capacitaciones`);
  }

  listarCapacitacionesPaginado(
    page = 0,
    size = 6,
    texto = '',
    nivel = 'TODOS',
    sort = 'codigo'
  ): Observable<Pagina<Capacitacion>> {
    const params = new HttpParams()
      .set('page', page)
      .set('size', size)
      .set('texto', texto)
      .set('nivel', nivel)
      .set('sort', sort);
    return this.http.get<Pagina<Capacitacion>>(`${this.baseUrl}/capacitaciones/paginado`, { params });
  }

  obtenerCapacitacion(id: number): Observable<Capacitacion> {
    return this.http.get<Capacitacion>(`${this.baseUrl}/capacitaciones/${id}`);
  }

  crearCapacitacion(data: Capacitacion): Observable<Capacitacion> {
    return this.http.post<Capacitacion>(`${this.baseUrl}/capacitaciones`, data);
  }

  actualizarCapacitacion(id: number, data: Capacitacion): Observable<Capacitacion> {
    return this.http.put<Capacitacion>(`${this.baseUrl}/capacitaciones/${id}`, data);
  }

  programarFechasCapacitacion(
    id: number,
    fechaInicio: string | null,
    fechaFin: string | null
  ): Observable<Capacitacion> {
    return this.http.put<Capacitacion>(`${this.baseUrl}/capacitaciones/${id}/fechas`, {
      fechaInicio,
      fechaFin
    });
  }

  eliminarCapacitacion(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/capacitaciones/${id}`);
  }

  duplicarCapacitacion(id: number): Observable<Capacitacion> {
    return this.http.post<Capacitacion>(`${this.baseUrl}/capacitaciones/${id}/duplicar`, null);
  }

  // ==========================================
  // 1B. MÓDULOS Y SUBMÓDULOS (/api/v1/modulos)
  // ==========================================
  listarModulosPorCapacitacion(capacitacionId: number): Observable<Modulo[]> {
    return this.http.get<Modulo[]>(`${this.baseUrl}/modulos?capacitacionId=${capacitacionId}`);
  }

  crearModulo(data: Modulo): Observable<Modulo> {
    return this.http.post<Modulo>(`${this.baseUrl}/modulos`, data);
  }

  actualizarModulo(moduloId: number, data: Modulo): Observable<Modulo> {
    return this.http.put<Modulo>(`${this.baseUrl}/modulos/${moduloId}`, data);
  }

  eliminarModulo(moduloId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/modulos/${moduloId}`);
  }

  crearSubmodulo(moduloId: number, data: Submodulo): Observable<Submodulo> {
    return this.http.post<Submodulo>(`${this.baseUrl}/modulos/${moduloId}/submodulos`, data);
  }

  actualizarSubmodulo(submoduloId: number, data: Submodulo): Observable<Submodulo> {
    return this.http.put<Submodulo>(`${this.baseUrl}/modulos/submodulos/${submoduloId}`, data);
  }

  eliminarSubmodulo(submoduloId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/modulos/submodulos/${submoduloId}`);
  }

  subirArchivo(archivo: File, carpeta?: string): Observable<ArchivoAdjunto> {
    const formData = new FormData();
    formData.append('archivo', archivo);
    if (carpeta) {
      formData.append('carpeta', carpeta);
    }
    return this.http.post<ArchivoAdjunto>(`${this.baseUrl}/archivos/subir`, formData);
  }

  // ==========================================
  // 2. MÓDULO PREGUNTAS (/api/v1/preguntas)
  // ==========================================
  listarPreguntasPorCapacitacion(capacitacionId: number): Observable<Pregunta[]> {
    return this.http.get<Pregunta[]>(`${this.baseUrl}/preguntas?capacitacionId=${capacitacionId}`);
  }

  listarPreguntasPorModulo(moduloId: number): Observable<Pregunta[]> {
    return this.http.get<Pregunta[]>(`${this.baseUrl}/preguntas?moduloId=${moduloId}`);
  }

  verificarPracticaModulo(moduloId: number, respuestas: { [preguntaId: number]: string }): Observable<PracticaModuloResponse> {
    return this.http.post<PracticaModuloResponse>(`${this.baseUrl}/preguntas/verificar-practica`, {
      moduloId,
      respuestas
    });
  }

  crearPregunta(data: Pregunta): Observable<Pregunta> {
    return this.http.post<Pregunta>(`${this.baseUrl}/preguntas`, data);
  }

  crearPreguntasEnLote(preguntas: Pregunta[]): Observable<Pregunta[]> {
    return this.http.post<Pregunta[]>(`${this.baseUrl}/preguntas/lote`, preguntas);
  }

  generarPreguntasConIa(data: GenerarPreguntasIaRequest): Observable<GenerarPreguntasIaResponse> {
    return this.http.post<GenerarPreguntasIaResponse>(`${this.baseUrl}/preguntas/generar-ia`, data);
  }

  eliminarPregunta(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/preguntas/${id}`);
  }

  // ==========================================
  // 3. MÓDULO EVALUACIONES (/api/v1/evaluaciones)
  // ==========================================
  rendirEvaluacion(data: EvaluacionRequest): Observable<EvaluacionResponse> {
    return this.http.post<EvaluacionResponse>(`${this.baseUrl}/evaluaciones`, data);
  }

  listarEvaluaciones(): Observable<EvaluacionResponse[]> {
    return this.http.get<EvaluacionResponse[]>(`${this.baseUrl}/evaluaciones`);
  }

  obtenerReportePorCursos(): Observable<ReporteCapacitacion[]> {
    return this.http.get<ReporteCapacitacion[]>(`${this.baseUrl}/evaluaciones/reporte-cursos`);
  }

  descargarReporteCsv(capacitacionId?: number): Observable<Blob> {
    const query = capacitacionId ? `?capacitacionId=${capacitacionId}` : '';
    return this.http.get(`${this.baseUrl}/evaluaciones/reporte-cursos/csv${query}`, {
      responseType: 'blob'
    });
  }

  // ==========================================
  // 4. MÓDULO PERFILES Y CONTRASEÑAS (/api/v1/perfiles)
  // ==========================================
  listarPerfiles(): Observable<PerfilUsuario[]> {
    return this.http.get<PerfilUsuario[]>(`${this.baseUrl}/perfiles`);
  }

  crearPerfil(data: PerfilUsuario): Observable<PerfilUsuario> {
    return this.http.post<PerfilUsuario>(`${this.baseUrl}/perfiles`, data);
  }

  cambiarEstadoPerfil(id: number, activo: boolean): Observable<PerfilUsuario> {
    return this.http.put<PerfilUsuario>(`${this.baseUrl}/perfiles/${id}/estado?activo=${activo}`, {});
  }

  cambiarPasswordUsuario(id: number, data: CambioPasswordRequest): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.baseUrl}/perfiles/${id}/password`, data);
  }

  cambiarMiPassword(data: CambioPasswordRequest): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.baseUrl}/perfiles/mi-password`, data);
  }

  eliminarPerfil(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/perfiles/${id}`);
  }

  // ==========================================
  // 5. MÓDULO GRUPOS REUTILIZABLES (/api/v1/grupos)
  // ==========================================
  listarGrupos(): Observable<GrupoEstudio[]> {
    return this.http.get<GrupoEstudio[]>(`${this.baseUrl}/grupos`);
  }

  // ==========================================
  // 6. CATÁLOGO MAESTRO DE PLANILLAS (/api/v1/planillas)
  // ==========================================
  listarPlanillas(): Observable<EmpresaPlanilla[]> {
    return this.http.get<EmpresaPlanilla[]>(`${this.baseUrl}/planillas`);
  }

  listarPlanillasPublico(): Observable<EmpresaPlanilla[]> {
    return this.http.get<EmpresaPlanilla[]>(`${this.baseUrl}/planillas/public`);
  }

  crearPlanilla(data: EmpresaPlanilla): Observable<EmpresaPlanilla> {
    return this.http.post<EmpresaPlanilla>(`${this.baseUrl}/planillas`, data);
  }

  actualizarPlanilla(id: number, data: EmpresaPlanilla): Observable<EmpresaPlanilla> {
    return this.http.put<EmpresaPlanilla>(`${this.baseUrl}/planillas/${id}`, data);
  }

  eliminarPlanilla(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/planillas/${id}`);
  }

  crearGrupo(data: GrupoRequest): Observable<GrupoEstudio> {
    return this.http.post<GrupoEstudio>(`${this.baseUrl}/grupos`, data);
  }

  actualizarGrupo(id: number, data: GrupoRequest): Observable<GrupoEstudio> {
    return this.http.put<GrupoEstudio>(`${this.baseUrl}/grupos/${id}`, data);
  }

  eliminarGrupo(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/grupos/${id}`);
  }
}
