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
| Tiradas | En todos los minijuegos: una de prueba, que no cuenta, y tres de verdad. Vale la mejor. Se suman, en vez de quedarse con la mejor, en el tirachinas (cinco, como pidió el titular), el xilófono, Escanciar, La Romana, El Zahorí, Aizkolari, Meada en la Nieve, El Perfil, A Ojo de Buen Cubero y El Turno del Agua | Se aprende sin castigo y un mal tiro no te hunde |
| Intentos | Uno por persona, con todas sus tiradas. Aparte se juega libre las veces que se quiera, y una partida libre solo se vuelve reto si se manda | Repetir hasta clavarlo mata la gracia |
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
| Quieren jugar solos, sin grupo o elegir más juegos | Ranking general, partidas libres y duelos con el juego que elijas |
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

Un reto guarda la versión con la que se creó. Si es de otra versión o de un juego retirado, no se puede jugar y la app lo dice.
La portada se actualiza sola al publicar; en el resto de pantallas sale un botón.

| Categoría | Qué mide | Ejemplo |
| --- | --- | --- |
| Puntería | Puntos | Tiro a la diana en la barriga, petanca, tirachinas |
| Velocidad | Tiempo y agua que llega | Llevar un orinal lleno por un sendero, partir un tronco a hachazos |
| Pulso | Cantidad y sitio | Escanciar sidra, volar un globo que se desinfla, guiar un tronco por el río, dibujar en la nieve |
| Memoria | Aciertos seguidos o parecido | Repetir melodías cada vez más largas, al xilófono; dibujar una sierra vista a trozos |
| Oído | Puntos | Encontrar de memoria una nota que acaba de sonar |
| Cálculo | Lo cerca que quedas, con algo por rapidez | Equilibrar una romana, echar la misma agua en otro vidrio |
| Lógica | Distancia al sitio y tiempo | Encontrar una olla enterrada cruzando medidas, repartir el riego |

Para la primera prueba con amigos bastan **tres, muy distintos entre sí**: puntería, memoria y cálculo. Prueban el
contrato con puntuación, racha y tiempo límite.

### Qué minijuegos añadir

Investigado el 23 de diciembre de 2026 para completar Velocidad, Pulso, Cálculo y Lógica. De ahí salieron ¡Agua Va!, Escanciar, La
Romana y El Zahorí y, el mismo día, los siete que quedaban en reserva. Ya no queda ninguno pendiente.

- **Qué se busca:** una sola idea que se entienda en la tirada de prueba, dos decisiones que tiren cada una por su lado, algo de España
  y la guasa en el objeto.
- **Lo que cansa en otras apps:** la repetición, el azar y el mando que castiga. Ayuda que la marca sea corta y esté a la vista.

**Descartados:** papel higiénico (hay muchos); rana, llave, bolos, canicas y chapas (otra vez apuntar y tirar); reacción pura (gana el
azar); círculo perfecto y cortar por la mitad (muy vistos); color (daltonismo), y equilibrio con el sensor del móvil (injusto entre móviles).

### Fácil de usar y minimalista

Decidido el 29 de diciembre de 2026, por encargo del titular: el juego puede ser complejo, la pantalla no. Se estudiaron playus, Dialed,
Wordle, WarioWare, Stack, Desert Golfing y Angry Birds, entre otros.

| Triunfa | Fracasa |
| --- | --- |
| Entenderlo sin leer: un dibujo y un verbo | Tutoriales antes de jugar y textos largos |
| Pantalla casi vacía, con un solo número | Mandos que hay que descifrar |
| Tocar el propio objeto, que es mando e indicador | Interfaz confusa y tirones |
| Ver el fallo dibujado y repetir enseguida | Esperar entre un intento y otro |
| De 60 a 90 segundos, el mismo reto para todos | Trampas, sensación de amaño y catálogo parado |

Nuestras reglas tenían 95 palabras de media; las suyas, entre 20 y 30. En las referencias, el 70 % de la pantalla está en calma; en las
nuestras, el 23 %. De ahí sale la **norma de todos los minijuegos**:

1. **Antes de jugar, una frase** de ocho palabras como mucho, el dibujo y «Jugar». Las reglas, en «?»: tres líneas cortas.
2. **Durante la partida solo se ve** salir, los puntos con las tiradas en puntitos y, como mucho, una barra que se vacía. Nada de unidades
   técnicas. Números en la escena solo si son el juego: los pasos del zahorí, los kilos de la romana.
3. **Se toca el objeto**, sin barras, pomos ni botones aparte. Un solo pulgar y un gesto que salga bien a la primera.
4. **En la tirada de prueba, una mano enseña el gesto**, con cinco palabras como mucho. Se va al tocar.
5. **Lo que influye se ve en la escena**: el viento, en los pétalos. **El fallo enseña con el dibujo**: el intento anterior queda marcado en el siguiente.
6. **Ritmo:** 1,2 segundos tras un acierto y 1,6 tras un fallo, salvo que haya algo que mirar. Todo resultado se salta con un toque.
7. **El paisaje es marco**, no tablero: detrás de lo que se juega, calma. Excepciones: el barrigón y la petanca.
8. La física no se simplifica: se quita lo que se lee, no lo que se calcula.

### Física y dinámica

Es lo más importante de cada minijuego, por decisión del titular: tiene que ser rigurosa y tener en cuenta todo lo que
influye en la acción real.

