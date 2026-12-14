import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import QRCode from 'qrcode';
import { ApiService } from '../../../../core/services/api.service';
import { Capacitacion, EmpresaPlanilla } from '../../../../core/models/api.models';
import { AsistenciaApiService } from '../../services/asistencia-api.service';
import { AsistenciaSesion, ConsolidadoAsistencia } from '../../models/asistencia.models';

@Component({
  selector: 'app-asistencia-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './asistencia-panel.html',
  styleUrl: './asistencia-panel.css'
})
export class AsistenciaPanel implements OnInit, OnDestroy {
  private readonly apiService = inject(ApiService);
  private readonly asistenciaApi = inject(AsistenciaApiService);

  pestana = signal<'SESIONES' | 'CONSOLIDADO'>('SESIONES');

  capacitaciones = signal<Capacitacion[]>([]);
  capacitacionSeleccionadaId = signal<number | null>(null);
  sesiones = signal<AsistenciaSesion[]>([]);
  cargando = signal(true);

  // Nueva sesión
  nombreTurnoInput = '';
  modalidadInput: 'PRESENCIAL' | 'VIRTUAL' = 'PRESENCIAL';
  creandoSesion = signal(false);

  // Sesión activa proyectada
  sesionActiva = signal<AsistenciaSesion | null>(null);
  qrDataUrl = signal('');
  urlRegistroPublico = signal('');
  copiadoOk = signal(false);

  // Registro manual (sin celular)
  planillasCatalogo = signal<EmpresaPlanilla[]>([]);
  readonly planillasSugeridas = ['SHOHÍN S.A.', 'WULEE', 'GHA', '3517 SAC'];
  filtroPlanilla = signal<string>('TODAS');
  mostrarManual = signal(false);
  manualDni = '';
  manualNombre = '';
  manualArea = '';
  manualPlanilla = '';
  guardandoManual = signal(false);

  // Consolidado y faltantes
  consolidado = signal<ConsolidadoAsistencia | null>(null);
  cargandoConsolidado = signal(false);

