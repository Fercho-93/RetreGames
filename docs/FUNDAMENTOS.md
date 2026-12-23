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
| Tiradas | En todos los minijuegos: una de prueba, que no cuenta, y tres de verdad. Vale la mejor. Se suman, en vez de quedarse con la mejor, en el tirachinas (cinco, como pidió el titular), el xilófono, Escanciar, La Romana y El Zahorí | Se aprende sin castigo y un mal tiro no te hunde |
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

Un reto guarda la versión con la que se creó. Si es de otra versión o de un juego retirado, no se puede jugar y la app lo dice.
La portada se actualiza sola al publicar; en el resto de pantallas sale un botón.

| Categoría | Qué mide | Ejemplo |
| --- | --- | --- |
| Puntería | Puntos | Tiro a la diana en la barriga, petanca, tirachinas |
| Velocidad | Tiempo y agua que llega | Llevar un orinal lleno por un sendero |
| Pulso | Cantidad y sitio | Escanciar sidra |
| Memoria | Aciertos seguidos | Repetir melodías cada vez más largas, al xilófono |
| Oído | Puntos | Encontrar de memoria una nota que acaba de sonar |
| Cálculo | Lo cerca que quedas, con algo por rapidez | Equilibrar una romana |
| Lógica | Distancia al sitio y tiempo | Encontrar una olla enterrada cruzando medidas |

Para la primera prueba con amigos bastan **tres, muy distintos entre sí**: puntería, memoria y cálculo. Prueban el
contrato con puntuación, racha y tiempo límite.

### Qué minijuegos añadir

Investigado el 23 de diciembre de 2026 para completar Velocidad, Pulso, Cálculo y Lógica. De ahí salieron ¡Agua Va!, Escanciar, La
Romana y El Zahorí.

- **Qué se busca:** una sola idea que se entienda en la tirada de prueba, dos decisiones que tiren cada una por su lado, algo de España
  y la guasa en el objeto.
- **Lo que cansa en otras apps:** la repetición, el azar y el mando que castiga. Ayuda que la marca sea corta y esté a la vista.

| En reserva | Idea |
| --- | --- |
| Gancheros | Guiar un tronco por el Alto Tajo |
| Aizkolari | Abrir la muesca de un tronco, en Irati |
| El Turno del Agua | Repartir el riego con compuertas, en la huerta valenciana |
| A Ojo de Buen Cubero | La misma cantidad en otro recipiente, junto al río Cuervo |
| El Perfil | Dibujar de memoria una sierra, en Montserrat |
| El Globo Pedorro | Dirigir un globo que se desinfla, en las Bardenas |
| Meada en la nieve | Dibujar con el chorro, en Sierra Nevada. Puede dar problemas con Apple |

**Descartados:** papel higiénico (hay muchos); rana, llave, bolos, canicas y chapas (otra vez apuntar y tirar); reacción pura (gana el
azar); círculo perfecto y cortar por la mitad (muy vistos); color (daltonismo), y equilibrio con el sensor del móvil (injusto entre móviles).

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

**Tiro al Barrigón (versión 7)**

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

**Petanca (versión 3)**

| Factor | Cómo actúa |
| --- | --- |
| Mandos | Tres, independientes: arrastrar por la escena apunta, la barra izquierda da retroceso y la derecha, fuerza. Al soltarla, lanza |
| Fuerza | De 2,5 a 11 m/s. La barra sigue al dedo y, cuando frena, afina a la quinta parte. Volver al principio cancela |
| Inclinación y giro | De 5 a 75 grados y hasta 14 a cada lado. Rasa rueda mucho; bombeada bota y se para antes |
| Retroceso | Golpe de muñeca que hace girar la bola al revés y la frena al caer. Donde más sirve es en gravilla |
| Bote y rodadura | La bola es hueca, con 6 mm de pared: bota, patina hasta quedarse en el 64 % de su velocidad y rueda hasta pararse |
| Suelo | En tierra dura corre y vale cualquier tiro; en gravilla conviene saltar las piedras; en arena se clava y va mejor la media altura |
| Piedras | 18 en gravilla, 6 en arena y ninguna en tierra, clavadas e iguales para todos. Las que se ven son las que estorban: la bola tropieza y se desvía. Se evitan apuntando o bombeando |
| Caída del terreno | De 0,5 a 2 % hacia un lado. Se nota más rodando que por el aire |
| Boliche | De 6 a 9,5 metros. Se mueve si la bola le pega y corre más que ella; se mide donde acabe. Si le cae encima no sale despedido, y nunca deja la pista |
| Pista | 4 × 15 metros, con tablas. Si van bajas la devuelven; si la bola sale, cero |
| Pulso | Empeora con la fuerza y, desde los tres segundos y medio, con la espera |
| Puntos | De borde a borde: 100 pegada (2 mm), 89 a 1 cm, 70 a 10 cm, 43 a medio metro y 0 a dos metros |
| Consejo | Tras cada tiro, menos el último, el papel dice a cuánto quedó, por qué y qué números poner, al medio punto. Cuenta con el pulso y las piedras |

