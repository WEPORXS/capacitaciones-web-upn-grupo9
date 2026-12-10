import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { QuizApiService } from '../../services/quiz-api.service';
import { QuizWsService } from '../../services/quiz-ws.service';
import { QuizAudioService } from '../../services/quiz-audio.service';
import {
  QuizEstadoVivo,
  QuizResponderResponse,
  obtenerAvatarQuiz
} from '../../models/quiz.models';

@Component({
  selector: 'app-quiz-unirse',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './quiz-unirse.html',
  styleUrl: './quiz-unirse.css'
})
export class QuizUnirse implements OnInit, OnDestroy {
  public readonly audio = inject(QuizAudioService);
  private readonly quizApi = inject(QuizApiService);
  private readonly quizWs = inject(QuizWsService);
  private readonly route = inject(ActivatedRoute);

  pinInput = '';
  nombreInput = '';
  uniendose = signal(false);
  errorMsg = signal('');

  // Sesión del jugador
  conectadoASala = signal(false);
  wsConectado = signal(false);
  tokenJugador = signal('');
  miNombre = signal('');
  miAvatarId = signal('astronaut');
  miPuntaje = signal(0);

  estadoSala = signal<QuizEstadoVivo | null>(null);
  segundosRestantes = signal(10);

  // Estado de respuesta en la pregunta actual
  opcionEnviada = signal<'A' | 'B' | 'C' | 'D' | null>(null);
  enviandoRespuesta = signal(false);
  ultimoResultadoRespuesta = signal<QuizResponderResponse | null>(null);
  private ultimaPreguntaIdRespondida: number | null = null;
  private intervaloReloj: number | null = null;

  readonly miAvatar = computed(() => obtenerAvatarQuiz(this.miAvatarId()));

  readonly miPosicion = computed(() => {
    const sala = this.estadoSala();
    if (!sala) return null;
    const encontrado = sala.participantes.find((p) => p.nombreCompleto === this.miNombre());
    return encontrado?.posicion || null;
  });

  ngOnInit(): void {
    const pinParam = this.route.snapshot.queryParamMap.get('pin');
    if (pinParam) {
      this.pinInput = pinParam.trim();
    }

    // Intentar reconexión automática si recargó la pestaña móvil
    const guardado = this.leerSesionGuardada();
    if (guardado && (!pinParam || guardado.pin === pinParam.trim())) {
      this.pinInput = guardado.pin;
      this.nombreInput = guardado.nombreCompleto;
      this.reconectarAutomatico(guardado.pin, guardado.nombreCompleto, guardado.tokenJugador);
    }
  }

  ngOnDestroy(): void {
    this.detenerReloj();
    this.quizWs.desconectar();
  }

  unirse(): void {
    const pin = this.pinInput.trim();
    const nombre = this.nombreInput.trim();
    if (!pin || pin.length < 4) {
      this.errorMsg.set('Ingrese el PIN de 6 dígitos de la sala.');
      return;
    }
    if (!nombre || nombre.length < 2) {
      this.errorMsg.set('Ingrese su nombre completo para participar.');
      return;
    }

    this.uniendose.set(true);
    this.errorMsg.set('');

    const guardado = this.leerSesionGuardada();
    const tokenPrevio = guardado?.pin === pin ? guardado.tokenJugador : undefined;

    this.quizApi.unirse({ pin, nombreCompleto: nombre, tokenJugador: tokenPrevio }).subscribe({
      next: (res) => {
        this.uniendose.set(false);
        this.tokenJugador.set(res.tokenJugador);
        this.miNombre.set(res.nombreCompleto);
        this.miAvatarId.set(res.avatarId);
        this.conectadoASala.set(true);
        this.guardarSesionLocal(res.pin, res.nombreCompleto, res.tokenJugador);
        this.aplicarEstadoSala(res.estadoActual);

        this.quizWs.conectar(
          res.pin,
          (nuevo) => this.aplicarEstadoSala(nuevo),
          (ok) => this.wsConectado.set(ok)
        );
      },
      error: (err) => {
        this.uniendose.set(false);
        this.errorMsg.set(err.error?.message || 'No se pudo unir a la sala. Verifique el PIN.');
      }
    });
  }

  private reconectarAutomatico(pin: string, nombre: string, token: string): void {
    this.quizApi.unirse({ pin, nombreCompleto: nombre, tokenJugador: token }).subscribe({
      next: (res) => {
        this.tokenJugador.set(res.tokenJugador);
        this.miNombre.set(res.nombreCompleto);
        this.miAvatarId.set(res.avatarId);
        this.conectadoASala.set(true);
        this.aplicarEstadoSala(res.estadoActual);
        this.quizWs.conectar(
          res.pin,
          (nuevo) => this.aplicarEstadoSala(nuevo),
          (ok) => this.wsConectado.set(ok)
        );
      },
      error: () => {
        this.limpiarSesionLocal();
      }
    });
  }

