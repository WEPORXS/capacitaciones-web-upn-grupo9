import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { EvaluacionApi } from '../../services/evaluacion-api';
import {
  Capacitacion,
  Pregunta,
  EvaluacionResponse,
  ReporteCapacitacion,
  DetalleAlumnoReporte
} from '../../models/evaluacion-model';

@Component({
  selector: 'app-evaluacion',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './evaluacion.html',
  styleUrl: './evaluacion.css'
})
export class Evaluacion implements OnInit {
  private evaluacionApi = inject(EvaluacionApi);
  public authService = inject(AuthService);
  private route = inject(ActivatedRoute);

  cursoActivo = signal<Capacitacion | null>(null);
  preguntas = signal<Pregunta[]>([]);
  historial = signal<EvaluacionResponse[]>([]);
  reportesCursos = signal<ReporteCapacitacion[]>([]);
  cargandoReportes = signal(false);
  descargandoCsv = signal(false);

  ultimoResultado = signal<EvaluacionResponse | null>(null);
  mensajeError = signal('');

  // Selección de capacitación para ADMIN / CREADOR (null = resumen de todas las capacitaciones)
  cursoSeleccionadoId = signal<number | null>(null);
  busquedaCurso = signal('');
  busquedaAlumnoDetalle = signal('');
  filtroEstadoDetalle = signal<'TODOS' | 'APROBADO' | 'DESAPROBADO' | 'PENDIENTE'>('TODOS');

  // Filtros para vista personal del ALUMNO
  busquedaAlumnoPropio = signal('');
  filtroEstadoPropio = signal<'TODOS' | 'APROBADO' | 'DESAPROBADO'>('TODOS');

  respuestasMarcadas: { [preguntaId: number]: string } = {};

  esGestor = computed(() => {
    const rol = this.rolActual();
    return rol === 'ADMIN' || rol === 'CREADOR';
  });

  cursoDetalle = computed<ReporteCapacitacion | null>(() => {
    const id = this.cursoSeleccionadoId();
    if (!id) return null;
    return this.reportesCursos().find((r) => r.capacitacionId === id) || null;
  });

  reportesCursosFiltrados = computed(() => {
    const q = this.busquedaCurso().trim().toLowerCase();
    return this.reportesCursos().filter((r) => {
      if (!q) return true;
      return (
        (r.codigo || '').toLowerCase().includes(q) ||
        (r.titulo || '').toLowerCase().includes(q) ||
        (r.nombreCreador || '').toLowerCase().includes(q) ||
        (r.destinatarioResumen || '').toLowerCase().includes(q)
      );
    });
  });

  alumnosDetalleFiltrados = computed<DetalleAlumnoReporte[]>(() => {
    const curso = this.cursoDetalle();
    if (!curso) return [];
    const q = this.busquedaAlumnoDetalle().trim().toLowerCase();
    const est = this.filtroEstadoDetalle();

    return (curso.alumnos || []).filter((al) => {
      if (est !== 'TODOS' && al.estado !== est) return false;
      if (q) {
        return (
          al.nombreAlumno.toLowerCase().includes(q) ||
          al.emailAlumno.toLowerCase().includes(q)
        );
      }
      return true;
    });
  });