  planillasDisponibles = computed(() => {
    const set = new Set<string>(this.planillasCatalogo().map((p) => p.razonSocial));
    if (set.size === 0) {
      this.planillasSugeridas.forEach((s) => set.add(s));
    }
    for (const r of this.sesionActiva()?.registros || []) {
      if (r.planilla) set.add(r.planilla);
    }
    for (const a of this.consolidado()?.asistentes || []) {
      if (a.planilla) set.add(a.planilla);
    }
    for (const f of this.consolidado()?.faltantes || []) {
      if (f.planilla) set.add(f.planilla);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  });

  rucPlanillaActiva = computed(() => {
    const pl = this.filtroPlanilla();
    if (pl === 'TODAS') return null;
    const emp = this.planillasCatalogo().find(
      (e) => e.razonSocial.toLowerCase() === pl.toLowerCase()
    );
    return emp?.ruc || null;
  });

  registrosSesionFiltrados = computed(() => {
    const pl = this.filtroPlanilla();
    const lista = this.sesionActiva()?.registros || [];
    if (pl === 'TODAS') return lista;
    return lista.filter((r) => (r.planilla || '').toLowerCase() === pl.toLowerCase());
  });

  asistentesConsolidadoFiltrados = computed(() => {
    const pl = this.filtroPlanilla();
    const lista = this.consolidado()?.asistentes || [];
    if (pl === 'TODAS') return lista;
    return lista.filter((a) => (a.planilla || '').toLowerCase() === pl.toLowerCase());
  });

  faltantesConsolidadoFiltrados = computed(() => {
    const pl = this.filtroPlanilla();
    const lista = this.consolidado()?.faltantes || [];
    if (pl === 'TODAS') return lista;
    return lista.filter((f) => (f.planilla || '').toLowerCase() === pl.toLowerCase());
  });

  mensajeExito = signal('');
  mensajeError = signal('');

  private refrescoTimer: number | null = null;

  ngOnInit(): void {
    this.apiService.listarPlanillas().subscribe({
      next: (pls) => this.planillasCatalogo.set(pls || [])
    });
    this.apiService.listarCapacitaciones().subscribe({
      next: (caps) => {
        this.capacitaciones.set(caps || []);
        if (caps && caps.length > 0 && caps[0].capacitacionId) {
          this.capacitacionSeleccionadaId.set(caps[0].capacitacionId);
          this.cargarSesiones(caps[0].capacitacionId);
        } else {
          this.cargando.set(false);
        }
      },
      error: () => {
        this.cargando.set(false);
        this.mensajeError.set('No se pudieron cargar las capacitaciones.');
      }
    });
  }

  ngOnDestroy(): void {
    this.detenerAutoRefresco();
  }

  seleccionarCapacitacion(id: number): void {
    this.capacitacionSeleccionadaId.set(id);
    this.cerrarProyector();
    this.cargarSesiones(id);
    if (this.pestana() === 'CONSOLIDADO') {
      this.cargarConsolidado(id);
    }
  }

  cargarSesiones(capId?: number | null): void {
    this.cargando.set(true);
    this.asistenciaApi.listarSesiones(capId ?? this.capacitacionSeleccionadaId()).subscribe({
      next: (lista) => {
        this.sesiones.set(lista || []);
        this.cargando.set(false);
      },
      error: () => {
        this.cargando.set(false);
        this.mensajeError.set('No se pudo cargar el historial de asistencias.');
      }
    });
  }

  abrirNuevaSesion(): void {
    const capId = this.capacitacionSeleccionadaId();
    if (!capId) return;

    this.creandoSesion.set(true);
    this.mensajeError.set('');
    this.asistenciaApi
      .crearSesion({
        capacitacionId: capId,
        nombreTurno: this.nombreTurnoInput.trim() || undefined,
        modalidad: this.modalidadInput
      })
      .subscribe({
        next: (sesion) => {
          this.creandoSesion.set(false);
          this.nombreTurnoInput = '';
          this.mensajeExito.set(`Sesión de asistencia abierta (Código ${sesion.codigo}).`);
          this.cargarSesiones(capId);
          this.abrirProyector(sesion);
        },
        error: (err) => {
          this.creandoSesion.set(false);
          this.mensajeError.set(err.error?.message || 'No se pudo abrir la sesión de asistencia.');
        }
      });
  }

  verSesionEnProyector(sesionId: number): void {
    this.asistenciaApi.obtenerDetalleSesion(sesionId).subscribe({
      next: (detalle) => this.abrirProyector(detalle),
      error: (err) => this.mensajeError.set(err.error?.message || 'No se pudo cargar el detalle de la sesión.')
    });
  }

  private abrirProyector(sesion: AsistenciaSesion): void {
    this.sesionActiva.set(sesion);
    this.mostrarManual.set(false);
    const url = `${window.location.origin}/asistencia/registrar?codigo=${encodeURIComponent(sesion.codigo)}`;
    this.urlRegistroPublico.set(url);
    QRCode.toDataURL(url, { width: 250, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } })
      .then((data) => this.qrDataUrl.set(data))
      .catch(() => this.qrDataUrl.set(''));

    this.detenerAutoRefresco();
    if (sesion.abierta) {
      this.refrescoTimer = window.setInterval(() => {
        const act = this.sesionActiva();
        if (!act || !act.abierta) {
          this.detenerAutoRefresco();
          return;
        }
        this.asistenciaApi.obtenerDetalleSesion(act.sesionId).subscribe({
          next: (det) => this.sesionActiva.set(det)
        });
      }, 5000);
    }
  }

  cerrarProyector(): void {
    this.detenerAutoRefresco();
    this.sesionActiva.set(null);
    this.qrDataUrl.set('');
  }

  private detenerAutoRefresco(): void {
    if (this.refrescoTimer !== null) {
      clearInterval(this.refrescoTimer);
      this.refrescoTimer = null;
    }
  }

