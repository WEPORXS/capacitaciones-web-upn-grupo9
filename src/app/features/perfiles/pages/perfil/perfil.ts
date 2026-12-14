import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { email, form, FormField, FormRoot, maxLength, minLength, required, submit } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../../core/services/auth.service';
import { ApiService } from '../../../../core/services/api.service';
import { EmpresaPlanilla } from '../../../../core/models/api.models';
import { PerfilApi } from '../../services/perfil-api';
import { GrupoEstudio, GrupoRequest, PerfilUsuario } from '../../models/perfil-model';

interface NuevoPerfilForm {
  nombreCompleto: string;
  email: string;
  password: string;
  rol: string;
  dni: string;
  area: string;
  planilla: string;
}

type ModoPanelDerecho = 'CERRADO' | 'NUEVO_USUARIO' | 'CAMBIAR_CLAVE' | 'FORM_GRUPO' | 'FORM_PLANILLA';

@Component({
  selector: 'app-perfil',
  imports: [CommonModule, FormsModule, FormField, FormRoot],
  templateUrl: './perfil.html',
  styleUrl: './perfil.css'
})
export class Perfil implements OnInit {
  private readonly perfilApi = inject(PerfilApi);
  private readonly apiService = inject(ApiService);
  public readonly authService = inject(AuthService);

  pestanaActiva = signal<'USUARIOS' | 'GRUPOS' | 'PLANILLAS'>('USUARIOS');
  panelDerecho = signal<ModoPanelDerecho>('CERRADO');

  // Catálogo maestro de Empresas / Planillas
  planillas = signal<EmpresaPlanilla[]>([]);
  editandoPlanillaId = signal<number | null>(null);
  formPlanillaRazon = '';
  formPlanillaRuc = '';
  formPlanillaDireccion = '';
  guardandoPlanilla = signal(false);

  // ==========================================
  // 1. GESTIÓN DE USUARIOS / ALUMNOS (SIGNAL FORMS)
  // ==========================================
  private readonly ESTADO_INICIAL: NuevoPerfilForm = {
    nombreCompleto: '',
    email: '',
    password: '',
    rol: 'ALUMNO',
    dni: '',
    area: '',
    planilla: ''
  };

  readonly planillasSugeridas = ['SHOHÍN S.A.', 'WULEE', 'GHA', '3517 SAC'];

  protected readonly datosPerfil = signal<NuevoPerfilForm>({ ...this.ESTADO_INICIAL });

  protected readonly formularioPerfil = form(this.datosPerfil, (schemaPath) => {
    required(schemaPath.nombreCompleto, { message: 'El nombre completo es obligatorio' });
    minLength(schemaPath.nombreCompleto, 3, { message: 'Mínimo 3 caracteres' });
    maxLength(schemaPath.nombreCompleto, 120, { message: 'Máximo 120 caracteres' });

    required(schemaPath.email, { message: 'El correo corporativo es obligatorio' });
    email(schemaPath.email, { message: 'Ingrese un formato de correo válido' });

    required(schemaPath.password, { message: 'La contraseña es obligatoria' });
    minLength(schemaPath.password, 8, { message: 'Mínimo 8 caracteres' });

    maxLength(schemaPath.dni, 15, { message: 'Máximo 15 caracteres' });
    maxLength(schemaPath.area, 80, { message: 'Máximo 80 caracteres' });
    maxLength(schemaPath.planilla, 120, { message: 'Máximo 120 caracteres' });
  });

  perfiles = signal<PerfilUsuario[]>([]);
  busquedaUsuarios = signal('');
  filtroRolUsuarios = signal('TODOS');
  filtroCreadorUsuarios = signal('TODOS');
  verClaveNuevo = signal(false);

  mensajeExito = signal('');
  mensajeError = signal('');

  esAdmin = computed(() => this.authService.hasRole('ADMIN'));
  miPerfilId = computed(() => this.authService.getCurrentUser()?.perfilId);

  totalUsuariosActivos = computed(() => this.perfiles().filter((p) => p.activo !== false).length);
  totalUsuariosInactivos = computed(() => this.perfiles().filter((p) => p.activo === false).length);

