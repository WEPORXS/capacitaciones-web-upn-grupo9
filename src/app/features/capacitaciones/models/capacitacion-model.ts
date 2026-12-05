import {
  Pagina,
  Capacitacion,
  Modulo,
  Submodulo,
  ArchivoAdjunto,
  Pregunta,
  PracticaModuloResponse,
  EvaluacionResponse,
  PerfilUsuario,
  GrupoEstudio,
  GenerarPreguntasIaRequest,
  GenerarPreguntasIaResponse,
  PreguntaBorradorIa
} from '../../../core/models/api.models';

export type CapacitacionModel = Capacitacion & { contenidoResumen?: string };
export type {
  Pagina,
  Modulo,
  Submodulo,
  ArchivoAdjunto,
  Pregunta,
  PracticaModuloResponse,
  EvaluacionResponse,
  PerfilUsuario,
  GrupoEstudio,
  GenerarPreguntasIaRequest,
  GenerarPreguntasIaResponse,
  PreguntaBorradorIa
};