  copiarLinkPublico(): void {
    const url = this.urlRegistroPublico();
    if (!url) return;
    navigator.clipboard?.writeText(url).then(() => {
      this.copiadoOk.set(true);
      setTimeout(() => this.copiadoOk.set(false), 2000);
    });
  }

  alternarEstadoSesion(sesion: AsistenciaSesion): void {
    const nuevoEstado = !sesion.abierta;
    this.asistenciaApi.cambiarEstadoSesion(sesion.sesionId, nuevoEstado).subscribe({
      next: (act) => {
        this.sesionActiva.set(act);
        if (!act.abierta) {
          this.detenerAutoRefresco();
        } else {
          this.abrirProyector(act);
        }
        this.cargarSesiones(this.capacitacionSeleccionadaId());
        this.mensajeExito.set(
          act.abierta ? 'Lista de asistencia reabierta.' : 'Lista de asistencia cerrada correctamente.'
        );
      },
      error: (err) => this.mensajeError.set(err.error?.message || 'No se pudo cambiar el estado.')
    });
  }

  guardarRegistroManual(): void {
    const sesion = this.sesionActiva();
    if (!sesion) return;
    if (!this.manualDni.trim()) {
      this.mensajeError.set('Ingrese el DNI del trabajador.');
      return;
    }

    this.guardandoManual.set(true);
    this.mensajeError.set('');
    this.asistenciaApi
      .registrarManual(sesion.sesionId, {
        dni: this.manualDni.trim(),
        nombreCompleto: this.manualNombre.trim() || undefined,
        area: this.manualArea.trim() || undefined,
        planilla: this.manualPlanilla.trim() || undefined
      })
      .subscribe({
        next: () => {
          this.guardandoManual.set(false);
          this.manualDni = '';
          this.manualNombre = '';
          this.manualArea = '';
          this.manualPlanilla = '';
          this.mostrarManual.set(false);
          this.verSesionEnProyector(sesion.sesionId);
          this.cargarSesiones(this.capacitacionSeleccionadaId());
          this.mensajeExito.set('Asistencia manual registrada.');
        },
        error: (err) => {
          this.guardandoManual.set(false);
          this.mensajeError.set(err.error?.message || 'No se pudo registrar la asistencia manual.');
        }
      });
  }

  abrirPestanaConsolidado(): void {
    this.pestana.set('CONSOLIDADO');
    const capId = this.capacitacionSeleccionadaId();
    if (capId) {
      this.cargarConsolidado(capId);
    }
  }

  cargarConsolidado(capId: number): void {
    this.cargandoConsolidado.set(true);
    this.asistenciaApi.obtenerConsolidado(capId).subscribe({
      next: (res) => {
        this.consolidado.set(res);
        this.cargandoConsolidado.set(false);
      },
      error: () => {
        this.cargandoConsolidado.set(false);
        this.mensajeError.set('No se pudo cargar el consolidado de asistencia.');
      }
    });
  }

  // ===== ACTA OFICIAL SST (SUNAFIL) CON FIRMAS DIGITALES =====
  imprimirActaSesion(sesion: AsistenciaSesion): void {
    const pl = this.filtroPlanilla();
    const razonSocial = pl !== 'TODAS' ? pl : 'SHOHÍN S.A. (Consolidado)';
    this.imprimirActaHtml(
      razonSocial,
      `${sesion.capacitacionCodigo} — ${sesion.capacitacionTitulo}`,
      sesion.nombreInstructor,
      `${sesion.nombreTurno || 'Sesión única'} (${sesion.modalidad})`,
      sesion.fechaApertura,
      this.registrosSesionFiltrados()
    );
  }

  imprimirActaConsolidada(cons: ConsolidadoAsistencia): void {
    const pl = this.filtroPlanilla();
    const razonSocial = pl !== 'TODAS' ? pl : 'SHOHÍN S.A. (Consolidado)';
    this.imprimirActaHtml(
      razonSocial,
      `${cons.capacitacionCodigo} — ${cons.capacitacionTitulo}`,
      cons.nombreInstructor,
      `Consolidado (${cons.totalSesiones} turno(s))`,
      new Date().toISOString(),
      this.asistentesConsolidadoFiltrados()
    );
  }

