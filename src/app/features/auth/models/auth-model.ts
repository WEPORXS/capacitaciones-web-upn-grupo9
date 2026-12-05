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