- **Se simula, no se finge.** Unidades reales (metros, segundos, kilos), paso de tiempo fijo y fuerzas durante todo el
  movimiento. El dibujo solo enseña lo que calcula la simulación.
- **Quien juega controla lo que controlaría de verdad** y lo ve en el propio objeto: la goma que se estira, la botella que se inclina.
- **Cada decisión se toma por separado, con el mismo pulgar.** Apuntar y dar fuerza son dos movimientos seguidos, y lo apuntado se queda
  puesto hasta que se cambia.
- **Se puede aprender.** Cada fallo deja dibujado cuánto y hacia dónde, y hay ocasión de corregir. Nada de azar oculto.
- **Cada ventaja tiene su coste.** Por ejemplo, más fuerza da un tiro más tenso, pero tiembla más el brazo.
- **Los tests comprueban la física:** que coincide con la teoría, que cada factor actúa hacia donde debe y que con
  cualquier semilla se puede llegar a la puntuación máxima o rozarla.

**El gesto de puntería**, igual en el barrigón, la petanca y el tirachinas (`src/nucleo/tiro.ts`): arrastrar por la escena apunta y se queda
puesto; tirar del objeto hacia abajo da la fuerza y, al soltar, dispara. Volver arriba lo cancela. Un tironcito, un segundo dedo o una
llamada que entra no disparan. Un aro a rayas marca la fuerza del tiro anterior.

**Tiro al Barrigón (versión 7)**

| Factor | Cómo actúa |
| --- | --- |
| Mandos | Dos, con el mismo pulgar: arrastrar por la escena apunta y tirar de la ventosa da la fuerza; al soltar, dispara |
| Fuerza | El arco es un muelle: la velocidad de salida es proporcional a lo que se tensa, hasta 15 m/s |
| Inclinación y giro | De −3 a 35 grados y hasta 14 a cada lado, de décima en décima |
| Altura del arco | Fija en 1,6 m. Las reglas admiten de 1,3 a 1,9 y se sigue guardando en la jugada |
| Gravedad | 9,81 m/s² |
| Aire | Freno proporcional al cuadrado de la velocidad. De lado empuja más, por las plumas |
| Viento | De lado, durante todo el vuelo. De 1 a 4 m/s. Sopla más arriba que a ras de suelo, y una flecha lenta lo sufre más. Se ve en los pétalos y el banderín |
| Flecha | Las plumas la enderezan como a una veleta: cae con la curva y la punta baja con ella |
| Distancia | De 7,5 a 12 metros |
| Pulso | El brazo deriva despacio y tiembla si se aguanta: a tope, desde los dos segundos. Con menos fuerza, menos |
| Diana | El ombligo vale de 100, en el borde, a 150, en el mismo centro; alrededor, de 10 a 99 según lo cerca que quede. Fuera de la diana, cero. Se mide en el punto exacto donde toca la ventosa |

Cada reto sortea una distancia y un viento, iguales para todos y para sus cuatro flechas: la de prueba y las tres que
cuentan. Con condiciones distintas, la mejor tirada sería casi siempre la más fácil. La ventosa anterior se queda clavada donde dio, para
corregir. La puntería solo enseña el principio del vuelo y sin viento: el resto lo calcula quien juega.

**Petanca (versión 3)**

| Factor | Cómo actúa |
| --- | --- |
| Mandos | Dos, con el mismo pulgar: arrastrar por la escena apunta y tirar de la bola da la fuerza; al soltar, lanza |
| Fuerza | De 2,5 a 11 m/s |
| Inclinación y giro | De 5 a 75 grados y hasta 14 a cada lado. Rasa rueda mucho; bombeada bota y se para antes |
| Retroceso | Fijo en cero. Las reglas lo conservan |
| Bote y rodadura | La bola es hueca, con 6 mm de pared: bota, patina hasta quedarse en el 64 % de su velocidad y rueda hasta pararse |
| Suelo | En tierra dura corre y vale cualquier tiro; en gravilla conviene saltar las piedras; en arena se clava y va mejor la media altura |
| Piedras | 18 en gravilla, 6 en arena y ninguna en tierra, clavadas e iguales para todos. Las que se ven son las que estorban: la bola tropieza y se desvía. Se evitan apuntando o bombeando |
| Caída del terreno | De 0,5 a 2 % hacia un lado. Se nota más rodando que por el aire |
| Boliche | De 6 a 9,5 metros. Se mueve si la bola le pega y corre más que ella; se mide donde acabe. Si le cae encima no sale despedido, y nunca deja la pista |
| Pista | 4 × 15 metros, con tablas. Si van bajas la devuelven; si la bola sale, cero |
| Pulso | Empeora con la fuerza y, desde los tres segundos y medio, con la espera |
| Puntos | De borde a borde: 100 pegada (2 mm), 89 a 1 cm, 70 a 10 cm, 43 a medio metro y 0 a dos metros |

Bola de 75 mm y 700 g, boliche de 30 mm y 12 g, dentro de las medidas oficiales. Todo a tamaño real; solo el boliche, de lejos, no
baja de lo que se distingue. No hay medidas publicadas de cuánto bota o rueda una bola en cada suelo: esos valores están ajustados
a lo que cuentan los manuales, no medidos. La bola anterior queda en gris donde paró. Un toque mientras rueda
acelera lo que queda.

**Tirachinas (versión 3)**

