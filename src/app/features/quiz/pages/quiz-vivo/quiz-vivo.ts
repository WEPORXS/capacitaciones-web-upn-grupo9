import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import QRCode from 'qrcode';
import { AuthService } from '../../../../core/services/auth.service';
import { ApiService } from '../../../../core/services/api.service';
import { Capacitacion } from '../../../../core/models/api.models';
import { QuizApiService } from '../../services/quiz-api.service';
import { QuizWsService } from '../../services/quiz-ws.service';
import { QuizAudioService } from '../../services/quiz-audio.service';
import {
  QuizEstadoVivo,
  QuizPregunta,
  QuizReporteSesion,
  obtenerAvatarQuiz
} from '../../models/quiz.models';

@Component({
  selector: 'app-quiz-vivo',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './quiz-vivo.html',
  styleUrl: './quiz-vivo.css'
})
export class QuizVivo implements OnInit, OnDestroy {
  public readonly authService = inject(AuthService);
  public readonly audio = inject(QuizAudioService);
  private readonly apiService = inject(ApiService);
  private readonly quizApi = inject(QuizApiService);
  private readonly quizWs = inject(QuizWsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly esGestor = computed(
    () => this.authService.hasRole('ADMIN') || this.authService.hasRole('CREADOR')
  );

  // Pestañas del gestor: PREGUNTAS | REPORTES
  pestanaActiva = signal<'PREGUNTAS' | 'REPORTES'>('PREGUNTAS');

  capacitaciones = signal<Capacitacion[]>([]);
  capacitacionSeleccionadaId = signal<number | null>(null);
  preguntas = signal<QuizPregunta[]>([]);
  cargandoPreguntas = signal(false);

  // Formulario CRUD de pregunta
  mostrarFormPregunta = signal(false);
  editandoPreguntaId = signal<number | null>(null);
  subiendoImagen = signal(false);
  guardandoPregunta = signal(false);
  formPregunta: QuizPregunta = this.crearFormularioVacio(0);

  // Sala en vivo (proyector)
  sesionActiva = signal<QuizEstadoVivo | null>(null);
  wsConectado = signal(false);
  qrDataUrl = signal<string>('');
  urlAccesoPublico = signal<string>('');
  copiadoOk = signal(false);
  segundosRestantesVisual = signal(10);
  procesandoAccionVivo = signal(false);

  // Reportes y analítica
  sesionesHistorial = signal<QuizReporteSesion[]>([]);
  cargandoReportes = signal(false);
  reporteDetalle = signal<QuizReporteSesion | null>(null);
  descargandoCsv = signal(false);

  // Acceso rápido alumno si entra por el menú izquierdo
  pinRapidoAlumno = '';

  mensajeExito = signal('');
  mensajeError = signal('');

  private intervaloReloj: number | null = null;
  private ultimoEstadoSonido = '';

  readonly podioTop3 = computed(() => {
    const lista = this.sesionActiva()?.participantes || [];
    return {
      primero: lista[0] || null,
      segundo: lista[1] || null,
      tercero: lista[2] || null
    };
  });

  ngOnInit(): void {
    if (!this.esGestor()) {
      return;
    }

    const capIdParam = Number(this.route.snapshot.queryParamMap.get('capacitacionId')) || null;
    this.cargarCapacitaciones(capIdParam);
    this.cargarHistorialSesiones();
  }

  ngOnDestroy(): void {
    this.detenerRelojVisual();
    this.audio.detenerMusicaFondo();
    this.quizWs.desconectar();
  }

  obtenerAvatar(avatarId?: string) {
    return obtenerAvatarQuiz(avatarId);
  }

  irAUnirseConPin(): void {
    const pin = this.pinRapidoAlumno.trim();
    this.router.navigate(['/quiz/unirse'], pin ? { queryParams: { pin } } : undefined);
  }

  private crearFormularioVacio(capacitacionId: number): QuizPregunta {
    return {
      capacitacionId,
      enunciado: '',
      imagenUrl: '',
      cantidadOpciones: 4,
      opcionA: '',
      opcionB: '',
      opcionC: '',
      opcionD: '',
      respuestaCorrecta: 'A',
      tiempoSegundos: 10
    };
  }

  private cargarCapacitaciones(preferidaId: number | null): void {
    this.apiService.listarCapacitaciones().subscribe({
      next: (lista) => {
        const caps = lista || [];
        this.capacitaciones.set(caps);
        if (caps.length === 0) return;

        const elegida =
          (preferidaId && caps.find((c) => c.capacitacionId === preferidaId)) || caps[0];
        if (elegida.capacitacionId) {
          this.seleccionarCapacitacion(elegida.capacitacionId);
        }
      },
      error: () => this.mensajeError.set('No se pudieron cargar las capacitaciones.')
    });
  }

  seleccionarCapacitacion(capId: number): void {
    this.capacitacionSeleccionadaId.set(Number(capId));
    this.mostrarFormPregunta.set(false);
    this.cargarPreguntas(Number(capId));
  }

  cargarPreguntas(capId: number): void {
    this.cargandoPreguntas.set(true);
    this.quizApi.listarPreguntas(capId).subscribe({
      next: (lista) => {
        this.preguntas.set(lista || []);
        this.cargandoPreguntas.set(false);
      },
      error: (err) => {
        this.cargandoPreguntas.set(false);
        this.mensajeError.set(err.error?.message || 'No se pudieron cargar las preguntas del Quiz.');
      }
    });
  }

  abrirNuevaPregunta(): void {
    const capId = this.capacitacionSeleccionadaId();
    if (!capId) return;
    this.mensajeError.set('');
    this.editandoPreguntaId.set(null);
    this.formPregunta = this.crearFormularioVacio(capId);
    this.mostrarFormPregunta.set(true);
  }

  abrirEditarPregunta(p: QuizPregunta): void {
    this.mensajeError.set('');
    this.editandoPreguntaId.set(p.quizPreguntaId || null);
    this.formPregunta = {
      capacitacionId: p.capacitacionId,
      enunciado: p.enunciado,
      imagenUrl: p.imagenUrl || '',
      cantidadOpciones: p.cantidadOpciones === 2 ? 2 : 4,
      opcionA: p.opcionA,
      opcionB: p.opcionB,
      opcionC: p.opcionC || '',
      opcionD: p.opcionD || '',
      respuestaCorrecta: p.respuestaCorrecta,
      tiempoSegundos: p.tiempoSegundos || 10,
      orden: p.orden
    };
    this.mostrarFormPregunta.set(true);
  }

  cambiarCantidadOpciones(cantidad: 2 | 4): void {
    this.formPregunta.cantidadOpciones = cantidad;
    if (cantidad === 2 && this.formPregunta.respuestaCorrecta !== 'A' && this.formPregunta.respuestaCorrecta !== 'B') {
      this.formPregunta.respuestaCorrecta = 'A';
    }
  }

  alSubirImagenPregunta(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const capId = this.capacitacionSeleccionadaId();
    if (!file || !capId) return;

    this.subiendoImagen.set(true);
    this.mensajeError.set('');
    this.apiService.subirArchivo(file, `curso-${capId}/imagenes`).subscribe({
      next: (adj) => {
        this.subiendoImagen.set(false);
        this.formPregunta.imagenUrl = adj.url;
        input.value = '';
      },
      error: (err) => {
        this.subiendoImagen.set(false);
        this.mensajeError.set(err.error?.message || 'No se pudo subir la imagen.');
        input.value = '';
      }
    });
  }

  guardarPregunta(): void {
    const capId = this.capacitacionSeleccionadaId();
    if (!capId) return;
    if (!this.formPregunta.enunciado.trim() || !this.formPregunta.opcionA.trim() || !this.formPregunta.opcionB.trim()) {
      this.mensajeError.set('Complete el enunciado y las opciones A y B.');
      return;
    }
    if (
      this.formPregunta.cantidadOpciones === 4 &&
      (!this.formPregunta.opcionC?.trim() || !this.formPregunta.opcionD?.trim())
    ) {
      this.mensajeError.set('Complete las opciones C y D o cambie el modo a 2 opciones.');
      return;
    }

    this.guardandoPregunta.set(true);
    this.mensajeError.set('');
    const payload: QuizPregunta = { ...this.formPregunta, capacitacionId: capId };
    const idEdicion = this.editandoPreguntaId();

    const obs = idEdicion
      ? this.quizApi.actualizarPregunta(idEdicion, payload)
      : this.quizApi.crearPregunta(payload);

    obs.subscribe({
      next: () => {
        this.guardandoPregunta.set(false);
        this.mostrarFormPregunta.set(false);
        this.mensajeExito.set(idEdicion ? 'Pregunta actualizada.' : 'Pregunta agregada al Quiz.');
        this.cargarPreguntas(capId);
      },
      error: (err) => {
        this.guardandoPregunta.set(false);
        this.mensajeError.set(err.error?.message || 'No se pudo guardar la pregunta.');
      }
    });
  }

  eliminarPregunta(p: QuizPregunta): void {
    if (!p.quizPreguntaId || !confirm('¿Eliminar esta pregunta del Quiz en Vivo?')) return;
    this.quizApi.eliminarPregunta(p.quizPreguntaId).subscribe({
      next: () => {
        this.mensajeExito.set('Pregunta eliminada.');
        if (this.capacitacionSeleccionadaId()) {
          this.cargarPreguntas(this.capacitacionSeleccionadaId()!);
        }
      },
      error: (err) => this.mensajeError.set(err.error?.message || 'No se pudo eliminar la pregunta.')
    });
  }

  // =========================================================
  // SALA EN VIVO (PROYECTOR): PIN, QR, TEMPORIZADOR 10s, PODIO
  // =========================================================

  iniciarSalaEnVivo(): void {
    const capId = this.capacitacionSeleccionadaId();
    if (!capId) return;
    if (this.preguntas().length === 0) {
      this.mensajeError.set('Primero agregue al menos una pregunta para iniciar el Quiz.');
      return;
    }

    this.procesandoAccionVivo.set(true);
    this.mensajeError.set('');
    this.quizApi.crearSesion(capId).subscribe({
      next: (estado) => {
        this.procesandoAccionVivo.set(false);
        this.aplicarEstadoVivo(estado);
        this.generarQrSala(estado.pin);
        this.quizWs.conectar(
          estado.pin,
          (nuevoEstado) => this.aplicarEstadoVivo(nuevoEstado),
          (ok) => this.wsConectado.set(ok)
        );
      },
      error: (err) => {
        this.procesandoAccionVivo.set(false);
        this.mensajeError.set(err.error?.message || 'No se pudo iniciar la sala en vivo.');
      }
    });
  }

  private generarQrSala(pin: string): void {
    const url = `${window.location.origin}/quiz/unirse?pin=${encodeURIComponent(pin)}`;
    this.urlAccesoPublico.set(url);
    QRCode.toDataURL(url, { width: 240, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } })
      .then((dataUrl) => this.qrDataUrl.set(dataUrl))
      .catch(() => this.qrDataUrl.set(''));
  }

