import { Component, ElementRef, OnDestroy, OnInit, ViewChild, computed, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml, SafeResourceUrl } from '@angular/platform-browser';
import { CapacitacionApi } from '../../services/capacitacion-api';
import {
  CapacitacionModel,
  Modulo,
  Submodulo,
  ArchivoAdjunto,
  Pregunta,
  PracticaModuloResponse,
  EvaluacionResponse,
  PreguntaBorradorIa
} from '../../models/capacitacion-model';

type VistaActiva = 'INTRODUCCION' | 'SUBMODULO' | 'PRACTICA_MODULO' | 'EXAMEN_FINAL' | 'BANCO_FINAL';
type ModoArrastreCrop = 'MOVE' | 'NW' | 'NE' | 'SW' | 'SE' | 'N' | 'S' | 'W' | 'E';
type AlineacionImagen = 'left' | 'center' | 'right' | 'float-left' | 'float-right';

interface PasoSecuencial {
  tipo: 'SUBMODULO' | 'PRACTICA';
  modulo: Modulo;
  submodulo?: Submodulo;
  etiquetaNumero: string;
  idxModulo: number;
}

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type PlataformaVideo = 'YOUTUBE' | 'TIKTOK' | 'INSTAGRAM' | 'DRIVE';

interface VideoEmbedInfo {
  plataforma: PlataformaVideo;
  embedUrl: string;
  vertical: boolean;
}

@Component({
  selector: 'app-aula-virtual',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './aula-virtual.html',
  styleUrl: './aula-virtual.css'
})
export class AulaVirtual implements OnInit, OnDestroy {
  private readonly api = inject(CapacitacionApi);
  private readonly sanitizer = inject(DomSanitizer);

  @ViewChild('areaContenidoDerecha') areaContenidoRef?: ElementRef<HTMLDivElement>;
  @ViewChild('editorRico') editorRicoRef?: ElementRef<HTMLDivElement>;
  @ViewChild('cropStage') cropStageRef?: ElementRef<HTMLDivElement>;
  @ViewChild('inputImgBloque') inputImgBloqueRef?: ElementRef<HTMLInputElement>;

  readonly curso = input.required<CapacitacionModel>();
  readonly puedeEditar = input<boolean>(false);
  readonly nombreAlumnoAsignado = input<string>('Todos los Alumnos');
  readonly portadaUrl = input<string>('');
  readonly videoGeneralUrl = input<string>('');
  readonly manualGeneralTexto = input<string>('');
  readonly objetivoLimpio = input<string>('');
  readonly evaluacionPrevia = input<EvaluacionResponse | null>(null);

  readonly volver = output<void>();
  readonly evaluacionRegistrada = output<EvaluacionResponse>();

  modulos = signal<Modulo[]>([]);
  modulosAbiertos = signal<{ [moduloId: number]: boolean }>({});
  sidebarColapsado = signal(false);
  subtemasVistos = signal<number[]>([]);

  modulosConPractica = computed(() => this.modulos().filter((m) => !!m.tienePractica));

  todosModulosAbiertos = computed(() => {
    const mods = this.modulos();
    if (mods.length === 0) return true;
    const ab = this.modulosAbiertos();
    return mods.every((m) => !m.moduloId || !!ab[m.moduloId]);
  });

  vistaActiva = signal<VistaActiva>('INTRODUCCION');
  moduloSeleccionado = signal<Modulo | null>(null);
  submoduloSeleccionado = signal<Submodulo | null>(null);
  submoduloAnclaActiva = signal<number | null>(null);
  numeracionActiva = signal<string>('1.1');
  indiceModuloSel = signal(0);

  // Visor embebido por submódulo/apartado (permite abrir PDFs en 1.1 y también en 1.1.1 o 1.1.2)
  visorPorSubmodulo = signal<{ [submoduloId: number]: ArchivoAdjunto | null }>({});

  // Formularios del Constructor (Módulos, Submódulos 1.1 y Sub-submódulos 1.1.1)
  mostrarFormModulo = signal(false);
  editandoModuloId = signal<number | null>(null);
  formModulo: Modulo = {
    capacitacionId: 0,
    titulo: '',
    descripcion: '',
    tienePractica: false
  };

  mostrarFormSubmodulo = signal(false);
  moduloPadreParaSub = signal<Modulo | null>(null);
  submoduloPadreParaSub = signal<Submodulo | null>(null);
  editandoSubmoduloId = signal<number | null>(null);
  subiendoArchivo = signal(false);
  subiendoImagenTexto = signal(false);

  formSubmodulo: Submodulo = {
    submoduloPadreId: null,
    titulo: '',
    contenido: '',
    imagenUrl: '',
    videoUrl: '',
    archivosAdjuntos: []
  };

  // =====================================================
  // ESTADO DEL EDITOR INTERACTIVO DE IMÁGENES (RECORTAR, AGRANDAR, DISMINUIR)
  // =====================================================
  estudioImagenAbierto = signal(false);
  destinoEstudioImg = signal<'EDITOR' | 'DESTACADA' | 'REEMPLAZAR_IMG_EDITOR' | 'BLOQUE_MEDIA'>('EDITOR');
  imgFuenteEstudio = signal<string>('');
  imgNaturalW = signal(0);
  imgNaturalH = signal(0);
  cropBox = signal<CropRect>({ x: 0, y: 0, w: 100, h: 100 });
  anchoVisualizacionImg = signal<number>(70);
  alineacionImg = signal<AlineacionImagen>('center');
  procesandoEstudioImg = signal(false);

  private nombreArchivoOriginalImg = 'imagen_editada.png';
  private mimeOriginalImg = 'image/png';
  private rangoGuardadoEditor: Range | null = null;
  private estadoArrastreCrop: {
    activo: boolean;
    modo: ModoArrastreCrop;
    startClientX: number;
    startClientY: number;
    stageW: number;
    stageH: number;
    inicial: CropRect;
  } | null = null;

  // Imagen seleccionada directamente con un clic dentro del editor de texto enriquecido
  imagenActivaEditor = signal<HTMLImageElement | null>(null);
  anchoImgActiva = signal<number>(70);
  alineacionImgActiva = signal<AlineacionImagen>('center');

  // Video incrustado dentro del editor (YouTube / TikTok / Instagram)
  mostrarBarraVideo = signal(false);
  errorVideoEditor = signal('');
  urlVideoEditor = '';

  // Columna de imagen (bloque Texto | Imagen) que espera una imagen subida o pegada por link
  private bloqueMediaPendiente: HTMLElement | null = null;

  // Lectura vertical: el progreso se marca solo cuando el usuario baja hasta el final de cada apartado
  private observadorLectura: IntersectionObserver | null = null;
  private readonly temporizadoresLectura = new Map<number, number>();
  private readonly cacheHtmlSeguro = new Map<string, SafeHtml>();

  etiquetaNuevoSubmodulo = computed(() => {
    const modPadre = this.moduloPadreParaSub();
    if (!modPadre) return '1.1';
    const mods = this.modulos();
    const mIdx = Math.max(0, mods.findIndex((m) => m.moduloId === modPadre.moduloId));
    const numMod = mIdx + 1;
    const subPadre = this.submoduloPadreParaSub();
    if (subPadre) {
      const subs = modPadre.submodulos || [];
      const sIdx = Math.max(0, subs.findIndex((s) => s.submoduloId === subPadre.submoduloId));
      const nextHijo = (subPadre.submodulosHijos?.length || 0) + 1;
      return `${numMod}.${sIdx + 1}.${nextHijo}`;
    }
    const nextSub = (modPadre.submodulos?.length || 0) + 1;
    return `${numMod}.${nextSub}`;
  });

  resolucionRecorte = computed(() => ({
    w: Math.max(1, Math.round((this.imgNaturalW() * this.cropBox().w) / 100)),
    h: Math.max(1, Math.round((this.imgNaturalH() * this.cropBox().h) / 100))
  }));

  preguntasPractica = signal<Pregunta[]>([]);
  respuestasPractica: { [preguntaId: number]: string } = {};
  resultadoPractica = signal<PracticaModuloResponse | null>(null);
  verificandoPractica = signal(false);
  mostrarFormPreguntaPractica = signal(false);

  preguntasFinales = signal<Pregunta[]>([]);
  respuestasFinales: { [preguntaId: number]: string } = {};
  resultadoExamenFinal = signal<EvaluacionResponse | null>(null);
  enviandoExamen = signal(false);

  // =====================================================
  // GENERADOR DE PREGUNTAS CON IA (GEMINI API)
  // =====================================================
  iaModuloDestinoId = signal<number | null>(null); // null = Examen Final
  iaCantidad = signal<number>(5);
  iaTextoResumen = '';
  generandoConIa = signal(false);
  guardandoLoteIa = signal(false);
  borradoresIa = signal<PreguntaBorradorIa[]>([]);
  iaDestinoDescripcion = signal('');

  nuevaPreg: Pregunta = {
    capacitacionId: 0,
    moduloId: null,
    enunciado: '',
    opcionA: '',
    opcionB: '',
    opcionC: '',
    opcionD: '',
    respuestaCorrecta: 'A',
    justificacion: ''
  };

