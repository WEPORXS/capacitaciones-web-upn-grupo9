import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/services/auth.service';
import { CapacitacionApi } from '../../services/capacitacion-api';
import {
  Pagina,
  CapacitacionModel,
  EvaluacionResponse,
  PerfilUsuario,
  GrupoEstudio
} from '../../models/capacitacion-model';
import { AulaVirtual } from '../../components/aula-virtual/aula-virtual';

@Component({
  selector: 'app-capacitacion',
  imports: [CommonModule, FormsModule, AulaVirtual],
  templateUrl: './capacitacion.html',
  styleUrl: './capacitacion.css'
})
export class Capacitacion implements OnInit {
  private readonly api = inject(CapacitacionApi);
  public readonly auth = inject(AuthService);

  capacitaciones = signal<CapacitacionModel[]>([]);
  misEvaluaciones = signal<EvaluacionResponse[]>([]);
  listaAlumnos = signal<PerfilUsuario[]>([]);
  listaGrupos = signal<GrupoEstudio[]>([]);

  pageActual = signal(0);
  pageSize = 6;
  ordenSort = 'codigo';
  cargandoCatalogo = signal(false);
  paginaInfo = signal<Pagina<CapacitacionModel>>({
    content: [],
    number: 0,
    size: 6,
    totalElements: 0,
    totalPages: 1,
    first: true,
    last: true
  });

  filtroTexto = '';
  filtroNivel = 'TODOS';
  filtroDestinatario = signal('TODOS_FILTRO');
  mensaje = signal('');
  errorMsg = signal('');

  mostrarFormulario = signal(false);
  guardandoCurso = signal(false);
  duplicandoId = signal<number | null>(null);
  subiendoPortada = signal(false);
  editandoId = signal<number | null>(null);
  portadaUrlInput = '';
  videoUrlInput = '';

  // Selector de destinatarios en el formulario: TODOS | GRUPOS | INDIVIDUAL
  modoAsignacionCurso = signal<'TODOS' | 'GRUPOS' | 'INDIVIDUAL'>('TODOS');
  gruposSeleccionadosIds = signal<number[]>([]);
  alumnoAsignadoInput = 'TODOS';
  manualTextoInput = '';

  portadasPorCurso = signal<{ [codigo: string]: string }>({});
  videosPorCurso = signal<{ [codigo: string]: string }>({});
  asignacionesPorCurso = signal<{ [codigo: string]: string }>({});

  formCap: CapacitacionModel = {
    codigo: '',
    titulo: '',
    temaPrompt: '',
    nivel: 'BASICO',
    contenidoResumen: '',
    estado: 'PUBLICADO',
    notaMinima: 14,
    activo: true,
    grupoIds: []
  };

  cursoActivo = signal<CapacitacionModel | null>(null);

  puedeEditar = computed(() => {
    const rol = this.auth.getCurrentUser()?.rol;
    return rol === 'ADMIN' || rol === 'CREADOR';
  });

  capacitacionesFiltradas = computed(() => {
    const lista = this.capacitaciones();
    const filtroDest = this.filtroDestinatario();
    const usuarioActual = this.auth.getCurrentUser();
    const esAlumno = usuarioActual?.rol === 'ALUMNO';
    const esCreador = usuarioActual?.rol === 'CREADOR';
    const emailAlumnoLogueado = (usuarioActual?.email || '').toLowerCase();

    return lista.filter((c) => {
      if (esCreador && usuarioActual?.perfilId && c.creadorId !== usuarioActual.perfilId) {
        return false;
      }

      const tieneGrupos = !!(c.grupoIds && c.grupoIds.length > 0);
      const asignadoA = this.obtenerAlumnoAsignado(c);

      if (esAlumno) {
        // Si tiene grupos asignados, el Backend ya validó en SQL que el alumno pertenezca al grupo
        if (tieneGrupos) {
          return true;
        }
        const visibleParaAlumno =
          asignadoA === 'TODOS' || asignadoA.toLowerCase() === emailAlumnoLogueado;
        if (!visibleParaAlumno) return false;
      }

      if (this.puedeEditar() && filtroDest !== 'TODOS_FILTRO') {
        if (filtroDest.startsWith('GRUPO:')) {
          const idGrupoBuscado = Number(filtroDest.replace('GRUPO:', ''));
          if (!c.grupoIds || !c.grupoIds.includes(idGrupoBuscado)) {
            return false;
          }
        } else if (filtroDest === 'TODOS') {
          if (tieneGrupos || asignadoA !== 'TODOS') return false;
        } else {
          if (tieneGrupos || asignadoA.toLowerCase() !== filtroDest.toLowerCase()) {
            return false;
          }
        }
      }

      return true;
    });
  });