  // KPIs dinámicos para ADMIN / CREADOR (cambian según si estás viendo todos los cursos o 1 curso elegido)
  kpiGestor = computed(() => {
    const detalle = this.cursoDetalle();
    if (detalle) {
      const rango =
        detalle.notaMaxima !== null && detalle.notaMinimaObtenida !== null
          ? `Máx: ${detalle.notaMaxima} · Mín: ${detalle.notaMinimaObtenida}`
          : 'Sin notas registradas aún';
      return {
        titulo1: 'Evaluados en el curso',
        valor1: `${detalle.totalEvaluados}`,
        unidad1: `/ ${detalle.totalAsignados}`,
        sub1: `${detalle.totalPendientes} pendiente(s) por rendir`,
        titulo2: 'Promedio del curso',
        valor2: detalle.promedioNotas.toFixed(1),
        sub2: rango,
        titulo3: 'Tasa de aprobación',
        valor3: detalle.tasaAprobacion.toFixed(1),
        sub3: `${detalle.totalAprobados} de ${detalle.totalEvaluados} evaluados aprobados`
      };
    }

    const cursos = this.reportesCursos();
    let totalEvaluados = 0;
    let totalPendientes = 0;
    let totalAprobados = 0;
    let sumaNotas = 0;

    for (const c of cursos) {
      totalEvaluados += c.totalEvaluados;
      totalPendientes += c.totalPendientes;
      totalAprobados += c.totalAprobados;
      for (const al of c.alumnos) {
        if (al.puntaje !== null && al.puntaje !== undefined) {
          sumaNotas += al.puntaje;
        }
      }
    }

    const promedio = totalEvaluados > 0 ? (sumaNotas / totalEvaluados).toFixed(1) : '0.0';
    const tasa = totalEvaluados > 0 ? ((totalAprobados / totalEvaluados) * 100).toFixed(1) : '0.0';

    return {
      titulo1: 'Evaluaciones rendidas',
      valor1: `${totalEvaluados}`,
      unidad1: '',
      sub1: `${cursos.length} capacitación(es) · ${totalPendientes} pendiente(s)`,
      titulo2: 'Promedio general',
      valor2: promedio,
      sub2: 'Escala vigesimal de 0 a 20',
      titulo3: 'Tasa de aprobación',
      valor3: tasa,
      sub3: `${totalAprobados} de ${totalEvaluados} evaluaciones aprobadas`
    };
  });

  // KPIs para ALUMNO
  totalEvaluacionesAlumno = computed(() => this.historial().length);
  totalAprobadosAlumno = computed(() => this.historial().filter((e) => e.aprobado).length);
  promedioAlumno = computed(() => {
    const lista = this.historial();
    if (lista.length === 0) return '0.0';
    const suma = lista.reduce((acc, ev) => acc + (ev.puntaje || 0), 0);
    return (suma / lista.length).toFixed(1);
  });
  tasaAprobacionAlumno = computed(() => {
    const total = this.totalEvaluacionesAlumno();
    if (total === 0) return '0.0';
    return ((this.totalAprobadosAlumno() / total) * 100).toFixed(1);
  });