  alertaExito = signal('');
  alertaError = signal('');

  // Lista plana de páginas seleccionables: solo Nivel 2 (1.1, 1.2, 2.1...) y Prácticas.
  // Los sub-submódulos (1.1.1, 1.1.2...) se leen haciendo scroll vertical dentro de su 1.1 padre.
  pasosSecuenciales = computed<PasoSecuencial[]>(() => {
    const pasos: PasoSecuencial[] = [];
    const mods = this.modulos();
    mods.forEach((m, mIdx) => {
      const subs = m.submodulos || [];
      subs.forEach((s, sIdx) => {
        const num2 = `${mIdx + 1}.${sIdx + 1}`;
        pasos.push({ tipo: 'SUBMODULO', modulo: m, submodulo: s, etiquetaNumero: num2, idxModulo: mIdx });
      });
      if (m.tienePractica) {
        pasos.push({ tipo: 'PRACTICA', modulo: m, etiquetaNumero: `Práctica ${mIdx + 1}`, idxModulo: mIdx });
      }
    });
    return pasos;
  });

  progresoCurso = computed(() => {
    if (this.resultadoExamenFinal() || this.evaluacionPrevia()) return 100;
    const mods = this.modulos();
    let totalItems = 0;
    mods.forEach((m) => {
      (m.submodulos || []).forEach((s) => {
        totalItems += 1 + (s.submodulosHijos?.length || 0);
      });
    });
    if (totalItems === 0) {
      return this.vistaActiva() === 'EXAMEN_FINAL' ? 75 : 35;
    }
    const porcentaje = Math.round((this.subtemasVistos().length / totalItems) * 85);
    return Math.max(10, Math.min(90, porcentaje));
  });

  ngOnInit(): void {
    if (this.esPantallaMovil()) {
      this.sidebarColapsado.set(true);
    }
    this.resultadoExamenFinal.set(this.evaluacionPrevia());
    this.cargarEstructuraCurso(true);
    this.cargarPreguntasFinales();
  }

  ngOnDestroy(): void {
    this.detenerObservadorLectura();
  }

  private esPantallaMovil(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < 992;
  }

  cargarEstructuraCurso(seleccionInicial = false): void {
    const idCurso = this.curso().capacitacionId;
    if (!idCurso) return;

    this.api.listarModulos(idCurso).subscribe({
      next: (lista) => {
        const mods = lista || [];
        const abiertos = { ...this.modulosAbiertos() };
        for (const m of mods) {
          if (m.moduloId && abiertos[m.moduloId] === undefined) {
            abiertos[m.moduloId] = true;
          }
        }
        this.modulosAbiertos.set(abiertos);
        this.modulos.set(mods);

        if (seleccionInicial) {
          const idxConContenido = mods.findIndex((m) => (m.submodulos?.length || 0) > 0);
          if (idxConContenido >= 0) {
            this.abrirSubmodulo(
              mods[idxConContenido],
              mods[idxConContenido].submodulos![0],
              `${idxConContenido + 1}.1`,
              idxConContenido,
              undefined,
              false
            );
          } else {
            this.vistaActiva.set('INTRODUCCION');
          }
        }
      }
    });
  }

  cargarPreguntasFinales(): void {
    const idCurso = this.curso().capacitacionId;
    if (!idCurso) return;
    this.api.listarPreguntasPorCapacitacion(idCurso).subscribe({
      next: (lista) => this.preguntasFinales.set(lista || [])
    });
  }

  alternarAcordeon(moduloId: number): void {
    this.modulosAbiertos.update((actual) => ({
      ...actual,
      [moduloId]: !actual[moduloId]
    }));
  }

  alternarTodosLosModulos(): void {
    const abrir = !this.todosModulosAbiertos();
    const nuevoMapa: { [moduloId: number]: boolean } = {};
    for (const m of this.modulos()) {
      if (m.moduloId) {
        nuevoMapa[m.moduloId] = abrir;
      }
    }
    this.modulosAbiertos.set(nuevoMapa);
  }

  fueVisto(submoduloId?: number): boolean {
    return !!submoduloId && this.subtemasVistos().includes(submoduloId);
  }

  fueVistoCompleto(sub: Submodulo): boolean {
    if (!this.fueVisto(sub.submoduloId)) return false;
    return (sub.submodulosHijos || []).every((h) => this.fueVisto(h.submoduloId));
  }

  private marcarComoVisto(submoduloId: number): void {
    this.subtemasVistos.update((prev) => (prev.includes(submoduloId) ? prev : [...prev, submoduloId]));
  }

  // Progreso por lectura real: un apartado se marca como visto solo cuando el usuario
  // baja hasta su final (centinela al pie de cada bloque) y se queda ahí un instante.
  private programarObservadorLectura(): void {
    setTimeout(() => {
      this.detenerObservadorLectura();
      if (typeof IntersectionObserver === 'undefined') return;

      const centinelas = document.querySelectorAll<HTMLElement>('.lectura-centinela[data-lectura-id]');
      if (centinelas.length === 0) return;

      this.observadorLectura = new IntersectionObserver(
        (entradas) => {
          for (const entrada of entradas) {
            const id = Number((entrada.target as HTMLElement).dataset['lecturaId']);
            if (!id) continue;

            if (entrada.isIntersecting) {
              if (!this.temporizadoresLectura.has(id) && !this.fueVisto(id)) {
                const t = window.setTimeout(() => {
                  this.temporizadoresLectura.delete(id);
                  this.marcarComoVisto(id);
                }, 1200);
                this.temporizadoresLectura.set(id, t);
              }
            } else {
              const t = this.temporizadoresLectura.get(id);
              if (t) {
                window.clearTimeout(t);
                this.temporizadoresLectura.delete(id);
              }
            }
          }
        },
        { threshold: 0, rootMargin: '0px 0px -6% 0px' }
      );

      centinelas.forEach((c) => this.observadorLectura!.observe(c));
    }, 160);
  }

  private detenerObservadorLectura(): void {
    this.observadorLectura?.disconnect();
    this.observadorLectura = null;
    this.temporizadoresLectura.forEach((t) => window.clearTimeout(t));
    this.temporizadoresLectura.clear();
  }