  copiarEnlaceSala(): void {
    const url = this.urlAccesoPublico();
    if (!url) return;
    navigator.clipboard?.writeText(url).then(() => {
      this.copiadoOk.set(true);
      setTimeout(() => this.copiadoOk.set(false), 2000);
    });
  }

  avanzarSiguientePregunta(): void {
    const sesion = this.sesionActiva();
    if (!sesion || this.procesandoAccionVivo()) return;
    this.procesandoAccionVivo.set(true);
    this.quizApi.siguientePregunta(sesion.pin).subscribe({
      next: (estado) => {
        this.procesandoAccionVivo.set(false);
        this.aplicarEstadoVivo(estado);
      },
      error: (err) => {
        this.procesandoAccionVivo.set(false);
        this.mensajeError.set(err.error?.message || 'No se pudo avanzar de pregunta.');
      }
    });
  }

  revelarResultadoAhora(): void {
    const sesion = this.sesionActiva();
    if (!sesion || this.procesandoAccionVivo()) return;
    this.procesandoAccionVivo.set(true);
    this.quizApi.mostrarResultado(sesion.pin).subscribe({
      next: (estado) => {
        this.procesandoAccionVivo.set(false);
        this.aplicarEstadoVivo(estado);
      },
      error: () => this.procesandoAccionVivo.set(false)
    });
  }

