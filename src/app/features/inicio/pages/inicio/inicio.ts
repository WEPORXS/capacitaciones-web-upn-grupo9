import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '../../../../core/services/api.service';
import { AuthService } from '../../../../core/services/auth.service';
import {
  Capacitacion,
  EvaluacionResponse,
  GrupoEstudio,
  PerfilUsuario,
  ReporteCapacitacion
} from '../../../../core/models/api.models';

export interface InsigniaAlumno {
  id: string;
  titulo: string;
  descripcion: string;
  tema: 'emerald' | 'amber' | 'slate' | 'crimson';
  desbloqueada: boolean;
}

export interface ResumenCreador {
  nombre: string;
  totalCursos: number;
  totalEvaluados: number;
  totalAprobados: number;
  tasaAprobacion: number;
}

@Component({
  selector: 'app-inicio',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './inicio.html',
  styleUrl: './inicio.css'
})
export class Inicio implements OnInit {
  private readonly api = inject(ApiService);
  public readonly auth = inject(AuthService);

  // Constante de circunferencia para el anillo SVG (radio = 50 -> 2 * PI * 50)
  readonly ringCircunferencia = 314.16;

  cargando = signal(true);
  errorMsg = signal('');

  capacitaciones = signal<Capacitacion[]>([]);
  evaluaciones = signal<EvaluacionResponse[]>([]);
  reportesCursos = signal<ReporteCapacitacion[]>([]);
  grupos = signal<GrupoEstudio[]>([]);
  perfiles = signal<PerfilUsuario[]>([]);

  usuario = computed(() => this.auth.getCurrentUser());
  esAdmin = computed(() => this.auth.hasRole('ADMIN'));
  esCreador = computed(() => this.auth.hasRole('CREADOR'));
  esAlumno = computed(() => this.auth.hasRole('ALUMNO'));
  esGestor = computed(() => this.esAdmin() || this.esCreador());