  // Lleva la vista al inicio del contenido (el scroll es de la página, no del contenedor)
  private desplazarAlInicioContenido(): void {
    setTimeout(() => {
      this.areaContenidoRef?.nativeElement?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  }

  // Lleva la vista exactamente al formulario abierto y enfoca su primer campo
  private irAlConstructor(idElemento: string, idInput?: string): void {
    setTimeout(() => {
      document.getElementById(idElemento)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (idInput) {
        setTimeout(() => document.getElementById(idInput)?.focus({ preventScroll: true }), 380);
      }
    }, 90);
  }

  private cerrarTemarioEnMovil(): void {
    if (this.esPantallaMovil()) {
      this.sidebarColapsado.set(true);
    }
  }

  abrirIntroduccion(): void {
    this.vistaActiva.set('INTRODUCCION');
    this.submoduloSeleccionado.set(null);
    this.submoduloAnclaActiva.set(null);
    this.visorPorSubmodulo.set({});
    this.detenerObservadorLectura();
  }

  abrirSubmodulo(
    mod: Modulo,
    sub: Submodulo,
    etiquetaNumero: string,
    idxMod: number,
    idAnclaHijo?: number,
    desplazar = true
  ): void {
    this.vistaActiva.set('SUBMODULO');
    this.moduloSeleccionado.set(mod);
    this.submoduloSeleccionado.set(sub);
    this.numeracionActiva.set(etiquetaNumero);
    this.indiceModuloSel.set(idxMod);

    // Importante: abrir un tema NO lo marca como visto. El progreso se completa
    // únicamente cuando el usuario baja (scroll vertical) hasta el final de cada apartado.
    this.programarObservadorLectura();

    if (desplazar) {
      this.cerrarTemarioEnMovil();
    }

    if (idAnclaHijo) {
      this.submoduloAnclaActiva.set(idAnclaHijo);
      if (desplazar) {
        setTimeout(() => this.desplazarHaciaApartado(idAnclaHijo), 90);
      }
    } else {
      this.submoduloAnclaActiva.set(null);
      if (desplazar) {
        this.desplazarAlInicioContenido();
      }
    }
  }

  irASubapartadoVertical(
    mod: Modulo,
    subPadre: Submodulo,
    hijo: Submodulo,
    etiquetaPadre: string,
    idxMod: number
  ): void {
    if (!hijo.submoduloId) return;
    const yaEnPadre =
      this.vistaActiva() === 'SUBMODULO' && this.submoduloSeleccionado()?.submoduloId === subPadre.submoduloId;

    if (yaEnPadre) {
      this.submoduloAnclaActiva.set(hijo.submoduloId);
      this.cerrarTemarioEnMovil();
      this.desplazarHaciaApartado(hijo.submoduloId);
    } else {
      this.abrirSubmodulo(mod, subPadre, etiquetaPadre, idxMod, hijo.submoduloId);
    }
  }

  private desplazarHaciaApartado(submoduloId: number): void {
    const el = document.getElementById(`apartado-vertical-${submoduloId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  abrirPracticaModulo(mod: Modulo, idxMod: number): void {
    if (!mod.moduloId) return;
    this.detenerObservadorLectura();
    this.cerrarTemarioEnMovil();
    this.desplazarAlInicioContenido();
    this.vistaActiva.set('PRACTICA_MODULO');
    this.moduloSeleccionado.set(mod);
    this.indiceModuloSel.set(idxMod);
    this.submoduloSeleccionado.set(null);
    this.submoduloAnclaActiva.set(null);
    this.visorPorSubmodulo.set({});
    this.respuestasPractica = {};
    this.resultadoPractica.set(null);
    this.mostrarFormPreguntaPractica.set(false);

    this.api.listarPreguntasPorModulo(mod.moduloId).subscribe({
      next: (lista) => this.preguntasPractica.set(lista || [])
    });
  }

  abrirExamenFinal(): void {
    this.detenerObservadorLectura();
    this.cerrarTemarioEnMovil();
    this.desplazarAlInicioContenido();
    this.vistaActiva.set('EXAMEN_FINAL');
    this.submoduloSeleccionado.set(null);
    this.submoduloAnclaActiva.set(null);
    this.visorPorSubmodulo.set({});
    this.cargarPreguntasFinales();
  }

  abrirBancoFinal(moduloIdPreseleccionado: number | null = null): void {
    this.detenerObservadorLectura();
    this.cerrarTemarioEnMovil();
    this.desplazarAlInicioContenido();
    this.vistaActiva.set('BANCO_FINAL');
    this.submoduloSeleccionado.set(null);
    this.submoduloAnclaActiva.set(null);
    this.visorPorSubmodulo.set({});
    this.iaModuloDestinoId.set(moduloIdPreseleccionado);
    this.iaCantidad.set(moduloIdPreseleccionado ? 5 : 25);
    this.borradoresIa.set([]);
    this.reiniciarFormularioPregunta(moduloIdPreseleccionado);
    this.cargarPreguntasFinales();
  }

  irAlSiguientePaso(): void {
    const pasos = this.pasosSecuenciales();
    const vista = this.vistaActiva();

    if (vista === 'INTRODUCCION') {
      if (pasos.length > 0) {
        this.ejecutarPaso(pasos[0]);
      } else {
        this.abrirExamenFinal();
      }
      return;
    }

    let indiceActual = -1;
    if (vista === 'SUBMODULO' && this.submoduloSeleccionado()) {
      indiceActual = pasos.findIndex(
        (p) => p.tipo === 'SUBMODULO' && p.submodulo?.submoduloId === this.submoduloSeleccionado()?.submoduloId
      );
    } else if (vista === 'PRACTICA_MODULO' && this.moduloSeleccionado()) {
      indiceActual = pasos.findIndex(
        (p) => p.tipo === 'PRACTICA' && p.modulo.moduloId === this.moduloSeleccionado()?.moduloId
      );
    }

    if (indiceActual >= 0 && indiceActual + 1 < pasos.length) {
      this.ejecutarPaso(pasos[indiceActual + 1]);
    } else {
      this.abrirExamenFinal();
    }
  }

  private ejecutarPaso(paso: PasoSecuencial): void {
    if (paso.modulo.moduloId) {
      this.modulosAbiertos.update((ab) => ({ ...ab, [paso.modulo.moduloId!]: true }));
    }
    if (paso.tipo === 'SUBMODULO' && paso.submodulo) {
      this.abrirSubmodulo(paso.modulo, paso.submodulo, paso.etiquetaNumero, paso.idxModulo);
    } else {
      this.abrirPracticaModulo(paso.modulo, paso.idxModulo);
    }
  }

  // =====================================================
  // EDITOR DE TEXTO ENRIQUECIDO + CONTROL DE IMÁGENES EN LÍNEA
  // =====================================================
  guardarSeleccionEditor(): void {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && this.editorRicoRef?.nativeElement.contains(sel.anchorNode)) {
      this.rangoGuardadoEditor = sel.getRangeAt(0).cloneRange();
    }
  }

  private restaurarSeleccionEditor(): void {
    const editor = this.editorRicoRef?.nativeElement;
    if (!editor) return;
    editor.focus();
    if (this.rangoGuardadoEditor) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(this.rangoGuardadoEditor);
      }
    }
  }

  ejecutarFormato(comando: string, valor?: string): void {
    this.editorRicoRef?.nativeElement.focus();
    document.execCommand(comando, false, valor);
    this.guardarSeleccionEditor();
    this.sincronizarHtmlEditor();
  }

  insertarBloqueDestacado(tipo: 'ALERTA' | 'CONSEJO' | 'CHECKLIST'): void {
    let htmlBloque = '';
    if (tipo === 'ALERTA') {
      htmlBloque =
        '<div class="callout-box callout-alerta"><strong>Alerta de Seguridad:</strong> Escriba aquí el aviso crítico o norma obligatoria...</div><p><br></p>';
    } else if (tipo === 'CONSEJO') {
      htmlBloque =
        '<div class="callout-box callout-consejo"><strong>Consejo Clave:</strong> Escriba aquí una recomendación práctica para el colaborador...</div><p><br></p>';
    } else {
      htmlBloque =
        '<div class="callout-box callout-checklist"><strong>Checklist Operativo:</strong><ul><li>Paso 1 por verificar antes de operar.</li><li>Paso 2 de control de calidad.</li></ul></div><p><br></p>';
    }

    this.restaurarSeleccionEditor();
    document.execCommand('insertHTML', false, htmlBloque);
    this.guardarSeleccionEditor();
    this.sincronizarHtmlEditor();
  }

  // =====================================================
  // BLOQUES: TEXTO | IMAGEN (lado a lado) Y VIDEOS INCRUSTADOS (YOUTUBE / TIKTOK / INSTAGRAM)
  // =====================================================

  // Inserta un bloque completo como elemento de nivel superior del editor (debajo de donde está el cursor)
  private insertarBloqueEnEditor(nodo: HTMLElement): void {
    const editor = this.editorRicoRef?.nativeElement;
    if (!editor) return;

    this.restaurarSeleccionEditor();

    const sel = window.getSelection();
    let bloqueSuperior: Node | null = null;
    if (sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) {
      let actual: Node | null = sel.anchorNode;
      while (actual && actual.parentNode !== editor) {
        actual = actual.parentNode;
      }
      bloqueSuperior = actual;
    }

    const parrafoSiguiente = document.createElement('p');
    parrafoSiguiente.innerHTML = '<br>';

    if (bloqueSuperior && bloqueSuperior.parentNode === editor) {
      editor.insertBefore(nodo, bloqueSuperior.nextSibling);
    } else {
      editor.appendChild(nodo);
    }
    editor.insertBefore(parrafoSiguiente, nodo.nextSibling);

    this.sincronizarHtmlEditor();
    setTimeout(() => nodo.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  }

  private construirPlaceholderImagenHtml(): string {
    return (
      '<div class="aula-media-vacio" contenteditable="false">' +
      '<span>Imagen del bloque</span>' +
      '<div class="d-flex flex-wrap justify-content-center gap-2">' +
      '<span class="aula-media-accion" data-accion="subir">Subir imagen</span>' +
      '<span class="aula-media-accion" data-accion="link">Pegar link</span>' +
      '</div>' +
      '</div>'
    );
  }

  insertarTextoConImagen(lado: 'DER' | 'IZQ'): void {
    this.guardarSeleccionEditor();

    const contenedor = document.createElement('div');
    contenedor.className = 'aula-dos-cols';

    const colTexto = document.createElement('div');
    colTexto.className = 'aula-col-texto';
    colTexto.innerHTML = '<p>Escribe aquí tu texto…</p>';

    const colMedia = document.createElement('div');
    colMedia.className = 'aula-col-media';
    colMedia.innerHTML = this.construirPlaceholderImagenHtml();

    if (lado === 'DER') {
      contenedor.append(colTexto, colMedia);
    } else {
      contenedor.append(colMedia, colTexto);
    }

    this.insertarBloqueEnEditor(contenedor);
  }

  alSubirImagenParaBloque(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file || !this.bloqueMediaPendiente) {
      inputEl.value = '';
      return;
    }
    this.abrirEstudioConArchivo(file, 'BLOQUE_MEDIA');
    inputEl.value = '';
  }

  private colocarImagenEnBloque(url: string): void {
    const col = this.bloqueMediaPendiente;
    if (!col) return;

    const img = document.createElement('img');
    img.src = url;
    img.alt = 'Recurso visual del curso';
    this.aplicarEstilosDimensionAImg(img, 100, 'center');

    col.innerHTML = '';
    col.appendChild(img);
    this.bloqueMediaPendiente = null;
    this.sincronizarHtmlEditor();
  }

  alternarBarraVideo(): void {
    this.guardarSeleccionEditor();
    this.errorVideoEditor.set('');
    this.mostrarBarraVideo.update((v) => !v);
  }

  confirmarVideoDesdeBarra(): void {
    const texto = (this.urlVideoEditor || '').trim();
    if (!texto) {
      this.errorVideoEditor.set('Pega primero el enlace del video.');
      return;
    }
    if (this.insertarVideoDesdeUrl(texto)) {
      this.urlVideoEditor = '';
      this.mostrarBarraVideo.set(false);
    }
  }

  // Reconoce enlaces de YouTube, TikTok e Instagram y los convierte a su URL de incrustación
  analizarUrlVideo(textoUrl: string): VideoEmbedInfo | null {
    const url = (textoUrl || '').trim();
    if (!/^https?:\/\//i.test(url)) return null;

    const yt =
      url.match(/(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
    if (yt) {
      return {
        plataforma: 'YOUTUBE',
        embedUrl: `https://www.youtube.com/embed/${yt[1]}`,
        vertical: /youtube\.com\/shorts\//i.test(url)
      };
    }

    const tt = url.match(/tiktok\.com\/(?:@[\w.\-]+\/video|embed(?:\/v2)?)\/(\d{8,25})/i);
    if (tt) {
      return { plataforma: 'TIKTOK', embedUrl: `https://www.tiktok.com/embed/v2/${tt[1]}`, vertical: true };
    }

    const ig = url.match(/instagram\.com\/(?:[\w.\-]+\/)?(p|reel|reels|tv)\/([a-zA-Z0-9_-]+)/i);
    if (ig) {
      const tipo = ig[1].toLowerCase() === 'reels' ? 'reel' : ig[1].toLowerCase();
      return { plataforma: 'INSTAGRAM', embedUrl: `https://www.instagram.com/${tipo}/${ig[2]}/embed`, vertical: true };
    }

    const drive =
      url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/i) ||
      url.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#\s]*&)?id=([a-zA-Z0-9_-]{10,})/i);
    if (drive) {
      return {
        plataforma: 'DRIVE',
        embedUrl: `https://drive.google.com/file/d/${drive[1]}/preview`,
        vertical: false
      };
    }

    return null;
  }

