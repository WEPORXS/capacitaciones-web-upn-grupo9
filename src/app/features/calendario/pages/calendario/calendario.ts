import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../../core/services/api.service';
import { AuthService } from '../../../../core/services/auth.service';
import { Capacitacion } from '../../../../core/models/api.models';

export type EstadoVigencia = 'EN_CURSO' | 'PROXIMA' | 'FINALIZADA' | 'SIN_FECHA';

export interface CeldaCalendario {
  fecha: Date;
  clave: string; // YYYY-MM-DD
  diaNumero: number;
  esMesActual: boolean;
  esHoy: boolean;
  eventos: Capacitacion[];
}

const MESES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre'
];

@Component({
  selector: 'app-calendario',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './calendario.html',
  styleUrl: './calendario.css'
})
export class Calendario implements OnInit {
  private apiService = inject(ApiService);
  public authService = inject(AuthService);

  readonly diasSemana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  capacitaciones = signal<Capacitacion[]>([]);
  cargando = signal(true);
  errorMensaje = signal('');
  exitoMensaje = signal('');

  // Mes visible y día seleccionado
  mesActual = signal<Date>(this.inicioDeMes(new Date()));
  diaSeleccionadoClave = signal<string>(this.formatearClaveFecha(new Date()));
  filtroEstado = signal<'TODAS' | EstadoVigencia>('TODAS');

  // Modal de programación (solo ADMIN / CREADOR)
  modalAbierto = signal(false);
  guardando = signal(false);
  errorModal = signal('');
  capacitacionSeleccionadaId = signal<number | null>(null);
  fechaInicioInput = signal('');
  fechaFinInput = signal('');

  puedeGestionar = computed(
    () => this.authService.hasRole('ADMIN') || this.authService.hasRole('CREADOR')
  );

  tituloMes = computed(() => {
    const d = this.mesActual();
    return `${MESES_ES[d.getMonth()]} ${d.getFullYear()}`;
  });

  // KPIs
  kpiEnCurso = computed(
    () => this.capacitaciones().filter((c) => this.obtenerEstadoVigencia(c) === 'EN_CURSO').length
  );
  kpiProximas = computed(
    () => this.capacitaciones().filter((c) => this.obtenerEstadoVigencia(c) === 'PROXIMA').length
  );
  kpiSinFecha = computed(
    () => this.capacitaciones().filter((c) => this.obtenerEstadoVigencia(c) === 'SIN_FECHA').length
  );
  kpiFinalizadas = computed(
    () => this.capacitaciones().filter((c) => this.obtenerEstadoVigencia(c) === 'FINALIZADA').length
  );

  capacitacionesFiltradas = computed(() => {
    const filtro = this.filtroEstado();
    const lista = this.capacitaciones();
    if (filtro === 'TODAS') return lista;
    return lista.filter((c) => this.obtenerEstadoVigencia(c) === filtro);
  });

  capacitacionesSinFecha = computed(() =>
    this.capacitaciones().filter((c) => !c.fechaInicio && !c.fechaFin)
  );

  celdasMes = computed<CeldaCalendario[]>(() => {
    const base = this.mesActual();
    const anio = base.getFullYear();
    const mes = base.getMonth();
    const primerDia = new Date(anio, mes, 1);
    // Lunes = 0, ..., Domingo = 6
    const offsetLunes = (primerDia.getDay() + 6) % 7;
    const inicioGrilla = new Date(anio, mes, 1 - offsetLunes);
    const hoyClave = this.formatearClaveFecha(new Date());
    const programadas = this.capacitacionesFiltradas().filter((c) => c.fechaInicio || c.fechaFin);

    const celdas: CeldaCalendario[] = [];
    for (let i = 0; i < 42; i++) {
      const fecha = new Date(
        inicioGrilla.getFullYear(),
        inicioGrilla.getMonth(),
        inicioGrilla.getDate() + i
      );
      const clave = this.formatearClaveFecha(fecha);
      const eventosDia = programadas.filter((c) => this.capacitacionCaeEnDia(c, fecha));

      celdas.push({
        fecha,
        clave,
        diaNumero: fecha.getDate(),
        esMesActual: fecha.getMonth() === mes,
        esHoy: clave === hoyClave,
        eventos: eventosDia
      });
    }
    return celdas;
  });

  eventosDiaSeleccionado = computed(() => {
    const clave = this.diaSeleccionadoClave();
    const fecha = this.parsearClaveFecha(clave);
    return this.capacitacionesFiltradas()
      .filter((c) => (c.fechaInicio || c.fechaFin) && this.capacitacionCaeEnDia(c, fecha))
      .sort((a, b) => {
        const fa = a.fechaInicio || a.fechaFin || '';
        const fb = b.fechaInicio || b.fechaFin || '';
        return fa.localeCompare(fb);
      });
  });

