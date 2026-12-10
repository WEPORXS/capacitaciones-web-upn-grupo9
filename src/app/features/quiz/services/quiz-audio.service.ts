import { Injectable, signal } from '@angular/core';

/**
 * Motor ligero de música rítmica y efectos de sonido con Web Audio API
 * (sin archivos MP3 externos, con control de silencio accesible).
 */
@Injectable({
  providedIn: 'root'
})
export class QuizAudioService {
  readonly silenciado = signal(false);

  private ctx: AudioContext | null = null;
  private intervaloMusica: number | null = null;
  private pasoRitmo = 0;

  private asegurarContexto(): AudioContext | null {
    if (this.silenciado() || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  alternarSilencio(): void {
    const nuevo = !this.silenciado();
    this.silenciado.set(nuevo);
    if (nuevo) {
      this.detenerMusicaFondo();
    }
  }

  iniciarMusicaCountdown(): void {
    this.detenerMusicaFondo();
    if (this.silenciado()) return;

    const notas = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 349.23];
    this.pasoRitmo = 0;

    this.intervaloMusica = window.setInterval(() => {
      const ctx = this.asegurarContexto();
      if (!ctx) return;
      const freq = notas[this.pasoRitmo % notas.length];
      this.tocarNota(ctx, freq, 0.14, 'triangle', 0.06);
      this.pasoRitmo++;
    }, 320);
  }

  detenerMusicaFondo(): void {
    if (this.intervaloMusica !== null) {
      window.clearInterval(this.intervaloMusica);
      this.intervaloMusica = null;
    }
  }

  sonidoTickFinal(): void {
    const ctx = this.asegurarContexto();
    if (!ctx) return;
    this.tocarNota(ctx, 880, 0.08, 'sine', 0.08);
  }

  sonidoAcierto(): void {
    const ctx = this.asegurarContexto();
    if (!ctx) return;
    this.tocarNota(ctx, 523.25, 0.12, 'sine', 0.1);
    setTimeout(() => this.tocarNota(ctx, 659.25, 0.12, 'sine', 0.1), 110);
    setTimeout(() => this.tocarNota(ctx, 783.99, 0.22, 'sine', 0.12), 220);
  }

  sonidoPodio(): void {
    const ctx = this.asegurarContexto();
    if (!ctx) return;
    const fanfarria = [523.25, 659.25, 783.99, 1046.5];
    fanfarria.forEach((f, idx) => {
      setTimeout(() => this.tocarNota(ctx, f, 0.25, 'triangle', 0.11), idx * 140);
    });
  }

  private tocarNota(
    ctx: AudioContext,
    freq: number,
    duracion: number,
    tipo: OscillatorType,
    volumen: number
  ): void {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tipo;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(volumen, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duracion);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duracion);
    } catch {
      // Ignorar si el navegador bloqueó audio sin gesto previo
    }
  }
}