  private esEnlaceCortoTiktok(url: string): boolean {
    return /(?:vm|vt)\.tiktok\.com\//i.test(url) || /tiktok\.com\/t\//i.test(url);
  }

  private construirHtmlEmbed(info: VideoEmbedInfo): string {
    const clase = `aula-video-embed${info.vertical ? ' vertical' : ''} ${info.plataforma.toLowerCase()}`;
    return (
      `<div class="${clase}" contenteditable="false" data-plataforma="${info.plataforma}">` +
      `<iframe src="${info.embedUrl}" title="Video incrustado" loading="lazy" frameborder="0" scrolling="no" ` +
      'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" ' +
      'allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>' +
      '</div>'
    );
  }

  private insertarVideoDesdeUrl(url: string): boolean {
    const info = this.analizarUrlVideo(url);
    if (!info) {
      this.errorVideoEditor.set(
        this.esEnlaceCortoTiktok(url)
          ? 'Los enlaces cortos de TikTok (vm.tiktok.com) no se pueden incrustar: abre el video en el navegador y copia el enlace largo (tiktok.com/@usuario/video/123…).'
          : 'No reconozco ese enlace. Usa un enlace de video de Google Drive, YouTube, TikTok o Instagram.'
      );
      return false;
    }

    this.errorVideoEditor.set('');
    const plantilla = document.createElement('template');
    plantilla.innerHTML = this.construirHtmlEmbed(info);
    const nodo = plantilla.content.firstElementChild as HTMLElement | null;
    if (!nodo) return false;

    this.agregarBotonQuitarVideo(nodo);
    this.insertarBloqueEnEditor(nodo);
    return true;
  }

  private agregarBotonQuitarVideo(embed: HTMLElement): void {
    if (embed.querySelector('.aula-video-quitar')) return;
    const quitar = document.createElement('span');
    quitar.className = 'aula-video-quitar';
    quitar.setAttribute('contenteditable', 'false');
    quitar.setAttribute('title', 'Quitar este video');
    quitar.textContent = '✕';
    embed.appendChild(quitar);
  }

  private decorarVideosEnEditor(): void {
    this.editorRicoRef?.nativeElement
      ?.querySelectorAll<HTMLElement>('.aula-video-embed')
      .forEach((embed) => this.agregarBotonQuitarVideo(embed));
  }

  // Pegar un enlace de video en el editor lo convierte automáticamente en un video visible (estilo Moodle)
  alPegarEnEditor(event: ClipboardEvent): void {
    const texto = event.clipboardData?.getData('text/plain')?.trim() || '';
    if (!texto || /\s/.test(texto) || !/^https?:\/\//i.test(texto)) return;

    if (this.analizarUrlVideo(texto) || this.esEnlaceCortoTiktok(texto)) {
      event.preventDefault();
      this.guardarSeleccionEditor();
      this.mostrarBarraVideo.set(false);
      if (this.insertarVideoDesdeUrl(texto)) {
        this.alertaError.set('');
      } else {
        this.alertaError.set(this.errorVideoEditor());
      }
    }
  }

  insertarImagenPorLinkEnTexto(): void {
    this.guardarSeleccionEditor();
    const url = prompt('Pegue el link (URL) de la imagen que desea insertar en el texto:');
    if (!url || !url.trim()) return;
    this.insertarElementoImagenEnEditor(url.trim(), 70, 'center');
  }

  private insertarElementoImagenEnEditor(url: string, anchoPorcentaje: number, alineacion: AlineacionImagen): void {
    const editor = this.editorRicoRef?.nativeElement;
    if (!editor) return;

    this.restaurarSeleccionEditor();
    const img = document.createElement('img');
    img.src = url;
    img.alt = 'Recurso visual del curso';
    this.aplicarEstilosDimensionAImg(img, anchoPorcentaje, alineacion);

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(img);
      range.setStartAfter(img);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      editor.appendChild(img);
    }

    this.seleccionarImagenDentroDeEditor(img);
    this.sincronizarHtmlEditor();
  }

  private aplicarEstilosDimensionAImg(img: HTMLImageElement, anchoPorcentaje: number, alineacion: AlineacionImagen): void {
    const pct = Math.max(15, Math.min(100, Math.round(anchoPorcentaje)));
    img.style.width = `${pct}%`;
    img.style.maxWidth = '100%';
    img.style.height = 'auto';
    img.style.borderRadius = '8px';

    if (alineacion === 'float-left') {
      img.style.display = 'inline-block';
      img.style.cssFloat = 'left';
      img.style.margin = '0.35rem 1.35rem 0.75rem 0';
    } else if (alineacion === 'float-right') {
      img.style.display = 'inline-block';
      img.style.cssFloat = 'right';
      img.style.margin = '0.35rem 0 0.75rem 1.35rem';
    } else {
      img.style.cssFloat = 'none';
      img.style.display = 'block';
      img.style.marginTop = '0.65rem';
      img.style.marginBottom = '0.65rem';
      if (alineacion === 'left') {
        img.style.marginLeft = '0';
        img.style.marginRight = 'auto';
      } else if (alineacion === 'right') {
        img.style.marginLeft = 'auto';
        img.style.marginRight = '0';
      } else {
        img.style.marginLeft = 'auto';
        img.style.marginRight = 'auto';
      }
    }
    img.setAttribute('data-align', alineacion);
    img.setAttribute('data-width', String(pct));
  }

  alHacerClicEnEditor(event: MouseEvent): void {
    this.guardarSeleccionEditor();
    const target = event.target as HTMLElement;

    // Botón ✕ para quitar un video incrustado
    const quitarVideo = target?.closest?.('.aula-video-quitar');
    if (quitarVideo) {
      quitarVideo.closest('.aula-video-embed')?.remove();
      this.sincronizarHtmlEditor();
      return;
    }

    // Acciones del recuadro de imagen vacío del bloque «Texto | Imagen»
    const accion = target?.closest?.('[data-accion]') as HTMLElement | null;
    if (accion) {
      const columna = accion.closest('.aula-col-media') as HTMLElement | null;
      if (columna) {
        this.bloqueMediaPendiente = columna;
        if (accion.dataset['accion'] === 'subir') {
          this.inputImgBloqueRef?.nativeElement.click();
        } else {
          const url = prompt('Pegue el link (URL) de la imagen:');
          if (url && url.trim()) {
            this.colocarImagenEnBloque(url.trim());
          }
        }
        return;
      }
    }

    if (target && target.tagName === 'IMG') {
      this.seleccionarImagenDentroDeEditor(target as HTMLImageElement);
    } else {
      this.limpiarSeleccionImagenEditor();
    }
  }

  private seleccionarImagenDentroDeEditor(img: HTMLImageElement): void {
    this.limpiarSeleccionImagenEditor(false);
    img.classList.add('img-activa-editor');
    this.imagenActivaEditor.set(img);

    const attrW = Number(img.getAttribute('data-width'));
    const styleW = img.style.width?.endsWith('%') ? parseFloat(img.style.width) : NaN;
    const wActual = !isNaN(attrW) && attrW > 0 ? attrW : !isNaN(styleW) ? Math.round(styleW) : 70;
    this.anchoImgActiva.set(Math.max(15, Math.min(100, wActual)));

    const alignAttr = (img.getAttribute('data-align') as AlineacionImagen) || 'center';
    this.alineacionImgActiva.set(alignAttr);
  }