  miniaturas = [
    'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=700&q=80',
    'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=700&q=80',
    'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=700&q=80'
  ];

  constructor() {
    this.cargarMetadatosLocales();

    effect(() => {
      localStorage.setItem('shohin_portadas_cursos', JSON.stringify(this.portadasPorCurso()));
      localStorage.setItem('shohin_videos_cursos', JSON.stringify(this.videosPorCurso()));
      localStorage.setItem('shohin_asignaciones_cursos', JSON.stringify(this.asignacionesPorCurso()));
    });
  }

  ngOnInit(): void {
    this.cargarCatalogo(0);
    this.cargarMisLogros();
    if (this.puedeEditar()) {
      this.cargarListaAlumnosYGrupos();
    }
  }

  obtenerEvaluacionPrevia(capacitacionId: number): EvaluacionResponse | undefined {
    const miId = this.auth.getCurrentUser()?.perfilId;
    return this.misEvaluaciones().find(
      (e) => e.capacitacionId === capacitacionId && (!miId || e.alumnoId === miId)
    );
  }

  private cargarMetadatosLocales(): void {
    try {
      const p = localStorage.getItem('shohin_portadas_cursos');
      const v = localStorage.getItem('shohin_videos_cursos');
      const a = localStorage.getItem('shohin_asignaciones_cursos');
      if (p) this.portadasPorCurso.set(JSON.parse(p));
      if (v) this.videosPorCurso.set(JSON.parse(v));
      if (a) this.asignacionesPorCurso.set(JSON.parse(a));
    } catch {
      this.portadasPorCurso.set({});
      this.videosPorCurso.set({});
      this.asignacionesPorCurso.set({});
    }
  }

  cargarListaAlumnosYGrupos(): void {
    this.api.listarPerfiles().subscribe({
      next: (perfiles) => {
        this.listaAlumnos.set((perfiles || []).filter((p) => p.rol === 'ALUMNO' && p.activo !== false));
      }
    });
    this.api.listarGrupos().subscribe({
      next: (grupos) => {
        this.listaGrupos.set(grupos || []);
      }
    });
  }

  cargarCatalogo(page: number = this.pageActual()): void {
    this.pageActual.set(page);
    this.cargandoCatalogo.set(true);

    this.api
      .listarCapacitacionesPaginado(
        page,
        this.pageSize,
        this.filtroTexto,
        this.filtroNivel,
        this.ordenSort
      )
      .subscribe({
        next: (pagina) => {
          this.cargandoCatalogo.set(false);
          this.paginaInfo.set(pagina);
          const items = pagina.content || [];
          this.sincronizarMetadatosDeLista(items);
          this.capacitaciones.set(items);
        },
        error: () => {
          this.api.listarCapacitaciones().subscribe({
            next: (data) => {
              this.cargandoCatalogo.set(false);
              this.sincronizarMetadatosDeLista(data);
              this.capacitaciones.set(data);
              this.paginaInfo.set({
                content: data,
                number: 0,
                size: this.pageSize,
                totalElements: data.length,
                totalPages: Math.max(1, Math.ceil(data.length / this.pageSize)),
                first: true,
                last: true
              });
            },
            error: () => {
              this.cargandoCatalogo.set(false);
              this.errorMsg.set('No se pudo cargar el catálogo en este momento. Intente nuevamente.');
            }
          });
        }
      });
  }

  aplicarFiltrosPaginados(): void {
    this.cargarCatalogo(0);
  }

  actualizarFiltroDestinatario(valor: string): void {
    this.filtroDestinatario.set(valor);
  }

  cambiarPagina(nuevaPagina: number): void {
    if (nuevaPagina < 0 || nuevaPagina >= this.paginaInfo().totalPages) return;
    this.cargarCatalogo(nuevaPagina);
  }