| Factor | Cómo actúa |
| --- | --- |
| Mandos | Dos, con el mismo pulgar: arrastrar por la escena apunta y tirar de la badana estira la goma; al soltar, dispara |
| Fuerza | La goma es un muelle: 24 N con 30 cm de estirón, y devuelve el 75 %. La velocidad va con lo que se estira, hasta 27 m/s |
| Inclinación y giro | De −8 a 32 grados y hasta 16 a cada lado, de décima en décima |
| China | De barro, 16 mm y 4,5 g. Gravedad, freno del aire según la velocidad y viento de lado de 1 a 4 m/s, que sopla más cuanto más alto |
| Globos | Siete colgados de tres cuerdas, a 6, 8 y 10 metros. Llevan 250 g de agua y se mecen como péndulos. De 10 a 50 puntos: cuanto más lejos y pequeños, más. El valor va escrito |
| Garrucha | A 10 metros. Lleva de un lado a otro dos globos de 40 puntos |
| Telas | Dos, de lino crudo, a 8 metros. Paran la china. Lo de detrás hay que buscarlo por encima, por el lado o esperando |
| Carambola | La china pierde un 30 % de velocidad en cada globo y sigue. Cada uno de más, 20 puntos |
| Pulso | El tirón sacude el brazo, que tarda medio segundo en asentarse: soltar de golpe no compensa. Luego deriva más cuanto más se tensa, y cerca del tope se dispara. Tiembla a partir de los tres segundos, y no para por mucho que se espere |
| Turnos | Cinco y se suman. Lo reventado no vuelve y la última vale el doble. Máximo, 350 |

El reloj de los globos es el mismo con el que se calcula el tiro, y el instante de cada disparo va en la jugada: se puede repetir la
partida exacta. El viento se ve en las pajas. Si fallas, queda una marca donde la china pasó más cerca de un globo, dio en la tela o
cayó. Postes y cuerdas están pintados en el fondo: si cambia una distancia, hay que
repintarlo. El trigo empieza a 11,2 metros, levanta uno y se queda con la china que entra. Los puntos están ajustados con partidas
simuladas, no con personas. El roce del viento en las telas y lo que frena cada globo son valores plausibles, no medidos.

**Xilófono (versión 4), el de memoria**

| Factor | Cómo actúa |
| --- | --- |
| Láminas | Ocho, de Do5 a Do6, afinadas de verdad y a todo el ancho. Cada una lleva su nombre, su color y su largo |
| Melodías | Ocho, de 3, 4, 5, 6, 7, 8, 9 y 10 notas. Cada una es nueva y se toca solo la que acaba de sonar, sin repetir las anteriores |
| De dónde salen | Se inventan con la semilla: casi todo pasos y terceras, en Do mayor, con compases enteros y acabando en reposo una de cada dos |
| Toque | Suena y cuenta al caer el dedo. Entre dos láminas vale la buena; un segundo dedo a menos de 60 ms no cuenta |
| Fallo | Cierra esa melodía, igual que siete segundos sin tocar. Lo acertado se queda, se señala la lámina que era y suena la siguiente |
| Puntos | 20 por nota seguida y hasta 2 más por nota por el compás. Se suman las ocho. Máximo, 1144 |
| Compás | Cuenta la proporción entre notas, no la velocidad. El error se mide en lo que tiembla una mano normal (15 ms y un 4,5 % de la nota). Las figuras raras pesan más |
| Sonido | Un xilófono de verdad, grabado. Repetir una lámina corta su vibración anterior |

Hasta la versión 3 se repetía todo desde el principio, como en el Simon: seis de cada diez toques eran repetición, un desliz pronto
acababa la canción y, al ser canciones populares, ganaba quien se las supiera. Son cuentas y partidas simuladas, no pruebas con gente.

Antes de las ocho hay una de prueba, de tres notas. En una misma melodía, recordar una nota más siempre vale más que el compás. La
melodía queda puesta de antemano en el reloj de sonido y el dibujo la sigue, contando con el retardo del altavoz o los cascos. Unos
puntos enseñan cuántas notas van, sin decir cuáles. Las láminas están apagadas al escuchar y se encienden cuando toca responder; la
barra solo sale tras tres segundos sin tocar. Sin sonido se puede jugar mirando dónde da la maza. Si se sale de la app a mitad de una
melodía, vuelve a sonar; si el sonido sigue dormido, espera a un toque.

**Afinar de Oído (versión 2)**

| Factor | Cómo actúa |
| --- | --- |
| Nota | Una altura cualquiera entre Mi4 y Mi6, casi nunca una tecla exacta del piano. Dura dos segundos y cada una cae lejos de la anterior |
| Buscar | Se arrastra arriba y abajo: arriba, más agudo. Despacio afina (media centésima de semitono por punto) y deprisa recorre (cinco) |
| Salida | El tono propio empieza siempre a tres semitonos o más de la nota |
| Cables | Dibujan la onda del tono propio, más apretada cuanto más aguda. Con la nota solo vibran, siempre igual, sin decir su altura |
| Voz | Un tono casi puro, el mismo para la nota y para quien juega, sin vaivén ni sala, con volumen compensado |
| Al acabar | Se ven los dos cables, el tuyo y el de la nota, y una flecha dice hacia dónde faltaba. Clavada, en dorado |
| Al soltar | El tono sigue tres segundos |
| Sonido dormido | Si el iPhone calla la app, el tiempo se para hasta el siguiente toque |
| Tiempo | 25 segundos, que se paran mientras suena la nota. Al acabarse, vale el tono que haya |
| Repetir | Una vez por nota, tocando la oreja, y resta 10 puntos. No se puede con menos de 3 segundos |
| Puntos | Según el error: a una décima de semitono, 90; a un cuarto de tono, 59; a un semitono, 32; a un tono, 6. A cuatro semitonos, nada. Hasta 0,05 cuenta como clavada |

