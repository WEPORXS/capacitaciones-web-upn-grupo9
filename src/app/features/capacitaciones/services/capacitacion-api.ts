import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import {
  Pagina,
  CapacitacionModel,
  Modulo,
  Submodulo,
  ArchivoAdjunto,
  Pregunta,
  PracticaModuloResponse,
  EvaluacionResponse,
  PerfilUsuario,
  GrupoEstudio,
  GenerarPreguntasIaRequest,
  GenerarPreguntasIaResponse
} from '../models/capacitacion-model';
import { EvaluacionRequest } from '../../../core/models/api.models';

@Injectable({
  providedIn: 'root'
})
export class CapacitacionApi {
  private api = inject(ApiService);

  listarCapacitaciones(): Observable<CapacitacionModel[]> {
    return this.api.listarCapacitaciones();
  }

  listarCapacitacionesPaginado(
    page = 0,
    size = 6,
    texto = '',
    nivel = 'TODOS',
    sort = 'codigo'
  ): Observable<Pagina<CapacitacionModel>> {
    return this.api.listarCapacitacionesPaginado(page, size, texto, nivel, sort);
  }

  crearCapacitacion(data: CapacitacionModel): Observable<CapacitacionModel> {
    return this.api.crearCapacitacion(data);
  }

  actualizarCapacitacion(id: number, data: CapacitacionModel): Observable<CapacitacionModel> {
    return this.api.actualizarCapacitacion(id, data);
  }

  eliminarCapacitacion(id: number): Observable<void> {
    return this.api.eliminarCapacitacion(id);
  }

  duplicarCapacitacion(id: number): Observable<CapacitacionModel> {
    return this.api.duplicarCapacitacion(id);
  }

  listarModulos(capacitacionId: number): Observable<Modulo[]> {
    return this.api.listarModulosPorCapacitacion(capacitacionId);
  }

  crearModulo(data: Modulo): Observable<Modulo> {
    return this.api.crearModulo(data);
  }

  actualizarModulo(moduloId: number, data: Modulo): Observable<Modulo> {
    return this.api.actualizarModulo(moduloId, data);
  }

  eliminarModulo(moduloId: number): Observable<void> {
    return this.httpOrApiModulos(moduloId);
  }

  private httpOrApiModulos(moduloId: number): Observable<void> {
    return this.api.eliminarModulo(moduloId);
  }

  crearSubmodulo(moduloId: number, data: Submodulo): Observable<Submodulo> {
    return this.api.crearSubmodulo(moduloId, data);
  }

  actualizarSubmodulo(submoduloId: number, data: Submodulo): Observable<Submodulo> {
    return this.api.actualizarSubmodulo(submoduloId, data);
  }

  eliminarSubmodulo(submoduloId: number): Observable<void> {
    return this.api.eliminarSubmodulo(submoduloId);
  }

  subirArchivo(archivo: File, carpeta?: string): Observable<ArchivoAdjunto> {
    return this.api.subirArchivo(archivo, carpeta);
  }

  listarPreguntasPorCapacitacion(capacitacionId: number): Observable<Pregunta[]> {
    return this.api.listarPreguntasPorCapacitacion(capacitacionId);
  }

  listarPreguntasPorModulo(moduloId: number): Observable<Pregunta[]> {
    return this.api.listarPreguntasPorModulo(moduloId);
  }

  verificarPracticaModulo(moduloId: number, respuestas: { [preguntaId: number]: string }): Observable<PracticaModuloResponse> {
    return this.api.verificarPracticaModulo(moduloId, respuestas);
  }

  crearPregunta(data: Pregunta): Observable<Pregunta> {
    return this.api.crearPregunta(data);
  }

  crearPreguntasEnLote(preguntas: Pregunta[]): Observable<Pregunta[]> {
    return this.api.crearPreguntasEnLote(preguntas);
  }

  generarPreguntasConIa(data: GenerarPreguntasIaRequest): Observable<GenerarPreguntasIaResponse> {
    return this.api.generarPreguntasConIa(data);
  }

  eliminarPregunta(id: number): Observable<void> {
    return this.api.eliminarPregunta(id);
  }

  rendirEvaluacion(data: EvaluacionRequest): Observable<EvaluacionResponse> {
    return this.api.rendirEvaluacion(data);
  }

  listarEvaluaciones(): Observable<EvaluacionResponse[]> {
    return this.api.listarEvaluaciones();
  }

  listarPerfiles(): Observable<PerfilUsuario[]> {
    return this.api.listarPerfiles();
  }

  listarGrupos(): Observable<GrupoEstudio[]> {
    return this.api.listarGrupos();
  }
}
