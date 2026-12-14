export interface Pagina<T> {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  type: string;
  perfilId: number;
  nombreCompleto: string;
  email: string;
  rol: 'ADMIN' | 'CREADOR' | 'ALUMNO';
}

export interface Capacitacion {
  capacitacionId?: number;
  codigo: string;
  titulo: string;
  temaPrompt: string;
  nivel: string;
  contenidoResumen?: string;
  estado?: string;
  notaMinima: number;
  activo?: boolean;
  creadorId?: number;
  nombreCreador?: string;
  grupoIds?: number[];
  nombresGrupos?: string[];
  fechaInicio?: string | null;
  fechaFin?: string | null;
}

export interface ArchivoAdjunto {
  nombre: string;
  url: string;
  tipo: 'PDF' | 'WORD' | 'PPT' | 'EXCEL' | 'IMAGEN' | string;
  tamanoKb?: number;
}

export interface Submodulo {
  submoduloId?: number;
  moduloId?: number;
  submoduloPadreId?: number | null;
  orden?: number;
  titulo: string;
  contenido?: string;
  imagenUrl?: string;
  videoUrl?: string;
  activo?: boolean;
  archivosAdjuntos?: ArchivoAdjunto[];
  submodulosHijos?: Submodulo[];
}

export interface Modulo {
  moduloId?: number;
  capacitacionId: number;
  orden?: number;
  titulo: string;
  descripcion?: string;
  tienePractica?: boolean;
  activo?: boolean;
  submodulos?: Submodulo[];
}

export interface Pregunta {
  preguntaId?: number;
  capacitacionId: number;
  moduloId?: number | null;
  enunciado: string;
  opcionA: string;
  opcionB: string;
  opcionC: string;
  opcionD: string;
  respuestaCorrecta?: string;
  justificacion?: string;
  activo?: boolean;
}

export interface GenerarPreguntasIaRequest {
  capacitacionId: number;
  moduloId?: number | null;
  cantidad: number;
  textoResumen?: string;
}

export interface PreguntaBorradorIa {
  enunciado: string;
  opcionA: string;
  opcionB: string;
  opcionC: string;
  opcionD: string;
  respuestaCorrecta: 'A' | 'B' | 'C' | 'D' | string;
  justificacion: string;
}

export interface GenerarPreguntasIaResponse {
  capacitacionId: number;
  moduloId?: number | null;
  destinoDescripcion: string;
  preguntas: PreguntaBorradorIa[];
}

export interface DetallePracticaPregunta {
  acertada: boolean;
  respuestaMarcada: string;
  respuestaCorrecta: string;
  justificacion?: string;
}

export interface PracticaModuloResponse {
  moduloId: number;
  totalPreguntas: number;
  aciertos: number;
  porcentaje: number;
  detallePorPregunta: { [preguntaId: number]: DetallePracticaPregunta };
}

export interface EvaluacionRequest {
  capacitacionId: number;
  respuestas: { [preguntaId: number]: string };
}

export interface EvaluacionResponse {
  evaluacionId: number;
  capacitacionId: number;
  codigoCapacitacion?: string;
  tituloCapacitacion: string;
  creadorId?: number;
  nombreCreador?: string;
  destinatarioAsignado?: string;
  alumnoId: number;
  nombreAlumno: string;
  emailAlumno?: string;
  planillaAlumno?: string;
  totalPreguntas?: number;
  aciertos?: number;
  puntaje: number;
  notaMinimaRequerida: number;
  aprobado: boolean;
  fechaEvaluacion: string;
}

export interface EmpresaPlanilla {
  planillaId?: number;
  razonSocial: string;
  ruc?: string | null;
  direccion?: string | null;
  activo?: boolean;
}

export interface PerfilUsuario {
  perfilId?: number;
  nombreCompleto: string;
  email: string;
  password?: string;
  rol: string;
  activo?: boolean;
  dni?: string;
  area?: string;
  planillaId?: number | null;
  planilla?: string;
  planillaRuc?: string;
  creadoPorId?: number;
  creadoPorNombre?: string;
  nombresGrupos?: string[];
}

export interface CambioPasswordRequest {
  passwordActual?: string;
  nuevaPassword: string;
}

export interface GrupoRequest {
  nombre: string;
  descripcion?: string;
  alumnoIds: number[];
}

export interface AlumnoGrupoResumen {
  perfilId: number;
  nombreCompleto: string;
  email: string;
  activo?: boolean;
}

export interface CapacitacionGrupoResumen {
  capacitacionId: number;
  codigo: string;
  titulo: string;
}

export interface GrupoEstudio {
  grupoId: number;
  nombre: string;
  descripcion?: string;
  activo?: boolean;
  fechaCreacion?: string;
  creadorId?: number;
  nombreCreador?: string;
  emailCreador?: string;
  totalAlumnos: number;
  alumnos: AlumnoGrupoResumen[];
  capacitacionesAsignadas: CapacitacionGrupoResumen[];
}

export interface DetalleAlumnoReporte {
  alumnoId: number;
  nombreAlumno: string;
  emailAlumno: string;
  estado: 'APROBADO' | 'DESAPROBADO' | 'PENDIENTE';
  puntaje: number | null;
  fechaEvaluacion: string | null;
  intentosRegistrados: number;
}

export interface ReporteCapacitacion {
  capacitacionId: number;
  codigo: string;
  titulo: string;
  nivel: string;
  notaMinima: number;
  creadorId?: number;
  nombreCreador?: string;
  destinatarioResumen?: string;
  totalAsignados: number;
  totalEvaluados: number;
  totalPendientes: number;
  totalAprobados: number;
  totalDesaprobados: number;
  promedioNotas: number;
  notaMaxima: number | null;
  notaMinimaObtenida: number | null;
  tasaAprobacion: number;
  alumnos: DetalleAlumnoReporte[];
}
