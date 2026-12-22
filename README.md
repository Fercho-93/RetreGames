# Retre Games

Minijuegos de un par de minutos para retar a tus amigos.

**Probar:** https://fercho-93.github.io/RetreGames/ (en iPhone: Safari → Compartir → Añadir a pantalla de inicio)

Qué es y cómo se construye: [docs/FUNDAMENTOS.md](docs/FUNDAMENTOS.md).

```
npm install
npm run dev     # en local
npm test        # reglas de los minijuegos y de los retos
npm run build   # comprueba tipos y compila en dist/
```

Cada cambio en `main` se prueba, se compila y se publica solo en Pages.

## Añadir un minijuego

1. Carpeta en `src/minijuegos/<id>/` que cumpla `Minijuego` (`src/nucleo/contrato.ts`).
2. Las reglas, en un archivo puro (sin pantalla ni reloj): misma semilla y mismas jugadas, mismos puntos.
3. Añadirlo a `src/minijuegos/index.ts` y cubrir sus reglas en `tests/`.