  limpiarSeleccionImagenEditor(sincronizar = true): void {
    const editor = this.editorRicoRef?.nativeElement;
    if (editor) {
      editor.querySelectorAll('img.img-activa-editor').forEach((el) => el.classList.remove('img-activa-editor'));
    }
    this.imagenActivaEditor.set(null);
    if (sincronizar) {
      this.sincronizarHtmlEditor();
    }
  }

  cambiarTamanoImgActiva(nuevoPorcentaje: number): void {
    const img = this.imagenActivaEditor();
    if (!img) return;
    const pct = Math.max(15, Math.min(100, Math.round(nuevoPorcentaje)));
    this.anchoImgActiva.set(pct);
    this.aplicarEstilosDimensionAImg(img, pct, this.alineacionImgActiva());
    this.sincronizarHtmlEditor();
  }

  cambiarAlineacionImgActiva(alineacion: AlineacionImagen): void {
    const img = this.imagenActivaEditor();
    if (!img) return;
    this.alineacionImgActiva.set(alineacion);
    this.aplicarEstilosDimensionAImg(img, this.anchoImgActiva(), alineacion);
    this.sincronizarHtmlEditor();
  }

  eliminarImgActivaEditor(): void {
    const img = this.imagenActivaEditor();
    if (!img) return;
    img.remove();
    this.imagenActivaEditor.set(null);
    this.sincronizarHtmlEditor();
  }

