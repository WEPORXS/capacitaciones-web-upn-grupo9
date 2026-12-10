import { Injectable, inject } from '@angular/core';
import { Client, IMessage } from '@stomp/stompjs';
import { ApiService } from '../../../core/services/api.service';
import { QuizEstadoVivo } from '../models/quiz.models';

@Injectable({
  providedIn: 'root'
})
export class QuizWsService {
  private readonly apiService = inject(ApiService);
  private client: Client | null = null;
  private pinActivo: string | null = null;

  private obtenerBrokerUrl(): string {
    const apiBase = this.apiService.getBaseUrl();
    const origin = apiBase.replace(/\/api\/v1\/?$/, '');
    if (origin.startsWith('https://')) {
      return origin.replace(/^https:\/\//, 'wss://') + '/ws-quiz';
    }
    return origin.replace(/^http:\/\//, 'ws://') + '/ws-quiz';
  }

  conectar(
    pin: string,
    alRecibirEstado: (estado: QuizEstadoVivo) => void,
    alCambiarConexion?: (conectado: boolean) => void
  ): void {
    this.desconectar();
    this.pinActivo = pin;

    const client = new Client({
      brokerURL: this.obtenerBrokerUrl(),
      reconnectDelay: 2500,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      onConnect: () => {
        alCambiarConexion?.(true);
        client.subscribe(`/topic/quiz/${pin}`, (msg: IMessage) => {
          try {
            const payload = JSON.parse(msg.body) as QuizEstadoVivo;
            alRecibirEstado(payload);
          } catch {
            // Ignorar tramas no JSON
          }
        });
      },
      onWebSocketClose: () => {
        alCambiarConexion?.(false);
      },
      onStompError: () => {
        alCambiarConexion?.(false);
      }
    });

    this.client = client;
    client.activate();
  }

  desconectar(): void {
    if (this.client) {
      try {
        this.client.deactivate();
      } catch {
        // Ignorar al cerrar
      }
      this.client = null;
    }
    this.pinActivo = null;
  }

  getPinActivo(): string | null {
    return this.pinActivo;
  }
}
