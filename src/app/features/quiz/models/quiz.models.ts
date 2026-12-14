export type EstadoQuizSesion =
  | 'LOBBY'
  | 'PREGUNTA_ACTIVA'
  | 'RESULTADO_PREGUNTA'
  | 'PODIO_FINAL'
  | 'FINALIZADA';

export interface QuizPregunta {
  quizPreguntaId?: number;
  capacitacionId: number;
  enunciado: string;
  imagenUrl?: string | null;
  cantidadOpciones: 2 | 4;
  opcionA: string;
  opcionB: string;
  opcionC?: string | null;
  opcionD?: string | null;
  respuestaCorrecta: 'A' | 'B' | 'C' | 'D';
  tiempoSegundos?: number;
  orden?: number;
  activo?: boolean;
}

export interface PreguntaActivaVivo {
  quizPreguntaId: number;
  numero: number;
  enunciado: string;
  imagenUrl?: string | null;
  cantidadOpciones: number;
  opcionA: string;
  opcionB: string;
  opcionC?: string | null;
  opcionD?: string | null;
  tiempoSegundos: number;
  respuestaCorrecta?: string | null;
}

export interface ParticipanteRanking {
  participanteId: number;
  nombreCompleto: string;
  avatarId: string;
  puntajeTotal: number;
  posicion: number;
}

export interface QuizEstadoVivo {
  sesionId: number;
  pin: string;
  nombreTurno?: string | null;
  capacitacionId: number;
  capacitacionCodigo: string;
  capacitacionTitulo: string;
  estado: EstadoQuizSesion;
  preguntaActualIdx: number;
  totalPreguntas: number;
  duracionSegundos: number;
  segundosRestantes: number;
  preguntaInicioMs?: number | null;
  servidorAhoraMs: number;
  fechaCreacion?: string;
  fechaFin?: string | null;
  preguntaActual?: PreguntaActivaVivo | null;
  totalRespuestasPreguntaActual: number;
  distribucionOpciones: Record<string, number>;
  participantes: ParticipanteRanking[];
}

export interface QuizUnirseRequest {
  pin: string;
  nombreCompleto: string;
  tokenJugador?: string;
}

export interface QuizUnirseResponse {
  sesionId: number;
  pin: string;
  participanteId: number;
  nombreCompleto: string;
  avatarId: string;
  tokenJugador: string;
  estadoActual: QuizEstadoVivo;
}

export interface QuizResponderRequest {
  tokenJugador: string;
  quizPreguntaId: number;
  opcionMarcada: 'A' | 'B' | 'C' | 'D';
}

export interface QuizResponderResponse {
  registrada: boolean;
  esCorrecta: boolean;
  puntosObtenidos: number;
  puntajeTotal: number;
  tiempoMs: number;
  mensaje: string;
}

export interface QuizRankingDetalle {
  posicion: number;
  participanteId: number;
  nombreCompleto: string;
  avatarId: string;
  puntajeTotal: number;
  aciertos: number;
  totalRespondidas: number;
  tiempoPromedioMs: number;
}

export interface QuizEstadisticaPregunta {
  numero: number;
  quizPreguntaId: number;
  enunciado: string;
  respuestaCorrecta: string;
  totalRespuestas: number;
  totalAciertos: number;
  porcentajeAcierto: number;
  distribucion: Record<string, number>;
}

export interface QuizReporteSesion {
  sesionId: number;
  pin: string;
  nombreTurno?: string | null;
  capacitacionId: number;
  capacitacionCodigo: string;
  capacitacionTitulo: string;
  estado: EstadoQuizSesion;
  fechaCreacion?: string;
  fechaFin?: string | null;
  totalParticipantes: number;
  totalPreguntas: number;
  porcentajeAciertoGlobal: number;
  ranking: QuizRankingDetalle[];
  estadisticasPorPregunta: QuizEstadisticaPregunta[];
}

export interface AvatarPersonaje {
  id: string;
  nombre: string;
  sigla: string;
  bg: string;
  color: string;
}

export const AVATARES_QUIZ: Record<string, AvatarPersonaje> = {
  astronaut: { id: 'astronaut', nombre: 'Astronauta', sigla: 'AS', bg: '#e0e7ff', color: '#3730a3' },
  fox:       { id: 'fox',       nombre: 'Zorro',      sigla: 'ZO', bg: '#ffedd5', color: '#c2410c' },
  owl:       { id: 'owl',       nombre: 'Búho',       sigla: 'BU', bg: '#f3e8ff', color: '#6b21a8' },
  panda:     { id: 'panda',     nombre: 'Panda',      sigla: 'PA', bg: '#f1f5f9', color: '#0f172a' },
  robot:     { id: 'robot',     nombre: 'Robot',      sigla: 'RB', bg: '#cffafe', color: '#155e75' },
  cat:       { id: 'cat',       nombre: 'Gato',       sigla: 'GA', bg: '#fce7f3', color: '#9d174d' },
  lion:      { id: 'lion',      nombre: 'León',       sigla: 'LE', bg: '#fef3c7', color: '#b45309' },
  koala:     { id: 'koala',     nombre: 'Koala',      sigla: 'KO', bg: '#e2e8f0', color: '#334155' },
  penguin:   { id: 'penguin',   nombre: 'Pingüino',   sigla: 'PI', bg: '#dbeafe', color: '#1d4ed8' },
  dragon:    { id: 'dragon',    nombre: 'Dragón',     sigla: 'DR', bg: '#dcfce7', color: '#15803d' },
  unicorn:   { id: 'unicorn',   nombre: 'Unicornio',  sigla: 'UN', bg: '#fae8ff', color: '#86198f' },
  tiger:     { id: 'tiger',     nombre: 'Tigre',      sigla: 'TI', bg: '#fee2e2', color: '#991b1b' }
};

export function obtenerAvatarQuiz(avatarId?: string): AvatarPersonaje {
  if (!avatarId) return AVATARES_QUIZ['astronaut'];
  return AVATARES_QUIZ[avatarId] || AVATARES_QUIZ['astronaut'];
}