  cerrarSalaYVerReporte(): void {
    const sesion = this.sesionActiva();
    if (!sesion) return;
    const sesionId = sesion.sesionId;

    this.quizApi.finalizarSesion(sesion.pin).subscribe({
      next: () => {
        this.salirDeProyector();
        this.pestanaActiva.set('REPORTES');
        this.cargarHistorialSesiones();
        this.verDetalleReporte(sesionId);
      },
      error: () => {
        this.salirDeProyector();
        this.pestanaActiva.set('REPORTES');
        this.cargarHistorialSesiones();
      }
    });
  }

  salirDeProyector(): void {
    this.detenerRelojVisual();
    this.audio.detenerMusicaFondo();
    this.quizWs.desconectar();
    this.sesionActiva.set(null);
    this.wsConectado.set(false);
    this.ultimoEstadoSonido = '';
  }

  private aplicarEstadoVivo(estado: QuizEstadoVivo): void {
    this.sesionActiva.set(estado);
    const claveSonido = `${estado.estado}-${estado.preguntaActualIdx}`;

    if (estado.estado === 'PREGUNTA_ACTIVA') {
      this.iniciarRelojVisual(estado);
      if (this.ultimoEstadoSonido !== claveSonido) {
        this.ultimoEstadoSonido = claveSonido;
        this.audio.iniciarMusicaCountdown();
      }
    } else {
      this.detenerRelojVisual();
      this.audio.detenerMusicaFondo();
      if (this.ultimoEstadoSonido !== claveSonido) {
        this.ultimoEstadoSonido = claveSonido;
        if (estado.estado === 'RESULTADO_PREGUNTA') {
          this.audio.sonidoAcierto();
        } else if (estado.estado === 'PODIO_FINAL') {
          this.audio.sonidoPodio();
          this.cargarHistorialSesiones();
        }
      }
    }
  }