  historialPropioFiltrado = computed(() => {
    const q = this.busquedaAlumnoPropio().trim().toLowerCase();
    const estado = this.filtroEstadoPropio();
    return this.historial().filter((ev) => {
      if (estado === 'APROBADO' && !ev.aprobado) return false;
      if (estado === 'DESAPROBADO' && ev.aprobado) return false;
      if (q) {
        return (
          (ev.tituloCapacitacion || '').toLowerCase().includes(q) ||
          (ev.codigoCapacitacion || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  });

  ngOnInit(): void {
    if (this.esGestor()) {
      this.cargarReportesPorCursos();
    } else {
      this.cargarHistorial();
    }

    this.route.queryParams.subscribe((params) => {
      const capId = Number(params['capacitacionId']);
      if (capId) {
        if (this.esGestor()) {
          this.cursoSeleccionadoId.set(capId);
        } else {
          this.prepararExamen(capId);
        }
      }
    });
  }

  rolActual(): string {
    return this.authService.getCurrentUser()?.rol || 'ALUMNO';
  }

  obtenerIniciales(nombre?: string): string {
    if (!nombre) return 'CL';
    const partes = nombre.trim().split(/\s+/);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[1][0]).toUpperCase();
  }

  porcentajeAvance(rep: ReporteCapacitacion): number {
    if (!rep.totalAsignados) return 0;
    return Math.min(100, Math.round((rep.totalEvaluados / rep.totalAsignados) * 100));
  }

  cargarReportesPorCursos(): void {
    this.cargandoReportes.set(true);
    this.evaluacionApi.obtenerReportePorCursos().subscribe({
      next: (lista) => {
        this.cargandoReportes.set(false);
        this.reportesCursos.set(lista || []);
      },
      error: (err) => {
        this.cargandoReportes.set(false);
        this.mensajeError.set(err.error?.message || 'No se pudo cargar el reporte por capacitaciones.');
      }
    });
  }

  seleccionarCurso(capacitacionId: number | null): void {
    this.cursoSeleccionadoId.set(capacitacionId ? Number(capacitacionId) : null);
    this.busquedaAlumnoDetalle.set('');
    this.filtroEstadoDetalle.set('TODOS');
  }

  // =====================================================
  // REPORTES DESCARGABLES: EXCEL (.CSV UTF-8) Y PDF
  // =====================================================
  descargarExcelCsv(capacitacionId?: number, codigoCurso?: string): void {
    this.descargandoCsv.set(true);
    this.evaluacionApi.descargarReporteCsv(capacitacionId).subscribe({
      next: (blob) => {
        this.descargandoCsv.set(false);
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = codigoCurso
          ? `Reporte_${codigoCurso}.csv`
          : 'Reporte_Consolidado_Capacitaciones.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      },
      error: () => {
        this.descargandoCsv.set(false);
        this.mensajeError.set('No se pudo generar el archivo de reporte.');
      }
    });
  }

  imprimirReportePdf(rep: ReporteCapacitacion): void {
    const ventana = window.open('', '_blank', 'width=960,height=740');
    if (!ventana) {
      alert('Permita ventanas emergentes para generar la vista imprimible / PDF del reporte.');
      return;
    }

    const filasHtml = (rep.alumnos || [])
      .map((al, idx) => {
        const badgeColor =
          al.estado === 'APROBADO'
            ? 'background:#dcfce7;color:#15803d;'
            : al.estado === 'DESAPROBADO'
            ? 'background:#ffe4e6;color:#be123c;'
            : 'background:#fef3c7;color:#b45309;';
        const notaTxt = al.puntaje !== null && al.puntaje !== undefined ? `${al.puntaje} / 20` : '—';
        const fechaTxt = al.fechaEvaluacion
          ? new Date(al.fechaEvaluacion).toLocaleString('es-PE', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            })
          : 'Pendiente';

        return `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${this.escaparHtml(al.nombreAlumno)}</strong><br><span style="color:#64748b;font-size:11px;">${this.escaparHtml(al.emailAlumno)}</span></td>
            <td style="text-align:center;font-weight:700;">${notaTxt}</td>
            <td style="text-align:center;"><span style="padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;${badgeColor}">${al.estado}</span></td>
            <td style="text-align:right;color:#475569;font-size:12px;">${fechaTxt}</td>
          </tr>
        `;
      })
      .join('');

    const fechaEmision = new Date().toLocaleString('es-PE');
    const html = `
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Reporte ${this.escaparHtml(rep.codigo)} - ${this.escaparHtml(rep.titulo)}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 28px; }
          .header { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:3px solid #9b111e; padding-bottom:14px; margin-bottom:20px; }
          .brand { font-size:20px; font-weight:800; color:#9b111e; letter-spacing:0.5px; }
          .sub { font-size:12px; color:#64748b; }
          .kpis { display:grid; grid-template-columns:repeat(4,1fr); gap:12px; margin-bottom:20px; }
          .kpi { border:1px solid #e2e8f0; border-radius:10px; padding:12px; background:#f8fafc; }
          .kpi-label { font-size:11px; color:#64748b; text-transform:uppercase; font-weight:600; }
          .kpi-val { font-size:22px; font-weight:700; margin-top:4px; }
          table { width:100%; border-collapse:collapse; margin-top:10px; }
          th { background:#0f172a; color:#ffffff; padding:9px 10px; font-size:12px; text-align:left; }
          td { padding:9px 10px; border-bottom:1px solid #e2e8f0; font-size:13px; }
          .footer { margin-top:24px; font-size:11px; color:#94a3b8; display:flex; justify-content:space-between; }
          @media print { body { margin: 12px; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="brand">SHOHÍN · CapacitaLab</div>
            <div class="sub">Reporte Oficial de Evaluaciones por Capacitación</div>
          </div>
          <div style="text-align:right;">
            <div style="font-weight:700;">${this.escaparHtml(rep.codigo)} — ${this.escaparHtml(rep.titulo)}</div>
            <div class="sub">Instructor: ${this.escaparHtml(rep.nombreCreador || '')} · Destinatarios: ${this.escaparHtml(rep.destinatarioResumen || '')}</div>
            <div class="sub">Nota mínima aprobatoria: ${rep.notaMinima} / 20 · Emitido: ${fechaEmision}</div>
          </div>
        </div>

        <div class="kpis">
          <div class="kpi"><div class="kpi-label">Evaluados</div><div class="kpi-val">${rep.totalEvaluados} / ${rep.totalAsignados}</div></div>
          <div class="kpi"><div class="kpi-label">Pendientes</div><div class="kpi-val">${rep.totalPendientes}</div></div>
          <div class="kpi"><div class="kpi-label">Promedio</div><div class="kpi-val">${rep.promedioNotas.toFixed(1)} / 20</div></div>
          <div class="kpi"><div class="kpi-label">Aprobación</div><div class="kpi-val">${rep.tasaAprobacion.toFixed(1)}%</div></div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:40px;">#</th>
              <th>Colaborador / Correo</th>
              <th style="text-align:center;">Puntaje</th>
              <th style="text-align:center;">Estado</th>
              <th style="text-align:right;">Fecha Evaluación</th>
            </tr>
          </thead>
          <tbody>
            ${filasHtml || '<tr><td colspan="5" style="text-align:center;color:#64748b;">Sin alumnos asignados</td></tr>'}
          </tbody>
        </table>

        <div class="footer">
          <span>SHOHÍN S.A. · Plataforma Cloud de Capacitación Segura</span>
          <span>Aprobados: ${rep.totalAprobados} · Desaprobados: ${rep.totalDesaprobados} · Pendientes: ${rep.totalPendientes}</span>
        </div>
        <script>window.onload = () => { window.print(); };</script>
      </body>
      </html>
    `;

    ventana.document.open();
    ventana.document.write(html);
    ventana.document.close();
  }

  private escaparHtml(texto: string): string {
    return (texto || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // =====================================================
  // FLUJO ALUMNO
  // =====================================================
  yaRindioCursoActivo(): boolean {
    const curso = this.cursoActivo();
    const miId = this.authService.getCurrentUser()?.perfilId;
    if (!curso?.capacitacionId) return false;
    return this.historial().some(
      (ev) => ev.capacitacionId === curso.capacitacionId && (!miId || ev.alumnoId === miId)
    );
  }

  prepararExamen(capacitacionId: number): void {
    this.mensajeError.set('');
    this.evaluacionApi.obtenerCapacitacion(capacitacionId).subscribe({
      next: (cap) => this.cursoActivo.set(cap)
    });

    this.evaluacionApi.listarPreguntasPorCapacitacion(capacitacionId).subscribe({
      next: (lista) => {
        this.preguntas.set(lista);
        this.respuestasMarcadas = {};
        if (lista.length === 0) {
          this.mensajeError.set('Esta capacitación todavía no tiene preguntas activas en el banco.');
        }
      }
    });
  }

  obtenerTextoOpcion(p: Pregunta, letra: string): string {
    switch (letra) {
      case 'A':
        return p.opcionA;
      case 'B':
        return p.opcionB;
      case 'C':
        return p.opcionC;
      case 'D':
        return p.opcionD;
      default:
        return '';
    }
  }

  enviarExamen(): void {
    const curso = this.cursoActivo();
    if (!curso?.capacitacionId) return;

    if (this.yaRindioCursoActivo()) {
      this.mensajeError.set('Usted ya rindió esta evaluación. Solo se permite un (1) intento.');
      return;
    }

    this.evaluacionApi
      .rendirEvaluacion({
        capacitacionId: curso.capacitacionId,
        respuestas: this.respuestasMarcadas
      })
      .subscribe({
        next: (res) => {
          this.ultimoResultado.set(res);
          this.cursoActivo.set(null);
          this.cargarHistorial();
        },
        error: (err) =>
          this.mensajeError.set(err.error?.message || 'Usted ya rindió esta evaluación. Solo se permite un intento.')
      });
  }

  cargarHistorial(): void {
    const miId = this.authService.getCurrentUser()?.perfilId;
    this.evaluacionApi.listarEvaluaciones().subscribe({
      next: (lista) => {
        this.historial.set(miId ? lista.filter((e) => e.alumnoId === miId) : lista);
      }
    });
  }
}
