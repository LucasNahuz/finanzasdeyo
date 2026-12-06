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
 * Es HTML + CSS (los estilos están en globals.css, bloque "Intro") más un script mínimo que le
 * da la largada. No bloquea los toques y, si algo falla, a los 6 segundos se oculta sola. Vive en el layout raíz,
 * así que se ve una vez por carga y no al cambiar de pantalla.
 */
/**
 * Arranca la animación recién cuando la página está visible y ya se pintó dos veces.
 * Sin esto empezaría mientras Android todavía muestra su pantalla de carga y se vería solo el final.
 */
const START = `(function(){var d=document,r=requestAnimationFrame;function go(){r(function(){r(function(){setTimeout(function(){d.documentElement.setAttribute("data-splash","go")},120)})})}if(d.visibilityState==="visible")go();else d.addEventListener("visibilitychange",function f(){if(d.visibilityState==="visible"){d.removeEventListener("visibilitychange",f);go()}})})()`;

export function Splash() {
  return (
    <div className="splash" aria-hidden="true">
      <script dangerouslySetInnerHTML={{ __html: START }} />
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
