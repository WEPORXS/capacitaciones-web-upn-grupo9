import { Component, ElementRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../../../core/services/api.service';
import { EmpresaPlanilla } from '../../../../core/models/api.models';
import { AsistenciaApiService } from '../../services/asistencia-api.service';
import { AsistenciaRegistro, ValidarDniResponse } from '../../models/asistencia.models';
import { AvisoPrivacidadModal } from '../../../../shared/components/aviso-privacidad-modal/aviso-privacidad-modal';

const STORAGE_DNI_KEY = 'shohin_asistencia_dni';

@Component({
  selector: 'app-asistencia-registrar',
  standalone: true,
  imports: [CommonModule, FormsModule, AvisoPrivacidadModal],
  templateUrl: './asistencia-registrar.html',
  styleUrl: './asistencia-registrar.css'
})
export class AsistenciaRegistrar implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly apiService = inject(ApiService);
  private readonly asistenciaApi = inject(AsistenciaApiService);

  @ViewChild('firmaCanvas') firmaCanvasRef?: ElementRef<HTMLCanvasElement>;

  planillasCatalogo = signal<EmpresaPlanilla[]>([]);

  codigoInput = signal('');
  dniInput = signal('');
  nombreInput = signal('');
  areaInput = signal('');
  planillaInput = signal('');
  recordarDni = signal(true);

  sesionInfo = signal<ValidarDniResponse | null>(null);
  cargandoSesion = signal(false);
  validandoDni = signal(false);
  enviando = signal(false);
  errorMsg = signal('');
  registroExitoso = signal<AsistenciaRegistro | null>(null);
  modalPrivacidadAbierto = signal(false);

  // Estado del pad de firma táctil
  tieneTrazo = signal(false);
  private dibujando = false;

  ngOnInit(): void {
    this.apiService.listarPlanillasPublico().subscribe({
      next: (lista) => this.planillasCatalogo.set(lista || [])
    });
    const cod = this.route.snapshot.queryParamMap.get('codigo')?.trim() || '';
    const dniGuardado = localStorage.getItem(STORAGE_DNI_KEY) || '';
    if (dniGuardado) {
      this.dniInput.set(dniGuardado);
    }
    if (cod) {
      this.codigoInput.set(cod);
      this.consultarSesion(cod, dniGuardado || undefined);
    }
  }

  consultarSesion(codigo?: string, dni?: string): void {
    const cod = (codigo ?? this.codigoInput()).trim();
    if (!cod) {
      this.errorMsg.set('Ingrese el código de 6 dígitos proyectado por el instructor.');
      return;
    }

    this.cargandoSesion.set(true);
    this.errorMsg.set('');
    this.asistenciaApi.validarPublico(cod, dni).subscribe({
      next: (res) => {
        this.cargandoSesion.set(false);
        this.sesionInfo.set(res);
      },
      error: (err) => {
        this.cargandoSesion.set(false);
        this.sesionInfo.set(null);
        this.errorMsg.set(err.error?.message || 'Código de asistencia no encontrado.');
      }
    });
  }

  buscarMiDni(): void {
    const cod = this.codigoInput().trim();
    const dni = this.dniInput().trim();
    if (!cod || dni.length < 6) {
      this.errorMsg.set('Ingrese un DNI válido (mínimo 6 dígitos).');
      return;
    }

    this.validandoDni.set(true);
    this.errorMsg.set('');
    this.asistenciaApi.validarPublico(cod, dni).subscribe({
      next: (res) => {
        this.validandoDni.set(false);
        this.sesionInfo.set(res);
        if (res.area && !this.areaInput()) {
          this.areaInput.set(res.area);
        }
        if (res.planilla && !this.planillaInput()) {
          this.planillaInput.set(res.planilla);
        }
      },
      error: (err) => {
        this.validandoDni.set(false);
        this.errorMsg.set(err.error?.message || 'No se pudo validar el DNI.');
      }
    });
  }

  cambiarPersona(): void {
    localStorage.removeItem(STORAGE_DNI_KEY);
    this.dniInput.set('');
    this.nombreInput.set('');
    this.areaInput.set('');
    this.planillaInput.set('');
    this.registroExitoso.set(null);
    this.limpiarFirma();
    const cod = this.codigoInput().trim();
    if (cod) {
      this.consultarSesion(cod);
    }
  }

  // ===== PAD DE FIRMA CON EL DEDO / MOUSE =====
  iniciarTrazo(event: PointerEvent): void {
    const canvas = this.firmaCanvasRef?.nativeElement;
    if (!canvas) return;
    canvas.setPointerCapture(event.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pt = this.puntoCanvas(canvas, event);
    this.dibujando = true;
    this.tieneTrazo.set(true);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  }

  moverTrazo(event: PointerEvent): void {
    if (!this.dibujando) return;
    const canvas = this.firmaCanvasRef?.nativeElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const pt = this.puntoCanvas(canvas, event);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }

  terminarTrazo(event: PointerEvent): void {
    if (!this.dibujando) return;
    this.dibujando = false;
    this.firmaCanvasRef?.nativeElement?.releasePointerCapture?.(event.pointerId);
  }

  limpiarFirma(): void {
    const canvas = this.firmaCanvasRef?.nativeElement;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    this.tieneTrazo.set(false);
  }

  private puntoCanvas(canvas: HTMLCanvasElement, event: PointerEvent): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY
    };
  }

  confirmarAsistencia(): void {
    const info = this.sesionInfo();
    const cod = this.codigoInput().trim();
    const dni = this.dniInput().trim();

    if (!cod || !info?.sesionAbierta) {
      this.errorMsg.set('Esta sesión de asistencia no está abierta.');
      return;
    }
    if (dni.length < 6) {
      this.errorMsg.set('Ingrese su número de DNI.');
      return;
    }
    if (!info.encontradoEnPlanilla && !this.nombreInput().trim()) {
      this.errorMsg.set('Ingrese su nombre completo para completar el registro.');
      return;
    }
    if (!this.tieneTrazo()) {
      this.errorMsg.set('Por favor realice su firma con el dedo dentro del recuadro.');
      return;
    }

    const firmaBase64 = this.firmaCanvasRef?.nativeElement?.toDataURL('image/png') || null;
    this.enviando.set(true);
    this.errorMsg.set('');

    this.asistenciaApi
      .registrarPublico({
        codigo: cod,
        dni,
        nombreCompleto: this.nombreInput().trim() || undefined,
        area: this.areaInput().trim() || undefined,
        planilla: this.planillaInput().trim() || undefined,
        firmaBase64
      })
      .subscribe({
        next: (reg) => {
          this.enviando.set(false);
          if (this.recordarDni()) {
            localStorage.setItem(STORAGE_DNI_KEY, dni);
          } else {
            localStorage.removeItem(STORAGE_DNI_KEY);
          }
          this.registroExitoso.set(reg);
        },
        error: (err) => {
          this.enviando.set(false);
          this.errorMsg.set(err.error?.message || 'No se pudo registrar su asistencia.');
        }
      });
  }
}