  descripcionRolActual = computed(() => {
    const rol = this.esAdmin() ? this.datosPerfil().rol : 'ALUMNO';
    if (rol === 'ADMIN') return 'Control total de usuarios, grupos, cursos y auditoría.';
    if (rol === 'CREADOR') return 'Crea capacitaciones, arma grupos reutilizables y gestiona a sus alumnos.';
    return 'Accede a los cursos asignados y rinde evaluaciones.';
  });

  creadoresDisponibles = computed(() => {
    const nombres = new Set<string>();
    this.perfiles().forEach((p) => {
      if (p.creadoPorNombre) nombres.add(p.creadoPorNombre);
    });
    this.grupos().forEach((g) => {
      if (g.nombreCreador) nombres.add(g.nombreCreador);
    });
    return Array.from(nombres);
  });

  perfilesFiltrados = computed(() => {
    const q = this.busquedaUsuarios().trim().toLowerCase();
    const rolFiltro = this.filtroRolUsuarios();
    const creadorFiltro = this.filtroCreadorUsuarios();

    return this.perfiles().filter((p) => {
      if (q) {
        const coincide =
          p.nombreCompleto.toLowerCase().includes(q) ||
          p.email.toLowerCase().includes(q) ||
          (p.nombresGrupos || []).some((g) => g.toLowerCase().includes(q));
        if (!coincide) return false;
      }
      if (this.esAdmin() && rolFiltro !== 'TODOS' && p.rol !== rolFiltro) {
        return false;
      }
      if (this.esAdmin() && creadorFiltro !== 'TODOS') {
        if ((p.creadoPorNombre || 'Sistema / Admin') !== creadorFiltro) return false;
      }
      return true;
    });
  });

  alumnosDisponiblesParaGrupo = computed(() => {
    const texto = this.busquedaAlumnoGrupo().trim().toLowerCase();
    return this.perfiles()
      .filter((p) => p.rol === 'ALUMNO' && p.activo !== false)
      .filter((p) => !texto || p.nombreCompleto.toLowerCase().includes(texto) || p.email.toLowerCase().includes(texto));
  });

  // ==========================================
  // 2. PANEL DERECHO: CAMBIO DE CONTRASEÑA
  // ==========================================
  usuarioParaCambioClave = signal<PerfilUsuario | null>(null);
  nuevaClaveUsuarioInput = signal('');
  confirmarClaveUsuarioInput = '';
  verClaveCambio = signal(false);
  guardandoClaveUsuario = signal(false);
  errorModalClave = signal('');

  // ==========================================
  // 3. GESTIÓN DE GRUPOS REUTILIZABLES
  // ==========================================
  grupos = signal<GrupoEstudio[]>([]);
  busquedaGrupos = signal('');
  filtroCreadorGrupos = signal('TODOS');
  editandoGrupoId = signal<number | null>(null);
  nombreGrupoInput = '';
  descripcionGrupoInput = '';
  busquedaAlumnoGrupo = signal('');
  alumnosSeleccionadosIds = signal<number[]>([]);
  guardandoGrupo = signal(false);

  gruposFiltrados = computed(() => {
    const q = this.busquedaGrupos().trim().toLowerCase();
    const filtro = this.filtroCreadorGrupos();
    return this.grupos().filter((g) => {
      if (q) {
        const coincide =
          g.nombre.toLowerCase().includes(q) ||
          (g.descripcion || '').toLowerCase().includes(q) ||
          (g.alumnos || []).some((a) => a.nombreCompleto.toLowerCase().includes(q));
        if (!coincide) return false;
      }
      if (this.esAdmin() && filtro !== 'TODOS') {
        if ((g.nombreCreador || 'Administración General') !== filtro) return false;
      }
      return true;
    });
  });

  ngOnInit(): void {
    this.cargarPerfiles();
    this.cargarGrupos();
    this.cargarPlanillas();
  }

  cargarPlanillas(): void {
    this.apiService.listarPlanillas().subscribe({
      next: (lista) => this.planillas.set(lista || [])
    });
  }

