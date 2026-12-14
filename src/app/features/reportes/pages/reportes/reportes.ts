import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '../../../../core/services/api.service';
import { AuthService } from '../../../../core/services/auth.service';
import { QuizApiService } from '../../../quiz/services/quiz-api.service';
import { QuizReporteSesion } from '../../../quiz/models/quiz.models';
import { AsistenciaApiService } from '../../../asistencia/services/asistencia-api.service';
import { AsistenciaSesion } from '../../../asistencia/models/asistencia.models';
import {
  Capacitacion,
  EmpresaPlanilla,
  EvaluacionResponse,
  GrupoEstudio,
  PerfilUsuario,
  ReporteCapacitacion
} from '../../../../core/models/api.models';

export type TipoPeriodo = 'ANUAL' | 'MENSUAL' | 'DIARIO' | 'TODO';

export interface FilaPlanilla {
  clave: string;
  alumnoId: number;
  nombreAlumno: string;
  emailAlumno: string;
  planilla: string;
  capacitacionId: number;
  codigoCapacitacion: string;
  tituloCapacitacion: string;
  nombreCreador: string;
  fechaEvaluacion: string | null;
  puntaje: number | null;
  notaMinima: number;
  estado: 'APROBADO' | 'DESAPROBADO' | 'PENDIENTE';
}

export interface BarraTiempo {
  etiqueta: string;
  aprobados: number;
  desaprobados: number;
  total: number;
}

export interface BarraCurso {
  capacitacionId: number;
  codigo: string;
  titulo: string;
  aprobados: number;
  desaprobados: number;
  pendientes: number;
  total: number;
  porcentaje: number;
  semaforo: 'verde' | 'ambar' | 'rojo';
}

export interface RankingCreadorItem {
  nombre: string;
  cursos: number;
  evaluaciones: number;
  aprobados: number;
  tasa: number;
}

export interface TopAlumnoItem {
  nombre: string;
  email: string;
  aprobadas: number;
  promedio: number;
}

const MESES_CORTO = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MESES_LARGO = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

@Component({
  selector: 'app-reportes',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './reportes.html',
  styleUrl: './reportes.css'
})
export class Reportes implements OnInit {
  private readonly api = inject(ApiService);
  private readonly quizApi = inject(QuizApiService);
  private readonly asistenciaApi = inject(AsistenciaApiService);
  public readonly auth = inject(AuthService);

  moduloActivo = signal<'EVALUACIONES' | 'ASISTENCIAS' | 'QUIZ'>('EVALUACIONES');
  sesionesQuiz = signal<QuizReporteSesion[]>([]);
  sesionesAsistencia = signal<AsistenciaSesion[]>([]);

  readonly mesesLista = MESES_LARGO;
  // Circunferencia para Donut SVG (r = 56 -> 2 * PI * 56 = 351.86)
  readonly donutCirc = 351.86;

  cargando = signal(true);
  errorMsg = signal('');

  capacitaciones = signal<Capacitacion[]>([]);
  evaluaciones = signal<EvaluacionResponse[]>([]);
  reportesCursos = signal<ReporteCapacitacion[]>([]);
  grupos = signal<GrupoEstudio[]>([]);
  perfiles = signal<PerfilUsuario[]>([]);
  planillasCatalogo = signal<EmpresaPlanilla[]>([]);

  readonly planillasSugeridas = ['SHOHÍN S.A.', 'WULEE', 'GHA', '3517 SAC'];

  // Filtros interactivos
  periodoTipo = signal<TipoPeriodo>('ANUAL');
  anioSeleccionado = signal<number>(new Date().getFullYear());
  mesSeleccionado = signal<number>(new Date().getMonth());
  fechaDiaria = signal<string>(this.hoyIsoFecha());
  planillaSeleccionada = signal<string>('TODAS');
  grupoSeleccionadoId = signal<string>('TODOS');
  capacitacionSeleccionadaId = signal<string>('TODAS');
  creadorSeleccionado = signal<string>('TODOS');
  estadoFiltro = signal<'TODOS' | 'APROBADO' | 'DESAPROBADO' | 'PENDIENTE'>('TODOS');
  busquedaTexto = signal<string>('');

  esAdmin = computed(() => this.auth.hasRole('ADMIN'));

  // Opciones dinámicas de filtros
  aniosDisponibles = computed(() => {
    const actual = new Date().getFullYear();
    const set = new Set<number>([actual, actual - 1]);
    for (const ev of this.evaluaciones()) {
      if (ev.fechaEvaluacion) {
        const y = new Date(ev.fechaEvaluacion).getFullYear();
        if (!isNaN(y)) set.add(y);
      }
    }
    return Array.from(set).sort((a, b) => b - a);
  });