  private iniciarRelojVisual(estado: QuizEstadoVivo): void {
    this.detenerRelojVisual();
    const duracionMs = (estado.duracionSegundos || 10) * 1000;
    const desfase = Date.now() - (estado.servidorAhoraMs || Date.now());
    const inicioLocal = (estado.preguntaInicioMs || Date.now()) + desfase;

    const actualizar = () => {
      const restanteMs = Math.max(0, duracionMs - (Date.now() - inicioLocal));
      const seg = Math.ceil(restanteMs / 1000);
      const prev = this.segundosRestantesVisual();
      this.segundosRestantesVisual.set(seg);
      if (seg > 0 && seg <= 3 && seg !== prev) {
        this.audio.sonidoTickFinal();
      }
      if (restanteMs <= 0) {
        this.detenerRelojVisual();
      }
    };

    actualizar();
    this.intervaloReloj = window.setInterval(actualizar, 200);
  }

  private detenerRelojVisual(): void {
    if (this.intervaloReloj !== null) {
      window.clearInterval(this.intervaloReloj);
      this.intervaloReloj = null;
    }
  }

  obtenerOpcionesActivas(): Array<{ letra: 'A' | 'B' | 'C' | 'D'; texto: string; votos: number }> {
    const p = this.sesionActiva()?.preguntaActual;
    if (!p) return [];
    const dist = this.sesionActiva()?.distribucionOpciones || {};
    const base: Array<{ letra: 'A' | 'B' | 'C' | 'D'; texto: string; votos: number }> = [
      { letra: 'A', texto: p.opcionA, votos: dist['A'] || 0 },
      { letra: 'B', texto: p.opcionB, votos: dist['B'] || 0 }
    ];
    if (p.cantidadOpciones === 4) {
      base.push(
        { letra: 'C', texto: p.opcionC || '', votos: dist['C'] || 0 },
        { letra: 'D', texto: p.opcionD || '', votos: dist['D'] || 0 }
      );
    }
    return base;
  }

  porcentajeBarraVotos(votos: number): number {
    const total = this.sesionActiva()?.totalRespuestasPreguntaActual || 0;
    if (total === 0) return 0;
    return Math.round((votos * 100) / total);
  }

  // =========================================================
  // ANALÍTICA Y REPORTES CSV
  // =========================================================

  cargarHistorialSesiones(): void {
    this.cargandoReportes.set(true);
    this.quizApi.listarSesiones().subscribe({
      next: (lista) => {
        this.sesionesHistorial.set(lista || []);
        this.cargandoReportes.set(false);
      },
      error: () => this.cargandoReportes.set(false)
    });
  }

  verDetalleReporte(sesionId: number): void {
    this.quizApi.obtenerReporteSesion(sesionId).subscribe({
      next: (rep) => this.reporteDetalle.set(rep),
      error: (err) => this.mensajeError.set(err.error?.message || 'No se pudo cargar el reporte.')
    });
  }

