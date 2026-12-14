export interface CrearAsistenciaSesionRequest {
  capacitacionId: number;
  nombreTurno?: string;
  modalidad: 'PRESENCIAL' | 'VIRTUAL';
}

export interface AsistenciaRegistro {
  registroId: number;
  sesionId: number;
  nombreTurno?: string;
  modalidad?: string;
  perfilId?: number | null;
  dni: string;
  nombreCompleto: string;
  area?: string | null;
  planilla?: string | null;
  firmaBase64?: string | null;
  origen: 'QR' | 'MANUAL' | string;
  fechaRegistro: string;
}

export interface AsistenciaSesion {
  sesionId: number;
  codigo: string;
  capacitacionId: number;
  capacitacionCodigo: string;
  capacitacionTitulo: string;
  nombreInstructor: string;
  nombreTurno?: string;
  modalidad: 'PRESENCIAL' | 'VIRTUAL' | string;
  abierta: boolean;
  fechaApertura: string;
  fechaCierre?: string | null;
  totalAsistentes: number;
  registros: AsistenciaRegistro[];
}

export interface ValidarDniResponse {
  sesionAbierta: boolean;
  capacitacionCodigo: string;
  capacitacionTitulo: string;
  nombreTurno?: string;
  modalidad: string;
  encontradoEnPlanilla: boolean;
  nombreEnmascarado?: string | null;
  area?: string | null;
  planilla?: string | null;
  yaRegistrado: boolean;
}

export interface RegistrarAsistenciaPayload {
  codigo?: string;
  dni: string;
  nombreCompleto?: string;
  area?: string;
  planilla?: string;
  firmaBase64?: string | null;
}

export interface FaltantePlanilla {
  perfilId: number;
  dni?: string | null;
  nombreCompleto: string;
  email: string;
  area?: string | null;
  planilla?: string | null;
}

export interface ConsolidadoAsistencia {
  capacitacionId: number;
  capacitacionCodigo: string;
  capacitacionTitulo: string;
  nombreInstructor: string;
  totalSesiones: number;
  totalPlanillaAsignada: number;
  totalAsistentesUnicos: number;
  totalFaltantes: number;
  porcentajeAsistencia: number;
  asistentes: AsistenciaRegistro[];
  faltantes: FaltantePlanilla[];
}