  private imprimirActaHtml(
    razonSocial: string,
    tema: string,
    instructor: string,
    turno: string,
    fechaIso: string,
    registros: {
      dni: string;
      nombreCompleto: string;
      area?: string | null;
      planilla?: string | null;
      nombreTurno?: string;
      fechaRegistro: string;
      firmaBase64?: string | null;
      origen: string;
    }[]
  ): void {
    const esc = (s?: string | null) =>
      (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const fechaStr = fechaIso ? new Date(fechaIso).toLocaleDateString('es-PE') : new Date().toLocaleDateString('es-PE');

    const filas = registros
      .map(
        (r, i) => `
        <tr>
          <td style="text-align:center;">${i + 1}</td>
          <td>${esc(r.nombreCompleto)}</td>
          <td style="text-align:center;">${esc(r.dni)}</td>
          <td>${esc(r.planilla || razonSocial)}</td>
          <td>${esc(r.area || '—')}</td>
          <td style="text-align:center;">${new Date(r.fechaRegistro).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
          <td style="text-align:center;height:44px;">
            ${
              r.firmaBase64
                ? `<img src="${r.firmaBase64}" alt="Firma" style="max-height:38px;max-width:110px;object-fit:contain;" />`
                : `<span style="font-size:10px;color:#64748b;">(${esc(r.origen)})</span>`
            }
          </td>
        </tr>`
      )
      .join('');

    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Registro de Asistencia SST - ${esc(razonSocial)}</title>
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
    @media print { body { margin: 10px; } }
  </style>
</head>
<body>
  <div class="box">
    <div class="top">
      <div>
        <div class="t">Registro de Asistencia — Inducción, Capacitación y Entrenamiento (SST)</div>
        <div style="font-size:10px;color:#475569;">Ley N.º 29783 · D.S. N.º 005-2012-TR · R.M. N.º 050-2013-TR (Perú)</div>
      </div>
      <div style="text-align:right;"><strong>${esc(razonSocial)}</strong><br/><span>${esc(fechaStr)}</span></div>
    </div>
    <div class="grid">
      <div class="cell"><strong>Razón Social / Planilla:</strong> ${esc(razonSocial)}${this.rucPlanillaActiva() ? ' · <strong>RUC:</strong> ' + esc(this.rucPlanillaActiva()) : ''}</div>
      <div class="cell"><strong>Turno / Modalidad:</strong> ${esc(turno)}</div>
      <div class="cell"><strong>Tema / Capacitación:</strong> ${esc(tema)}</div>
      <div class="cell"><strong>Capacitador / Instructor:</strong> ${esc(instructor)}</div>
      <div class="cell"><strong>Total Asistentes:</strong> ${registros.length}</div>
      <div class="cell"><strong>Emitido:</strong> ${esc(new Date().toLocaleString('es-PE'))}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">N°</th>
        <th>Apellidos y Nombres</th>
        <th style="width:82px;text-align:center;">DNI</th>
        <th>Planilla</th>
        <th>Área</th>
        <th style="width:92px;text-align:center;">Fecha / Hora</th>
        <th style="width:125px;text-align:center;">Firma</th>
      </tr>
    </thead>
    <tbody>${filas || '<tr><td colspan="7" style="text-align:center;">Sin asistentes registrados para esta planilla.</td></tr>'}</tbody>
  </table>

  <div class="firmas">
    <div class="fbox"><strong>Capacitador / Instructor</strong><br/>Nombre y Firma</div>
    <div class="fbox"><strong>Responsable de SST / RR.HH.</strong><br/>V.° B.° y Sello</div>
  </div>
</body>
</html>`;

    const w = window.open('', '_blank', 'width=980,height=740');
    if (!w) return;
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 260);
  }
}
