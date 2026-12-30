# Emulsión

Laboratorio local de fotografía. Subí o arrastrá una imagen y compará tres interpretaciones de película de 35 mm con el original. Se puede tocar el envase para leer la ficha, mantener pulsada una foto para comparar, o hacer un clic para abrir el visor. Usá las flechas o deslizá para cambiar de película. Si ampliaste la imagen, arrastrala para recorrerla o deslizá la ficha inferior para cambiar de rollo sin perder el encuadre. En el visor, tocá Original arriba a la izquierda de la foto para comparar. Mové la división con el dedo, el mouse o las flechas del teclado. A la izquierda está el original y a la derecha el revelado. El botón junto a la ficha descarga la foto revelada completa. Si llevás la división hasta el extremo derecho, podés descargar el original. El estado de Original y la posición de la división se mantienen al cambiar de rollo y al reabrir el visor. La comparación se reinicia al cargar otra foto. El ícono de información muestra la ficha completa. Las tres cámaras permanecen junto a sus copias en la pantalla de resultados. Tocá una cámara para encender brevemente su flash. Las copias permanecen quietas. Para elegir otra foto, usá Atrás en el navegador o arrastrá otra imagen a la página. Si está activada la preferencia de movimiento reducido, la web pasa directamente a los resultados. En celular, deslizá las copias horizontalmente.

## Uso local

Con Node 22.12 o superior, ejecutá `npm ci` y `npm run dev`. Para un sitio estático, usá `npm run build` y serví `dist/` en la carpeta de publicación. La aplicación no requiere claves ni servidor de imágenes.

La foto se lee con las API del navegador, sin enviarla a un servidor ni guardarla en almacenamiento persistente. Los formatos habituales se decodifican de manera nativa. Para HEIC y HEIF se carga heic-to bajo demanda si hace falta. El motor trabaja en sRGB. La vista previa usa hasta 1600 px de lado mayor. El visor y la descarga comparten el mismo JPEG a las dimensiones completas admitidas por el navegador, con calidad 0,97 y sin etiquetas EXIF. Al cambiar de rollo se libera la referencia a la copia ampliada anterior. El original se descarga intacto y puede incluir metadatos. El límite de memoria de cada dispositivo y el tamaño máximo de canvas afectan a las fotos muy grandes.

## Perfiles fotográficos

Estas simulaciones parten de una imagen digital ya expuesta y procesada. El objetivo es aproximar un positivo escaneado. No reconstruyen la luz de la escena ni recuperan información perdida en el archivo. No son perfiles oficiales ni mediciones de laboratorio. Los envases son ilustraciones.

- **Fujifilm 200.** La [descripción de Fujifilm](https://www.fujifilm.com/us/en/consumer/films/consumer-film/fujifilm-200) y sus [especificaciones](https://www.fujifilm.com/us/en/consumer/films/consumer-film/fujifilm-200/specifications) indican ISO 200, luz día, proceso C-41, 36 exposiciones, grano fino, pieles naturales y colores vivos. Las [fotos de Dealer Analógico](https://www.dealeranalogico.com.ar/rollos-35mm/c41/fuji-200) orientaron el contraste, las sombras ligeramente verdosas y las luces cálidas. El perfil modera la saturación en los tonos de piel y mantiene una difusión suave de la luz. La ilustración toma como referencia la [caja individual de Analogue Wonderland](https://analoguewonderland.co.uk/products/fujifilm-200-35mm-film).

- **Lucky Color 400.** [Ficha de Dealer Analógico](https://www.dealeranalogico.com.ar/rollos-35mm/c41/lucky-color-400), [comparativa de Chi Zhang](https://www.35mmc.com/14/06/2026/lucky-c400-vs-kodak-ultramax-battle-of-the-400s/) y [primeras fotos de Alexander Doran](https://www.35mmc.com/31/05/2026/lucky-color-400-5-frames-with-this-soon-to-be-released-film/). El perfil representa luz diurna, mayor saturación, dominante cálida amarilla, contraste alto, menor latitud y grano más marcado. Las dos pruebas independientes usan unidades de preproducción. No se intenta adivinar el iluminante de una foto ya balanceada.

- **CineStill 800T.** La [ficha de CineStill](https://cinestillfilm.com/products/800tungsten-c41-36exp-35mm-high-speed-color-negative-135) y la [de Dealer Analógico](https://www.dealeranalogico.com.ar/rollos-35mm/c41/cinestill-800t) describen una película de ISO 800 para tungsteno sin remjet. Se simulan sombras azuladas, grano visible y halos rojizos mediante dos radios de difusión alrededor de las altas luces. La intensidad depende del contraste local.

En `src/film.js` se simula la pérdida de nitidez óptica antes de formar el grano. Una convolución gaussiana separable reduce el contraste del detalle fino en función del contraste local. Conserva los bordes fuertes y suaviza algo más las esquinas, con una caída de luz moderada hacia los extremos. Los radios se ajustan al tamaño de la imagen. La difusión de las luces utiliza una máscara a dos escalas. En CineStill se limita la difusión neutra alrededor de los puntos luminosos para conservar el halo rojo.

Las curvas RGB por tramos usan interpolación cúbica y comprimen las altas luces de forma gradual. El grano combina textura fina, agrupaciones más grandes y una variación cromática más suave. Su intensidad depende de la luminancia. Fujifilm retiene más detalle, Lucky agrupa más el grano y CineStill conserva textura en las sombras. Estos ajustes de óptica y escaneo son decisiones de simulación. Las semillas son fijas para poder comparar repeticiones del mismo archivo. Para calibrar los parámetros se podrían medir pares de una misma escena con carta de color, exposición, revelado y escáner controlados.

## Pruebas

- `npm test` verifica respuesta tonal, grano, repetibilidad y canales.
- `npx playwright install chromium` y `npm run check` ejecutan las pruebas de interfaz. Con un Chromium del sistema se puede indicar la ruta en la variable CHROMIUM. PHOTO y LARGE admiten rutas a fotos de prueba externas.

Courier Prime se sirve localmente mediante Fontsource. Los iconos de Phosphor se distribuyen con su licencia en public/icons.
