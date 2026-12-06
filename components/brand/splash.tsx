import {
  ARROW_PATH,
  FY_PATH,
  WORDMARK_LIME_PATH,
  WORDMARK_TEXT_PATH,
  WORDMARK_VIEWBOX,
} from "./splash-paths";

/**
 * Intro animada al abrir la app. Arranca igual que la pantalla de carga de Android
 * (mismo fondo, ícono al centro) para que se sienta como una sola pantalla:
 * la flecha se dibuja, aparece el nombre, late una vez y se desvanece.
 *
 * Es solo HTML + CSS (los estilos están en globals.css, bloque "Intro"): no usa JavaScript,
 * no bloquea los toques y, si la animación no corre, queda oculta. Vive en el layout raíz,
 * así que se ve una vez por carga y no al cambiar de pantalla.
 */
export function Splash() {
  return (
    <div className="splash" aria-hidden="true">
      <div className="splash-tile" />
      <div className="splash-pulse">
        <div className="splash-lockup">
          <div className="splash-iso">
            <svg viewBox="0 0 225 170">
              <path fill="#fff" fillRule="evenodd" d={FY_PATH} />
            </svg>
            <svg viewBox="0 0 225 170" className="splash-arrow">
              <path fill="#c7ff3d" fillRule="evenodd" d={ARROW_PATH} />
            </svg>
          </div>
          <div className="splash-word">
            <svg viewBox={WORDMARK_VIEWBOX}>
              <path fill="#fff" fillRule="evenodd" d={WORDMARK_TEXT_PATH} />
              <path fill="#c7ff3d" fillRule="evenodd" d={WORDMARK_LIME_PATH} />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
