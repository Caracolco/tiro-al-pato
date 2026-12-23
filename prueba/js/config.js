// Configuración de red. Se puede sobrescribir definiendo window.PATO_CONFIG antes de cargar.
export const CONFIG = {
  // null = servidor público gratuito de PeerJS. Propio: { host:'peer.midominio.com', port:443, path:'/', secure:true }
  peer: null,
  // Respaldo cuando la red bloquea la conexión directa. null para desactivarlo.
  mqttUrl: 'wss://broker.emqx.io:8084/mqtt',
  fallbackMs: 5000,
  ...(globalThis.PATO_CONFIG || {}),
};
export const MAX_PLAYERS = 4;
// Dónde aparece la diana de la esquina (fracción de la pantalla). La usan pantalla y celular.
export const CORNER = { x: 0.12, y: 0.16 };
// Imágenes propias en lugar de los dibujos incluidos (PNG transparente, mirando a la derecha). Ejemplo:
//   'ducks.comun.fly.0': 'img/pollo-1.png', 'ducks.comun.hit': 'img/pollo-golpe.png'
// Proporciones: pollo 48x46, pollo cayendo 46x48. La mascota es img/el-gallo.webp.
export const SKIN = {};
