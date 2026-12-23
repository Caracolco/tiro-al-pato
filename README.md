# Tiro al Pato

Una pantalla (PC o TV) muestra el juego y un QR. Cada celular que lo escanea se convierte en pistola. De 1 a 4 jugadores. También se juega con mouse.

## Publicar en GitHub Pages
En el repositorio: **Settings → Pages → Deploy from a branch → `main` / `(root)`**. No hay que compilar nada.

Antes de subir cualquier cambio corre `sh version.sh`: evita que un navegador mezcle archivos viejos con nuevos.

## Pasarlo a un dominio
**Settings → Pages → Custom domain**, crea en tu DNS el registro que GitHub indica y activa **Enforce HTTPS** (sin HTTPS el celular no entrega el giroscopio). El QR se arma con la dirección actual, así que no hay que cambiar código. También funciona en cualquier hosting estático.

## Cómo funciona
- `index.html`: pantalla. `control.html`: pistola.
- `js/aim.js`: giroscopio → punto en pantalla, calibrado con dos dianas (centro y esquina).
- `js/net.js`: conexión directa WebRTC (PeerJS); si la red la bloquea, pasa a un relevo MQTT.
- `js/config.js`: servidores y `SKIN` para usar imágenes propias.

Ambos servidores por defecto son públicos y gratuitos, sin garantía de disponibilidad: sirven para el demo. Para un evento o producción, pon los tuyos en `js/config.js`.

## Probar en local
`python3 -m http.server` y abrir `http://localhost:8000` sirve para jugar con mouse. El celular necesita la versión publicada (HTTPS).
