# Fundamentos de Retre Games

Qué es el juego, cómo funciona un reto, cómo se ve y con qué se construye. Referencia técnica: Continuum (repositorio `Timeline-ES`), ya publicado en la App Store.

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
| Tiradas | En todos los minijuegos: una de prueba, que no cuenta, y tres de verdad. Vale la mejor. Excepción: en Guerra de Azoteas son cinco y se suman, como pidió el titular | Se aprende sin castigo y un mal tiro no te hunde |
| Intentos | Uno por persona, con todas sus tiradas; aparte, modo práctica libre | Repetir hasta clavarlo mata la gracia |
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
| Puntería | Puntos | Tiro a la diana en la barriga, petanca, tirachinas |
| Velocidad | Tiempo | Desenrollar el papel sin romperlo |
| Memoria | Aciertos seguidos | Repetir una canción que crece, al xilófono |
| Oído | Puntos | Afinar la nota que canta un gallo |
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
- **Cada decisión, su propio mando.** Lo que en la realidad se decide por separado no se junta en un gesto, y cada valor se
  queda puesto hasta que se cambia.
- **Se puede aprender.** Cada fallo dice cuánto y hacia dónde, y hay ocasión de corregir. Nada de azar oculto.
- **Cada ventaja tiene su coste.** Por ejemplo, más fuerza da un tiro más tenso, pero tiembla más el brazo.
- **Los tests comprueban la física:** que coincide con la teoría, que cada factor actúa hacia donde debe y que con
  cualquier semilla se puede llegar a la puntuación máxima o rozarla.

**Tiro al Barrigón** (versión 7):

| Factor | Cómo actúa |
| --- | --- |
| Mandos | Tres, independientes: arrastrar por la escena apunta, la barra izquierda cambia la altura y la derecha tensa. Al soltarla, dispara |
| Fuerza | El arco es un muelle: la velocidad de salida es proporcional a lo que se tensa, hasta 15 m/s. Va de medio en medio por ciento y vale la que marca el dedo al soltar. Volver arriba la cancela |
| Inclinación y giro | De −3 a 35 grados y hasta 14 a cada lado, de décima en décima |
| Altura del arco | De 1,3 m, agachado, a 1,9 m, de pie. El tiro sube o baja lo mismo que el arco |
| Gravedad | 9,81 m/s² |
| Aire | Freno proporcional al cuadrado de la velocidad. De lado empuja más, por las plumas |
| Viento | De lado, durante todo el vuelo. De 1 a 4 m/s. Sopla más arriba que a ras de suelo, y una flecha lenta lo sufre más |
| Flecha | Las plumas la enderezan como a una veleta: cae con la curva y la punta baja con ella |
| Distancia | De 7,5 a 12 metros |
| Pulso | El brazo deriva despacio y tiembla si se aguanta: a tope, desde los dos segundos. Con menos fuerza o agachado, menos |
| Diana | El ombligo vale de 100, en el borde, a 150, en el mismo centro; alrededor, de 10 a 99 según lo cerca que quede. Fuera de la diana, cero. Se mide en el punto exacto donde toca la ventosa |

Cada reto sortea una distancia y un viento, iguales para todos y para sus cuatro flechas: la de prueba y las tres que
cuentan. Con condiciones distintas, la mejor tirada sería casi siempre la más fácil. Tras cada tiro se ve el vuelo de lado y
cuántos centímetros se ha desviado y hacia dónde, y los mandos guardan la marca del tiro anterior para poder corregir. La
puntería solo enseña el principio del vuelo y sin viento: el resto lo calcula quien juega.

**Petanca de Jubilados** (versión 2):