  creadoresDisponibles = computed(() => {
    const set = new Set<string>();
    for (const c of this.capacitaciones()) {
      if (c.nombreCreador) set.add(c.nombreCreador);
    }
    for (const r of this.reportesCursos()) {
      if (r.nombreCreador) set.add(r.nombreCreador);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  });

  planillasDisponibles = computed(() => {
    const set = new Set<string>(this.planillasCatalogo().map((p) => p.razonSocial));
    if (set.size === 0) {
      this.planillasSugeridas.forEach((s) => set.add(s));
    }
    for (const p of this.perfiles()) {
      if (p.planilla) set.add(p.planilla);
    }
    for (const ev of this.evaluaciones()) {
      if (ev.planillaAlumno) set.add(ev.planillaAlumno);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  });

  rucPlanillaActiva = computed(() => {
    const pl = this.planillaSeleccionada();
    if (pl === 'TODAS') return null;
    const emp = this.planillasCatalogo().find(
      (e) => e.razonSocial.toLowerCase() === pl.toLowerCase()
    );
    return emp?.ruc || null;
  });

  private mapaPlanillaPorEmail = computed(() => {
    const m = new Map<string, string>();
    for (const p of this.perfiles()) {
      if (p.email && p.planilla) {
        m.set(p.email.toLowerCase(), p.planilla);
      }
    }
    return m;
  });

  razonSocialActiva = computed(() => {
    const pl = this.planillaSeleccionada();
    return pl !== 'TODAS' ? pl : 'SHOHÍN S.A. (Consolidado Grupo)';
  });

  // Mapa rápido de alumnos pertenecientes al grupo seleccionado
  private emailsGrupoSeleccionado = computed<Set<string> | null>(() => {
    const gId = this.grupoSeleccionadoId();
    if (gId === 'TODOS') return null;
    const grupo = this.grupos().find((g) => String(g.grupoId) === gId);
    if (!grupo) return new Set<string>();
    return new Set((grupo.alumnos || []).map((a) => (a.email || '').toLowerCase()));
  });

  // Mapa de capacitación por ID
  private mapaCursos = computed(() => {
    const m = new Map<number, Capacitacion>();
    for (const c of this.capacitaciones()) {
      if (c.capacitacionId) m.set(c.capacitacionId, c);
    }
    return m;
  });

  // Evaluaciones filtradas por periodo, grupo, curso y creador
  evaluacionesFiltradas = computed(() => {
    const emailsGrupo = this.emailsGrupoSeleccionado();
    const capIdFiltro = this.capacitacionSeleccionadaId();
    const creadorFiltro = this.creadorSeleccionado();
    const planillaFiltro = this.planillaSeleccionada();
    const cursosMap = this.mapaCursos();
    const planillaMap = this.mapaPlanillaPorEmail();

    return this.evaluaciones().filter((ev) => {
      if (!this.cumplePeriodo(ev.fechaEvaluacion)) return false;
      if (capIdFiltro !== 'TODAS' && String(ev.capacitacionId) !== capIdFiltro) return false;
      const creadorEv = ev.nombreCreador || cursosMap.get(ev.capacitacionId)?.nombreCreador || 'Sistema SHOHÍN';
      if (this.esAdmin() && creadorFiltro !== 'TODOS' && creadorEv !== creadorFiltro) return false;
      if (emailsGrupo && !emailsGrupo.has((ev.emailAlumno || '').toLowerCase())) return false;
      if (planillaFiltro !== 'TODAS') {
        const pl = ev.planillaAlumno || planillaMap.get((ev.emailAlumno || '').toLowerCase()) || '';
        if (pl.toLowerCase() !== planillaFiltro.toLowerCase()) return false;
      }
      return true;
    });
  });

  // Planilla nominal consolidada (evaluaciones del periodo + pendientes de reporte-cursos)
  planillaBase = computed<FilaPlanilla[]>(() => {
    const filas: FilaPlanilla[] = [];
    const evaluadosClave = new Set<string>();
    const cursosMap = this.mapaCursos();
    const planillaMap = this.mapaPlanillaPorEmail();
    const emailsGrupo = this.emailsGrupoSeleccionado();
    const capIdFiltro = this.capacitacionSeleccionadaId();
    const creadorFiltro = this.creadorSeleccionado();
    const planillaFiltro = this.planillaSeleccionada();

    // 1. Todas las evaluaciones que caen en el periodo y filtros
    for (const ev of this.evaluacionesFiltradas()) {
      const cap = cursosMap.get(ev.capacitacionId);
      const clave = `${ev.capacitacionId}-${ev.alumnoId}`;
      const pl = ev.planillaAlumno || planillaMap.get((ev.emailAlumno || '').toLowerCase()) || 'Sin planilla';
      evaluadosClave.add(clave);
      filas.push({
        clave: `ev-${ev.evaluacionId}`,
        alumnoId: ev.alumnoId,
        nombreAlumno: ev.nombreAlumno,
        emailAlumno: ev.emailAlumno || '',
        planilla: pl,
        capacitacionId: ev.capacitacionId,
        codigoCapacitacion: ev.codigoCapacitacion || cap?.codigo || 'CAP',
        tituloCapacitacion: ev.tituloCapacitacion || cap?.titulo || 'Capacitación',
        nombreCreador: ev.nombreCreador || cap?.nombreCreador || 'Sistema SHOHÍN',
        fechaEvaluacion: ev.fechaEvaluacion,
        puntaje: ev.puntaje,
        notaMinima: ev.notaMinimaRequerida ?? cap?.notaMinima ?? 14,
        estado: ev.aprobado ? 'APROBADO' : 'DESAPROBADO'
      });
    }

    // 2. Pendientes reales desde reportesCursos (cuando no han rendido aún)
    for (const rep of this.reportesCursos()) {
      if (capIdFiltro !== 'TODAS' && String(rep.capacitacionId) !== capIdFiltro) continue;
      const creadorRep = rep.nombreCreador || 'Sistema SHOHÍN';
      if (this.esAdmin() && creadorFiltro !== 'TODOS' && creadorRep !== creadorFiltro) continue;

      for (const al of rep.alumnos || []) {
        if (al.estado !== 'PENDIENTE') continue;
        if (emailsGrupo && !emailsGrupo.has((al.emailAlumno || '').toLowerCase())) continue;
        const pl = planillaMap.get((al.emailAlumno || '').toLowerCase()) || 'Sin planilla';
        if (planillaFiltro !== 'TODAS' && pl.toLowerCase() !== planillaFiltro.toLowerCase()) continue;
        const clave = `${rep.capacitacionId}-${al.alumnoId}`;
        if (evaluadosClave.has(clave)) continue;
        filas.push({
          clave: `pend-${clave}`,
          alumnoId: al.alumnoId,
          nombreAlumno: al.nombreAlumno,
          emailAlumno: al.emailAlumno,
          planilla: pl,
          capacitacionId: rep.capacitacionId,
          codigoCapacitacion: rep.codigo,
          tituloCapacitacion: rep.titulo,
          nombreCreador: creadorRep,
          fechaEvaluacion: null,
          puntaje: null,
          notaMinima: rep.notaMinima ?? 14,
          estado: 'PENDIENTE'
        });
      }
    }

    return filas;
  });

  // Planilla final con filtro de estado y búsqueda por texto
  planillaVisible = computed(() => {
    const est = this.estadoFiltro();
    const q = this.busquedaTexto().trim().toLowerCase();
    return this.planillaBase().filter((f) => {
      if (est !== 'TODOS' && f.estado !== est) return false;
      if (
        q &&
        !f.nombreAlumno.toLowerCase().includes(q) &&
        !f.emailAlumno.toLowerCase().includes(q) &&
        !f.tituloCapacitacion.toLowerCase().includes(q) &&
        !f.codigoCapacitacion.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  });

  // ==========================
  // KPIS DINÁMICOS
  // ==========================
  totalAprobados = computed(() => this.planillaBase().filter((f) => f.estado === 'APROBADO').length);
  totalDesaprobados = computed(() => this.planillaBase().filter((f) => f.estado === 'DESAPROBADO').length);
  totalPendientes = computed(() => this.planillaBase().filter((f) => f.estado === 'PENDIENTE').length);
  totalRegistros = computed(() => this.planillaBase().length);
  totalEvaluadosPeriodo = computed(() => this.totalAprobados() + this.totalDesaprobados());

  porcentajeCumplimiento = computed(() => {
    const total = this.totalRegistros();
    if (total === 0) return 0;
    return Math.round((this.totalAprobados() / total) * 100);
  });

  porcentajeAprobacionEvaluados = computed(() => {
    const evs = this.totalEvaluadosPeriodo();
    if (evs === 0) return 0;
    return Math.round((this.totalAprobados() / evs) * 100);
  });

  promedioPeriodo = computed(() => {
    const evs = this.evaluacionesFiltradas();
    if (evs.length === 0) return 0;
    const suma = evs.reduce((acc, e) => acc + (e.puntaje || 0), 0);
    return Math.round((suma / evs.length) * 10) / 10;
  });

  // ==========================
  // GRÁFICA 1: DONA / TORTA SVG
  // ==========================
  donutSegmentos = computed(() => {
    const total = this.totalRegistros();
    const circ = this.donutCirc;
    if (total === 0) {
      return {
        aprobDash: `0 ${circ}`,
        aprobOffset: 0,
        desapDash: `0 ${circ}`,
        desapOffset: 0,
        pendDash: `0 ${circ}`,
        pendOffset: 0,
        pctAprob: 0,
        pctDesap: 0,
        pctPend: 0
      };
    }

    const pA = this.totalAprobados() / total;
    const pD = this.totalDesaprobados() / total;
    const pP = this.totalPendientes() / total;

    const lenA = pA * circ;
    const lenD = pD * circ;
    const lenP = pP * circ;

    return {
      aprobDash: `${lenA} ${circ - lenA}`,
      aprobOffset: 0,
      desapDash: `${lenD} ${circ - lenD}`,
      desapOffset: -lenA,
      pendDash: `${lenP} ${circ - lenP}`,
      pendOffset: -(lenA + lenD),
      pctAprob: Math.round(pA * 100),
      pctDesap: Math.round(pD * 100),
      pctPend: Math.round(pP * 100)
    };
  });

  // ==========================
  // GRÁFICA 2: EVOLUCIÓN EN EL TIEMPO (SVG BARRAS)
  // ==========================
  barrasTiempo = computed<BarraTiempo[]>(() => {
    const tipo = this.periodoTipo();
    const evs = this.evaluacionesFiltradas();

    if (tipo === 'ANUAL' || tipo === 'TODO') {
      const buckets: BarraTiempo[] = MESES_CORTO.map((m) => ({
        etiqueta: m,
        aprobados: 0,
        desaprobados: 0,
        total: 0
      }));
      for (const ev of evs) {
        if (!ev.fechaEvaluacion) continue;
        const d = new Date(ev.fechaEvaluacion);
        if (isNaN(d.getTime())) continue;
        const idx = d.getMonth();
        if (ev.aprobado) buckets[idx].aprobados += 1;
        else buckets[idx].desaprobados += 1;
        buckets[idx].total += 1;
      }
      return buckets;
    }

    if (tipo === 'MENSUAL') {
      // Agrupamos por bloques de 5 días para lectura impecable en escritorio, móvil y PDF
      const etiquetas = ['1–5', '6–10', '11–15', '16–20', '21–25', '26–31'];
      const buckets: BarraTiempo[] = etiquetas.map((e) => ({
        etiqueta: e,
        aprobados: 0,
        desaprobados: 0,
        total: 0
      }));
      for (const ev of evs) {
        if (!ev.fechaEvaluacion) continue;
        const d = new Date(ev.fechaEvaluacion);
        if (isNaN(d.getTime())) continue;
        const dia = d.getDate();
        const idx = Math.min(5, Math.floor((dia - 1) / 5));
        if (ev.aprobado) buckets[idx].aprobados += 1;
        else buckets[idx].desaprobados += 1;
        buckets[idx].total += 1;
      }
      return buckets;
    }

    // DIARIO: 6 franjas horarias de 4 horas
    const franjas = ['00–04h', '04–08h', '08–12h', '12–16h', '16–20h', '20–24h'];
    const buckets: BarraTiempo[] = franjas.map((f) => ({
      etiqueta: f,
      aprobados: 0,
      desaprobados: 0,
      total: 0
    }));
    for (const ev of evs) {
      if (!ev.fechaEvaluacion) continue;
      const d = new Date(ev.fechaEvaluacion);
      if (isNaN(d.getTime())) continue;
      const idx = Math.min(5, Math.floor(d.getHours() / 4));
      if (ev.aprobado) buckets[idx].aprobados += 1;
      else buckets[idx].desaprobados += 1;
      buckets[idx].total += 1;
    }
    return buckets;
  });

  maxBarraTiempo = computed(() => {
    const max = Math.max(1, ...this.barrasTiempo().map((b) => b.total));
    return max;
  });

  // ==========================
  // GRÁFICA 3: CUMPLIMIENTO POR CAPACITACIÓN (SEMÁFORO)
  // ==========================
  barrasCursos = computed<BarraCurso[]>(() => {
    const mapa = new Map<number, BarraCurso>();
    for (const f of this.planillaBase()) {
      let item = mapa.get(f.capacitacionId);
      if (!item) {
        item = {
          capacitacionId: f.capacitacionId,
          codigo: f.codigoCapacitacion,
          titulo: f.tituloCapacitacion,
          aprobados: 0,
          desaprobados: 0,
          pendientes: 0,
          total: 0,
          porcentaje: 0,
          semaforo: 'rojo'
        };
        mapa.set(f.capacitacionId, item);
      }
      if (f.estado === 'APROBADO') item.aprobados += 1;
      else if (f.estado === 'DESAPROBADO') item.desaprobados += 1;
      else item.pendientes += 1;
      item.total += 1;
    }

    return Array.from(mapa.values())
      .map((it) => {
        const pct = it.total > 0 ? Math.round((it.aprobados / it.total) * 100) : 0;
        const sem: 'verde' | 'ambar' | 'rojo' = pct >= 80 ? 'verde' : pct >= 50 ? 'ambar' : 'rojo';
        return { ...it, porcentaje: pct, semaforo: sem };
      })
      .sort((a, b) => b.total - a.total);
  });

  // ==========================
  // RANKING DE CREADORES (ADMIN) Y TOP COLABORADORES
  // ==========================
  rankingCreadores = computed<RankingCreadorItem[]>(() => {
    const mapa = new Map<string, { cursos: Set<number>; evals: number; aprob: number }>();
    for (const c of this.capacitaciones()) {
      const nom = c.nombreCreador || 'Sistema SHOHÍN';
      if (!mapa.has(nom)) mapa.set(nom, { cursos: new Set<number>(), evals: 0, aprob: 0 });
      if (c.capacitacionId) mapa.get(nom)!.cursos.add(c.capacitacionId);
    }
    for (const ev of this.evaluacionesFiltradas()) {
      const nom = ev.nombreCreador || this.mapaCursos().get(ev.capacitacionId)?.nombreCreador || 'Sistema SHOHÍN';
      if (!mapa.has(nom)) mapa.set(nom, { cursos: new Set<number>(), evals: 0, aprob: 0 });
      const entry = mapa.get(nom)!;
      entry.evals += 1;
      if (ev.aprobado) entry.aprob += 1;
    }

    return Array.from(mapa.entries())
      .map(([nombre, v]) => ({
        nombre,
        cursos: v.cursos.size,
        evaluaciones: v.evals,
        aprobados: v.aprob,
        tasa: v.evals > 0 ? Math.round((v.aprob / v.evals) * 100) : 0
      }))
      .sort((a, b) => b.cursos - a.cursos || b.aprobados - a.aprobados);
  });

  topColaboradores = computed<TopAlumnoItem[]>(() => {
    const mapa = new Map<string, { nombre: string; email: string; aprobadas: number; suma: number; count: number }>();
    for (const ev of this.evaluacionesFiltradas()) {
      const key = (ev.emailAlumno || String(ev.alumnoId)).toLowerCase();
      const entry = mapa.get(key) || {
        nombre: ev.nombreAlumno,
        email: ev.emailAlumno || '',
        aprobadas: 0,
        suma: 0,
        count: 0
      };
      if (ev.aprobado) entry.aprobadas += 1;
      entry.suma += ev.puntaje || 0;
      entry.count += 1;
      mapa.set(key, entry);
    }

    return Array.from(mapa.values())
      .map((v) => ({
        nombre: v.nombre,
        email: v.email,
        aprobadas: v.aprobadas,
        promedio: v.count > 0 ? Math.round((v.suma / v.count) * 10) / 10 : 0
      }))
      .sort((a, b) => b.aprobadas - a.aprobadas || b.promedio - a.promedio)
      .slice(0, 6);
  });

  etiquetaPeriodoActual = computed(() => {
    const t = this.periodoTipo();
    if (t === 'ANUAL') return `Año ${this.anioSeleccionado()}`;
    if (t === 'MENSUAL') return `${MESES_LARGO[this.mesSeleccionado()]} ${this.anioSeleccionado()}`;
    if (t === 'DIARIO') return `Día ${this.fechaDiaria()}`;
    return 'Todo el historial';
  });

  ngOnInit(): void {
    this.cargarDatos();
  }

  cargarDatos(): void {
    this.cargando.set(true);
    this.errorMsg.set('');

    forkJoin({
      capacitaciones: this.api.listarCapacitaciones().pipe(catchError(() => of([] as Capacitacion[]))),
      evaluaciones: this.api.listarEvaluaciones().pipe(catchError(() => of([] as EvaluacionResponse[]))),
      reportes: this.api.obtenerReportePorCursos().pipe(catchError(() => of([] as ReporteCapacitacion[]))),
      grupos: this.api.listarGrupos().pipe(catchError(() => of([] as GrupoEstudio[]))),
      perfiles: this.api.listarPerfiles().pipe(catchError(() => of([] as PerfilUsuario[]))),
      planillas: this.api.listarPlanillas().pipe(catchError(() => of([] as EmpresaPlanilla[]))),
      quizSesiones: this.quizApi.listarSesiones().pipe(catchError(() => of([] as QuizReporteSesion[]))),
      asistenciaSesiones: this.asistenciaApi.listarSesiones().pipe(catchError(() => of([] as AsistenciaSesion[])))
    }).subscribe({
      next: (res) => {
        this.capacitaciones.set(res.capacitaciones || []);
        this.evaluaciones.set(res.evaluaciones || []);
        this.reportesCursos.set(res.reportes || []);
        this.grupos.set(res.grupos || []);
        this.perfiles.set(res.perfiles || []);
        this.planillasCatalogo.set(res.planillas || []);
        this.sesionesQuiz.set(res.quizSesiones || []);
        this.sesionesAsistencia.set(res.asistenciaSesiones || []);
        this.cargando.set(false);
      },
      error: () => {
        this.errorMsg.set('No se pudieron cargar los datos de reportes.');
        this.cargando.set(false);
      }
    });
  }

  limpiarFiltros(): void {
    this.periodoTipo.set('ANUAL');
    this.anioSeleccionado.set(new Date().getFullYear());
    this.mesSeleccionado.set(new Date().getMonth());
    this.fechaDiaria.set(this.hoyIsoFecha());
    this.planillaSeleccionada.set('TODAS');
    this.grupoSeleccionadoId.set('TODOS');
    this.capacitacionSeleccionadaId.set('TODAS');
    this.creadorSeleccionado.set('TODOS');
    this.estadoFiltro.set('TODOS');
    this.busquedaTexto.set('');
  }

  alturaBarraPx(valor: number): number {
    if (valor <= 0) return 0;
    const max = this.maxBarraTiempo();
    return Math.max(6, Math.round((valor / max) * 140));
  }

  formatearFecha(iso?: string | null): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('es-PE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  // ==========================
  // EXPORTACIÓN 1: EXCEL (.CSV UTF-8)
  // ==========================
  descargarPlanillaCsv(): void {
    const limpiar = (v: unknown) =>
      `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;

    const lineas: string[] = [
      `\uFEFFREPORTE CONSOLIDADO DE CAPACITACIONES - ${this.razonSocialActiva().toUpperCase()}`,
      `Planilla / Razon Social;${limpiar(this.razonSocialActiva())}`,
      `Periodo;${limpiar(this.etiquetaPeriodoActual())}`,
      `Cumplimiento Global;${this.porcentajeCumplimiento()}%`,
      `Promedio General;${this.promedioPeriodo()} / 20`,
      '',
      'Colaborador;Correo;Planilla;Codigo;Capacitacion;Creador;Fecha Evaluacion;Nota;Nota Minima;Estado'
    ];

    for (const f of this.planillaVisible()) {
      lineas.push(
        [
          limpiar(f.nombreAlumno),
          limpiar(f.emailAlumno),
          limpiar(f.planilla),
          limpiar(f.codigoCapacitacion),
          limpiar(f.tituloCapacitacion),
          limpiar(f.nombreCreador),
          limpiar(this.formatearFecha(f.fechaEvaluacion)),
          f.puntaje !== null ? f.puntaje : '',
          f.notaMinima,
          limpiar(f.estado)
        ].join(';')
      );
    }

    const blob = new Blob([lineas.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte-capacitaciones-${this.periodoTipo().toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ==========================
  // EXPORTACIÓN 2: PDF EJECUTIVO CON GRÁFICAS SVG
  // ==========================
  imprimirPdfEjecutivo(): void {
    const esc = (s?: string | null) =>
      (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const d = this.donutSegmentos();
    const barras = this.barrasTiempo();
    const maxB = this.maxBarraTiempo();

    // SVG de barras de tiempo incrustado en el PDF
    const anchoBarra = 34;
    const gap = 14;
    const svgW = Math.max(460, barras.length * (anchoBarra + gap) + 30);
    const barrasSvg = barras
      .map((b, i) => {
        const x = 20 + i * (anchoBarra + gap);
        const hA = b.aprobados > 0 ? Math.max(6, Math.round((b.aprobados / maxB) * 120)) : 0;
        const hD = b.desaprobados > 0 ? Math.max(6, Math.round((b.desaprobados / maxB) * 120)) : 0;
        const yA = 140 - hA;
        const yD = yA - hD;
        return `
          ${hA > 0 ? `<rect x="${x}" y="${yA}" width="${anchoBarra}" height="${hA}" rx="4" fill="#10b981"/>` : ''}
          ${hD > 0 ? `<rect x="${x}" y="${yD}" width="${anchoBarra}" height="${hD}" rx="4" fill="#ef4444"/>` : ''}
          ${b.total > 0 ? `<text x="${x + anchoBarra / 2}" y="${Math.max(12, yD - 5)}" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">${b.total}</text>` : ''}
          <text x="${x + anchoBarra / 2}" y="156" text-anchor="middle" font-size="10" fill="#64748b">${esc(b.etiqueta)}</text>
        `;
      })
      .join('');

    const filasTabla = this.planillaVisible()
      .map(
        (f) => `
        <tr>
          <td>${esc(f.nombreAlumno)}</td>
          <td>${esc(f.codigoCapacitacion)} · ${esc(f.tituloCapacitacion)}</td>
          <td>${esc(f.nombreCreador)}</td>
          <td>${esc(this.formatearFecha(f.fechaEvaluacion))}</td>
          <td><strong>${f.puntaje !== null ? f.puntaje + ' / 20' : '—'}</strong></td>
          <td><span class="st st-${f.estado.toLowerCase()}">${f.estado}</span></td>
        </tr>`
      )
      .join('');

    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Reporte Ejecutivo - ${esc(this.etiquetaPeriodoActual())}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; }
    .head { display: flex; justify-content: space-between; border-bottom: 2px solid #9b111e; padding-bottom: 12px; margin-bottom: 16px; }
    .brand { font-size: 18px; font-weight: 800; color: #9b111e; }
    .sub { font-size: 12px; color: #64748b; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; }
    .kpi.dark { background: #0f172a; color: #ffffff; border-color: #0f172a; }
    .kpi-lbl { font-size: 10px; text-transform: uppercase; font-weight: 700; opacity: 0.75; }
    .kpi-val { font-size: 20px; font-weight: 800; margin-top: 3px; }
    .charts { display: grid; grid-template-columns: 230px 1fr; gap: 16px; margin-bottom: 18px; align-items: center; }
    .box { border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; }
    h3 { font-size: 13px; margin: 0 0 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
    th { background: #f8fafc; font-weight: 700; color: #334155; }
    .st { padding: 2px 7px; border-radius: 99px; font-weight: 700; font-size: 10px; }
    .st-aprobado { background: #dcfce7; color: #166534; }
    .st-desaprobado { background: #fee2e2; color: #991b1b; }
    .st-pendiente { background: #fef3c7; color: #92400e; }
    @media print { body { margin: 10px; } }
  </style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">SHOHÍN · CapacitaLab — Reporte Ejecutivo de Capacitaciones</div>
      <div class="sub">Periodo: ${esc(this.etiquetaPeriodoActual())} · Generado el ${esc(new Date().toLocaleString('es-PE'))}</div>
    </div>
    <div style="text-align:right;font-size:11px;">
      <div><strong>Registros:</strong> ${this.planillaVisible().length}</div>
      <div class="sub">Uso interno / Gerencia</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi dark"><div class="kpi-lbl">Cumplimiento</div><div class="kpi-val">${this.porcentajeCumplimiento()}%</div></div>
    <div class="kpi"><div class="kpi-lbl">Aprobados</div><div class="kpi-val">${this.totalAprobados()}</div></div>
    <div class="kpi"><div class="kpi-lbl">Promedio</div><div class="kpi-val">${this.promedioPeriodo()} / 20</div></div>
    <div class="kpi"><div class="kpi-lbl">Pendientes</div><div class="kpi-val">${this.totalPendientes()}</div></div>
  </div>

  <div class="charts">
    <div class="box" style="text-align:center;">
      <h3>Distribución de Resultados</h3>
      <svg viewBox="0 0 140 140" width="130" height="130">
        <g transform="rotate(-90 70 70)">
          <circle cx="70" cy="70" r="56" fill="none" stroke="#e2e8f0" stroke-width="14"/>
          <circle cx="70" cy="70" r="56" fill="none" stroke="#10b981" stroke-width="14" stroke-dasharray="${d.aprobDash}" stroke-dashoffset="${d.aprobOffset}"/>
          <circle cx="70" cy="70" r="56" fill="none" stroke="#ef4444" stroke-width="14" stroke-dasharray="${d.desapDash}" stroke-dashoffset="${d.desapOffset}"/>
          <circle cx="70" cy="70" r="56" fill="none" stroke="#f59e0b" stroke-width="14" stroke-dasharray="${d.pendDash}" stroke-dashoffset="${d.pendOffset}"/>
        </g>
        <text x="70" y="74" text-anchor="middle" font-size="18" font-weight="800" fill="#0f172a">${this.porcentajeCumplimiento()}%</text>
      </svg>
      <div class="sub" style="margin-top:6px;">
        Aprob: ${d.pctAprob}% · Desap: ${d.pctDesap}% · Pend: ${d.pctPend}%
      </div>
    </div>

    <div class="box">
      <h3>Evolución de Evaluaciones (${esc(this.etiquetaPeriodoActual())})</h3>
      <svg viewBox="0 0 ${svgW} 168" width="100%" height="165">
        <line x1="12" y1="140" x2="${svgW - 10}" y2="140" stroke="#cbd5e1" stroke-width="1"/>
        ${barrasSvg}
      </svg>
      <div class="sub">Verde: Aprobados · Rojo: Desaprobados</div>
    </div>
  </div>

  <h3>Planilla Nominal de Colaboradores</h3>
  <table>
    <thead>
      <tr><th>Colaborador</th><th>Capacitación</th><th>Instructor</th><th>Fecha</th><th>Nota</th><th>Estado</th></tr>
    </thead>
    <tbody>${filasTabla || '<tr><td colspan="6">Sin registros para los filtros seleccionados.</td></tr>'}</tbody>
  </table>
</body>
</html>`;

    this.abrirVentanaImpresion(html);
  }

  // ==========================
  // EXPORTACIÓN 3: ACTA / REGISTRO SST (SUNAFIL - LEY 29783)
  // ==========================
  imprimirActaSstSunafil(): void {
    const esc = (s?: string | null) =>
      (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const capSel = this.capacitaciones().find(
      (c) => String(c.capacitacionId) === this.capacitacionSeleccionadaId()
    );
    const temaTexto = capSel ? `${capSel.codigo} — ${capSel.titulo}` : `Consolidado (${this.etiquetaPeriodoActual()})`;
    const instructorTexto = capSel?.nombreCreador || this.auth.getCurrentUser()?.nombreCompleto || 'Área de Capacitación';

    const filas = this.planillaVisible()
      .map(
        (f, i) => `
        <tr>
          <td style="text-align:center;">${i + 1}</td>
          <td>${esc(f.nombreAlumno)}</td>
          <td>${esc(f.emailAlumno)}</td>
          <td>${esc(f.codigoCapacitacion)}</td>
          <td>${esc(this.formatearFecha(f.fechaEvaluacion))}</td>
          <td style="text-align:center;"><strong>${f.puntaje !== null ? f.puntaje : '—'}</strong></td>
          <td style="text-align:center;">${f.estado}</td>
          <td style="width:90px;"></td>
        </tr>`
      )
      .join('');

    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Registro de Capacitación SST (SUNAFIL)</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; font-size: 11px; }
    .header-box { border: 2px solid #0f172a; margin-bottom: 14px; }
    .header-top { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; border-bottom: 1px solid #0f172a; background: #f8fafc; }
    .title { font-size: 14px; font-weight: 800; text-transform: uppercase; }
    .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0; }
    .meta-cell { padding: 7px 12px; border-bottom: 1px solid #cbd5e1; border-right: 1px solid #cbd5e1; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border: 1px solid #334155; padding: 6px 7px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    .firmas { display: grid; grid-template-columns: repeat(2, 1fr); gap: 40px; margin-top: 48px; }
    .firma-box { border-top: 1px solid #0f172a; padding-top: 6px; text-align: center; font-size: 11px; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <div class="header-box">
    <div class="header-top">
      <div>
        <div class="title">Registro de Inducción, Capacitación y Entrenamiento (SST)</div>
        <div style="font-size:10px;color:#475569;">Referencia normativa: Ley N.º 29783 · D.S. N.º 005-2012-TR · R.M. N.º 050-2013-TR (Perú)</div>
      </div>
      <div style="text-align:right;">
        <strong>${esc(this.razonSocialActiva())}</strong><br/>
        <span style="font-size:10px;">Periodo: ${esc(this.etiquetaPeriodoActual())}</span>
      </div>
    </div>
    <div class="meta-grid">
      <div class="meta-cell"><strong>Razón Social / Planilla:</strong> ${esc(this.razonSocialActiva())}${this.rucPlanillaActiva() ? ' · <strong>RUC:</strong> ' + esc(this.rucPlanillaActiva()) : ''}</div>
      <div class="meta-cell"><strong>Fecha de Emisión:</strong> ${esc(new Date().toLocaleDateString('es-PE'))}</div>
      <div class="meta-cell"><strong>Tema / Capacitación:</strong> ${esc(temaTexto)}</div>
      <div class="meta-cell"><strong>Capacitador / Instructor:</strong> ${esc(instructorTexto)}</div>
      <div class="meta-cell"><strong>Total Registros:</strong> ${this.planillaVisible().length}</div>
      <div class="meta-cell"><strong>Aprobados / Cumplimiento:</strong> ${this.totalAprobados()} (${this.porcentajeCumplimiento()}%)</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">N°</th>
        <th>Apellidos y Nombres</th>
        <th>Correo Corporativo</th>
        <th>Curso</th>
        <th>Fecha Evaluación</th>
        <th style="text-align:center;">Nota</th>
        <th style="text-align:center;">Estado</th>
        <th>Firma / Obs.</th>
      </tr>
    </thead>
    <tbody>${filas || '<tr><td colspan="8" style="text-align:center;">Sin registros para mostrar.</td></tr>'}</tbody>
  </table>

  <div class="firmas">
    <div class="firma-box">
      <strong>Responsable de Capacitación / Instructor</strong><br/>
      Nombre y Firma
    </div>
    <div class="firma-box">
      <strong>Responsable de SST / Recursos Humanos</strong><br/>
      V.° B.° y Sello
    </div>
  </div>
</body>
</html>`;

    this.abrirVentanaImpresion(html);
  }

  // ===== REPORTES CENTRALIZADOS: QUIZ EN VIVO Y ASISTENCIAS QR =====
  descargarCsvQuiz(sesionId: number): void {
    this.quizApi.descargarReporteCsv(sesionId).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `reporte-quiz-sesion-${sesionId}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      }
    });
  }

  imprimirActaSstQuiz(sesionId: number): void {
    this.quizApi.obtenerReporteSesion(sesionId).subscribe({
      next: (rep) => {
        const esc = (s?: string | null) =>
          (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const fecha = rep.fechaCreacion ? new Date(rep.fechaCreacion).toLocaleString('es-PE') : '-';
        const filas = rep.ranking
          .map(
            (r) => `
            <tr>
              <td style="text-align:center;">${r.posicion}</td>
              <td>${esc(r.nombreCompleto)}</td>
              <td style="text-align:center;"><strong>${r.aciertos} / ${rep.totalPreguntas}</strong></td>
              <td style="text-align:center;"><strong>${r.puntajeTotal} pts</strong></td>
              <td style="text-align:center;">${(r.tiempoPromedioMs / 1000).toFixed(2)} s</td>
              <td style="width:90px;"></td>
            </tr>`
          )
          .join('');

        const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta SST Quiz - PIN ${esc(rep.pin)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 22px; font-size: 11px; }
  .box { border: 2px solid #0f172a; margin-bottom: 14px; }
  .top { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; background: #f8fafc; border-bottom: 1px solid #0f172a; }
  .t { font-size: 14px; font-weight: 800; text-transform: uppercase; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); }
  .cell { padding: 7px 12px; border-bottom: 1px solid #cbd5e1; border-right: 1px solid #cbd5e1; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th, td { border: 1px solid #334155; padding: 6px 7px; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; }
  .firmas { display: grid; grid-template-columns: repeat(2, 1fr); gap: 40px; margin-top: 44px; }
  .fbox { border-top: 1px solid #0f172a; padding-top: 6px; text-align: center; }
</style></head><body>
  <div class="box">
    <div class="top">
      <div>
        <div class="t">Registro de Evaluación Interactiva (Quiz en Vivo) — SST</div>
        <div style="font-size:10px;color:#475569;">Ley N.º 29783 · D.S. N.º 005-2012-TR · R.M. N.º 050-2013-TR (Perú)</div>
      </div>
      <div style="text-align:right;"><strong>SHOHÍN S.A.</strong><br/><span>PIN: ${esc(rep.pin)}</span></div>
    </div>
    <div class="grid">
      <div class="cell"><strong>Razón Social:</strong> SHOHÍN S.A.</div>
      <div class="cell"><strong>Fecha y Hora:</strong> ${esc(fecha)}</div>
      <div class="cell"><strong>Capacitación:</strong> ${esc(rep.capacitacionCodigo)} — ${esc(rep.capacitacionTitulo)}</div>
      <div class="cell"><strong>Turno / Grupo:</strong> ${esc(rep.nombreTurno || 'Sesión general')}</div>
      <div class="cell"><strong>Participantes:</strong> ${rep.totalParticipantes}</div>
      <div class="cell"><strong>Acierto Global:</strong> ${rep.porcentajeAciertoGlobal}% (${rep.totalPreguntas} preguntas)</div>
    </div>
  </div>
  <table>
    <thead><tr><th style="width:32px;text-align:center;">#</th><th>Participante</th><th style="text-align:center;">Aciertos</th><th style="text-align:center;">Puntaje</th><th style="text-align:center;">Tiempo prom.</th><th>Observación</th></tr></thead>
    <tbody>${filas || '<tr><td colspan="6" style="text-align:center;">Sin participantes.</td></tr>'}</tbody>
  </table>
  <div class="firmas">
    <div class="fbox"><strong>Capacitador / Instructor</strong><br/>Nombre y Firma</div>
    <div class="fbox"><strong>Responsable de SST / RR.HH.</strong><br/>V.° B.° y Sello</div>
  </div>
</body></html>`;
        this.abrirVentanaImpresion(html);
      }
    });
  }

  imprimirActaAsistencia(sesionId: number): void {
    this.asistenciaApi.obtenerDetalleSesion(sesionId).subscribe({
      next: (s) => {
        const esc = (txt?: string | null) =>
          (txt || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const filas = (s.registros || [])
          .map(
            (r, i) => `
            <tr>
              <td style="text-align:center;">${i + 1}</td>
              <td>${esc(r.nombreCompleto)}</td>
              <td style="text-align:center;">${esc(r.dni)}</td>
              <td>${esc(r.area || '—')}</td>
              <td style="text-align:center;">${new Date(r.fechaRegistro).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
              <td style="text-align:center;height:42px;">
                ${r.firmaBase64 ? `<img src="${r.firmaBase64}" style="max-height:36px;max-width:110px;object-fit:contain;" />` : `(${esc(r.origen)})`}
              </td>
            </tr>`
          )
          .join('');

        const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta de Asistencia SST - ${esc(s.capacitacionCodigo)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 22px; font-size: 11px; }
  .box { border: 2px solid #0f172a; margin-bottom: 14px; }
  .top { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; background: #f8fafc; border-bottom: 1px solid #0f172a; }
  .t { font-size: 14px; font-weight: 800; text-transform: uppercase; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); }
  .cell { padding: 7px 12px; border-bottom: 1px solid #cbd5e1; border-right: 1px solid #cbd5e1; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th, td { border: 1px solid #334155; padding: 5px 7px; text-align: left; vertical-align: middle; }
  th { background: #f1f5f9; font-weight: 700; }
  .firmas { display: grid; grid-template-columns: repeat(2, 1fr); gap: 40px; margin-top: 44px; }
  .fbox { border-top: 1px solid #0f172a; padding-top: 6px; text-align: center; }
</style></head><body>
  <div class="box">
    <div class="top">
      <div>
        <div class="t">Registro de Asistencia — Inducción, Capacitación y Entrenamiento (SST)</div>
        <div style="font-size:10px;color:#475569;">Ley N.º 29783 · D.S. N.º 005-2012-TR · R.M. N.º 050-2013-TR (Perú)</div>
      </div>
      <div style="text-align:right;"><strong>SHOHÍN S.A.</strong><br/><span>Código: ${esc(s.codigo)}</span></div>
    </div>
    <div class="grid">
      <div class="cell"><strong>Razón Social:</strong> SHOHÍN S.A.</div>
      <div class="cell"><strong>Turno / Modalidad:</strong> ${esc(s.nombreTurno || 'General')} (${esc(s.modalidad)})</div>
      <div class="cell"><strong>Capacitación:</strong> ${esc(s.capacitacionCodigo)} — ${esc(s.capacitacionTitulo)}</div>
      <div class="cell"><strong>Instructor:</strong> ${esc(s.nombreInstructor)}</div>
      <div class="cell"><strong>Total Asistentes:</strong> ${(s.registros || []).length}</div>
      <div class="cell"><strong>Fecha:</strong> ${esc(new Date(s.fechaApertura).toLocaleString('es-PE'))}</div>
    </div>
  </div>
  <table>
    <thead><tr><th style="width:28px;text-align:center;">N°</th><th>Apellidos y Nombres</th><th style="width:82px;text-align:center;">DNI</th><th>Área</th><th style="width:92px;text-align:center;">Hora</th><th style="width:125px;text-align:center;">Firma</th></tr></thead>
    <tbody>${filas || '<tr><td colspan="6" style="text-align:center;">Sin asistentes registrados.</td></tr>'}</tbody>
  </table>
  <div class="firmas">
    <div class="fbox"><strong>Capacitador / Instructor</strong><br/>Nombre y Firma</div>
    <div class="fbox"><strong>Responsable de SST / RR.HH.</strong><br/>V.° B.° y Sello</div>
  </div>
</body></html>`;
        this.abrirVentanaImpresion(html);
      }
    });
  }

  private abrirVentanaImpresion(html: string): void {
    const ventana = window.open('', '_blank', 'width=980,height=740');
    if (!ventana) return;
    ventana.document.open();
    ventana.document.write(html);
    ventana.document.close();
    ventana.focus();
    setTimeout(() => ventana.print(), 280);
  }

  private cumplePeriodo(fechaIso?: string | null): boolean {
    const tipo = this.periodoTipo();
    if (tipo === 'TODO') return true;
    if (!fechaIso) return false;
    const d = new Date(fechaIso);
    if (isNaN(d.getTime())) return false;

    if (tipo === 'ANUAL') {
      return d.getFullYear() === Number(this.anioSeleccionado());
    }
    if (tipo === 'MENSUAL') {
      return d.getFullYear() === Number(this.anioSeleccionado()) && d.getMonth() === Number(this.mesSeleccionado());
    }
    // DIARIO
    const clave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return clave === this.fechaDiaria();
  }

  private hoyIsoFecha(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
