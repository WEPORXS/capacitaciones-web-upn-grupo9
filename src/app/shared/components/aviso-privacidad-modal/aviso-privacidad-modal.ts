import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-aviso-privacidad-modal',
  standalone: true,
  templateUrl: './aviso-privacidad-modal.html',
  styleUrl: './aviso-privacidad-modal.css'
})
export class AvisoPrivacidadModal {
  @Input() abierto = false;
  @Output() cerrar = new EventEmitter<void>();

  // Datos editables en un solo lugar para adaptar a tu empresa cuando lo necesites
  readonly nombreEmpresa = 'SHOHÍN S.A.';
  readonly correoContacto = 'privacidad@shohin.com.pe';
  readonly ultimaActualizacion = 'Diciembre 2026';

  cerrarModal(): void {
    this.cerrar.emit();
  }
}