  cargarPerfiles(): void {
    this.perfilApi.listarPerfiles().subscribe({
      next: (lista) => this.perfiles.set(lista || []),
      error: (err) => this.mensajeError.set(err.error?.message || 'No cuenta con permisos para consultar esta sección.')
    });
  }

  cargarGrupos(): void {
    this.perfilApi.listarGrupos().subscribe({
      next: (lista) => this.grupos.set(lista || [])
    });
  }

  cambiarPestana(nueva: 'USUARIOS' | 'GRUPOS' | 'PLANILLAS'): void {
    this.pestanaActiva.set(nueva);
    this.cerrarPanelDerecho();
  }

  abrirAccionPrincipal(): void {
    this.mensajeError.set('');
    if (this.pestanaActiva() === 'USUARIOS') {
      this.formularioPerfil().reset({ ...this.ESTADO_INICIAL });
      this.verClaveNuevo.set(false);
      this.panelDerecho.set('NUEVO_USUARIO');
    } else if (this.pestanaActiva() === 'PLANILLAS') {
      this.editandoPlanillaId.set(null);
      this.formPlanillaRazon = '';
      this.formPlanillaRuc = '';
      this.formPlanillaDireccion = '';
      this.panelDerecho.set('FORM_PLANILLA');
    } else {
      this.cancelarEdicionGrupo();
      this.panelDerecho.set('FORM_GRUPO');
    }
  }

  iniciarEdicionPlanilla(p: EmpresaPlanilla): void {
    this.editandoPlanillaId.set(p.planillaId || null);
    this.formPlanillaRazon = p.razonSocial || '';
    this.formPlanillaRuc = p.ruc || '';
    this.formPlanillaDireccion = p.direccion || '';
    this.panelDerecho.set('FORM_PLANILLA');
  }

  guardarPlanilla(): void {
    const razon = this.formPlanillaRazon.trim();
    if (!razon) {
      this.mensajeError.set('Ingrese la razón social de la empresa / planilla.');
      return;
    }

    this.guardandoPlanilla.set(true);
    this.mensajeError.set('');
    const payload: EmpresaPlanilla = {
      razonSocial: razon,
      ruc: this.formPlanillaRuc.trim() || null,
      direccion: this.formPlanillaDireccion.trim() || null
    };

    const id = this.editandoPlanillaId();
    const obs = id ? this.apiService.actualizarPlanilla(id, payload) : this.apiService.crearPlanilla(payload);
    obs.subscribe({
      next: () => {
        this.guardandoPlanilla.set(false);
        this.mensajeExito.set(id ? 'Empresa / planilla actualizada.' : 'Nueva empresa / planilla registrada.');
        this.cerrarPanelDerecho();
        this.cargarPlanillas();
      },
      error: (err) => {
        this.guardandoPlanilla.set(false);
        this.mensajeError.set(err.error?.message || 'No se pudo guardar la planilla.');
      }
    });
  }

  eliminarPlanilla(p: EmpresaPlanilla): void {
    if (!p.planillaId || !confirm(`¿Desactivar la planilla "${p.razonSocial}"?`)) return;
    this.apiService.eliminarPlanilla(p.planillaId).subscribe({
      next: () => {
        this.mensajeExito.set(`Planilla "${p.razonSocial}" desactivada.`);
        this.cargarPlanillas();
      },
      error: (err) => this.mensajeError.set(err.error?.message || 'No se pudo desactivar la planilla.')
    });
  }

  cerrarPanelDerecho(): void {
    this.panelDerecho.set('CERRADO');
    this.usuarioParaCambioClave.set(null);
    this.editandoGrupoId.set(null);
    this.errorModalClave.set('');
  }

