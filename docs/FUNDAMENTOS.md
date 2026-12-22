# Fundamentos de Retre Games

Qué es el juego, cómo funciona un reto y con qué se construye. El diseño visual y el tono se deciden
después. Referencia técnica: Continuum (repositorio `Timeline-ES`), ya publicado en la App Store.

Estado: aprobado por el titular el 22 de diciembre de 2026. **De momento no se publica en ninguna tienda:** se desarrolla
y se prueba en [GitHub Pages](https://fercho-93.github.io/RetreGames/). Lo que falta está en «Por decidir».

## Qué es

Una app de iPhone con minijuegos de pocos minutos para retar a tus amigos. Juegas, los demás juegan
el mismo reto cuando pueden y gana el mejor resultado. Android vendrá después.

Hay dos formas de competir, con los mismos minijuegos:

| | Duelos | Reto del día |
| --- | --- | --- |
| Contra quién | De 2 a 10 personas que eliges | Todos los jugadores |
| Minijuego | El que elijas | El mismo para todos, cambia cada día |
| Duración | 48 horas | Hasta medianoche, hora de Madrid |
| Resultado | Clasificación del duelo | Ranking general |

## Duelos

1. **Eliges** minijuego y rivales: un amigo, varios o un enlace para WhatsApp.
2. **Juegas** tu intento. El reto se envía al terminar.
3. **Reciben un aviso** y cada uno juega a su ritmo.
4. **Se cierra** cuando han jugado todos o vence el plazo, y sale la clasificación.
5. **Revancha** con un toque: mismos rivales, reto nuevo.

El uno contra uno es un duelo de dos personas. No hay dos sistemas.

### Reglas

| Regla | Decisión | Por qué |
| --- | --- | --- |
| Condiciones | Las mismas para todos (misma semilla) | Si no, gana la suerte |
| Intentos | Uno por persona; aparte, modo práctica libre | Repetir hasta clavarlo mata la gracia |
| Salirse a mitad | El intento cuenta con lo conseguido hasta ahí | Evita salir para repetir |
| Marca a batir (el mejor resultado hasta ahora y de quién es) | Visible antes de jugar | Es lo que pica |
| Plazo | 48 horas; quien no juega queda como «no presentado» | Un grupo no puede esperar siempre a uno |
| Tamaño | De 2 a 10 personas | Caben una pareja y una pandilla |
| Empate | Se comparte el puesto | Simple y justo |

## Reto del día y ranking general

- Cada día, un minijuego con la misma semilla para todos y **un solo intento** que cuenta.
- Al terminar se ve tu puesto, los mejores del día y dónde quedas entre tus amigos. El puesto se da también en
  porcentaje («entre el 12 % mejor»): dice más que «puesto 4.318».
- **Ranking semanal:** suma los puntos según el puesto de cada día y vuelve a cero cada lunes, para que quien llegue nuevo
  tenga opciones.
- No hace falta tener amigos en la app: da algo que hacer desde el primer día.
- Aquí las trampas importan más que en un duelo. Un resultado dudoso no entra en el ranking hasta revisarlo.

## Qué aprender de playus

Es la referencia del titular: [playus en la App Store](https://apps.apple.com/es/app/playus-minijuegos-arena/id6754755269).
Un minijuego diario de un minuto para tu grupo, con puntos por temporadas. En España tiene un 4,7 con unas 29.700
valoraciones (22 de diciembre de 2026). Según su ficha y una muestra de sus reseñas:

| Lo que dicen | Qué hacemos |
| --- | --- |
| Engancha competir a diario unos minutos con amigos y familia | Reto del día y duelos cortos |
| Se hacen intentos ilimitados cerrando la app | El intento se abre en el servidor y queda gastado al empezar |
| Capturas de pantalla para ganar en memoria | Secuencias en movimiento, no una imagen fija |
| Anuncios largos y de apuestas; intentos extra por ver vídeos | Nunca vender ni regalar intentos |
| Quieren jugar solos, sin grupo o elegir más juegos | Ranking general, práctica libre y duelos con el juego que elijas |
| Juegos difíciles para personas daltónicas | Ningún minijuego depende solo del color |
| Alguien pide ocultar las puntuaciones para no rendirse antes | La marca se ve, por decisión del titular. Se revisa en la prueba con amigos |

Nos diferencia **retar a quien quieras, cuando quieras y al juego que elijas**, y el humor. No se copian sus minijuegos,
su nombre ni su diseño.

## Minijuegos

Todos cumplen el mismo contrato, para poder añadir uno sin tocar retos, amigos ni avisos:

- **Recibe** la semilla y la versión del minijuego.
- **Devuelve** una puntuación entera, el tiempo empleado y un resumen de la partida.
- **Declara** su nombre, su categoría, si gana la puntuación más alta o la más baja, y los límites de un
  resultado posible.

Un reto guarda la versión con la que se creó: si cambia la dificultad, los retos abiertos no se mezclan.

| Categoría | Qué mide | Ejemplo |
| --- | --- | --- |
| Puntería | Puntos | Tiro a la diana en la barriga |
| Velocidad | Tiempo | Desenrollar el papel sin romperlo |
| Memoria | Aciertos seguidos | Repetir una secuencia que crece |
| Cálculo | Aciertos en 60 segundos | Cuentas rápidas |
| Lógica | Tiempo y fallos | Un puzle corto |

Para la primera prueba con amigos bastan **tres, muy distintos entre sí**: puntería, memoria y cálculo. Prueban el
contrato con puntuación, racha y tiempo límite.

### Física y dinámica

Es lo más importante de cada minijuego, por decisión del titular: tiene que ser rigurosa y tener en cuenta todo lo que
influye en la acción real.

- **Se simula, no se finge.** Unidades reales (metros, segundos, kilos), paso de tiempo fijo y fuerzas durante todo el
  movimiento. El dibujo solo enseña lo que calcula la simulación.
- **Quien juega controla lo que controlaría de verdad** y lo ve medido: fuerza, inclinación, dirección, viento, distancia.
- **Se puede aprender.** Cada fallo dice cuánto y hacia dónde, y hay ocasión de corregir. Nada de azar oculto.
- **Cada ventaja tiene su coste.** Por ejemplo, más fuerza da un tiro más tenso, pero tiembla más el brazo.
- **Los tests comprueban la física:** que coincide con la teoría, que cada factor actúa hacia donde debe y que con
  cualquier semilla se puede conseguir la puntuación máxima.

**Tiro al Barrigón:**

| Factor | Cómo actúa |
| --- | --- |
| Fuerza | El arco es un muelle: la velocidad de salida es proporcional a lo que se tensa, hasta 18 m/s |
| Inclinación y giro | De −10 a 45 grados y hasta 15 a cada lado |
| Gravedad | 9,81 m/s², también en los saltos del barrigón |
| Aire | Freno proporcional al cuadrado de la velocidad, con masa y tamaño de un desatascador. De lado frena más |
| Flecha | Es una varilla que gira: las plumas la enderezan y el viento la orienta como a una veleta |
| Viento | De lado y a favor o en contra; se suma a la velocidad del aire durante todo el vuelo |
| Pulso | Tiembla más con la fuerza y a partir de dos segundos y medio aguantando |
| Choque | Contra la forma real del cuerpo, en movimiento. La ventosa solo pega si llega a 6 m/s o más y a menos de 60 grados de la perpendicular; si no, rebota y vale la mitad |
| Rebote | La flecha suelta choca por la punta, el palo y la cola: da tumbos, roza y rueda hasta pararse |
| Salto | El barrigón se agacha para coger impulso, sube y cae con la gravedad, y amortigua |
| Sala | Paredes, techo y váter también paran la flecha |

Son tres tandas de tres tiros con las mismas condiciones dentro de cada una.
La forma que se dibuja es la misma contra la que se choca: lo que se ve es lo que se golpea.
Los instrumentos conservan la marca del tiro anterior para poder corregir.

## Personas

- **Entrar:** invitado al abrir, sin formulario. Se elige alias y avatar. Se vincula con Apple para no perder
  la cuenta. Igual que en Continuum.
- **Amigos:** solicitud y aceptación, por alias o por enlace. Aceptar un reto por enlace propone haceros
  amigos. En Continuum no existe: allí solo hay rivales recientes y favoritos guardados en el móvil.
- **Grupos:** guardar una pandilla para retarla entera con un toque. Segunda fase.
- **Protección:** bloquear, denunciar, alias filtrados y borrar la cuenta desde la app.
- **Sin chat libre al principio.** Obliga a moderar. Para picarse, frases y reacciones ya escritas.
- **Sin leer la agenda del teléfono.** Los contactos llegan por enlace.

### Invitar por WhatsApp

- **Con la app instalada:** el enlace abre el reto directamente (enlaces universales).
- **Sin la app:** el enlace abre una página con quién reta, la marca y el botón de la App Store.

Límite de iPhone: **la App Store no le pasa a la app recién instalada qué enlace la trajo**. Solución: la página pide
volver a tocar el enlace de WhatsApp tras instalar, y muestra un código corto para escribirlo en la bienvenida.

## Avisos

| Qué pasa | A quién |
| --- | --- |
| Te retan | A cada persona retada |
| Alguien supera tu marca | A quien pierde el primer puesto |
| Quedan pocas horas | A quien no ha jugado |
| Termina el reto | A todos los participantes |
| Solicitud de amistad, o aceptada | A quien corresponda |
| Hay reto del día nuevo | A quien lo active |

En grupos no se avisa de cada partida, solo cuando pierdes el primer puesto. Los recordatorios respetan el horario
diurno y un máximo de uno al día, como en Continuum.

## Con qué se construye

| Pieza | Elección | Respecto a Continuum |
| --- | --- | --- |
| App | Capacitor, con proyecto nativo de iOS | Igual; Android sale después de la misma base |
| Código | TypeScript con Vite, por módulos | Cambia: allí es JavaScript con scripts globales |
| Minijuegos | Física propia. Dibujo en 3D con Three.js donde haga falta | Nuevo: las reglas van separadas del dibujo para poder repetir la partida en el servidor |
| Datos | Firestore, en un **proyecto de Firebase propio** | Mismo servicio, datos y límites separados |
| Reglas de juego | Cloud Functions | Cambia: ver abajo |
| Acceso | Invitado y Apple | Se reutiliza |
| Avisos | Firebase Cloud Messaging | Se reutiliza |
| Pruebas | GitHub Pages, instalada en la pantalla de inicio | Igual |
| Compilar y publicar | GitHub Actions hasta TestFlight, cuando se decida publicar | Se reutiliza; no hace falta Mac |

### Quién decide el resultado

En Continuum el móvil escribe en la base de datos y las reglas de Firestore validan: son casi 2.000 líneas. Aquí
las **Cloud Functions** crean el reto, abren el intento, reciben el resultado y lo cierran. El móvil solo lee. Así
los minijuegos nuevos no complican las reglas.

El servidor da la semilla al empezar, admite un solo intento y rechaza resultados imposibles por puntos o por
tiempo. Entre amigos basta. Para el ranking general, además, se guarda el resumen de la partida, se comprueba que el
servidor obtiene los mismos puntos cuando el minijuego lo permita y se pueden retirar resultados. Ninguna de estas medidas
es una garantía total.

### Datos principales

| Colección | Contenido |
| --- | --- |
| `users/{uid}` | Alias y avatar públicos |
| `users/{uid}/private/...` | Ajustes, tokens de avisos y bloqueos |
| `usernames/{alias}` | Reserva del alias único |
| `friendships/{uidA_uidB}` | Las dos personas, quién lo pidió y el estado |
| `challenges/{id}` | Minijuego, versión, semilla, participantes, plazo y estado |
| `challenges/{id}/attempts/{uid}` | Inicio, fin, puntuación y resumen |
| `daily/{fecha}` | Minijuego, versión y semilla del día |
| `daily/{fecha}/scores/{uid}` | Intento, puntuación y puesto |
| `weekly/{semana}/scores/{uid}` | Puntos acumulados de la semana |

## Requisitos de la App Store desde el primer día

- Entrar como invitado, acceso con Apple y borrado de cuenta dentro de la app.
- Bloqueo, denuncia y filtro de alias, porque los usuarios se ven entre sí.
- Política de privacidad, soporte y clasificación por edades acorde con el humor.
- Que funcione como app de verdad: avisos, vibración y pantallas pensadas para el móvil.
- El revisor tiene que poder probar un reto sin conocer a nadie: hace falta un rival de demostración.

## Orden de trabajo

1. **Base:** proyecto, navegación, contrato de minijuegos y Tiro al Barrigón, en Pages. El reto viaja entero en el
   enlace: sirve para probar, pero se puede falsificar y cada uno tiene que devolver su resultado.
2. **Reto completo:** Firebase, invitado, crear, jugar y resultado, de 2 a 10 personas.
3. **Amigos:** solicitudes, lista, retar desde la app, bloquear y denunciar.
4. **Reto del día:** ranking general y semanal.
5. **iPhone:** app nativa con Capacitor, enlaces universales y avisos. Solo cuando el titular decida publicar.
6. **Contenido:** los minijuegos con su diseño y su humor. Con reto diario, tres se repiten enseguida: para lanzar hacen
   falta al menos siete.
7. **Lanzamiento:** acceso con Apple, borrado de cuenta, textos legales, ficha y revisión.

La prueba que decide si seguir es el final de la fase 2: un grupo de amigos retándose una semana desde sus iPhone.

## Por decidir

1. Dominio para los enlaces de invitación.
2. Muestra jugable en `/prueba/`, aparte del juego, con un solo gesto y el estilo elegido por el titular: cuento pintado,
   gouache de tonos cálidos. El personaje, el paisaje y el arco son láminas de una misma ilustración (`src/prueba/arte/`).
   Si el titular la aprueba, sustituye al Barrigón en 3D y su estilo pasa a toda la app; si no, se borra.

Ya decidido: identificador `com.retregames.app`, ranking semanal que vuelve a cero los lunes y unos siete minijuegos para
lanzar.