  etiquetaDiaSeleccionado = computed(() => {
    const fecha = this.parsearClaveFecha(this.diaSeleccionadoClave());
    return `${fecha.getDate()} de ${MESES_ES[fecha.getMonth()]} de ${fecha.getFullYear()}`;
  });

  ngOnInit(): void {
    this.cargarCapacitaciones();
  }

  cargarCapacitaciones(): void {
    this.cargando.set(true);
    this.errorMensaje.set('');
    this.apiService.listarCapacitaciones().subscribe({
      next: (lista) => {
        this.capacitaciones.set(lista || []);
        this.cargando.set(false);
      },
      error: (err) => {
        this.errorMensaje.set(err.error?.message || 'No se pudo cargar el calendario de capacitaciones.');
        this.cargando.set(false);
      }
    });
  }

  mesAnterior(): void {
    const d = this.mesActual();
    this.mesActual.set(new Date(d.getFullYear(), d.getMonth() - 1, 1));
  }

  mesSiguiente(): void {
    const d = this.mesActual();
    this.mesActual.set(new Date(d.getFullYear(), d.getMonth() + 1, 1));
  }

  irAHoy(): void {
    const hoy = new Date();
    this.mesActual.set(this.inicioDeMes(hoy));
    this.diaSeleccionadoClave.set(this.formatearClaveFecha(hoy));
  }

  seleccionarDia(celda: CeldaCalendario): void {
    this.diaSeleccionadoClave.set(celda.clave);
    if (!celda.esMesActual) {
      this.mesActual.set(this.inicioDeMes(celda.fecha));
    }
  }

  obtenerEstadoVigencia(cap: Capacitacion): EstadoVigencia {
    if (!cap.fechaInicio && !cap.fechaFin) {
      return 'SIN_FECHA';
    }
    const ahora = new Date();
    const inicio = cap.fechaInicio ? new Date(cap.fechaInicio) : null;
    const fin = cap.fechaFin ? new Date(cap.fechaFin) : null;

    if (inicio && ahora < inicio) {
      return 'PROXIMA';
    }
    if (fin && ahora > fin) {
      return 'FINALIZADA';
    }
    return 'EN_CURSO';
  }

  obtenerEtiquetaEstado(estado: EstadoVigencia): string {
    switch (estado) {
      case 'EN_CURSO':
        return 'En curso';
      case 'PROXIMA':
        return 'Próxima';
      case 'FINALIZADA':
        return 'Finalizada';
      default:
        return 'Sin fecha';
    }
  }

  formatearRangoCorto(cap: Capacitacion): string {
    const ini = cap.fechaInicio ? this.formatearFechaHoraLegible(cap.fechaInicio) : null;
    const fin = cap.fechaFin ? this.formatearFechaHoraLegible(cap.fechaFin) : null;
    if (ini && fin) return `${ini} → ${fin}`;
    if (ini) return `Desde ${ini}`;
    if (fin) return `Hasta ${fin}`;
    return 'Disponible siempre';
  }

  formatearHoraCorta(iso?: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
  }

  abrirModalProgramar(cap?: Capacitacion, fechaSugeridaClave?: string): void {
    if (!this.puedeGestionar()) return;
    this.errorModal.set('');
    this.exitoMensaje.set('');

    if (cap && cap.capacitacionId) {
      this.capacitacionSeleccionadaId.set(cap.capacitacionId);
      this.fechaInicioInput.set(this.aInputDateTimeLocal(cap.fechaInicio));
      this.fechaFinInput.set(this.aInputDateTimeLocal(cap.fechaFin));
      if (!cap.fechaInicio && !cap.fechaFin && fechaSugeridaClave) {
        this.fechaInicioInput.set(`${fechaSugeridaClave}T09:00`);
        this.fechaFinInput.set(`${fechaSugeridaClave}T10:00`);
      }
    } else {
      const primera = this.capacitacionesSinFecha()[0] || this.capacitaciones()[0];
      this.capacitacionSeleccionadaId.set(primera?.capacitacionId ?? null);
      const claveBase = fechaSugeridaClave || this.diaSeleccionadoClave();
      this.fechaInicioInput.set(`${claveBase}T09:00`);
      this.fechaFinInput.set(`${claveBase}T10:00`);
    }

    this.modalAbierto.set(true);
  }

  alCambiarCapacitacionEnModal(idStr: string): void {
    const id = Number(idStr);
    this.capacitacionSeleccionadaId.set(id || null);
    const cap = this.capacitaciones().find((c) => c.capacitacionId === id);
    if (cap && (cap.fechaInicio || cap.fechaFin)) {
      this.fechaInicioInput.set(this.aInputDateTimeLocal(cap.fechaInicio));
      this.fechaFinInput.set(this.aInputDateTimeLocal(cap.fechaFin));
    }
  }