  obtenerIniciales(nombre?: string): string {
    if (!nombre) return 'US';
    const partes = nombre.trim().split(/\s+/);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[1][0]).toUpperCase();
  }

  evaluarRequisitosClave(pwd: string): {
    largo: boolean;
    mayuscula: boolean;
    numero: boolean;
    simbolo: boolean;
    puntaje: number;
  } {
    const val = pwd || '';
    const largo = val.length >= 8;
    const mayuscula = /[A-Z]/.test(val);
    const numero = /\d/.test(val);
    const simbolo = /[^A-Za-z0-9]/.test(val);
    const puntaje = [largo, mayuscula, numero, simbolo].filter(Boolean).length;
    return { largo, mayuscula, numero, simbolo, puntaje };
  }

  async guardarPerfil(): Promise<void> {
    this.mensajeExito.set('');
    this.mensajeError.set('');

    const success = await submit(this.formularioPerfil, async (field) => {
      const valores = field().value();
      const payload: PerfilUsuario = {
        nombreCompleto: valores.nombreCompleto,
        email: valores.email,
        password: valores.password,
        rol: this.esAdmin() ? valores.rol : 'ALUMNO',
        activo: true,
        dni: valores.dni?.trim() || undefined,
        area: valores.area?.trim() || undefined,
        planilla: valores.planilla?.trim() || undefined
      };

      try {
        await firstValueFrom(this.perfilApi.crearPerfil(payload));
        return;
      } catch (err: any) {
        const msg = err?.error?.message || 'Error al registrar usuario.';
        if (err?.status === 409) {
          return {
            kind: 'correoDuplicado',
            message: msg,
            fieldTree: field.email
          };
        }
        this.mensajeError.set(msg);
        return {
          kind: 'serverError',
          message: msg
        };
      }
    });

    if (success) {
      this.mensajeExito.set(
        this.esAdmin() ? 'Colaborador registrado exitosamente.' : 'Alumno agregado a su cartera.'
      );
      this.formularioPerfil().reset({ ...this.ESTADO_INICIAL });
      this.cerrarPanelDerecho();
      this.cargarPerfiles();
    }
  }

  cambiarEstado(usuario: PerfilUsuario, nuevoEstado: boolean): void {
    if (!usuario.perfilId) return;
    const accion = nuevoEstado ? 'reactivar' : 'dar de baja';
    if (!confirm(`¿Confirmar ${accion} a ${usuario.nombreCompleto}?`)) return;

    this.mensajeExito.set('');
    this.mensajeError.set('');

    this.perfilApi.cambiarEstadoPerfil(usuario.perfilId, nuevoEstado).subscribe({
      next: () => {
        this.mensajeExito.set(
          nuevoEstado
            ? `Acceso reactivado para ${usuario.nombreCompleto}.`
            : `Cuenta de ${usuario.nombreCompleto} dada de baja.`
        );
        this.cargarPerfiles();
      },
      error: (err) => this.mensajeError.set(err.error?.message || 'No se pudo actualizar el estado del usuario.')
    });
  }

  // ==========================================
  // PANEL DERECHO: CAMBIO DE CONTRASEÑA
  // ==========================================
  abrirModalCambioClave(usuario: PerfilUsuario): void {
    this.usuarioParaCambioClave.set(usuario);
    this.nuevaClaveUsuarioInput.set('');
    this.confirmarClaveUsuarioInput = '';
    this.verClaveCambio.set(false);
    this.errorModalClave.set('');
    this.panelDerecho.set('CAMBIAR_CLAVE');
  }

  confirmarCambioClaveUsuario(): void {
    const objetivo = this.usuarioParaCambioClave();
    if (!objetivo?.perfilId) return;

    const nueva = this.nuevaClaveUsuarioInput();
    this.errorModalClave.set('');
    if (!nueva.trim()) {
      this.errorModalClave.set('Ingrese la nueva contraseña.');
      return;
    }
    if (nueva !== this.confirmarClaveUsuarioInput) {
      this.errorModalClave.set('Las contraseñas no coinciden.');
      return;
    }

    this.guardandoClaveUsuario.set(true);
    this.perfilApi.cambiarPasswordUsuario(objetivo.perfilId, nueva).subscribe({
      next: () => {
        this.guardandoClaveUsuario.set(false);
        this.cerrarPanelDerecho();
        this.mensajeExito.set(`Contraseña actualizada correctamente para ${objetivo.nombreCompleto}.`);
      },
      error: (err) => {
        this.guardandoClaveUsuario.set(false);
        this.errorModalClave.set(
          err.error?.message || 'Cumpla los 4 requisitos de seguridad: 8+ caracteres, mayúscula, número y símbolo.'
        );
      }
    });
  }

  // ==========================================
  // GRUPOS REUTILIZABLES
  // ==========================================
  estaAlumnoEnSeleccion(perfilId?: number): boolean {
    return !!perfilId && this.alumnosSeleccionadosIds().includes(perfilId);
  }

  alternarAlumnoEnGrupo(perfilId?: number): void {
    if (!perfilId) return;
    this.alumnosSeleccionadosIds.update((actual) =>
      actual.includes(perfilId) ? actual.filter((id) => id !== perfilId) : [...actual, perfilId]
    );
  }

  seleccionarTodosVisibles(): void {
    const idsVisibles = this.alumnosDisponiblesParaGrupo()
      .map((a) => a.perfilId!)
      .filter(Boolean);
    this.alumnosSeleccionadosIds.update((actual) => Array.from(new Set([...actual, ...idsVisibles])));
  }

  limpiarSeleccionGrupo(): void {
    this.alumnosSeleccionadosIds.set([]);
  }

  iniciarEdicionGrupo(g: GrupoEstudio): void {
    this.editandoGrupoId.set(g.grupoId);
    this.nombreGrupoInput = g.nombre;
    this.descripcionGrupoInput = g.descripcion || '';
    this.alumnosSeleccionadosIds.set((g.alumnos || []).map((a) => a.perfilId));
    this.pestanaActiva.set('GRUPOS');
    this.panelDerecho.set('FORM_GRUPO');
  }

  cancelarEdicionGrupo(): void {
    this.editandoGrupoId.set(null);
    this.nombreGrupoInput = '';
    this.descripcionGrupoInput = '';
    this.busquedaAlumnoGrupo.set('');
    this.alumnosSeleccionadosIds.set([]);
  }

  guardarGrupo(): void {
    this.mensajeError.set('');
    this.mensajeExito.set('');

    if (!this.nombreGrupoInput.trim()) {
      this.mensajeError.set('Ingrese un nombre para el grupo.');
      return;
    }
    if (this.alumnosSeleccionadosIds().length === 0) {
      this.mensajeError.set('Seleccione al menos un alumno para el grupo.');
      return;
    }

    const payload: GrupoRequest = {
      nombre: this.nombreGrupoInput.trim(),
      descripcion: this.descripcionGrupoInput.trim(),
      alumnoIds: this.alumnosSeleccionadosIds()
    };

    this.guardandoGrupo.set(true);
    const idEdicion = this.editandoGrupoId();
    const obs = idEdicion
      ? this.perfilApi.actualizarGrupo(idEdicion, payload)
      : this.perfilApi.crearGrupo(payload);

    obs.subscribe({
      next: () => {
        this.guardandoGrupo.set(false);
        this.mensajeExito.set(
          idEdicion
            ? `Grupo "${payload.nombre}" actualizado.`
            : `Grupo reutilizable "${payload.nombre}" creado con ${payload.alumnoIds.length} alumno(s).`
        );
        this.cerrarPanelDerecho();
        this.cargarGrupos();
        this.cargarPerfiles();
      },
      error: (err) => {
        this.guardandoGrupo.set(false);
        this.mensajeError.set(err.error?.message || 'No se pudo guardar el grupo.');
      }
    });
  }

  eliminarGrupo(g: GrupoEstudio): void {
    if (!confirm(`¿Eliminar el grupo "${g.nombre}"?`)) return;
    this.perfilApi.eliminarGrupo(g.grupoId).subscribe({
      next: () => {
        this.mensajeExito.set(`Grupo "${g.nombre}" eliminado.`);
        if (this.editandoGrupoId() === g.grupoId) {
          this.cerrarPanelDerecho();
        }
        this.cargarGrupos();
        this.cargarPerfiles();
      },
      error: (err) => this.mensajeError.set(err.error?.message || 'No se pudo eliminar el grupo.')
    });
  }
}
