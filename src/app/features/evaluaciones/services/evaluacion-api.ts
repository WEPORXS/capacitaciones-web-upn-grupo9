import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import {
  Capacitacion,
  Pregunta,
  EvaluacionRequest,
  EvaluacionResponse,
  ReporteCapacitacion
} from '../models/evaluacion-model';

@Injectable({
  providedIn: 'root'
})
export class EvaluacionApi {
  private api = inject(ApiService);

  obtenerCapacitacion(id: number): Observable<Capacitacion> {
    return this.api.obtenerCapacitacion(id);
  }

  listarCapacitaciones(): Observable<Capacitacion[]> {
    return this.api.listarCapacitaciones();
  }

  listarPreguntasPorCapacitacion(capacitacionId: number): Observable<Pregunta[]> {
    return this.api.listarPreguntasPorCapacitacion(capacitacionId);
  }

  rendirEvaluacion(data: EvaluacionRequest): Observable<EvaluacionResponse> {
    return this.api.rendirEvaluacion(data);
  }

  listarEvaluaciones(): Observable<EvaluacionResponse[]> {
    return this.api.listarEvaluaciones();
  }

  obtenerReportePorCursos(): Observable<ReporteCapacitacion[]> {
    return this.api.obtenerReportePorCursos();
  }

  descargarReporteCsv(capacitacionId?: number): Observable<Blob> {
    return this.api.descargarReporteCsv(capacitacionId);
  }
}