La primera nota es de prueba; luego van tres y vale la mejor. Al acabar cada una suenan la nota, la tuya y las dos juntas. Es el único que
no se puede jugar sin sonido: al empezar se pone, y suena aunque el iPhone esté en silencio.

**¡Agua Va! (versión 1)**

| Factor | Cómo actúa |
| --- | --- |
| Dedo | Se arrastra desde cualquier sitio. El orinal lo sigue como llevado por una mano, con sus 4,7 kilos; al soltar frena solo a 1,5 m/s² |
| Ola | La de un cilindro de 10 cm de radio con 9 de agua: va y viene en 0,48 segundos |
| Borde | El agua sube según lo que se acelera, y casi el doble si es de golpe. Al pasar el borde se sale y baja el nivel |
| Bache | Ladea el orinal hacia su centro; se rodea por un lado |
| Hierba | Frena hasta 0,12 m/s y empuja hacia el sendero |
| Semilla | Trazado, margen hasta el borde (de 6 a 7,5 mm), dos estrechos y dos baches. Solo valen senderos que cuestan lo mismo |
| Puntos | 300 × lo que sobra de 25 segundos × el agua que llega, al cuadrado. Si llega el 60 %, cero |

A paso de caracol no se derrama, pero da la mitad; a tirones se llega antes y medio vacío. Una carrera de prueba y tres que cuentan;
vale la mejor. La jugada es el recorrido del dedo, 60 veces por segundo, y se rehace a 240 pasos por segundo, igual en cualquier
móvil. Un aro marca dónde se ha salido más, y las manchas quedan tenues en la carrera siguiente. Con tres segundos sin dedo se calcula el
resto. «¡Agua va!» era el grito al vaciar el orinal por la ventana. Jugadores simulados: torpe 111, normal 167, fino 241, perfecto 274.

**Escanciar (versión 1)**

| Factor | Cómo actúa |
| --- | --- |
| Mando | Un dedo: bajarlo inclina la botella, llevarlo de lado mueve el vaso y soltar corta. Los primeros 25 puntos de bajada la dejan a punto de rebosar; luego va fino |
| Inclinación | Va en décimas de grado desde el punto de rebosar: a 3° salen unos 21 ml por segundo y a 4°, unos 36 |
| Lo que queda | De 220 a 660 ml. Cambia el ángulo al que empieza a caer; durante el culín hay que inclinar unos 2,3° más |
| Caudal | Con más, el chorro sale más rápido y cae más lejos. Desde medio cuello tapado hace gluglú |
| Brisa | Hasta 0,9 m/s, más rachas. Se lleva el chorro, más cuanto más fino |
| Lo que va por el aire | 0,53 segundos de chorro, de 11 a 21 ml: al soltar se corta, pero eso también cae |
| Puntos | 60 por la cantidad (100 ml es el pleno, y se pierden 1,2 por cada ml de más o de menos) y 40 por lo que rompe en el borde: entero en los 5 primeros milímetros y nada a partir de 18 |
| Tiempo | 7 segundos por culín, que solo corren mientras se echa. Con menos de 12 ml no cuenta como echado |