  marcarOpcion(letra: 'A' | 'B' | 'C' | 'D'): void {
    const sala = this.estadoSala();
    const preg = sala?.preguntaActual;
    if (!sala || !preg || sala.estado !== 'PREGUNTA_ACTIVA') return;
    if (this.opcionEnviada() || this.enviandoRespuesta()) return;

    this.enviandoRespuesta.set(true);
    this.opcionEnviada.set(letra);
    this.ultimaPreguntaIdRespondida = preg.quizPreguntaId;

    this.quizApi
      .responder(sala.pin, {
        tokenJugador: this.tokenJugador(),
        quizPreguntaId: preg.quizPreguntaId,
        opcionMarcada: letra
      })
      .subscribe({
        next: (res) => {
          this.enviandoRespuesta.set(false);
          this.ultimoResultadoRespuesta.set(res);
          this.miPuntaje.set(res.puntajeTotal);
          if (res.esCorrecta) {
            this.audio.sonidoAcierto();
          }
        },
        error: (err) => {
          this.enviandoRespuesta.set(false);
          this.errorMsg.set(err.error?.message || 'No se pudo registrar la respuesta.');
        }
      });
  }

  salirDeSala(): void {
    this.detenerReloj();
    this.quizWs.desconectar();
    this.limpiarSesionLocal();
    this.conectadoASala.set(false);
    this.estadoSala.set(null);
    this.opcionEnviada.set(null);
    this.ultimoResultadoRespuesta.set(null);
  }

  obtenerOpcionesPregunta(): Array<{ letra: 'A' | 'B' | 'C' | 'D'; texto: string }> {
    const p = this.estadoSala()?.preguntaActual;
    if (!p) return [];
    const list: Array<{ letra: 'A' | 'B' | 'C' | 'D'; texto: string }> = [
      { letra: 'A', texto: p.opcionA },
      { letra: 'B', texto: p.opcionB }
    ];
    if (p.cantidadOpciones === 4) {
      list.push(
        { letra: 'C', texto: p.opcionC || '' },
        { letra: 'D', texto: p.opcionD || '' }
      );
    }
    return list;
  }

  private aplicarEstadoSala(estado: QuizEstadoVivo): void {
    this.estadoSala.set(estado);
    this.errorMsg.set('');

    const yo = estado.participantes.find((p) => p.nombreCompleto === this.miNombre());
    if (yo) {
      this.miPuntaje.set(yo.puntajeTotal);
    }

    if (estado.estado === 'PREGUNTA_ACTIVA' && estado.preguntaActual) {
      if (this.ultimaPreguntaIdRespondida !== estado.preguntaActual.quizPreguntaId) {
        this.opcionEnviada.set(null);
        this.ultimoResultadoRespuesta.set(null);
      }
      this.iniciarReloj(estado);
    } else {
      this.detenerReloj();
      if (estado.estado === 'PODIO_FINAL') {
        this.audio.sonidoPodio();
      }
    }
  }

  private iniciarReloj(estado: QuizEstadoVivo): void {
    this.detenerReloj();
    const duracionMs = (estado.duracionSegundos || 10) * 1000;
    const desfase = Date.now() - (estado.servidorAhoraMs || Date.now());
    const inicioLocal = (estado.preguntaInicioMs || Date.now()) + desfase;

    const tick = () => {
      const rest = Math.max(0, duracionMs - (Date.now() - inicioLocal));
      this.segundosRestantes.set(Math.ceil(rest / 1000));
      if (rest <= 0) this.detenerReloj();
    };
    tick();
    this.intervaloReloj = window.setInterval(tick, 200);
  }

  private detenerReloj(): void {
    if (this.intervaloReloj !== null) {
      window.clearInterval(this.intervaloReloj);
      this.intervaloReloj = null;
    }
  }

  private guardarSesionLocal(pin: string, nombreCompleto: string, tokenJugador: string): void {
    try {
      sessionStorage.setItem('shohin_quiz_player', JSON.stringify({ pin, nombreCompleto, tokenJugador }));
    } catch {
      // Ignorar modo privado restringido
    }
  }

  private leerSesionGuardada(): { pin: string; nombreCompleto: string; tokenJugador: string } | null {
    try {
      const raw = sessionStorage.getItem('shohin_quiz_player');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  private limpiarSesionLocal(): void {
    try {
      sessionStorage.removeItem('shohin_quiz_player');
    } catch {
      // Ignorar
    }
  }
}