Bola de 75 mm y 700 g, boliche de 30 mm y 12 g, dentro de las medidas oficiales. Todo a tamaño real; solo el boliche, de lejos, no
baja de lo que se distingue. No hay medidas publicadas de cuánto bota o rueda una bola en cada suelo: esos valores están ajustados
a lo que cuentan los manuales, no medidos. Un toque mientras rueda acelera lo que queda.

**Tirachinas (versión 3)**

| Factor | Cómo actúa |
| --- | --- |
| Mandos | Dos: arrastrar por la escena apunta y la barra tensa la goma. Al soltarla, dispara |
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
partida exacta. Si fallas, la ficha dice a qué globo se refiere y cuánto mover cada mando para dar donde ese globo está de media; en
la garrucha, cuánto antes o más tarde soltar. Postes y cuerdas están pintados en el fondo: si cambia una distancia, hay que
repintarlo. El trigo empieza a 11,2 metros, levanta uno y se queda con la china que entra. Los puntos están ajustados con partidas
simuladas, no con personas. El roce del viento en las telas y lo que frena cada globo son valores plausibles, no medidos.

**Xilófono (versión 4), el de memoria**

| Factor | Cómo actúa |
| --- | --- |
| Láminas | Ocho, de Do5 a Do6, afinadas de verdad y a todo el ancho. Cada una lleva su nombre, su color y su largo |
| Melodías | Ocho, de 3, 4, 5, 6, 7, 8, 9 y 10 notas. Cada una es nueva y se toca solo la que acaba de sonar, sin repetir las anteriores |
| De dónde salen | Se inventan con la semilla: casi todo pasos y terceras, en Do mayor, con compases enteros y acabando en reposo una de cada dos |
| Toque | Suena y cuenta al caer el dedo. Entre dos láminas vale la buena; un segundo dedo a menos de 60 ms no cuenta |
| Fallo | Cierra esa melodía, igual que siete segundos sin tocar. Lo acertado se queda, se dice qué nota era y suena la siguiente |
| Puntos | 20 por nota seguida y hasta 2 más por nota por el compás. Se suman las ocho. Máximo, 1144 |
| Compás | Cuenta la proporción entre notas, no la velocidad. El error se mide en lo que tiembla una mano normal (15 ms y un 4,5 % de la nota). Las figuras raras pesan más. Un triángulo señala la que más se fue |
| Sonido | Un xilófono de verdad, grabado. Repetir una lámina corta su vibración anterior |

Hasta la versión 3 se repetía todo desde el principio, como en el Simon: seis de cada diez toques eran repetición, un desliz pronto
acababa la canción y, al ser canciones populares, ganaba quien se las supiera. Son cuentas y partidas simuladas, no pruebas con gente.

Antes de las ocho hay una de prueba, de tres notas. En una misma melodía, recordar una nota más siempre vale más que el compás. La
melodía queda puesta de antemano en el reloj de sonido y el dibujo la sigue, contando con el retardo del altavoz o los cascos. Una
tira enseña cuántas notas van y cuánto dura cada una, sin decir cuáles. Si sale bien se pasa enseguida a la siguiente; la ficha con
el pentagrama solo aparece al fallar. Sin sonido se puede jugar mirando dónde da la maza. Si se sale de la app a mitad de una
melodía, vuelve a sonar; si el sonido sigue dormido, espera a un toque.

**Afinar de Oído (versión 2)**

