/** Lo que cumple todo minijuego. Retos, ranking y avisos solo conocen esto. */
export interface Minijuego {
  id: string;
  /** Sube cuando cambia algo que altera los puntos: los retos abiertos no mezclan versiones. */
  version: number;
  nombre: string;
  /** Para la portada: cabe debajo de su dibujo. */
  corto: string;
  categoria: 'Puntería' | 'Pulso' | 'Velocidad' | 'Memoria' | 'Oído' | 'Cálculo' | 'Lógica';
  /** Lo único que se lee antes de jugar: ocho palabras como mucho. */
  frase: string;
  /** Para quien pulsa la «?»: tres líneas cortas. */
  instrucciones: string[];
  puntosMaximos: number;
  /** Carga lo que pese. Hay que esperarla antes de `jugar`; se puede llamar varias veces. */
  preparar?(): Promise<unknown>;
  /** Empieza la partida dentro de `caja`. Al terminar llama a `alTerminar` una sola vez. */
  jugar(caja: HTMLElement, opciones: OpcionesPartida): Partida;
}

export interface OpcionesPartida {
  semilla: number;
  /** Resultado que hay que superar, si lo hay. */
  marca?: Marca;
  /** Se llama tras cada jugada: si se cierra la app, el intento vale lo conseguido hasta aquí. */
  alAvanzar(parcial: Resultado): void;
  alTerminar(resultado: Resultado): void;
}

export interface Partida {
  /** Corta la partida y libera todo. No llama a `alTerminar`. */
  cerrar(): void;
}

export interface Resultado {
  puntos: number;
  /** Jugadas en bruto: con la semilla, permiten recalcular los puntos fuera del móvil. */
  jugadas: number[][];
}

export interface Marca {
  id: string;
  nombre: string;
  puntos: number;
}