  aplicarDuracionRapida(minutos: number): void {
    const inicioStr = this.fechaInicioInput();
    const base = inicioStr ? new Date(inicioStr) : new Date();
    if (isNaN(base.getTime())) return;
    if (!inicioStr) {
      this.fechaInicioInput.set(this.dateAInputLocal(base));
    }
    const fin = new Date(base.getTime() + minutos * 60_000);
    this.fechaFinInput.set(this.dateAInputLocal(fin));
    this.errorModal.set('');
  }

  cerrarModal(): void {
    if (this.guardando()) return;
    this.modalAbierto.set(false);
    this.errorModal.set('');
  }

  guardarProgramacion(): void {
    const id = this.capacitacionSeleccionadaId();
    if (!id) {
      this.errorModal.set('Seleccione una capacitación para programar.');
      return;
    }

    const ini = this.fechaInicioInput().trim();
    const fin = this.fechaFinInput().trim();

    if (!ini && !fin) {
      this.errorModal.set('Indique al menos la fecha de inicio o de fin, o use "Quitar fechas".');
      return;
    }

    if (ini && fin && new Date(fin) < new Date(ini)) {
      this.errorModal.set('La fecha y hora de fin no puede ser anterior a la de inicio.');
      return;
    }

    const inicioPayload = ini ? (ini.length === 16 ? `${ini}:00` : ini) : null;
    const finPayload = fin ? (fin.length === 16 ? `${fin}:00` : fin) : null;

    this.guardando.set(true);
    this.errorModal.set('');

    this.apiService.programarFechasCapacitacion(id, inicioPayload, finPayload).subscribe({
      next: (actualizada) => {
        this.guardando.set(false);
        this.capacitaciones.update((lista) =>
          lista.map((c) => (c.capacitacionId === actualizada.capacitacionId ? actualizada : c))
        );
        if (actualizada.fechaInicio) {
          const fechaIni = new Date(actualizada.fechaInicio);
          if (!isNaN(fechaIni.getTime())) {
            this.mesActual.set(this.inicioDeMes(fechaIni));
            this.diaSeleccionadoClave.set(this.formatearClaveFecha(fechaIni));
          }
        }
        this.modalAbierto.set(false);
        this.exitoMensaje.set(`Calendario actualizado para "${actualizada.titulo}".`);
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorModal.set(err.error?.message || 'No se pudo guardar la programación.');
      }
    });
  }

  limpiarFechasModal(): void {
    const id = this.capacitacionSeleccionadaId();
    if (!id) return;

    this.guardando.set(true);
    this.errorModal.set('');

    this.apiService.programarFechasCapacitacion(id, null, null).subscribe({
      next: (actualizada) => {
        this.guardando.set(false);
        this.capacitaciones.update((lista) =>
          lista.map((c) => (c.capacitacionId === actualizada.capacitacionId ? actualizada : c))
        );
        this.modalAbierto.set(false);
        this.exitoMensaje.set(`Se quitaron las fechas de "${actualizada.titulo}" (disponible siempre).`);
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorModal.set(err.error?.message || 'No se pudieron limpiar las fechas.');
      }
    });
  }

  private capacitacionCaeEnDia(cap: Capacitacion, fechaDia: Date): boolean {
    const inicioDia = new Date(fechaDia.getFullYear(), fechaDia.getMonth(), fechaDia.getDate(), 0, 0, 0, 0);
    const finDia = new Date(fechaDia.getFullYear(), fechaDia.getMonth(), fechaDia.getDate(), 23, 59, 59, 999);

    const ini = cap.fechaInicio ? new Date(cap.fechaInicio) : null;
    const fin = cap.fechaFin ? new Date(cap.fechaFin) : null;

    if (ini && fin) {
      return ini <= finDia && fin >= inicioDia;
    }
    if (ini) {
      return this.formatearClaveFecha(ini) === this.formatearClaveFecha(fechaDia);
    }
    if (fin) {
      return this.formatearClaveFecha(fin) === this.formatearClaveFecha(fechaDia);
    }
    return false;
  }

  private inicioDeMes(fecha: Date): Date {
    return new Date(fecha.getFullYear(), fecha.getMonth(), 1);
  }

  private formatearClaveFecha(fecha: Date): string {
    const y = fecha.getFullYear();
    const m = String(fecha.getMonth() + 1).padStart(2, '0');
    const d = String(fecha.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private parsearClaveFecha(clave: string): Date {
    const [y, m, d] = clave.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }

  private formatearFechaHoraLegible(iso: string): string {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('es-PE', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  private aInputDateTimeLocal(iso?: string | null): string {
    if (!iso) return '';
    // Si viene como '2026-12-15T15:00:00' recortamos a 'YYYY-MM-DDTHH:mm'
    if (iso.length >= 16 && iso.includes('T')) {
      return iso.slice(0, 16);
    }
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : this.dateAInputLocal(d);
  }

  private dateAInputLocal(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day}T${hh}:${mm}`;
  }
}