Botella a 1,4 metros del vaso. Un culín de prueba y seis que se suman; máximo, 600. Las porciones de chorro que se dibujan son las que
se puntúan; en pantalla la altura va encogida. Los 100 ml, el margen de 50 a 150, el vaso ladeado y romper en el borde salen de las
[bases del Mundial de 2023](https://www.gourmets.net/descargas/2023/salongourmets/bases/Bases-escanciado_sidra). Allí el vaso no se
mueve; aquí sí, con el mismo dedo. Una raya marca hasta dónde, y el nivel anterior queda tenue. Es un juego de destreza: nadie bebe.
Jugadores simulados con el gesto nuevo: torpe 326, normal 420, bueno 431.

**La Romana (versión 2)**

| Factor | Cómo actúa |
| --- | --- |
| Pesos y palmos | Cada cosa tira kilos × palmos. El pilón equilibra donde se igualan las dos sumas, siempre en medio palmo exacto |
| Pilón | De 2 a 6 kilos, distinto en cada pesada. Sigue al dedo y encaja en cada medio palmo |
| Pasador | El rojo, que sujeta el brazo: se toca para soltarlo, una vez por pesada. A los 18 segundos se sale solo |
| Caída | Péndulo amortiguado, con la inercia de brazo, cestas y pilón, y tope a 14° |
| Puntos | 100 si se clava, 61 a medio palmo, 33 a uno, 5 a dos y 0 a tres. Hasta 25 más por rapidez, a menos de un cuarto de palmo |

Una pesada de prueba y ocho que se suman, cada vez con más cestas y a los dos lados; máximo, 1000. No salen las que se resuelven mirando
solo pesos o solo distancias. El ángulo final dice cuánto te has ido; si da fuerte en el tope, vuelcan las cestas. Al fallar se ve en
verde dónde iba el pilón y la cuenta en una línea.

**El Zahorí (versión 2)**

| Factor | Cómo actúa |
| --- | --- |
| Mandos | Tocar el campo clava una vara. Arrastrar saca la azada, por encima del dedo para no taparla, y al soltar cava |
| Campo | 12 × 16 pasos, desde arriba y con la misma escala en todas direcciones. Una cuerda con nudos marca diez pasos |
| Vara | Al clavarla dice a cuántos pasos está la olla más cercana, con un decimal. La primera viene puesta, igual para todos |
| Ollas | Dos campos con una olla y tres varas, y dos con dos ollas y cinco varas. Nunca cerca del borde, a menos de 4,5 pasos entre sí ni a menos de 4 de la primera vara |
| Azada | Una por olla. Cada hoyo se mide con la más cercana de las que quedan |
| Corros | Los sitios posibles de cada vara. En el campo de prueba se quedan; en los que cuentan, un círculo crece hasta esa distancia y se borra en un segundo |
| Tiempo | 15 segundos de gracia por olla y luego un punto menos por segundo, hasta la mitad. Salir de la app no lo para |
| Puntos | Cuanto más cerca, más, hasta 100; a dos pasos, nada. Seis ollas; máximo, 600 |

Con dos varas quedan dos sitios posibles y la tercera decide, si no está en fila. Lo difícil es calcular los pasos a ojo: con los corros
siempre a la vista, casi todos llegarían a 560. Al fallar sale una bota, una lata o un orinal, y la olla aparece en su sitio. Las varas
que sobran no dan puntos: ahorran tiempo. Las varas y azadas que quedan se ven
dibujadas abajo. Jugadores simulados, de mejor a peor: 472, 396 y 279.

**Aizkolari (versión 1)**

| Factor | Cómo actúa |
| --- | --- |
| Mando | Un trazo por hachazo: donde se toca es el sitio, hacia donde se tira es la inclinación (hasta 60°) y lo que se arrastra, la fuerza |
| Hachazo | Hacha de 2,6 kilos y hasta 14 m/s. Lo que entra es la energía entre la resistencia de la madera y el ancho del corte |
| Veta | Cortar la fibra de través cuesta cinco veces más que a favor. Se tuerce de 4 a 12° según el tronco |
| Astilla | Un corte solo no saca nada. Salta si el filo llega a 3 cm o menos, por la veta, del hueco o de un corte contrario. La franja amarilla lo enseña |
| Hacha clavada | Sacarla cuesta tiempo: el doble de honda, cuatro veces más. Entre hachazos, 0,6 segundos como mínimo |
| Aliento | Un hachazo a tope gasta el 35 % y en 6 segundos se recobran dos tercios. Sin aliento se pega con el 40 % de la energía |
| Nudos | 2,6 veces más duros, y la veta los rodea. Uno, uno y dos en los troncos que cuentan |
| Tronco | De 10 cm el de prueba y de 11, 12 y 12,7 los demás. Con menos de 1 cm se parte solo. 40 segundos por tronco |
| Puntos | Hasta 100 por tronco, según hachazos y tiempo: un hachazo cuesta como 2,5 segundos. A medias, 20 como mucho |

Uno de prueba y tres que se suman; máximo, 300. El de prueba acaba a los 8 golpes o a los 40
segundos. Se ve aserrado a lo largo y la muesca es la que se calcula. Pegar de frente o siempre por el mismo lado no parte ninguno. Jugadores simulados: principiante 64,
medio 99, bueno 152, experto 200, mano exacta 247.

**El Globo Pedorro (versión 1)**

| Factor | Cómo actúa |
| --- | --- |
| Mando | Un dedo: al ponerlo, la boquilla se abre lo justo para flotar; arriba o abajo la abre o la cierra, de lado la inclina hasta 75° y soltar la cierra |
| Globo | 2,9 g de látex y 11 litros de aire. La presión de la goma casi no cambia y sube justo antes de vaciarse |
| Chorro | Empuja según la presión y la boca. Flotando, el aire dura 26 segundos |
| Aire de fuera | Frena la bola según su tamaño, y viento de 0,1 a 0,35 m/s, menos cerca del suelo |
| Peso | Al vaciarse pesa menos y responde más |
| Aros | Cinco de 40 cm, en cualquier orden y sentido. Por el centro, 100; a 10 cm, 75; en el borde, nada |
| Paca | Multiplica los aros: hasta la mitad más por caer en el centro y otra mitad por el aire que quede; con el 65 % ya es entera |

Una prueba y tres vuelos; vale el mejor. Máximo, 1000. No choca con la soga: cuenta por dónde pasa su centro. El mando se guarda
60 veces por segundo y se recalcula igual en cualquier móvil. Despacio se centra mejor, pero se gasta aire en flotar; deprisa se ahorra
y cuesta más aterrizar. El viento se ve en los vilanos, y el camino anterior queda a puntos. Si no despega, no gasta tirada. Jugadores
simulados, de peor a mejor: 635, 778, 892 y 962.

**Gancheros (versión 2)**

| Factor | Cómo actúa |
| --- | --- |
| Gancho | Un dedo engancha el extremo del tronco que tenga más cerca y tira de lado, hasta 500 N. Hay que ir cambiando de punta a cola |
| Tronco | Pino de 3,6 metros y 330 kilos. De lado arrastra otro tanto de agua: tarda en arrancar y en parar |
| Corriente | Más rápida por el centro y en lo estrecho. Rodea las piedras y deja remanso detrás. Cada trozo de tronco nota la suya, y por eso gira |
| Pasos | Cuatro, con 2,6 metros de hueco: atravesado no cabe |
| Niebla | Tapa los dos de en medio nada más soltar. Dentro no se ve el tronco; solo se oye si golpea |
| Semilla | Sitio e inclinación de los pasos y tamaño de las piedras. No valen los ríos que el tronco baja bien solo |
| Puntos | 50 por paso a la vista y 100 en la niebla, mitad por la punta y mitad por la cola. Pleno a 5 cm del centro y nada al rozar la piedra |

Antes de soltar se ve el río entero, sin prisa; luego se lleva de memoria. Una bajada de prueba y tres que cuentan; vale la mejor.
Máximo, 300. En la de prueba la niebla deja ver algo; al acabar se abre y se dibuja por dónde fue cada extremo. Atascado, se acaba. Así bajaban la madera los gancheros hasta mediados del siglo XX. Jugadores simulados: novato 114, normal
177, bueno 225, experto 268. Quien solo usa un extremo ronda los 110.

**Meada en la Nieve (versión 1)**

| Factor | Cómo actúa |
| --- | --- |
| Mando | Un dedo: al tocar, abre; al arrastrar, repasa el dibujo; al soltar, corta. Con dos segundos sin dedo se cierra un aro y acaba |
| Dirección | Gira 26° a cada lado. La gota tarda unos 0,4 segundos: hay que adelantarse |
| Presión | De 1,9 a 4,1 m/s. Más llega más lejos y gasta más |
| Vejiga | 300 ml. Por debajo de 45 el chorro se acorta solo |
| Cortar | Se puede cortar y volver a abrir, con 6 segundos de aguante en total |
| Viento | Flojo y a rachas, de lado. Se ve en los copos |
| Nieve | Cada mililitro funde 2,9 cm³ de nieve en polvo. El surco cuenta entero desde 3 mm de hondo |
| Puntos | 100 × lo cubierto ÷ (el dibujo + lo de fuera) |

Un dibujo de puntos, de un trazo, según la semilla. Uno de prueba y tres que se suman; máximo, 300. El mejor ritmo ronda los 15 cm por
segundo. Lo que faltó por cubrir queda en coral. **Límite que no se toca:** ni cuerpos, ni siluetas, ni sombras; solo el chorro y la nieve. Aun así, puede dar problemas en la
revisión de Apple. Jugadores simulados, de peor a mejor: 82, 245 y 250.

**El Perfil (versión 1)**

| Factor | Cómo actúa |
| --- | --- |
| Mando | Un dedo dibuja. La línea sale 46 puntos por encima de la yema, unida por un hilo. Repasar un tramo lo sustituye. Al levantarlo con la sierra entera, se da por acabada en 1,3 segundos; tocar lo cancela |
| Sierra | Un kilómetro de ancho y hasta 600 metros de alto, con agujas redondeadas. Cada una, al menos 55 metros más alta o más baja que la de al lado |
| Mirar | Un claro de 380 metros entre nubes la cruza en 6 segundos. Nunca se ve entera |
| Dibujar | 18 segundos, en el mismo sitio y a la misma escala; la de prueba, sin prisa. Salir de la app no para el reloj |
| Medida | Metros de media hasta la otra línea, en las dos direcciones; vale la peor. Un metro de lado cuenta como 2,5 de alto. Lo que falta se une en línea recta |
| Puntos | Clavada, 100; lo mismo que la mejor raya recta, 0 |

Una de prueba, con dos agujas, y cuatro sierras de 3, 4, 5 y 7 que se suman; máximo, 400. El garabato se vuelve montaña de verdad y la
buena sale a rayas, con una flecha en lo que más falla. No salen sierras que se resuelven con un cerro cualquiera. Trampa posible: una
captura de pantalla de cada trozo. Jugadores simulados: principiante 63, normal 167, bueno 265, experto 330, calco 379.

**A Ojo de Buen Cubero (versión 2)**

| Factor | Cómo actúa |
| --- | --- |
| Mando | Mantener el dedo echa agua, cada vez más durante el primer segundo; soltar para. Con 2,5 segundos sin tocar se da por bueno |
| Vidrios | Ocho formas a la misma escala, con su volumen de verdad. El porrón también se llena por el pico |
| Cantidad | De 450 a 1500 ml, y siempre cabe un 30 % más |
| Engaño | Las dos alturas se diferencian al menos un 23 %. Unas veces el tuyo queda más alto y otras más bajo |
| Caudal | A tope se tarda de 4,5 a 7,5 segundos. Al soltar caen aún de 45 a 100 ml |
| Puntos | 100 hasta el 1 % de error; con el 5 %, 75; con el 10 %, 52; con el 20 %, 25. Lo que rebosa cuenta como echado |
| Tiempo | 15 segundos desde el primer toque. Echar menos del 4 % no gasta la ronda |

Una ronda de prueba y cinco que se suman; máximo, 500. No se puede quitar agua: conviene quedarse corto y rematar. Al acabar, el modelo se
vacía en el tuyo. El chorro entra siempre: aquí no hay puntería, que es lo de Escanciar. El sonido sube de tono según el aire que queda en
el vidrio. Jugadores simulados, de peor a mejor: 130, 215, 315, 390 y 445.

**El Turno del Agua (versión 1)**

| Factor | Cómo actúa |
| --- | --- |
| Mandos | Las compuertas se tocan: hojas rojas cruzadas, cerrada; verdes apartadas, abierta. La rueda coral suelta el agua |
| Partidor | Reparte a partes iguales entre sus salidas abiertas. Si no tiene ninguna, se desborda |
| Unión | Donde se juntan dos acequias, los litros se suman |
| Bancal | Pide litros exactos. Como mucho uno está en barbecho y pide cero |
| Sueltas | Tres por huerta: acertar vale 200, 140 o 90 |
| Rapidez | Hasta 100 más. No baja en los 6 primeros segundos y llega a cero al acabar el turno: 40, 50 y 60 segundos |
| Sin acertar | Hasta 60, según los litros bien repartidos |
| Tiempo agotado | El agua sale como estén las compuertas. Salir de la app no para el reloj |

Una prueba y tres huertas que se suman, de 6 a 10 compuertas; máximo, 900. Cada una tiene una sola solución y se descarta la que sale en
menos de tres toques corrigiendo lo que más falla. Tras soltar, cada bancal dice lo que le falta o le sobra; al final se ve cómo era. El ancho y la velocidad del agua van con su caudal, y llega en 2,5 segundos. Solo hay
63 primeras huertas distintas: se acabarán repitiendo. Jugadores simulados: corregir sin cuentas 83, novato 267, normal 473, bueno 678,
experto 783.

Los puntos de los once últimos, desde ¡Agua Va!, salen de partidas simuladas, no de pruebas con gente. Los gestos nuevos están probados en
un navegador de tamaño iPhone, no en uno de verdad.

### Sonido

Todo son **grabaciones de verdad y de dominio público (CC0)**: se pueden usar sin permiso ni mención. Los generales están
en `src/sonidos/` y los propios, en la carpeta `sonidos/` de cada minijuego. Los ruidos llevan varias tomas en un mismo archivo: suena
una al azar, sin repetir la anterior, y cada vez con un tono y un volumen algo distintos. Mientras cargan suenan otros calculados. Solo se calcula siempre el tono de Afinar de Oído, que tiene que ser puro.
Un sonido nuevo tiene que ser libre de derechos y apuntarse aquí.

| Fuente | Qué suena |
| --- | --- |
| [VSCO 2 CE](https://github.com/sgossner/VSCO-2-CE) | Xilófono; marimba del fallo |
| Cintas de efectos de la USC, en archive.org: `Red_Library_Foley_Props_1` a `5`, `Red_Library_Footsteps_4`, `Red_Library_Water_1`, `Red_Library_Fights`, `Red_Library_Sports`, `GOLD_TAPE_57_Space_Flight_Chatter`, `SSE_Library_WEAPONS`, `SSE_Library_SPORTS`, `SSE_Library_CARTOON`, `SSE_Library_DIRT_SAND` | Arco, flechas, palmada, corcho, pasos y arena de la petanca, billar que hace de bolas de acero, gomas, globos, agua y lona |
| [Kenney](https://kenney.nl): Impact Sounds y RPG Audio | Refuerzos de golpes, madera, cuero y tela |
| Ben Burnes: Melon y Organic Wooshes | Palmada; brazo; fruta que cae en La Romana |
| USC, para ¡Agua Va!: `GOLD_TAPE_53_54_Water`, `Red_Library_Water_2`, `Red_Library_Foley_Props_2` y `3`, `Red_Library_Footsteps_4`; y Kenney | Vaivén del agua, derrame, porcelana, pisadas y hierba |
| USC, para Escanciar: `Red_Library_Foley_Props_5`, `Red_Library_Water_1` y `2`, `GOLD_TAPE_53_54_Water` | Gluglú, sidra en el vaso y contra el vidrio |
| «100 CC0 SFX» de rubberduck, por [free-sfx-library](https://github.com/Robj1925/free-sfx-library) | Vaso de Escanciar; vidrios de A Ojo de Buen Cubero |
| USC, para La Romana: `Red_Library_Tools`, `SSE_Library_METAL`, `Red_Library_Metal`, `GOLD_TAPE_27_Creaks`, `Red_Library_Footsteps_4`; y Kenney | Muescas, tope, pasador, chirrido y fruta |
| USC, para El Zahorí: `SSE_Library_CARTOON`, `Red_Library_Tools`, `Red_Library_Foley_Props_1`, `3` y `5`, `Red_Library_Metal`; y Kenney | Vara que vibra, azada, monedas, bota, lata y orinal |
| USC, para Aizkolari: `Red_Library_Tools`, `Red_Library_Foley_Props_2` y `5`, `Red_Library_Creaks` | Hachazos, nudo, astillas, tronco que se parte y caída |
| USC, para El Globo Pedorro: `Red_Library_Voices_Mixed` | El pedo y el petardeo del final |
| USC, para Gancheros: `Red_Library_Water_2`, `SSE_Library_WOOD`, `Red_Library_Impacts`, `SSE_Library_ROCKS` | Río y tronco contra la piedra |
| USC, para Meada en la Nieve: `GOLD_TAPE_53_54_Water`, `SSE_Library_WATER` | Chorro y siseo de la nieve |
| USC, para El Perfil: `SSE_Library_WIND`, `Red_Library_Foley_Props_1`, `SSE_Library_ROCKS` | Viento, trazo y montaña que se planta |
| USC, para A Ojo de Buen Cubero: `Red_Library_Water_2`, `SSE_Library_WATER` | Agua en el vidrio y manantial |
| USC, para El Turno del Agua: `Red_Library_Water_2`, `Red_Library_Foley_Props_3`; y Kenney | Acequias y compuertas |

- **Antes de ir a las tiendas hay que revisar las cintas de la USC:** archive.org las da como CC0, pero sin más prueba de los derechos.
- La petanca suena con parecidos. Lo mejor sería grabar unas bolas de verdad.
- **ElevenLabs, descartado (diciembre de 2026):** el plan gratuito no da licencia comercial, y sus condiciones no dejan ofrecer los
  efectos como archivos sueltos, que es lo que hace un repositorio público.

### Estilo visual

Elegido por el titular: **cuento pintado**, gouache de tonos cálidos al estilo de una película de animación clásica.
**Es el estilo de todos los minijuegos**, los de ahora y los que vengan.

- **Fondos bucólicos y casi vacíos:** cielo, montes lejanos, campo y solo lo que el juego necesita. Sin edificios, personas,
  animales ni adornos. Hay dos excepciones, por decisión del titular (23 de diciembre de 2026): el barrigón y el parque de la petanca.
- **Cada minijuego, en un paisaje de España.**

| Dónde | Paisaje |
| --- | --- |
| Portada | Picos de Europa: prado y caliza, con el Naranjo de Bulnes a la derecha |
| Tiro al Barrigón | La pradera de la ilustración original |
| Petanca | Parque de barrio, con plátanos, pisos de toldos verdes y jubilados mirando |
| Tirachinas | Claro junto a un trigal de Castilla, con seis postes |
| Xilófono | Lagos de Covadonga a mediodía |
| Afinar de Oído | Amanecer en la meseta, con los cables sobre lavanda |
| ¡Agua Va! | Dehesa extremeña desde arriba, con encinas en las esquinas; el sendero lo pinta el juego |
| Escanciar | Pomarada asturiana en un prado sobre el Cantábrico |
| La Romana | Vega de Granada, con Sierra Nevada al fondo |
| El Zahorí | Los Monegros: tierra seca, sabinas y muelas al fondo |
| Aizkolari | Hayedo de Irati en otoño |
| El Globo Pedorro | Bardenas Reales, con Castildetierra al fondo |
| Gancheros | El Alto Tajo desde arriba: agua turquesa entre hoces de caliza, con pinos |
| Meada en la Nieve | Sierra Nevada al amanecer, con el Mulhacén y el Veleta |
| El Perfil | Montserrat: agujas de roca entre un mar de nubes, encinas y pinos |
| A Ojo de Buen Cubero | Nacimiento del río Cuervo: roca con musgo y agua en hilos |
| El Turno del Agua | Huerta valenciana desde arriba: acequia madre, bancales y naranjos |

- La pista, los postes y los aisladores están pintados donde los calcula el juego: si se repinta un paisaje, no pueden moverse.
- Los paisajes están pintados con código (Python), imitando la ilustración original.
- **Icono:** el barrigón.
- Todo lo que sale en una escena tiene **el mismo trazo y los mismos colores**, los de la ilustración original, y va en láminas (carpeta `arte/` de cada minijuego).
  Mezclar dibujos de distinto origen es lo que hacía que no convenciera.
- Tinta marrón sobre papel crema, teja para lo principal y dorado para lo que destaca. Los colores están en
  `src/estilos.css` y los minijuegos usan los mismos.
- **La interfaz también está pintada.** Papel para lo que se lee, tablones de madera para los encabezados y tablas de
  color para los botones. Son láminas de `src/arte/`, sacadas de la madera y el grano de la misma ilustración, con la
  sombra ya pintada: nada de rectángulos lisos ni sombras de sistema.
- **Las partidas comparten marco** (`src/nucleo/escena.ts`): puntos, tiradas, una barra y la mano que enseña el gesto. No hay más.
- **En la portada, solo el paisaje y el título.** El barrigón sale en su juego y en el resultado de su partida.
- **Los juegos salen en una rejilla**, a la vista: el reto del día arriba, y cada uno con su miniatura y su nombre corto. La última casilla
  elige al azar. Todo minijuego nuevo necesita su miniatura (`arte/mini.webp`, 480 px), recortada de una partida.
- Al compartir el enlace sale `public/compartir.jpg` (1200 × 630), con el título y cuatro miniaturas. No cambia según el reto.
- Una sola letra, Playpen Sans (licencia libre, en `src/arte/letra/`), también dentro de los juegos.
- Las preguntas y avisos son de la app, en papel o madera; nunca las ventanas del navegador.
- El movimiento lo ponen el viento, la flecha y la cuerda; la cámara no corta y el tiempo solo se frena un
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
   falta al menos siete. Ya hay dieciséis.
7. **Lanzamiento:** acceso con Apple, borrado de cuenta, textos legales, ficha y revisión.

La prueba que decide si seguir es el final de la fase 2: un grupo de amigos retándose una semana desde sus iPhone.

## Por decidir

1. Dominio para los enlaces de invitación.

Ya decidido: identificador `com.retregames.app`, ranking semanal que vuelve a cero los lunes y al menos siete minijuegos para
lanzar.