| Factor | Cómo actúa |
| --- | --- |
| Nota | Una altura cualquiera entre Mi4 y Mi6, casi nunca una tecla exacta del piano. Dura dos segundos y cada una cae lejos de la anterior |
| Buscar | Se arrastra por la escena: arriba, más agudo. Cinco centésimas de semitono por punto, vaya como vaya el dedo. Los 4 primeros puntos de cada gesto no mueven el tono, para que tocar para oírse no desafine |
| Afinar | La rueda de abajo mueve el mismo tono diez veces más fino, sin holgura. Los dos mandos se pueden usar a la vez |
| Salida | El tono propio empieza siempre a tres semitonos o más de la nota |
| Cables | Dibujan la onda del tono propio, más apretada cuanto más aguda. Con la nota solo vibran, siempre igual, sin decir su altura |
| Voz | Un tono casi puro, el mismo para la nota y para quien juega, sin vaivén ni sala, con volumen compensado |
| Hercios | Los del tono propio, en grande y en directo. Los de la nota no se ven hasta el final |
| Al soltar | El tono sigue tres segundos |
| Sonido dormido | Si el iPhone calla la app, el tiempo se para hasta el siguiente toque |
| Tiempo | 25 segundos, que se paran mientras suena la nota. Al acabarse, vale el tono que haya |
| Repetir | Una vez por nota, y resta 10 puntos. No se puede con menos de 3 segundos |
| Puntos | Según el error: a una décima de semitono, 90; a un cuarto de tono, 59; a un semitono, 32; a un tono, 6. A cuatro semitonos, nada. Hasta 0,05 cuenta como clavada |

La primera nota es de prueba; luego van tres y vale la mejor. Al acabar cada una suenan la nota, la tuya y las dos juntas, y los
cables las dibujan: si no casan, el último se hincha y se para tantas veces por segundo como hercios se llevan. La ficha dice cuánto
te has ido y hacia dónde, y se puede comparar otra vez. Es el único que no se puede jugar sin sonido: al empezar se pone, y suena
aunque el iPhone esté en silencio.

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
móvil. Al acabar se marca dónde se ha salido más y se dice qué corregir: «Frenaste en 0,3 s y pedía 0,7». «¡Agua va!» era el grito al
vaciar el orinal por la ventana. Jugadores simulados: torpe 111, normal 167, fino 241, perfecto 274.

**Escanciar (versión 1)**

| Factor | Cómo actúa |
| --- | --- |
| Mandos | Un pulgar inclina la botella y el otro lleva el vaso |
| Inclinación | Va en décimas de grado desde el punto de rebosar: a 3° salen unos 21 ml por segundo y a 4°, unos 36 |
| Lo que queda | De 220 a 660 ml. Cambia el ángulo al que empieza a caer; durante el culín hay que inclinar unos 2,3° más |
| Caudal | Con más, el chorro sale más rápido y cae más lejos. Desde medio cuello tapado hace gluglú |
| Brisa | Hasta 0,9 m/s, más rachas. Se lleva el chorro, más cuanto más fino |
| Lo que va por el aire | 0,53 segundos de chorro, de 11 a 21 ml: al soltar se corta, pero eso también cae |
| Puntos | 60 por la cantidad (100 ml es el pleno, y se pierden 1,2 por cada ml de más o de menos) y 40 por lo que rompe en el borde: entero en los 5 primeros milímetros y nada a partir de 18 |
| Tiempo | 7 segundos por culín |