| Factor | Cómo actúa |
| --- | --- |
| Mandos | Tres, independientes: arrastrar por la escena apunta, la barra izquierda da retroceso y la derecha, fuerza. Al soltarla, lanza |
| Fuerza | De 2 a 9 m/s de salida |
| Inclinación y giro | De 5 a 75 grados y hasta 14 a cada lado. Rasa rueda mucho; bombeada bota y se para antes |
| Retroceso | Golpe de muñeca que hace girar la bola al revés y la frena al caer |
| Bote y rodadura | La bola bota, patina hasta que su giro se acompasa con el avance y entonces rueda hasta pararse |
| Suelo | Tierra dura, gravilla o arena: cambia cuánto bota, cuánto agarra y cuánto rueda |
| Caída del terreno | De 0,5 a 2 % hacia un lado. Se nota más rodando que por el aire |
| Boliche | De 6 a 9,5 metros. Se mueve si la bola le pega, y se mide donde acabe. Rueda casi como la bola y se escapa de ella: pasarse de fuerza no lo arrastra |
| Pista | 4 × 15 metros, con tablas. Si van bajas la devuelven; si la bola sale, cero |
| Pulso | Empeora con la fuerza y con la espera |
| Puntos | 100 pegada al boliche y 0 a dos metros |

Bola de 7,5 cm y boliche de 3 cm, dentro de medidas reales. No hay medidas publicadas de cuánto bota o rueda una bola
en cada suelo: esos valores son plausibles, ajustados para que se comporte de forma creíble, no medidos. Un toque mientras rueda la bola acelera lo que queda.

**Guerra de Azoteas** (versión 2), el tirachinas:

| Factor | Cómo actúa |
| --- | --- |
| Mandos | Dos: arrastrar por la escena apunta y la barra tensa la goma. Al soltarla, dispara |
| Fuerza | La goma es un muelle: de 6 a 26 m/s, según lo que se estira |
| Inclinación y giro | De −8 a 32 grados y hasta 16 a cada lado, de décima en décima |
| China | De barro, 16 mm y 4,5 g, con gravedad, freno del aire y viento de lado de 1 a 4 m/s |
| Globos | Siete colgados de tres cuerdas, a 6, 8 y 10 metros. Se mecen como péndulos. De 10 a 50 puntos: cuanto más lejos y pequeños, más. El valor va escrito |
| El vecino | Pasea detrás del murete, a 11,5 metros, con un globo de 40 puntos en cada mano |
| Ropa tendida | Para la china. Lo de detrás hay que buscarlo por encima, por el lado o esperando |
| Carambola | La china pierde un 30 % de velocidad en cada globo y sigue. Cada uno de más, 20 puntos |
| Pulso | Deriva más cuanto más se tensa, y cerca del tope se dispara: la china va recta, pero cuesta sujetarla. Tiembla a partir de los tres segundos |
| Turnos | Cinco y se suman. Lo reventado no vuelve y la última vale el doble: hay que decidir qué se guarda. Máximo, 300 |

El reloj de los globos es el mismo con el que se calcula el tiro, y el instante de cada disparo va en la jugada: por eso se
puede repetir la partida exacta. Si fallas, el vecino te tira un globo a la pantalla; es una broma y no quita puntos.

**La Cabra Maestra** (versión 2), el xilófono de memoria:

| Factor | Cómo actúa |
| --- | --- |
| Láminas | Ocho, de Do5 a Do6, afinadas de verdad. Cada una lleva su nombre, su color y su largo |
| Canción | Dieciocho notas de una melodía popular o de dominio público, con su ritmo. Hay trece y no se repiten en una partida |
| Vueltas | Suenan tres notas nuevas y se toca todo desde el principio: 3, 6, 9… hasta 18 |
| Fallo | El primero acaba la canción, igual que siete segundos sin tocar. Se enseña la nota que era y suena |
| Puntos | 5 por nota seguida y hasta 10 más por el compás. Máximo, 100 |
| Compás | Cuenta la proporción entre notas, no la velocidad: cada cual toca al ritmo que quiera. Hasta un 10 % de error no resta y con un 60 % la nota no suma. Al acabar se señala en rojo la que más se fue |
| Sonido | Un xilófono de verdad, grabado. Repetir una lámina corta su vibración anterior |

La de prueba tiene seis notas. Recordar siempre vale más que el ritmo: el compás desempata. Como suena algo nuevo en cada vuelta,
una captura de pantalla no sirve. Sin sonido se puede jugar mirando qué lámina se enciende.

**Soltar un Gallo** (versión 1), el de afinar:

| Factor | Cómo actúa |
| --- | --- |
| Nota | Una altura cualquiera entre Do4 y Do6, casi nunca una tecla exacta del piano. Cada una, lejos de la anterior |
| Mando | Se arrastra: arriba, más agudo. Deprisa recorre la escala; despacio afina a la centésima de semitono. Se empieza siempre lejos |
| Cables | Dibujan la onda del tono propio, más apretada cuanto más aguda. La del gallo no se ve hasta el final |
| Voz | Un tono casi puro, con dos armónicos suaves. La misma para los dos y con el volumen compensado: solo cambia la altura |
| Hercios | Los del tono propio, en grande y en directo, con dos decimales. Los del gallo no se ven hasta el final, con la diferencia |
| Al soltar | El tono sigue seis segundos, para compararlo con el que se recuerda |
| Sonido dormido | Si el iPhone calla la app, el tiempo se para hasta el siguiente toque |
| Tiempo | 25 segundos, que se paran mientras canta el gallo. Al acabarse, vale el tono que haya |
| Repetir | Dos veces por nota, y cada una resta 10 puntos |
| Puntos | Según el error en semitonos: hasta 0,05 cuenta como clavada, medio semitono son 82, uno son 65 y dos, 37. A seis, nada |

Al acabar suenan la nota del gallo, la tuya y las dos juntas: si no casan, se oye cómo tiemblan. La ficha dice cuánto te has ido y
hacia dónde. Es el único que no se puede jugar sin sonido: al empezar se pone, y suena aunque el iPhone esté en silencio.

### Sonido

Las láminas del xilófono son grabaciones de [VSCO 2 CE](https://github.com/sgossner/VSCO-2-CE) (CC0) y el balido, de
[PDSounds](https://commons.wikimedia.org/wiki/File:Herd_of_goats_bleating.ogg) (dominio público): se pueden usar sin permiso ni
mención, también en las tiendas. Están en `src/sonidos/`, y mientras cargan suenan otras calculadas. Todo lo demás se calcula en
el momento. Un sonido nuevo tiene que ser libre de derechos y apuntarse aquí.

### Estilo visual

Elegido por el titular: **cuento pintado**, gouache de tonos cálidos al estilo de una película de animación clásica.
**Es el estilo de todos los minijuegos**, los de ahora y los que vengan.

- **Fondos bucólicos y casi vacíos:** cielo, montes lejanos, prado y solo lo que el juego necesita. Sin edificios, mirones
  ni adornos. El único personaje es el que juega.
- **Cada minijuego, en su lugar.** El barrigón, en la pradera; la petanca, en una pista de tierra en medio del campo; el
  tirachinas, en una azotea abierta a los montes; el xilófono, sobre una tarima en el prado; el gallo, en su montón de paja al
  amanecer.
- Todo lo que sale en una escena tiene **el mismo trazo y los mismos colores**, los de la ilustración original, y va en láminas (carpeta `arte/` de cada minijuego).
  Mezclar dibujos de distinto origen es lo que hacía que no convenciera.
- Tinta marrón sobre papel crema, teja para lo principal y dorado para lo que destaca. Los colores están en
  `src/estilos.css` y los minijuegos usan los mismos.
- **La interfaz también está pintada.** Papel para lo que se lee, tablones de madera para los encabezados y tablas de
  color para los botones. Son láminas de `src/arte/`, sacadas de la madera y el grano de la misma ilustración, con la
  sombra ya pintada: nada de rectángulos lisos ni sombras de sistema. Un minijuego nuevo usa las clases `retal` y `etiqueta`.
- **Las partidas comparten tablero** (`src/nucleo/escena.ts`): marcador, tiradas, barras, lecturas, globo y ayuda.
- **En la portada, solo el paisaje y el título.** Los personajes salen en su juego y en el resultado de su partida.
- Una sola letra, Playpen Sans (licencia libre, en `src/arte/letra/`), también dentro de los juegos.
- Las preguntas y avisos son de la app, en papel o madera; nunca las ventanas del navegador.
- El movimiento lo ponen el viento, la barriga y las caras; la cámara no corta y el tiempo solo se frena un
  instante cuando revienta un globo.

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
| Minijuegos | Física propia. Láminas ilustradas, pintadas con WebGL y lienzo 2D, sin librerías | Nuevo: las reglas van separadas del dibujo para poder repetir la partida en el servidor |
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

Ya decidido: identificador `com.retregames.app`, ranking semanal que vuelve a cero los lunes y unos siete minijuegos para
lanzar.