  saludo = computed(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Buenos días';
    if (h < 19) return 'Buenas tardes';
    return 'Buenas noches';
  });

  fechaHoyTexto = computed(() => {
    const txt = new Date().toLocaleDateString('es-PE', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
    return txt.charAt(0).toUpperCase() + txt.slice(1);
  });

  primerNombre = computed(() => {
    const full = this.usuario()?.nombreCompleto || 'Usuario';
    return full.trim().split(/\s+/)[0];
  });

  // ==========================
  // MÉTRICAS PARA ALUMNO
  // ==========================
  private idsCursosAprobadosAlumno = computed(() => {
    const set = new Set<number>();
    for (const ev of this.evaluaciones()) {
      if (ev.aprobado) set.add(ev.capacitacionId);
    }
    return set;
  });

  alumnoTotalAsignadas = computed(() => this.capacitaciones().length);
  alumnoTotalAprobadas = computed(() => {
    const aprobados = this.idsCursosAprobadosAlumno();
    return this.capacitaciones().filter((c) => c.capacitacionId && aprobados.has(c.capacitacionId)).length;
  });
  alumnoTotalPendientes = computed(() =>
    Math.max(0, this.alumnoTotalAsignadas() - this.alumnoTotalAprobadas())
  );
  alumnoPorcentajeAvance = computed(() => {
    const total = this.alumnoTotalAsignadas();
    if (total === 0) return 0;
    return Math.round((this.alumnoTotalAprobadas() / total) * 100);
  });
  alumnoPromedio = computed(() => {
    const evs = this.evaluaciones();
    if (evs.length === 0) return 0;
    const suma = evs.reduce((acc, e) => acc + (e.puntaje || 0), 0);
    return Math.round((suma / evs.length) * 10) / 10;
  });

  alumnoCursosPendientes = computed(() => {
    const aprobados = this.idsCursosAprobadosAlumno();
    return this.capacitaciones().filter((c) => !c.capacitacionId || !aprobados.has(c.capacitacionId));
  });

  alumnoInsignias = computed<InsigniaAlumno[]>(() => {
    const evs = this.evaluaciones();
    const aprobadas = this.alumnoTotalAprobadas();
    const total = this.alumnoTotalAsignadas();
    const tieneSobresaliente = evs.some((e) => (e.puntaje || 0) >= 18);

    return [
      {
        id: 'primer-paso',
        titulo: 'Primer paso',
        descripcion: 'Rinde tu primera evaluación en el campus.',
        tema: 'slate',
        desbloqueada: evs.length >= 1
      },
      {
        id: 'aprobado',
        titulo: 'Curso aprobado',
        descripcion: 'Aprueba al menos una capacitación asignada.',
        tema: 'emerald',
        desbloqueada: aprobadas >= 1
      },
      {
        id: 'destacado',
        titulo: 'Nota sobresaliente',
        descripcion: 'Obtén 18 o más en una evaluación.',
        tema: 'amber',
        desbloqueada: tieneSobresaliente
      },
      {
        id: 'meta-100',
        titulo: 'Cumplimiento 100%',
        descripcion: 'Aprueba todas tus capacitaciones asignadas.',
        tema: 'crimson',
        desbloqueada: total > 0 && aprobadas === total
      }
    ];
  });

  alumnoInsigniasLogradas = computed(
    () => this.alumnoInsignias().filter((i) => i.desbloqueada).length
  );

  // ==========================
  // MÉTRICAS PARA ADMIN / CREADOR
  // ==========================
  gestorTotalCursos = computed(() => this.capacitaciones().length);
  gestorTotalEvaluaciones = computed(() => this.evaluaciones().length);
  gestorTotalGrupos = computed(() => this.grupos().length);
  gestorTotalColaboradores = computed(
    () => this.perfiles().filter((p) => p.rol === 'ALUMNO' && p.activo !== false).length
  );
  gestorTotalPendientes = computed(() =>
    this.reportesCursos().reduce((acc, r) => acc + (r.totalPendientes || 0), 0)
  );

  gestorTasaAprobacion = computed(() => {
    const evs = this.evaluaciones();
    if (evs.length === 0) return 0;
    const aprob = evs.filter((e) => e.aprobado).length;
    return Math.round((aprob / evs.length) * 100);
  });

  gestorPromedioGlobal = computed(() => {
    const evs = this.evaluaciones();
    if (evs.length === 0) return 0;
    const suma = evs.reduce((acc, e) => acc + (e.puntaje || 0), 0);
    return Math.round((suma / evs.length) * 10) / 10;
  });

  // Porcentaje principal del anillo SVG en el Hero
  porcentajeHero = computed(() =>
    this.esAlumno() ? this.alumnoPorcentajeAvance() : this.gestorTasaAprobacion()
  );

  ringDashOffset = computed(() => {
    const pct = Math.max(0, Math.min(100, this.porcentajeHero()));
    return this.ringCircunferencia * (1 - pct / 100);
  });

  seguimientoCursos = computed(() =>
    [...this.reportesCursos()]
      .sort((a, b) => (b.totalPendientes || 0) - (a.totalPendientes || 0))
      .slice(0, 6)
  );

  resumenPorCreador = computed<ResumenCreador[]>(() => {
    const mapa = new Map<string, { cursos: number; evaluados: number; aprobados: number }>();

    for (const c of this.capacitaciones()) {
      const nombre = c.nombreCreador || 'Sistema SHOHÍN';
      const entry = mapa.get(nombre) || { cursos: 0, evaluados: 0, aprobados: 0 };
      entry.cursos += 1;
      mapa.set(nombre, entry);
    }

    for (const r of this.reportesCursos()) {
      const nombre = r.nombreCreador || 'Sistema SHOHÍN';
      const entry = mapa.get(nombre) || { cursos: 0, evaluados: 0, aprobados: 0 };
      entry.evaluados += r.totalEvaluados || 0;
      entry.aprobados += r.totalAprobados || 0;
      mapa.set(nombre, entry);
    }

    return Array.from(mapa.entries())
      .map(([nombre, v]) => ({
        nombre,
        totalCursos: v.cursos,
        totalEvaluados: v.evaluados,
        totalAprobados: v.aprobados,
        tasaAprobacion: v.evaluados > 0 ? Math.round((v.aprobados / v.evaluados) * 100) : 0
      }))
      .sort((a, b) => b.totalCursos - a.totalCursos);
  });

  // ==========================
  // AGENDA PRÓXIMA (TODOS LOS ROLES)
  // ==========================
  proximasEnCalendario = computed(() => {
    const ahora = new Date();
    return this.capacitaciones()
      .filter((c) => {
        if (!c.fechaInicio && !c.fechaFin) return false;
        const fin = c.fechaFin ? new Date(c.fechaFin) : null;
        return !fin || fin >= ahora;
      })
      .sort((a, b) => {
        const fa = a.fechaInicio || a.fechaFin || '';
        const fb = b.fechaInicio || b.fechaFin || '';
        return fa.localeCompare(fb);
      })
      .slice(0, 5);
  });

  ultimasEvaluaciones = computed(() => this.evaluaciones().slice(0, 6));

  ngOnInit(): void {
    this.cargarResumen();
  }

  cargarResumen(): void {
    this.cargando.set(true);
    this.errorMsg.set('');

    if (this.esGestor()) {
      forkJoin({
        capacitaciones: this.api.listarCapacitaciones().pipe(catchError(() => of([] as Capacitacion[]))),
        evaluaciones: this.api.listarEvaluaciones().pipe(catchError(() => of([] as EvaluacionResponse[]))),
        reportes: this.api.obtenerReportePorCursos().pipe(catchError(() => of([] as ReporteCapacitacion[]))),
        grupos: this.api.listarGrupos().pipe(catchError(() => of([] as GrupoEstudio[]))),
        perfiles: this.api.listarPerfiles().pipe(catchError(() => of([] as PerfilUsuario[])))
      }).subscribe({
        next: (res) => {
          this.capacitaciones.set(res.capacitaciones || []);
          this.evaluaciones.set(res.evaluaciones || []);
          this.reportesCursos.set(res.reportes || []);
          this.grupos.set(res.grupos || []);
          this.perfiles.set(res.perfiles || []);
          this.cargando.set(false);
        },
        error: () => {
          this.errorMsg.set('No se pudo cargar el panel de inicio.');
          this.cargando.set(false);
        }
      });
    } else {
      forkJoin({
        capacitaciones: this.api.listarCapacitaciones().pipe(catchError(() => of([] as Capacitacion[]))),
        evaluaciones: this.api.listarEvaluaciones().pipe(catchError(() => of([] as EvaluacionResponse[])))
      }).subscribe({
        next: (res) => {
          this.capacitaciones.set(res.capacitaciones || []);
          this.evaluaciones.set(res.evaluaciones || []);
          this.cargando.set(false);
        },
        error: () => {
          this.errorMsg.set('No se pudo cargar tu resumen de inicio.');
          this.cargando.set(false);
        }
      });
    }
  }

  extraerPortada(cap: Capacitacion): string | null {
    const resumen = cap.contenidoResumen || '';
    const match = resumen.match(/\[PORTADA:([^\]]+)\]/);
    if (!match || !match[1]) return null;
    const url = match[1].trim();
    if (/^http:\/\//i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(url)) {
      return url.replace(/^http:\/\//i, 'https://');
    }
    return url;
  }

  obtenerGradientePortada(idx: number): string {
    const paletas = [
      'linear-gradient(135deg, #0f172a 0%, #334155 100%)',
      'linear-gradient(135deg, #1e293b 0%, #9b111e 100%)',
      'linear-gradient(135deg, #0f172a 0%, #1e40af 100%)',
      'linear-gradient(135deg, #18181b 0%, #3f3f46 100%)'
    ];
    return paletas[idx % paletas.length];
  }

  formatearFechaCorta(iso?: string | null): string {
    if (!iso) return 'Sin fecha';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('es-PE', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  porcentajeCumplimientoCurso(rep: ReporteCapacitacion): number {
    if (!rep.totalAsignados || rep.totalAsignados <= 0) return 0;
    return Math.min(100, Math.round(((rep.totalAprobados || 0) / rep.totalAsignados) * 100));
  }

  nivelSemaforo(pct: number): 'verde' | 'ambar' | 'rojo' {
    if (pct >= 80) return 'verde';
    if (pct >= 50) return 'ambar';
    return 'rojo';
  }
}