  recortarImgActivaDelEditor(): void {
    const img = this.imagenActivaEditor();
    if (!img?.src) return;

    const sonda = new Image();
    sonda.crossOrigin = 'anonymous';
    sonda.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = sonda.naturalWidth;
        canvas.height = sonda.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(sonda, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');

        this.nombreArchivoOriginalImg = 'imagen_recortada.png';
        this.mimeOriginalImg = 'image/png';
        this.destinoEstudioImg.set('REEMPLAZAR_IMG_EDITOR');
        this.anchoVisualizacionImg.set(this.anchoImgActiva());
        this.alineacionImg.set(this.alineacionImgActiva());
        this.cargarDataUrlEnEstudio(dataUrl, sonda.naturalWidth, sonda.naturalHeight);
      } catch {
        this.alertaError.set(
          'Esta imagen proviene de un servidor externo que bloquea el recorte por píxeles; aún puede agrandarla o disminuirla con la barra de porcentaje.'
        );
      }
    };
    sonda.onerror = () => {
      this.alertaError.set(
        'No fue posible abrir esta imagen externa para recorte; puede ajustar su tamaño (%) y alineación directamente aquí.'
      );
    };
    sonda.src = img.src;
  }

  // =====================================================
  // ESTUDIO MODAL: RECORTAR (CROP), ROTAR, AGRANDAR O DISMINUIR AL SUBIR
  // =====================================================
  alSubirImagenEnTexto(event: Event): void {
    this.guardarSeleccionEditor();
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) return;
    this.abrirEstudioConArchivo(file, 'EDITOR');
    inputEl.value = '';
  }

  alSubirImagenDestacada(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) return;
    this.abrirEstudioConArchivo(file, 'DESTACADA');
    inputEl.value = '';
  }

  private abrirEstudioConArchivo(file: File, destino: 'EDITOR' | 'DESTACADA' | 'BLOQUE_MEDIA'): void {
    this.alertaError.set('');
    this.nombreArchivoOriginalImg = file.name || 'imagen_curso.png';
    this.mimeOriginalImg = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    this.destinoEstudioImg.set(destino);
    this.anchoVisualizacionImg.set(75);
    this.alineacionImg.set('center');

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        this.cargarDataUrlEnEstudio(dataUrl, img.naturalWidth, img.naturalHeight);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  private cargarDataUrlEnEstudio(dataUrl: string, naturalW: number, naturalH: number): void {
    this.imgFuenteEstudio.set(dataUrl);
    this.imgNaturalW.set(naturalW);
    this.imgNaturalH.set(naturalH);
    this.cropBox.set({ x: 0, y: 0, w: 100, h: 100 });
    this.estudioImagenAbierto.set(true);
  }

  cerrarEstudioImagen(): void {
    if (this.procesandoEstudioImg()) return;
    this.estudioImagenAbierto.set(false);
    this.imgFuenteEstudio.set('');
  }

  aplicarProporcionRecorte(ratioDeseado: number | null): void {
    if (ratioDeseado === null) {
      this.cropBox.set({ x: 0, y: 0, w: 100, h: 100 });
      return;
    }

    const natW = this.imgNaturalW();
    const natH = this.imgNaturalH();
    if (!natW || !natH) return;

    const ratioImg = natW / natH;
    let wPct = 100;
    let hPct = 100;

    if (ratioImg > ratioDeseado) {
      // Imagen más ancha que el ratio buscado
      wPct = (ratioDeseado / ratioImg) * 100;
      hPct = 100;
    } else {
      // Imagen más alta que el ratio buscado
      wPct = 100;
      hPct = (ratioImg / ratioDeseado) * 100;
    }

    this.cropBox.set({
      x: Number(((100 - wPct) / 2).toFixed(2)),
      y: Number(((100 - hPct) / 2).toFixed(2)),
      w: Number(wPct.toFixed(2)),
      h: Number(hPct.toFixed(2))
    });
  }

  rotarImagenEstudio(grados: 90 | -90): void {
    const src = this.imgFuenteEstudio();
    if (!src) return;

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalHeight;
      canvas.height = img.naturalWidth;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((grados * Math.PI) / 180);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

      const rotadaUrl = canvas.toDataURL(this.mimeOriginalImg, 0.94);
      this.imgFuenteEstudio.set(rotadaUrl);
      this.imgNaturalW.set(canvas.width);
      this.imgNaturalH.set(canvas.height);
      this.cropBox.set({ x: 0, y: 0, w: 100, h: 100 });
    };
    img.src = src;
  }

  ajustarZoomVisualizacionEstudio(delta: number): void {
    const nuevo = Math.max(15, Math.min(100, this.anchoVisualizacionImg() + delta));
    this.anchoVisualizacionImg.set(nuevo);
  }

  iniciarArrastreCrop(modo: ModoArrastreCrop, event: PointerEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const stage = this.cropStageRef?.nativeElement;
    if (!stage) return;

    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    (event.target as HTMLElement)?.setPointerCapture?.(event.pointerId);

    this.estadoArrastreCrop = {
      activo: true,
      modo,
      startClientX: event.clientX,
      startClientY: event.clientY,
      stageW: rect.width,
      stageH: rect.height,
      inicial: { ...this.cropBox() }
    };
  }

  moverArrastreCrop(event: PointerEvent): void {
    if (!this.estadoArrastreCrop?.activo) return;
    event.preventDefault();

    const st = this.estadoArrastreCrop;
    const dxPct = ((event.clientX - st.startClientX) / st.stageW) * 100;
    const dyPct = ((event.clientY - st.startClientY) / st.stageH) * 100;
    const minTam = 8;

    let { x, y, w, h } = st.inicial;

    if (st.modo === 'MOVE') {
      x = Math.max(0, Math.min(100 - w, x + dxPct));
      y = Math.max(0, Math.min(100 - h, y + dyPct));
    } else {
      if (st.modo.includes('E')) {
        w = Math.max(minTam, Math.min(100 - x, w + dxPct));
      }
      if (st.modo.includes('S')) {
        h = Math.max(minTam, Math.min(100 - y, h + dyPct));
      }
      if (st.modo.includes('W')) {
        const nuevoX = Math.max(0, Math.min(x + w - minTam, x + dxPct));
        w = x + w - nuevoX;
        x = nuevoX;
      }
      if (st.modo.includes('N')) {
        const nuevoY = Math.max(0, Math.min(y + h - minTam, y + dyPct));
        h = y + h - nuevoY;
        y = nuevoY;
      }
    }

    this.cropBox.set({
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      w: Number(w.toFixed(2)),
      h: Number(h.toFixed(2))
    });
  }

  finalizarArrastreCrop(event: PointerEvent): void {
    if (!this.estadoArrastreCrop) return;
    (event.target as HTMLElement)?.releasePointerCapture?.(event.pointerId);
    this.estadoArrastreCrop = null;
  }

  aplicarRecorteYSubir(): void {
    const src = this.imgFuenteEstudio();
    if (!src || this.procesandoEstudioImg()) return;

    this.procesandoEstudioImg.set(true);
    const img = new Image();
    img.onload = () => {
      const box = this.cropBox();
      const sx = Math.round((img.naturalWidth * box.x) / 100);
      const sy = Math.round((img.naturalHeight * box.y) / 100);
      const sw = Math.max(1, Math.round((img.naturalWidth * box.w) / 100));
      const sh = Math.max(1, Math.round((img.naturalHeight * box.h) / 100));

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        this.procesandoEstudioImg.set(false);
        return;
      }

      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

      const mimeSalida = this.mimeOriginalImg === 'image/jpeg' ? 'image/jpeg' : 'image/png';
      const extSalida = mimeSalida === 'image/jpeg' ? '.jpg' : '.png';
      const baseNombre = this.nombreArchivoOriginalImg.replace(/\.[^.]+$/, '') || 'imagen_curso';

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            this.procesandoEstudioImg.set(false);
            this.alertaError.set('No se pudo procesar la imagen recortada.');
            return;
          }

          const archivoEditado = new File([blob], `${baseNombre}${extSalida}`, { type: mimeSalida });
          this.subiendoImagenTexto.set(true);
          const carpetaImg = `curso-${this.curso().capacitacionId}/imagenes`;

          this.api.subirArchivo(archivoEditado, carpetaImg).subscribe({
            next: (adjunto) => {
              this.procesandoEstudioImg.set(false);
              this.subiendoImagenTexto.set(false);
              const destino = this.destinoEstudioImg();
              const ancho = this.anchoVisualizacionImg();
              const alineacion = this.alineacionImg();

              this.estudioImagenAbierto.set(false);
              this.imgFuenteEstudio.set('');

              if (destino === 'DESTACADA') {
                this.formSubmodulo.imagenUrl = adjunto.url;
              } else if (destino === 'BLOQUE_MEDIA' && this.bloqueMediaPendiente) {
                this.colocarImagenEnBloque(adjunto.url);
              } else if (destino === 'REEMPLAZAR_IMG_EDITOR' && this.imagenActivaEditor()) {
                const imgExistente = this.imagenActivaEditor()!;
                imgExistente.src = adjunto.url;
                this.anchoImgActiva.set(ancho);
                this.alineacionImgActiva.set(alineacion);
                this.aplicarEstilosDimensionAImg(imgExistente, ancho, alineacion);
                this.sincronizarHtmlEditor();
              } else {
                this.insertarElementoImagenEnEditor(adjunto.url, ancho, alineacion);
              }
            },
            error: (err) => {
              this.procesandoEstudioImg.set(false);
              this.subiendoImagenTexto.set(false);
              this.alertaError.set(err.error?.message || 'No se pudo subir la imagen editada.');
            }
          });
        },
        mimeSalida,
        0.92
      );
    };
    img.src = src;
  }

  sincronizarHtmlEditor(): void {
    const editor = this.editorRicoRef?.nativeElement;
    if (!editor) return;

    // Se guarda un HTML limpio: sin botones de edición, sin recuadros vacíos y sin marcas de selección
    const copia = editor.cloneNode(true) as HTMLElement;
    copia.querySelectorAll('.aula-video-quitar, .aula-media-vacio').forEach((el) => el.remove());
    copia.querySelectorAll('img.img-activa-editor').forEach((el) => el.classList.remove('img-activa-editor'));
    this.formSubmodulo.contenido = copia.innerHTML;
  }

  private cargarContenidoEnEditor(html: string): void {
    this.imagenActivaEditor.set(null);
    this.mostrarBarraVideo.set(false);
    this.errorVideoEditor.set('');
    setTimeout(() => {
      if (this.editorRicoRef?.nativeElement) {
        this.editorRicoRef.nativeElement.innerHTML = html || '';
        this.decorarVideosEnEditor();
      }
    }, 0);
  }

  renderizarContenidoRico(contenido?: string): SafeHtml {
    if (!contenido) return '';
    const enCache = this.cacheHtmlSeguro.get(contenido);
    if (enCache) return enCache;

    const tieneEtiquetas = /<[a-z][\s\S]*>/i.test(contenido);
    const htmlBase = tieneEtiquetas ? contenido : contenido.replace(/\n/g, '<br>');
    const htmlSeguro = htmlBase
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/\son\w+="[^"]*"/gi, '');
    const sanitizado = this.sanitizer.bypassSecurityTrustHtml(htmlSeguro);
    if (this.cacheHtmlSeguro.size > 200) {
      this.cacheHtmlSeguro.clear();
    }
    this.cacheHtmlSeguro.set(contenido, sanitizado);
    return sanitizado;
  }

  // =====================================================
  // SUBIDA, VISOR Y DESCARGA DE PDF, WORD Y PPT
  // =====================================================
  alSeleccionarDocumentoAdjunto(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const files = inputEl.files;
    if (!files || files.length === 0) return;

    const archivo = files[0];
    this.subiendoArchivo.set(true);
    this.alertaError.set('');
    const carpetaDocs = `curso-${this.curso().capacitacionId}/documentos`;

    this.api.subirArchivo(archivo, carpetaDocs).subscribe({
      next: (adjunto) => {
        this.subiendoArchivo.set(false);
        if (!this.formSubmodulo.archivosAdjuntos) {
          this.formSubmodulo.archivosAdjuntos = [];
        }
        this.formSubmodulo.archivosAdjuntos = [...this.formSubmodulo.archivosAdjuntos, adjunto];
        inputEl.value = '';
      },
      error: (err) => {
        this.subiendoArchivo.set(false);
        this.alertaError.set(err.error?.message || 'No se pudo subir el documento.');
        inputEl.value = '';
      }
    });
  }

  quitarArchivoDeFormulario(idx: number): void {
    if (!this.formSubmodulo.archivosAdjuntos) return;
    this.formSubmodulo.archivosAdjuntos = this.formSubmodulo.archivosAdjuntos.filter((_, i) => i !== idx);
  }

  obtenerVisorDeBloque(submoduloId?: number): ArchivoAdjunto | null {
    if (!submoduloId) return null;
    return this.visorPorSubmodulo()[submoduloId] || null;
  }

  cerrarVisorDeBloque(submoduloId?: number): void {
    if (!submoduloId) return;
    this.visorPorSubmodulo.update((actual) => ({ ...actual, [submoduloId]: null }));
  }

  esVisorEmbebible(arc: ArchivoAdjunto): boolean {
    if (arc.tipo === 'PDF' || arc.tipo === 'IMAGEN') return true;
    return this.esUrlPublicaEnNube(arc.url);
  }

  esUrlPublicaEnNube(url: string): boolean {
    if (!url) return false;
    return /^https?:\/\//i.test(url) && !/localhost|127\.0\.0\.1/i.test(url);
  }

  private normalizarUrlSegura(url: string): string {
    if (!url) return '';
    const limpia = url.trim();
    if (/^http:\/\//i.test(limpia) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(limpia)) {
      return limpia.replace(/^http:\/\//i, 'https://');
    }
    return limpia;
  }

  obtenerUrlVisorOfficeOnline(url: string): SafeResourceUrl {
    const segura = this.normalizarUrlSegura(url);
    const officeUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(segura)}`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(officeUrl);
  }

  abrirArchivoEnVisor(submoduloId: number | undefined, arc: ArchivoAdjunto): void {
    if (!submoduloId) return;
    const actual = this.obtenerVisorDeBloque(submoduloId);
    if (actual?.url === arc.url) {
      this.cerrarVisorDeBloque(submoduloId);
      return;
    }
    if (this.esVisorEmbebible(arc)) {
      this.visorPorSubmodulo.update((mapa) => ({ ...mapa, [submoduloId]: arc }));
    } else {
      window.open(this.normalizarUrlSegura(arc.url), '_blank');
    }
  }

  obtenerUrlDescarga(arc: ArchivoAdjunto): string {
    return `${this.normalizarUrlSegura(arc.url)}?descargar=true&nombre=${encodeURIComponent(arc.nombre)}`;
  }

  sanitizarRecursoUrl(url: string): SafeResourceUrl {
    return this.sanitizer.bypassSecurityTrustResourceUrl(this.normalizarUrlSegura(url));
  }

  iconoDocumento(tipo: string): string {
    switch (tipo) {
      case 'PDF':
        return 'bi-file-earmark-pdf-fill text-danger';
      case 'WORD':
        return 'bi-file-earmark-word-fill text-primary';
      case 'PPT':
        return 'bi-file-earmark-ppt-fill text-warning';
      case 'EXCEL':
        return 'bi-file-earmark-excel-fill text-success';
      default:
        return 'bi-file-earmark-image-fill text-secondary';
    }
  }

  // =====================================================
  // CONSTRUCTOR DE MÓDULOS Y SUBMÓDULOS (1.1 y 1.1.1)
  // =====================================================
  iniciarNuevoModulo(): void {
    this.alertaError.set('');
    this.editandoModuloId.set(null);
    this.formModulo = {
      capacitacionId: this.curso().capacitacionId!,
      titulo: `Módulo ${this.modulos().length + 1}: `,
      descripcion: '',
      tienePractica: false
    };
    this.mostrarFormModulo.set(true);
    this.mostrarFormSubmodulo.set(false);
    this.cerrarTemarioEnMovil();
    this.irAlConstructor('constructor-modulo', 'input-titulo-modulo');
  }

  iniciarEdicionModulo(mod: Modulo, event: Event): void {
    event.stopPropagation();
    this.alertaError.set('');
    this.editandoModuloId.set(mod.moduloId!);
    this.formModulo = {
      capacitacionId: this.curso().capacitacionId!,
      orden: mod.orden,
      titulo: mod.titulo,
      descripcion: mod.descripcion || '',
      tienePractica: !!mod.tienePractica
    };
    this.mostrarFormModulo.set(true);
    this.mostrarFormSubmodulo.set(false);
    this.cerrarTemarioEnMovil();
    this.irAlConstructor('constructor-modulo', 'input-titulo-modulo');
  }

  guardarModulo(): void {
    if (!this.formModulo.titulo.trim()) {
      this.alertaError.set('Ingrese el título del módulo.');
      return;
    }
    this.alertaError.set('');
    this.formModulo.capacitacionId = this.curso().capacitacionId!;

    const idEdicion = this.editandoModuloId();
    const obs = idEdicion
      ? this.api.actualizarModulo(idEdicion, this.formModulo)
      : this.api.crearModulo(this.formModulo);

    obs.subscribe({
      next: (guardado) => {
        this.mostrarFormModulo.set(false);
        this.alertaExito.set(idEdicion ? 'Módulo actualizado correctamente.' : 'Nuevo módulo agregado al curso.');
        if (guardado.moduloId) {
          this.modulosAbiertos.update((ab) => ({ ...ab, [guardado.moduloId!]: true }));
        }
        this.cargarEstructuraCurso(false);
        this.desplazarAlInicioContenido();
      },
      error: (err) => this.alertaError.set(err.error?.message || 'No se pudo guardar el módulo.')
    });
  }

  cambiarSwitchPracticaRapido(mod: Modulo): void {
    if (!mod.moduloId) return;
    const actualizado: Modulo = {
      capacitacionId: this.curso().capacitacionId!,
      orden: mod.orden,
      titulo: mod.titulo,
      descripcion: mod.descripcion,
      tienePractica: !mod.tienePractica
    };
    this.api.actualizarModulo(mod.moduloId, actualizado).subscribe({
      next: (res) => {
        this.moduloSeleccionado.set(res);
        this.alertaExito.set(
          res.tienePractica
            ? `Práctica activada al cierre de "${mod.titulo}".`
            : `Práctica desactivada en "${mod.titulo}".`
        );
        this.cargarEstructuraCurso(false);
      }
    });
  }

  eliminarModulo(mod: Modulo, event: Event): void {
    event.stopPropagation();
    if (!mod.moduloId || !confirm(`¿Eliminar "${mod.titulo}" y ocultar sus subtemas?`)) return;
    this.api.eliminarModulo(mod.moduloId).subscribe({
      next: () => {
        this.alertaExito.set('Módulo eliminado del temario.');
        this.vistaActiva.set('INTRODUCCION');
        this.cargarEstructuraCurso(true);
      }
    });
  }

  iniciarNuevoSubmodulo(mod: Modulo, event?: Event, padreSub?: Submodulo): void {
    if (event) event.stopPropagation();
    this.alertaError.set('');
    if (mod.moduloId) {
      this.modulosAbiertos.update((ab) => ({ ...ab, [mod.moduloId!]: true }));
    }
    this.moduloPadreParaSub.set(mod);
    this.submoduloPadreParaSub.set(padreSub || null);
    this.editandoSubmoduloId.set(null);
    this.formSubmodulo = {
      submoduloPadreId: padreSub?.submoduloId || null,
      titulo: '',
      contenido: '',
      imagenUrl: '',
      videoUrl: '',
      archivosAdjuntos: []
    };
    this.mostrarFormSubmodulo.set(true);
    this.mostrarFormModulo.set(false);
    this.cargarContenidoEnEditor('');
    this.cerrarTemarioEnMovil();
    this.irAlConstructor('constructor-submodulo', 'input-titulo-submodulo');
  }

  iniciarEdicionSubmodulo(mod: Modulo, sub: Submodulo): void {
    this.alertaError.set('');
    this.moduloPadreParaSub.set(mod);
    this.submoduloPadreParaSub.set(null);
    this.editandoSubmoduloId.set(sub.submoduloId!);

    // Contenido antiguo: el video y la imagen destacada pasan a estar DENTRO del editor,
    // para que todo se edite en un solo cuadro (estilo Moodle).
    let contenidoUnificado = sub.contenido || '';
    const infoVideoPrevio = sub.videoUrl ? this.analizarUrlVideo(sub.videoUrl) : null;
    if (infoVideoPrevio) {
      contenidoUnificado = this.construirHtmlEmbed(infoVideoPrevio) + '<p><br></p>' + contenidoUnificado;
    }
    if (sub.imagenUrl) {
      const urlImg = sub.imagenUrl.replace(/"/g, '&quot;');
      contenidoUnificado +=
        `<p><img src="${urlImg}" alt="Imagen del tema" data-align="center" data-width="100" ` +
        'style="width:100%;max-width:100%;height:auto;border-radius:8px;display:block;margin:0.65rem auto;"></p>';
    }

    this.formSubmodulo = {
      submoduloPadreId: sub.submoduloPadreId || null,
      orden: sub.orden,
      titulo: sub.titulo,
      contenido: contenidoUnificado,
      imagenUrl: '',
      videoUrl: infoVideoPrevio ? '' : sub.videoUrl || '',
      archivosAdjuntos: [...(sub.archivosAdjuntos || [])]
    };
    this.mostrarFormSubmodulo.set(true);
    this.mostrarFormModulo.set(false);
    this.cargarContenidoEnEditor(this.formSubmodulo.contenido || '');
    this.cerrarTemarioEnMovil();
    this.irAlConstructor('constructor-submodulo', 'input-titulo-submodulo');
  }

  guardarSubmodulo(): void {
    // Limpiar el borde temporal de selección antes de serializar el HTML
    this.limpiarSeleccionImagenEditor(true);

    const modPadre = this.moduloPadreParaSub();
    if (!modPadre?.moduloId) return;
    if (!this.formSubmodulo.titulo.trim()) {
      this.alertaError.set('El título es obligatorio.');
      return;
    }
    this.alertaError.set('');

    const payload: Submodulo = {
      ...this.formSubmodulo,
      videoUrl: this.formSubmodulo.videoUrl ? this.normalizarUrlYoutube(this.formSubmodulo.videoUrl) : ''
    };

    const idSub = this.editandoSubmoduloId();
    const obs = idSub
      ? this.api.actualizarSubmodulo(idSub, payload)
      : this.api.crearSubmodulo(modPadre.moduloId, payload);

    obs.subscribe({
      next: (subGuardado) => {
        this.mostrarFormSubmodulo.set(false);
        this.alertaExito.set(idSub ? 'Contenido actualizado correctamente.' : 'Nuevo apartado agregado.');
        this.api.listarModulos(this.curso().capacitacionId!).subscribe({
          next: (lista) => {
            const mods = lista || [];
            this.modulos.set(mods);

            if (subGuardado.submoduloPadreId) {
              // Es un 1.1.x: abrimos/refrescamos su 1.1 padre y hacemos scroll suave hasta ese 1.1.x
              const pasoPadre = this.pasosSecuenciales().find(
                (p) => p.tipo === 'SUBMODULO' && p.submodulo?.submoduloId === subGuardado.submoduloPadreId
              );
              if (pasoPadre && pasoPadre.submodulo) {
                this.abrirSubmodulo(
                  pasoPadre.modulo,
                  pasoPadre.submodulo,
                  pasoPadre.etiquetaNumero,
                  pasoPadre.idxModulo,
                  subGuardado.submoduloId
                );
              }
            } else {
              // Es un 1.1 raíz: lo abrimos normalmente arriba
              const pasoRaiz = this.pasosSecuenciales().find(
                (p) => p.tipo === 'SUBMODULO' && p.submodulo?.submoduloId === subGuardado.submoduloId
              );
              if (pasoRaiz && pasoRaiz.submodulo) {
                this.abrirSubmodulo(pasoRaiz.modulo, pasoRaiz.submodulo, pasoRaiz.etiquetaNumero, pasoRaiz.idxModulo);
              }
            }
          }
        });
      },
      error: (err) => this.alertaError.set(err.error?.message || 'No se pudo guardar el subtema.')
    });
  }

  eliminarSubmoduloEspecifico(sub: Submodulo): void {
    if (!sub?.submoduloId) return;
    if (!confirm(`¿Eliminar "${sub.titulo}"?`)) return;

    const eraHijoVertical = !!sub.submoduloPadreId;
    const idPadre = sub.submoduloPadreId;

    this.api.eliminarSubmodulo(sub.submoduloId).subscribe({
      next: () => {
        this.alertaExito.set('Apartado eliminado correctamente.');
        if (eraHijoVertical && idPadre) {
          // Refrescamos el árbol manteniendo abierta la vista 1.1 donde se encontraba
          this.api.listarModulos(this.curso().capacitacionId!).subscribe({
            next: (lista) => {
              const mods = lista || [];
              this.modulos.set(mods);
              const pasoPadre = this.pasosSecuenciales().find(
                (p) => p.tipo === 'SUBMODULO' && p.submodulo?.submoduloId === idPadre
              );
              if (pasoPadre?.submodulo) {
                this.submoduloSeleccionado.set(pasoPadre.submodulo);
                this.moduloSeleccionado.set(pasoPadre.modulo);
                this.programarObservadorLectura();
              }
            }
          });
        } else {
          this.submoduloSeleccionado.set(null);
          this.vistaActiva.set('INTRODUCCION');
          this.cargarEstructuraCurso(true);
        }
      }
    });
  }

  eliminarSubmoduloActual(): void {
    const sub = this.submoduloSeleccionado();
    if (sub) {
      this.eliminarSubmoduloEspecifico(sub);
    }
  }

  reiniciarFormularioPregunta(moduloId: number | null): void {
    this.nuevaPreg = {
      capacitacionId: this.curso().capacitacionId!,
      moduloId,
      enunciado: '',
      opcionA: '',
      opcionB: '',
      opcionC: '',
      opcionD: '',
      respuestaCorrecta: 'A',
      justificacion: ''
    };
  }

  abrirFormPreguntaEnPractica(): void {
    const modSel = this.moduloSeleccionado();
    if (!modSel?.moduloId) return;
    this.reiniciarFormularioPregunta(modSel.moduloId);
    this.mostrarFormPreguntaPractica.update((v) => !v);
  }

  generarPreguntasConIa(): void {
    const capId = this.curso().capacitacionId;
    if (!capId) return;

    this.alertaError.set('');
    this.alertaExito.set('');
    this.generandoConIa.set(true);

    const cant = Math.max(1, Math.min(30, Number(this.iaCantidad()) || 5));

    this.api
      .generarPreguntasConIa({
        capacitacionId: capId,
        moduloId: this.iaModuloDestinoId(),
        cantidad: cant,
        textoResumen: this.iaTextoResumen.trim() || undefined
      })
      .subscribe({
        next: (res) => {
          this.generandoConIa.set(false);
          this.borradoresIa.set(res.preguntas || []);
          this.iaDestinoDescripcion.set(res.destinoDescripcion || '');
          this.alertaExito.set(
            `Se generaron ${res.preguntas?.length || 0} borradores con IA. Revísalos, edita lo que necesites y guárdalos.`
          );
        },
        error: (err) => {
          this.generandoConIa.set(false);
          this.alertaError.set(
            err.error?.message ||
              'No se pudo generar preguntas con IA. Verifique su GEMINI_API_KEY en application.properties.'
          );
        }
      });
  }

  quitarBorradorIa(idx: number): void {
    this.borradoresIa.update((lista) => lista.filter((_, i) => i !== idx));
  }

  guardarBorradoresIaEnBanco(): void {
    const capId = this.curso().capacitacionId;
    const borradores = this.borradoresIa();
    if (!capId || borradores.length === 0) return;

    const moduloIdDestino = this.iaModuloDestinoId();
    const lote: Pregunta[] = borradores.map((b) => ({
      capacitacionId: capId,
      moduloId: moduloIdDestino,
      enunciado: b.enunciado,
      opcionA: b.opcionA,
      opcionB: b.opcionB,
      opcionC: b.opcionC,
      opcionD: b.opcionD,
      respuestaCorrecta: b.respuestaCorrecta,
      justificacion: b.justificacion
    }));

    this.guardandoLoteIa.set(true);
    this.api.crearPreguntasEnLote(lote).subscribe({
      next: () => {
        this.guardandoLoteIa.set(false);
        this.borradoresIa.set([]);
        this.alertaExito.set(`¡${lote.length} preguntas guardadas correctamente en ${this.iaDestinoDescripcion()}!`);
        if (moduloIdDestino) {
          this.cargarEstructuraCurso(false);
          const modIdx = this.modulos().findIndex((m) => m.moduloId === moduloIdDestino);
          const mod = this.modulos()[modIdx];
          if (mod) {
            this.abrirPracticaModulo(mod, Math.max(0, modIdx));
          }
        } else {
          this.cargarPreguntasFinales();
          this.vistaActiva.set('EXAMEN_FINAL');
        }
      },
      error: (err) => {
        this.guardandoLoteIa.set(false);
        this.alertaError.set(err.error?.message || 'No se pudieron guardar las preguntas generadas.');
      }
    });
  }

  guardarPregunta(esDePracticaModulo: boolean): void {
    if (!this.nuevaPreg.enunciado.trim() || !this.nuevaPreg.opcionA.trim() || !this.nuevaPreg.opcionB.trim()) {
      alert('Complete el enunciado y al menos las opciones A y B.');
      return;
    }

    const modSel = this.moduloSeleccionado();
    const payload: Pregunta = {
      ...this.nuevaPreg,
      capacitacionId: this.curso().capacitacionId!,
      moduloId: esDePracticaModulo ? modSel?.moduloId || null : null,
      opcionC: this.nuevaPreg.opcionC?.trim() || 'N/A',
      opcionD: this.nuevaPreg.opcionD?.trim() || 'N/A',
      justificacion: this.nuevaPreg.justificacion?.trim() || 'Validado según contenido del curso.'
    };

    this.api.crearPregunta(payload).subscribe({
      next: () => {
        this.alertaExito.set(
          esDePracticaModulo
            ? 'Pregunta agregada a la práctica del módulo.'
            : 'Pregunta agregada al Banco del Examen Final.'
        );
        if (esDePracticaModulo && modSel) {
          this.mostrarFormPreguntaPractica.set(false);
          this.abrirPracticaModulo(modSel, this.indiceModuloSel());
        } else {
          this.reiniciarFormularioPregunta(null);
          this.cargarPreguntasFinales();
          this.vistaActiva.set('EXAMEN_FINAL');
        }
      }
    });
  }

  eliminarPregunta(preguntaId: number, esDePracticaModulo: boolean): void {
    const modSel = this.moduloSeleccionado();
    this.api.eliminarPregunta(preguntaId).subscribe({
      next: () => {
        if (esDePracticaModulo && modSel?.moduloId) {
          this.api.listarPreguntasPorModulo(modSel.moduloId).subscribe({
            next: (lista) => this.preguntasPractica.set(lista || [])
          });
        } else {
          this.cargarPreguntasFinales();
        }
      }
    });
  }

  comprobarPracticaModulo(): void {
    const modSel = this.moduloSeleccionado();
    if (!modSel?.moduloId) return;
    if (Object.keys(this.respuestasPractica).length < this.preguntasPractica().length) {
      alert('Responda todas las preguntas de práctica para revisar su resultado.');
      return;
    }

    this.verificandoPractica.set(true);

    this.api.verificarPracticaModulo(modSel.moduloId, this.respuestasPractica).subscribe({
      next: (res) => {
        this.verificandoPractica.set(false);
        this.resultadoPractica.set(res);
      },
      error: (err) => {
        this.verificandoPractica.set(false);
        this.alertaError.set(err.error?.message || 'No se pudo comprobar la práctica.');
      }
    });
  }

  reintentarPractica(): void {
    this.respuestasPractica = {};
    this.resultadoPractica.set(null);
  }

  enviarExamenFinal(): void {
    if (this.evaluacionPrevia() || this.resultadoExamenFinal()) {
      alert('Usted ya rindió el Examen Final de este curso.');
      return;
    }
    if (Object.keys(this.respuestasFinales).length < this.preguntasFinales().length) {
      alert('Por favor responda todas las preguntas del Examen Final antes de enviar.');
      return;
    }
    if (!confirm('¿Confirmar envío definitivo de su Examen Final? Solo dispone de un (1) único intento.')) {
      return;
    }

    this.enviandoExamen.set(true);

    this.api
      .rendirEvaluacion({
        capacitacionId: this.curso().capacitacionId!,
        respuestas: this.respuestasFinales
      })
      .subscribe({
        next: (res) => {
          this.enviandoExamen.set(false);
          this.resultadoExamenFinal.set(res);
          this.evaluacionRegistrada.emit(res);
        },
        error: (err) => {
          this.enviandoExamen.set(false);
          alert(err.error?.message || 'Usted ya rindió esta evaluación. Solo se permite un intento.');
        }
      });
  }

  obtenerLetrasDisponibles(p: Pregunta): string[] {
    if (p.opcionC === 'N/A' && p.opcionD === 'N/A') {
      return ['A', 'B'];
    }
    return ['A', 'B', 'C', 'D'];
  }

  obtenerTextoOpcion(p: Pregunta, letra: string): string {
    if (letra === 'A') return p.opcionA;
    if (letra === 'B') return p.opcionB;
    if (letra === 'C') return p.opcionC;
    return p.opcionD;
  }

  normalizarUrlYoutube(url: string): string {
    if (!url) return '';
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

  sanitizarVideo(url?: string): SafeResourceUrl {
    const finalUrl = this.normalizarUrlYoutube(url || this.videoGeneralUrl());
    return this.sanitizer.bypassSecurityTrustResourceUrl(finalUrl);
  }
}