Botella a 1,4 metros del vaso. Un culín de prueba y seis que se suman; máximo, 600. Las porciones de chorro que se dibujan son las que
se puntúan; en pantalla la altura va encogida. Los 100 ml, el margen de 50 a 150, el vaso ladeado y romper en el borde salen de las
[bases del Mundial de 2023](https://www.gourmets.net/descargas/2023/salongourmets/bases/Bases-escanciado_sidra). Allí el vaso no se
mueve; aquí sí, porque es el segundo mando. Con un solo dedo se puede jugar, con desventaja. Es un juego de destreza: nadie bebe.
Jugadores simulados: principiante 211, medio 444, bueno 488, experto 522.

**La Romana (versión 1)**

| Factor | Cómo actúa |
| --- | --- |
| Pesos y palmos | Cada cosa tira kilos × palmos. El pilón equilibra donde se igualan las dos sumas, siempre en medio palmo exacto |
| Pilón | De 2 a 6 kilos, distinto en cada pesada. Se arrastra desde cualquier sitio; despacio anda a un tercio, y cerca de una muesca cae en ella |
| Freno | Mando aparte. Se suelta una vez por pesada; a los 18 segundos se suelta solo |
| Caída | Péndulo amortiguado, con la inercia de brazo, cestas y pilón, y tope a 14° |
| Puntos | 100 si se clava, 61 a medio palmo, 33 a uno, 5 a dos y 0 a tres. Hasta 25 más por rapidez, a menos de un cuarto de palmo |

Una pesada de prueba y ocho que se suman, cada vez con más cestas y a los dos lados; máximo, 1000. No salen las que se resuelven mirando
solo pesos o solo distancias. El ángulo final dice cuánto te has ido; si da fuerte en el tope, vuelcan las cestas. Al acabar se enseña
la cuenta en una línea. Jugadores simulados: a ojo, de 216 a 458; con la cuenta, de 657 a 870. Dejar el pilón siempre en el 10 da 227.

**El Zahorí (versión 1)**

| Factor | Cómo actúa |
| --- | --- |
| Mandos | Tres: arrastrar por el campo lleva la vara, sin taparla con el dedo; «Medir» la clava, y «Cavar», mantenido medio segundo, cava. Soltar antes lo cancela |
| Campo | 12 × 16 pasos, desde arriba y con la misma escala en todas direcciones. Una cuerda con nudos marca diez pasos |
| Vara | Al clavarla dice a cuántos pasos está la olla más cercana, con un decimal. La primera viene puesta, igual para todos |
| Ollas | Dos campos con una olla y tres varas, y dos con dos ollas y cinco varas. Nunca cerca del borde, ni a menos de 4,5 pasos entre sí |
| Azada | Una por olla. Cada hoyo se mide con la más cercana de las que quedan |
| Corros | Los sitios posibles de cada vara. Se ven en el campo de prueba; en los que cuentan, solo al destapar la olla |
| Tiempo | 15 segundos de gracia por olla y luego un punto menos por segundo, hasta la mitad. Salir de la app no lo para |
| Puntos | A 0,2 pasos o menos, 100; a medio paso, 85; a uno, 62; a dos, 28; a cuatro, nada. Seis ollas; máximo, 600 |

Con dos varas quedan dos sitios posibles y la tercera decide, si no está en fila. Lo difícil es calcular los pasos a ojo: con los corros
siempre a la vista, casi todos llegarían a 560. Al fallar sale una bota, una lata o un orinal, y la olla aparece en su sitio. Las varas
que sobran no dan puntos: ahorran tiempo. Jugadores simulados: al azar 37, novato 284, bueno 429, experto 492, perfecto 560.

Los puntos de estos cuatro salen de partidas simuladas, no de pruebas con gente.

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
| «100 CC0 SFX» de rubberduck, por [free-sfx-library](https://github.com/Robj1925/free-sfx-library) | Vaso de Escanciar |
| USC, para La Romana: `Red_Library_Tools`, `SSE_Library_METAL`, `Red_Library_Metal`, `GOLD_TAPE_27_Creaks`, `Red_Library_Footsteps_4`; y Kenney | Muescas, tope, pasador, chirrido y fruta |
| USC, para El Zahorí: `SSE_Library_CARTOON`, `Red_Library_Tools`, `Red_Library_Foley_Props_1`, `3` y `5`, `Red_Library_Metal`; y Kenney | Vara que vibra, azada, monedas, bota, lata y orinal |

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

- La pista, los postes y los aisladores están pintados donde los calcula el juego: si se repinta un paisaje, no pueden moverse.
- Los paisajes están pintados con código (Python), imitando la ilustración original.
- **Icono:** el barrigón.
- Todo lo que sale en una escena tiene **el mismo trazo y los mismos colores**, los de la ilustración original, y va en láminas (carpeta `arte/` de cada minijuego).
  Mezclar dibujos de distinto origen es lo que hacía que no convenciera.
- Tinta marrón sobre papel crema, teja para lo principal y dorado para lo que destaca. Los colores están en
  `src/estilos.css` y los minijuegos usan los mismos.
- **La interfaz también está pintada.** Papel para lo que se lee, tablones de madera para los encabezados y tablas de
  color para los botones. Son láminas de `src/arte/`, sacadas de la madera y el grano de la misma ilustración, con la
  sombra ya pintada: nada de rectángulos lisos ni sombras de sistema. Un minijuego nuevo usa las clases `retal` y `etiqueta`.
- **Las partidas comparten tablero** (`src/nucleo/escena.ts`): marcador, tiradas, barras, lecturas, globo y ayuda.
- **En la portada, solo el paisaje y el título.** El barrigón sale en su juego y en el resultado de su partida.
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
   falta al menos siete. Ya hay nueve.
7. **Lanzamiento:** acceso con Apple, borrado de cuenta, textos legales, ficha y revisión.

La prueba que decide si seguir es el final de la fase 2: un grupo de amigos retándose una semana desde sus iPhone.

## Por decidir

1. Dominio para los enlaces de invitación.

Ya decidido: identificador `com.retregames.app`, ranking semanal que vuelve a cero los lunes y al menos siete minijuegos para
lanzar.