  descargarCsv(sesionId: number): void {
    this.descargandoCsv.set(true);
    this.quizApi.descargarReporteCsv(sesionId).subscribe({
      next: (blob) => {
        this.descargandoCsv.set(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `reporte-quiz-sesion-${sesionId}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => {
        this.descargandoCsv.set(false);
        this.mensajeError.set('No se pudo descargar el reporte CSV.');
      }
    });
  }

  imprimirReportePdf(rep: QuizReporteSesion): void {
    const escapar = (txt?: string | null) =>
      (txt || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    const fecha = rep.fechaCreacion ? new Date(rep.fechaCreacion).toLocaleString('es-PE') : '-';
    const filasRanking = rep.ranking
      .map(
        (r) => `
        <tr>
          <td><strong>${r.posicion}°</strong></td>
          <td>${escapar(r.nombreCompleto)}</td>
          <td><strong>${r.puntajeTotal} pts</strong></td>
          <td>${r.aciertos} / ${r.totalRespondidas}</td>
          <td>${(r.tiempoPromedioMs / 1000).toFixed(2)} s</td>
        </tr>`
      )
      .join('');

    const filasPreguntas = rep.estadisticasPorPregunta
      .map(
        (ep) => `
        <tr>
          <td>${ep.numero}</td>
          <td>${escapar(ep.enunciado)}</td>
          <td><strong>${escapar(ep.respuestaCorrecta)}</strong></td>
          <td>${ep.totalAciertos} / ${ep.totalRespuestas}</td>
          <td><strong>${ep.porcentajeAcierto}%</strong></td>
        </tr>`
      )
      .join('');

    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Reporte Quiz en Vivo - PIN ${escapar(rep.pin)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #9b111e; padding-bottom: 12px; margin-bottom: 18px; }
    .brand { font-size: 18px; font-weight: 800; color: #9b111e; }
    .sub { font-size: 12px; color: #64748b; margin-top: 2px; }
    .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; }
    .kpi-lbl { font-size: 11px; color: #64748b; font-weight: 700; text-transform: uppercase; }
    .kpi-val { font-size: 20px; font-weight: 800; margin-top: 4px; }
    h3 { font-size: 14px; margin: 18px 0 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #e2e8f0; padding: 7px 10px; text-align: left; }
    th { background: #f8fafc; font-weight: 700; color: #334155; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">SHOHÍN · CapacitaLab — Reporte de Quiz en Vivo</div>
      <div class="sub">${escapar(rep.capacitacionCodigo)} · ${escapar(rep.capacitacionTitulo)}</div>
    </div>
    <div style="text-align:right; font-size:12px;">
      <div><strong>PIN:</strong> ${escapar(rep.pin)}</div>
      <div class="sub">${escapar(fecha)}</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi"><div class="kpi-lbl">Participantes</div><div class="kpi-val">${rep.totalParticipantes}</div></div>
    <div class="kpi"><div class="kpi-lbl">Acierto Global</div><div class="kpi-val">${rep.porcentajeAciertoGlobal}%</div></div>
    <div class="kpi"><div class="kpi-lbl">Preguntas</div><div class="kpi-val">${rep.totalPreguntas}</div></div>
  </div>

  <h3>Ranking de Participantes</h3>
  <table>
    <thead><tr><th>#</th><th>Participante</th><th>Puntaje</th><th>Aciertos</th><th>Tiempo prom.</th></tr></thead>
    <tbody>${filasRanking || '<tr><td colspan="5">Sin participantes</td></tr>'}</tbody>
  </table>

  <h3>Estadísticas por Pregunta</h3>
  <table>
    <thead><tr><th>N°</th><th>Enunciado</th><th>Correcta</th><th>Aciertos</th><th>% Acierto</th></tr></thead>
    <tbody>${filasPreguntas || '<tr><td colspan="5">Sin preguntas</td></tr>'}</tbody>
  </table>
</body>
</html>`;

    const ventana = window.open('', '_blank', 'width=920,height=700');
    if (!ventana) return;
    ventana.document.open();
    ventana.document.write(html);
    ventana.document.close();
    ventana.focus();
    setTimeout(() => ventana.print(), 250);
  }
}