  cargarMisLogros(): void {
    this.api.listarEvaluaciones().subscribe({
      next: (data) => this.misEvaluaciones.set(data)
    });
  }

  private sincronizarMetadatosDeLista(lista: CapacitacionModel[]): void {
    const mapaAsig = { ...this.asignacionesPorCurso() };
    const mapaPort = { ...this.portadasPorCurso() };
    const mapaVid = { ...this.videosPorCurso() };
    for (const c of lista) {
      const resumen = c.contenidoResumen || '';
      const matchAsig = resumen.match(/\[ASIGNADO:([^\]]+)\]/);
      if (matchAsig && matchAsig[1]) {
        mapaAsig[c.codigo] = matchAsig[1];
      }
      const matchPort = resumen.match(/\[PORTADA:([^\]]+)\]/);
      if (matchPort && matchPort[1]) {
        mapaPort[c.codigo] = matchPort[1];
      }
      const matchVid = resumen.match(/\[VIDEO:([^\]]+)\]/);
      if (matchVid && matchVid[1]) {
        mapaVid[c.codigo] = matchVid[1];
      }
    }
    this.asignacionesPorCurso.set(mapaAsig);
    this.portadasPorCurso.set(mapaPort);
    this.videosPorCurso.set(mapaVid);
  }

  obtenerAlumnoAsignado(c: CapacitacionModel): string {
    const resumen = c.contenidoResumen || '';
    const matchAsig = resumen.match(/\[ASIGNADO:([^\]]+)\]/);
    if (matchAsig && matchAsig[1]) {
      return matchAsig[1];
    }
    return this.asignacionesPorCurso()[c.codigo] || 'TODOS';
  }

  obtenerEtiquetaDestinatarios(c: CapacitacionModel): string {
    if (c.nombresGrupos && c.nombresGrupos.length > 0) {
      return `Grupo(s): ${c.nombresGrupos.join(', ')}`;
    }
    const email = this.obtenerAlumnoAsignado(c);
    if (email === 'TODOS') return 'Todos los Alumnos';
    const encontrado = this.listaAlumnos().find((a) => a.email.toLowerCase() === email.toLowerCase());
    return encontrado ? `${encontrado.nombreCompleto} (${encontrado.email})` : email;
  }

  obtenerPortadaPersonalizada(c: CapacitacionModel): string {
    const resumen = c.contenidoResumen || '';
    const matchPort = resumen.match(/\[PORTADA:([^\]]+)\]/);
    if (matchPort && matchPort[1]) {
      return matchPort[1];
    }
    return this.portadasPorCurso()[c.codigo] || '';
  }

  obtenerPortadaDeCurso(c: CapacitacionModel, index: number): string {
    return this.obtenerPortadaPersonalizada(c) || this.miniaturas[index % this.miniaturas.length];
  }

  obtenerVideoDeCurso(c: CapacitacionModel): string {
    const resumen = c.contenidoResumen || '';
    const matchVid = resumen.match(/\[VIDEO:([^\]]+)\]/);
    if (matchVid && matchVid[1]) {
      return matchVid[1];
    }
    return this.videosPorCurso()[c.codigo] || '';
  }

  alSeleccionarPortada(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) return;

    const idCurso = this.editandoId();
    const carpeta = idCurso ? `curso-${idCurso}/portada` : 'portadas';

    this.subiendoPortada.set(true);
    this.errorMsg.set('');
    this.api.subirArchivo(file, carpeta).subscribe({
      next: (adjunto) => {
        this.subiendoPortada.set(false);
        this.portadaUrlInput = adjunto.url;
        inputEl.value = '';
      },
      error: (err) => {
        this.subiendoPortada.set(false);
        this.errorMsg.set(err.error?.message || 'No se pudo subir la imagen de portada.');
        inputEl.value = '';
      }
    });
  }

  limpiarPromptTecnico(texto: string, tituloFallback: string): string {
    let limpio = (texto || '')
      .replace(/\[ASIGNADO:[^\]]+\]/g, '')
      .replace(/\[PORTADA:[^\]]+\]/g, '')
      .replace(/\[VIDEO:[^\]]+\]/g, '')
      .replace(/^prompt(\s+ia)?\s*:\s*/i, '')
      .replace(/^(act[uú]a|comportate|eres)\s+(como\s+)?[^.:]+[.:]\s*/i, '')
      .replace(/^analiza(r)?\s+(el\s+video\s+(de|sobre)\s+)?/i, '')
      .replace(/^genera(r)?\s+(\d+\s+)?preguntas(\s+clave|\s+de\s+opci[oó]n\s+m[uú]ltiple)?\s+(sobre|acerca\s+de|para)\s+/i, '')
      .replace(/\s*[.,;-]?\s*(y\s+)?genera(r)?\s+(\d+\s+)?preguntas[^.]*\.?$/i, '')
      .trim();

    if (!limpio || limpio.toLowerCase() === (tituloFallback || '').trim().toLowerCase()) {
      return `Formación práctica sobre ${tituloFallback}, con módulos multimedia y evaluación final.`;
    }

    limpio = limpio.charAt(0).toUpperCase() + limpio.slice(1);
    if (!/[.!?]$/.test(limpio)) {
      limpio += '.';
    }
    return limpio;
  }

  obtenerDescripcionTarjeta(c: CapacitacionModel): string {
    const resumenLimpio = (c.contenidoResumen || '')
      .replace(/\[ASIGNADO:[^\]]+\]/g, '')
      .replace(/\[PORTADA:[^\]]+\]/g, '')
      .replace(/\[VIDEO:[^\]]+\]/g, '')
      .trim();

    const textoBase = resumenLimpio
      ? resumenLimpio
      : this.limpiarPromptTecnico(c.temaPrompt || '', c.titulo);

    return textoBase.length > 115 ? `${textoBase.slice(0, 112).trim()}...` : textoBase;
  }

  obtenerObjetivoLimpio(c: CapacitacionModel): string {
    return this.limpiarPromptTecnico(c.temaPrompt || '', c.titulo);
  }

  obtenerManualLimpio(c: CapacitacionModel): string {
    const resumenLimpio = (c.contenidoResumen || '')
      .replace(/\[ASIGNADO:[^\]]+\]/g, '')
      .replace(/\[PORTADA:[^\]]+\]/g, '')
      .replace(/\[VIDEO:[^\]]+\]/g, '')
      .trim();
    if (resumenLimpio) {
      return resumenLimpio;
    }
    return this.limpiarPromptTecnico(c.temaPrompt || '', c.titulo);
  }

  normalizarUrlYoutube(url: string): string {
    if (!url) return 'https://www.youtube.com/embed/2ePf9rue1Ao';
    const limpia = url.trim();
    const matchWatch = limpia.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
    if (matchWatch && matchWatch[1]) {
      return `https://www.youtube.com/embed/${matchWatch[1]}`;
    }
    const matchShort = limpia.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
    if (matchShort && matchShort[1]) {
      return `https://www.youtube.com/embed/${matchShort[1]}`;
    }
    return limpia;
  }

  obtenerMiniatura(index: number): string {
    return this.miniaturas[index % this.miniaturas.length];
  }

  estaGrupoElegidoEnCurso(grupoId: number): boolean {
    return this.gruposSeleccionadosIds().includes(grupoId);
  }

  alternarGrupoEnCurso(grupoId: number): void {
    this.gruposSeleccionadosIds.update((actual) =>
      actual.includes(grupoId) ? actual.filter((id) => id !== grupoId) : [...actual, grupoId]
    );
  }

  abrirFormularioNuevo(): void {
    this.editandoId.set(null);
    this.errorMsg.set('');
    if (this.puedeEditar()) {
      this.cargarListaAlumnosYGrupos();
    }
    const siguienteNum = (this.paginaInfo().totalElements || this.capacitaciones().length) + 1;
    this.formCap = {
      codigo: 'SH-0' + (siguienteNum < 10 ? '0' + siguienteNum : siguienteNum),
      titulo: '',
      temaPrompt: '',
      nivel: 'BASICO',
      contenidoResumen: '',
      estado: 'PUBLICADO',
      notaMinima: 14,
      activo: true,
      grupoIds: []
    };
    this.portadaUrlInput = '';
    this.videoUrlInput = '';
    this.modoAsignacionCurso.set('TODOS');
    this.gruposSeleccionadosIds.set([]);
    this.alumnoAsignadoInput = 'TODOS';
    this.manualTextoInput = '';
    this.mostrarFormulario.set(true);
  }

  cargarEdicion(cap: CapacitacionModel): void {
    this.editandoId.set(cap.capacitacionId!);
    this.errorMsg.set('');
    if (this.puedeEditar()) {
      this.cargarListaAlumnosYGrupos();
    }
    this.formCap = {
      ...cap,
      activo: true,
      notaMinima: cap.notaMinima || 14
    };

    const gIds = cap.grupoIds || [];
    const asigIndividual = this.obtenerAlumnoAsignado(cap);

    if (gIds.length > 0) {
      this.modoAsignacionCurso.set('GRUPOS');
      this.gruposSeleccionadosIds.set([...gIds]);
      this.alumnoAsignadoInput = 'TODOS';
    } else if (asigIndividual !== 'TODOS') {
      this.modoAsignacionCurso.set('INDIVIDUAL');
      this.gruposSeleccionadosIds.set([]);
      this.alumnoAsignadoInput = asigIndividual;
    } else {
      this.modoAsignacionCurso.set('TODOS');
      this.gruposSeleccionadosIds.set([]);
      this.alumnoAsignadoInput = 'TODOS';
    }

    this.portadaUrlInput = this.obtenerPortadaPersonalizada(cap);
    this.videoUrlInput = this.obtenerVideoDeCurso(cap);
    this.manualTextoInput = this.obtenerManualLimpio(cap);
    this.mostrarFormulario.set(true);
  }

  guardarCapacitacion(): void {
    this.errorMsg.set('');
    this.mensaje.set('');

    const codigoLimpio = (this.formCap.codigo || '').trim().toUpperCase();
    const tituloLimpio = (this.formCap.titulo || '').trim();

    if (!codigoLimpio || !tituloLimpio) {
      this.errorMsg.set('Por favor complete el Código y el Título de la capacitación.');
      return;
    }

    const modo = this.modoAsignacionCurso();
    if (modo === 'GRUPOS' && this.gruposSeleccionadosIds().length === 0) {
      this.errorMsg.set('Seleccione al menos un Grupo Reutilizable o cambie la modalidad de acceso.');
      return;
    }
    if (modo === 'INDIVIDUAL' && (!this.alumnoAsignadoInput || this.alumnoAsignadoInput === 'TODOS')) {
      this.errorMsg.set('Seleccione el alumno específico al que desea asignar este curso.');
      return;
    }

    const portadaLimpia = (this.portadaUrlInput || '').trim();
    const urlEmbed = this.videoUrlInput ? this.normalizarUrlYoutube(this.videoUrlInput) : '';
    const promptFinal =
      (this.formCap.temaPrompt || '').trim() ||
      `Capacitación técnica sobre "${tituloLimpio}".`;
    const manualBase =
      (this.manualTextoInput || '').trim() ||
      `Manual técnico y protocolo operativo para "${tituloLimpio}".`;

    const tagAsignado = modo === 'INDIVIDUAL' ? this.alumnoAsignadoInput : 'TODOS';
    const grupoIdsFinal = modo === 'GRUPOS' ? this.gruposSeleccionadosIds() : [];
    const tagPortada = portadaLimpia ? `[PORTADA:${portadaLimpia}]` : '';
    const tagVideo = urlEmbed ? `[VIDEO:${urlEmbed}]` : '';
    const contenidoConMetadatos = `[ASIGNADO:${tagAsignado}]${tagPortada}${tagVideo} ${manualBase}`;

    const payload: CapacitacionModel = {
      codigo: codigoLimpio.substring(0, 10),
      titulo: tituloLimpio,
      temaPrompt: promptFinal,
      nivel: this.formCap.nivel || 'BASICO',
      contenidoResumen: contenidoConMetadatos,
      estado: 'PUBLICADO',
      notaMinima: this.formCap.notaMinima || 14,
      activo: true,
      grupoIds: grupoIdsFinal
    };

    this.guardandoCurso.set(true);

    const idEdicion = this.editandoId();
    const obs = idEdicion
      ? this.api.actualizarCapacitacion(idEdicion, payload)
      : this.api.crearCapacitacion(payload);

    obs.subscribe({
      next: (res) => {
        this.portadasPorCurso.update((p) => ({ ...p, [payload.codigo]: portadaLimpia }));
        this.videosPorCurso.update((v) => ({ ...v, [payload.codigo]: urlEmbed }));
        this.asignacionesPorCurso.update((a) => ({ ...a, [payload.codigo]: tagAsignado }));
        this.guardandoCurso.set(false);
        this.mostrarFormulario.set(false);
        const destTexto = this.obtenerEtiquetaDestinatarios(res);
        this.mensaje.set(
          idEdicion
            ? `Capacitación "${payload.titulo}" actualizada (${destTexto}).`
            : `Nueva capacitación "${payload.titulo}" publicada (${destTexto}).`
        );
        this.cargarCatalogo(idEdicion ? this.pageActual() : 0);
      },
      error: (err) => {
        this.guardandoCurso.set(false);
        this.errorMsg.set(err.error?.message || 'No se pudo guardar la capacitación.');
      }
    });
  }

  eliminarCapacitacion(id: number): void {
    if (!confirm('¿Confirmar eliminación de esta capacitación?')) return;
    this.errorMsg.set('');
    this.api.eliminarCapacitacion(id).subscribe({
      next: () => {
        this.mensaje.set('Capacitación eliminada correctamente del catálogo.');
        this.cargarCatalogo(0);
      },
      error: (err) => {
        this.errorMsg.set(err.error?.message || 'No se pudo eliminar la capacitación.');
      }
    });
  }

  duplicarCapacitacion(cap: CapacitacionModel): void {
    if (!cap.capacitacionId || this.duplicandoId() !== null) return;
    if (!confirm(`¿Duplicar "${cap.titulo}" con todos sus módulos, preguntas y quiz?`)) return;

    this.errorMsg.set('');
    this.mensaje.set('');
    this.duplicandoId.set(cap.capacitacionId);

    this.api.duplicarCapacitacion(cap.capacitacionId).subscribe({
      next: (copia) => {
        this.duplicandoId.set(null);
        this.mensaje.set(`Capacitación duplicada como "${copia.codigo} — ${copia.titulo}".`);
        this.cargarCatalogo(0);
      },
      error: (err) => {
        this.duplicandoId.set(null);
        this.errorMsg.set(err.error?.message || 'No se pudo duplicar la capacitación.');
      }
    });
  }

  obtenerEstadoHorario(cap: CapacitacionModel): 'PROXIMA' | 'FINALIZADA' | 'EN_CURSO' | 'SIN_FECHA' {
    if (!cap.fechaInicio && !cap.fechaFin) return 'SIN_FECHA';
    const ahora = new Date();
    const inicio = cap.fechaInicio ? new Date(cap.fechaInicio) : null;
    const fin = cap.fechaFin ? new Date(cap.fechaFin) : null;
    if (inicio && ahora < inicio) return 'PROXIMA';
    if (fin && ahora > fin) return 'FINALIZADA';
    return 'EN_CURSO';
  }

  estaBloqueadaPorHorario(cap: CapacitacionModel): boolean {
    if (this.puedeEditar()) return false;
    const st = this.obtenerEstadoHorario(cap);
    return st === 'PROXIMA' || st === 'FINALIZADA';
  }

  obtenerEtiquetaHorario(cap: CapacitacionModel): string | null {
    const st = this.obtenerEstadoHorario(cap);
    if (st === 'SIN_FECHA') return null;
    const fmt = (iso?: string | null) => {
      if (!iso) return '';
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    };
    if (st === 'PROXIMA') return `Inicia ${fmt(cap.fechaInicio)}`;
    if (st === 'FINALIZADA') return `Finalizó ${fmt(cap.fechaFin)}`;
    if (cap.fechaFin) return `Disponible hasta ${fmt(cap.fechaFin)}`;
    return `Desde ${fmt(cap.fechaInicio)}`;
  }

  abrirAulaVirtual(cap: CapacitacionModel): void {
    if (this.estaBloqueadaPorHorario(cap)) {
      const etiqueta = this.obtenerEtiquetaHorario(cap);
      this.errorMsg.set(
        `Esta capacitación no está disponible en este momento (${etiqueta || 'fuera de horario programado'}).`
      );
      return;
    }
    this.errorMsg.set('');
    this.cursoActivo.set(cap);
  }

  cerrarAulaVirtual(): void {
    this.cursoActivo.set(null);
    this.cargarMisLogros();
  }

  alRegistrarEvaluacion(): void {
    this.cargarMisLogros();
  }
}
