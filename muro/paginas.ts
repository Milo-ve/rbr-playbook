import {
  LIMITES,
  MAX_FOTOS,
  MAX_VECES,
  TIPOS,
  type Aporte,
} from "./aporte";
import { formatoGB, type EstadoCupo } from "./cupo";
import { vistaVigente } from "./vista";

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** JSON placed inside a <script>: `<` is written as < so no value can close the tag. */
const jsonEnScript = (value: unknown) =>
  JSON.stringify(value).replace(/</g, "\\u003c");

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "media-src 'self' blob:",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");

export function html(
  body: string,
  status = 200,
  extra?: HeadersInit,
): Response {
  const h = new Headers(extra);
  h.set("Content-Type", "text/html; charset=utf-8");
  h.set("Cache-Control", "no-store");
  h.set("Content-Security-Policy", CSP);
  h.set("X-Frame-Options", "DENY");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set(
    "Permissions-Policy",
    "camera=(self), microphone=(self), geolocation=()",
  );
  return new Response(body, { status, headers: h });
}

/* RBR visual system (Paleta de Color RBR 2025). Two palettes from the same sheet, chosen with PALETA:
   "gris": Cool Grey ground, Black C cards and blocks, Pantone 381 lime as the fill of what you press
           and the figures in the black block (as in the Instagram posts).
   "oliva": Pantone 425 ground, Black C cards, lime title, rule and block (as in the invitations and stories).
   Condensed serif always upright; a round grotesk for everything small.
   Layout: wordmark row, rule, one column (form) or masonry (wall). Colors are roles, set per palette. */
const STYLE = `:root{color-scheme:light;
--bg:#e5e5e5;--fg:#333333;--fuerte:#1c1c1c;--mut:#5b5d52;--line:rgba(51,51,51,.2);--regla:#333333;--titulo:#333333;
--campo:#ffffff;--campofg:#1c1c1c;--placeholder:#85877c;
--tarjeta:#333333;--tarjetafg:#ffffff;--tarjetamut:#d0d0cb;--tarjetaac:#cee800;
--bloque:#333333;--bloquefg:#cee800;--bloquemut:#e5e5e5;
--primario:#cee800;--primariofg:#333333;--chipon:#333333;--chiponfg:#ffffff;
--acento:#333333;--acentosuave:#5b5d52;--foco:#007ff6;--err:#a3261b;--video:#333333;
--display:"Instrument Serif","Times New Roman",Georgia,serif;--sans:"Albert Sans",system-ui,-apple-system,"Segoe UI",sans-serif}
:root[data-paleta="oliva"]{color-scheme:dark;
--bg:#5b5d52;--fg:#e5e5e5;--fuerte:#ffffff;--mut:#d2d3ca;--line:rgba(229,229,229,.24);--regla:#cee800;--titulo:#cee800;
--campo:#4c4e45;--campofg:#ffffff;--placeholder:#a6a89c;
--tarjeta:#333333;--tarjetafg:#ffffff;--tarjetamut:#d2d3ca;--tarjetaac:#cee800;
--bloque:#cee800;--bloquefg:#333333;--bloquemut:#333333;
--primario:#cee800;--primariofg:#333333;--chipon:#cee800;--chiponfg:#333333;
--acento:#cee800;--acentosuave:#cee800;--foco:#cee800;--err:#ffd2c7;--video:#333333}
*{box-sizing:border-box}
[hidden]{display:none!important}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:400 1rem/1.55 var(--sans);overflow-x:clip}
a{color:var(--fuerte);text-underline-offset:.2em}
a:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible,summary:focus-visible{outline:2px solid var(--foco);outline-offset:2px}
.wrap{max-width:34rem;margin:0 auto;padding:1.4rem max(16px,env(safe-area-inset-right)) 2.4rem max(16px,env(safe-area-inset-left))}
.wide{max-width:74rem}
.marca{display:flex;justify-content:space-between;align-items:baseline;gap:1rem}
.wordmark{font:400 1.45rem/1 var(--display);letter-spacing:-.02em;color:var(--fuerte);text-decoration:none}
.linea{border:0;height:1px;background:var(--regla);width:100vw;margin:1.1rem calc(50% - 50vw) 2.6rem}
h1{font:400 clamp(3rem,13vw,5.2rem)/.9 var(--display);margin:0 0 1.2rem;letter-spacing:-.03em;color:var(--titulo);text-wrap:balance}
h2{font:400 1.9rem/1 var(--display);letter-spacing:-.02em;margin:0 0 .6rem;color:var(--fuerte)}
.lead{color:var(--fg);font-size:1.05rem;max-width:60ch;margin:0}
form{display:grid;gap:2.2rem;margin-top:2.4rem}
fieldset{border:0;margin:0;padding:0;display:grid;gap:.7rem;min-width:0}
legend{font:500 1.05rem/1.3 var(--sans);color:var(--fuerte);padding:0;margin-bottom:.7rem}
.hint{color:var(--mut);font-size:.88rem;font-weight:400;margin:0}
.chips{display:flex;flex-wrap:wrap;gap:.5rem}
.chip{position:relative}
.chip input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.chip span{display:inline-block;padding:.6rem 1rem;border:1px solid var(--line);border-radius:999px;font-size:.92rem;transition:background .15s,color .15s,border-color .15s}
.chip input:checked+span{background:var(--chipon);color:var(--chiponfg);border-color:var(--chipon);font-weight:500}
.chip input:focus-visible+span{outline:2px solid var(--foco);outline-offset:2px}
label.campo,.campo{display:grid;gap:.4rem;font-size:.92rem;color:var(--mut)}
input[type=text],input[type=url],input[type=password],input[type=number],textarea{font:inherit;color:var(--campofg);background:var(--campo);border:1px solid transparent;border-radius:.9rem;padding:.8rem .95rem;width:100%}
.campo-num input{max-width:9rem;font-variant-numeric:tabular-nums}
input:focus,textarea:focus{border-color:var(--foco);outline:none}
input::placeholder,textarea::placeholder{color:var(--placeholder)}
textarea{min-height:9rem;resize:vertical;line-height:1.5}
.contador{font-size:.8rem;color:var(--mut);text-align:right;font-variant-numeric:tabular-nums}
.dos{display:grid;grid-template-columns:1fr 1fr;gap:.8rem}
@media(max-width:28rem){.dos{grid-template-columns:1fr}}
button,.boton{font:500 .98rem/1 var(--sans);border-radius:.9rem;padding:.9rem 1.15rem;border:1px solid var(--line);background:transparent;color:var(--fg);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:.5rem}
button:hover,.boton:hover{border-color:var(--fg)}
button:disabled{opacity:.5;cursor:default}
summary.boton{list-style:none;width:max-content}summary.boton::-webkit-details-marker{display:none}.editar[open]>summary.boton{border-color:var(--fg)}
.primario{background:var(--primario);color:var(--primariofg);border-color:var(--primario)}
.primario:hover{border-color:var(--primario);filter:brightness(1.05)}
.fila{display:flex;flex-wrap:wrap;gap:.6rem;align-items:center}
.video-box{display:grid;gap:.7rem}
.video-box video{width:100%;max-height:70vh;border-radius:1.4rem;background:var(--video);aspect-ratio:9/16;object-fit:cover}
@media(min-width:40rem){.video-box video{aspect-ratio:16/9}}
.grabando{display:inline-flex;align-items:center;gap:.5rem;font-variant-numeric:tabular-nums;color:var(--fg)}
.grabando::before{content:"";width:.7rem;height:.7rem;border-radius:50%;background:#ff5a45;animation:latido 1s infinite}
@keyframes latido{50%{opacity:.25}}
.permiso{display:flex;gap:.75rem;align-items:flex-start;font-size:.92rem;color:var(--fg)}
.permiso input{width:1.25rem;height:1.25rem;margin:.1rem 0 0;accent-color:var(--chipon);flex:none}
progress{width:100%;height:.4rem;accent-color:var(--chipon)}
.error{color:var(--err);margin:0}
.ok{display:grid;gap:1rem}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(8.5rem,1fr));gap:1.2rem 1.6rem;margin:2rem 0 0;padding:1.4rem 1.6rem;list-style:none;background:var(--bloque);color:var(--bloquefg);border-radius:1.4rem}
.stats li{display:grid;gap:.3rem;align-content:start}
.stats b{font:400 clamp(2.2rem,8vw,3.2rem)/.9 var(--display);white-space:nowrap;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.stats span{font-size:.85rem;line-height:1.3;color:var(--bloquemut)}
.ciudades-linea{margin:.9rem 0 0}
@media(min-width:48rem){.stats{grid-template-columns:repeat(4,minmax(0,1fr))}}
.muro{columns:19rem;column-gap:1rem;margin-top:2rem}
.tarjeta{break-inside:avoid;margin:0 0 1rem;background:var(--tarjeta);color:var(--tarjetafg);border-radius:1.4rem;padding:1.3rem;display:grid;gap:.9rem}
.tarjeta video{width:100%;border-radius:.9rem;background:#000;max-height:32rem}
.fotos{display:grid;grid-template-columns:repeat(auto-fill,minmax(7rem,1fr));gap:.6rem}
.fotos:empty{display:none}
.foto-mini{position:relative;aspect-ratio:1;border-radius:.9rem;overflow:hidden;background:var(--video)}
.foto-mini img{width:100%;height:100%;object-fit:cover;display:block}
.foto-mini button{position:absolute;top:.35rem;right:.35rem;padding:.35rem .6rem;font-size:.78rem;border-radius:999px;background:rgba(28,28,28,.8);color:#fff;border:0}
.galeria{display:grid;gap:.4rem;grid-template-columns:1fr 1fr}
.galeria a{display:block;min-width:0}
.galeria img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:.9rem;display:block;background:#000}
.galeria.n1{grid-template-columns:1fr}.galeria.n1 img{aspect-ratio:auto;max-height:32rem}
.galeria.n3 a:first-child{grid-column:1/-1}.galeria.n3 a:first-child img{aspect-ratio:16/10}
.tarjeta .texto{margin:0;white-space:pre-line;font:400 1.5rem/1.15 var(--display);letter-spacing:-.01em;color:var(--tarjetafg)}
.tarjeta .quien{font-weight:500;color:var(--tarjetafg)}
.tarjeta .meta{color:var(--tarjetamut);font-size:.85rem}
.tarjeta a{color:var(--tarjetafg)}
.tarjeta button{color:var(--tarjetafg);border-color:rgba(255,255,255,.28)}
.tarjeta .primario{color:var(--primariofg);border-color:var(--primario)}
.tarjeta summary{cursor:pointer}
.tags{display:flex;flex-wrap:wrap;gap:.2rem .9rem}
.tag{font-size:.78rem;color:var(--tarjetaac)}
.link{word-break:break-all;font-size:.92rem}
.vista{display:grid;border-radius:.9rem;overflow:hidden;text-decoration:none;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);transition:border-color .15s}
.vista:hover{border-color:rgba(255,255,255,.4)}
.vista img{width:100%;aspect-ratio:1200/630;object-fit:cover;display:block;background:#000}
.vista-texto{display:grid;gap:.25rem;padding:.75rem .95rem .85rem;min-width:0}
.vista-texto b{font-weight:500;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.vista-texto .desc{font-size:.85rem;line-height:1.4;color:var(--tarjetamut);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.vista-texto .link{color:var(--tarjetaac);font-size:.82rem}
.cupo{margin-top:1.4rem;padding:1.1rem 1.3rem;border-radius:1.4rem;background:var(--campo);color:var(--campofg);display:grid;gap:.6rem;max-width:40rem}
.cupo p{margin:0;font-size:.92rem}
.cupo.aviso{background:var(--bloque);color:var(--bloquemut)}.cupo.aviso b{color:var(--bloquefg)}
.cupo.lleno{background:var(--err);color:#fff}
.medidor{height:.45rem;border-radius:999px;background:rgba(127,127,127,.3);overflow:hidden}
.medidor span{display:block;height:100%;background:currentColor;border-radius:999px}
.vacio{border:1px dashed var(--line);border-radius:1.4rem;padding:2rem;margin-top:2rem;color:var(--fg)}
.cabeza{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:1.2rem}
.cabeza h1{margin:0}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}`;

/** Which palette the pages use. "gris" or "oliva"; any page can preview the other with ?paleta=oliva. */
export type Paleta = "gris" | "oliva";
export const PALETA: Paleta = "gris";
const THEME_COLOR: Record<Paleta, string> = {
  gris: "#e5e5e5",
  oliva: "#5b5d52",
};
/** Runs before paint so a preview never flashes the default palette. Only the two names are accepted. */
const PALETA_JS = `(()=>{try{const p=new URLSearchParams(location.search).get("paleta");if(p!=="gris"&&p!=="oliva")return;document.documentElement.dataset.paleta=p;
document.addEventListener("DOMContentLoaded",()=>{for(const a of document.querySelectorAll('a[href^="/"]')){const u=new URL(a.href);u.searchParams.set("paleta",p);a.href=u.pathname+u.search+u.hash}})}catch(e){}})();`;

/** Wordmark row and lime rule, as on the RBR palette sheet and the invitations. */
const MARCA = `<header class="marca"><a class="wordmark" href="/muro">Release Before Ready®</a></header><hr class="linea">`;

const FUENTES = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Albert+Sans:wght@400;500;600&family=Instrument+Serif&display=swap">`;

const SITIO = "https://rbr-muro.vravura.workers.dev/";
const PORTADA = new URL("assets/rbr-muro-experiencias-v1.jpg", SITIO).href;
const DESCRIPCION =
  "Comparte lo que construiste, aprendiste y viviste en RBR. Deja un texto, fotos, un video o el link de tu proyecto.";
const PORTADA_ALT =
  "RBR Muro. ¿Qué te dejó RBR? Lo que construiste, aprendiste y compartiste. Comparte tu experiencia.";
// These tags are rendered on the server: link-preview crawlers do not need to run JavaScript.
const COMPARTIR = `<meta name="description" content="${DESCRIPCION}">
<meta property="og:type" content="website">
<meta property="og:locale" content="es_MX">
<meta property="og:site_name" content="RBR Muro">
<meta property="og:title" content="RBR Muro · ¿Qué te dejó RBR?">
<meta property="og:description" content="${DESCRIPCION}">
<meta property="og:url" content="${SITIO}">
<meta property="og:image" content="${PORTADA}">
<meta property="og:image:secure_url" content="${PORTADA}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${PORTADA_ALT}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="RBR Muro · ¿Qué te dejó RBR?">
<meta name="twitter:description" content="${DESCRIPCION}">
<meta name="twitter:image" content="${PORTADA}">
<meta name="twitter:image:alt" content="${PORTADA_ALT}">`;

function shell(title: string, body: string, extraStyle = ""): string {
  return `<!doctype html><html lang="es" data-paleta="${PALETA}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="${THEME_COLOR[PALETA]}"><title>${escapeHtml(title)}</title>${COMPARTIR}<script>${PALETA_JS}</script>${FUENTES}<style>${STYLE}${extraStyle}</style></head><body>${body}</body></html>`;
}

export function mensajePage(titulo: string, texto: string): string {
  return shell(
    titulo,
    `<main class="wrap">${MARCA}<h1>${escapeHtml(titulo)}</h1><p class="lead">${escapeHtml(texto)}</p><p><a href="/">Volver al formulario</a></p></main>`,
  );
}

/* ---------- Form ---------- */

/** `subidas` false once the storage cap is reached: video and photos are hidden, text and links still go in. */
export function formPage(subidas = true): string {
  const tipos = Object.entries(TIPOS)
    .map(
      ([k, v]) =>
        `<label class="chip"><input type="checkbox" name="tipos" value="${k}" id="tipo-${k}"><span>${escapeHtml(v)}</span></label>`,
    )
    .join("");
  return shell(
    "RBR Muro · Comparte tu experiencia",
    `<main class="wrap">
${MARCA}
<div id="intro"><h1>¿Qué te dejó RBR?</h1>
<p class="lead">Lo que construiste, a quién conociste, quién te ayudó.</p></div>

<form id="aporte" novalidate>
<fieldset>
<legend>¿Qué compartes?</legend>
<div class="chips">${tipos}</div>
</fieldset>

<fieldset>
<legend><label for="texto">Cuéntanos</label></legend>
<textarea id="texto" name="texto" maxlength="${LIMITES.texto}" placeholder="¿Qué idea llevaste o qué construiste? ¿Qué pasó después? ¿A quién conociste, quién te ayudó o a quién ayudaste?"></textarea>
<div class="contador" id="contador" aria-live="polite">0 / ${LIMITES.texto}</div>
</fieldset>

<fieldset>
<legend><label for="link">Link de lo que hiciste <span class="hint">(opcional)</span></label></legend>
<input type="url" id="link" name="link" inputmode="url" autocomplete="url" placeholder="https://" maxlength="${LIMITES.link}">
</fieldset>

${subidas ? "" : `<p class="hint">Por ahora el muro ya no recibe videos ni fotos. Puedes compartir tu texto y tu link.</p>`}
<fieldset${subidas ? "" : " hidden"}>
<legend>Video <span class="hint">(opcional, hasta 1 minuto)</span></legend>
<div class="fila" id="video-botones">
<button type="button" id="grabar">Grabar aquí</button>
<label class="boton" for="archivo">Elegir de mi galería</label>
<input type="file" id="archivo" accept="video/*" hidden>
</div>
<div class="video-box" id="camara-box" hidden>
<video id="camara" playsinline muted autoplay></video>
<div class="fila"><button type="button" class="primario" id="rec">Empezar a grabar</button><button type="button" id="cancelar-cam">Cancelar</button><span class="grabando" id="tiempo" hidden>0:00 / 1:00</span></div>
</div>
<div class="video-box" id="vista-box" hidden>
<video id="vista" playsinline controls></video>
<div class="fila"><span class="hint" id="vista-info"></span><button type="button" id="quitar">Quitar video</button></div>
</div>
<p class="error" id="video-error" role="alert" hidden></p>
</fieldset>

<fieldset${subidas ? "" : " hidden"}>
<legend>Fotos <span class="hint">(opcional, hasta ${MAX_FOTOS})</span></legend>
<div class="fotos" id="fotos-lista"></div>
<div class="fila"><label class="boton" for="fotos-archivo" id="fotos-boton">Elegir fotos</label><input type="file" id="fotos-archivo" accept="image/*" multiple hidden></div>
<p class="error" id="fotos-error" role="alert" hidden></p>
</fieldset>

<fieldset>
<legend>Sobre ti <span class="hint">(todo opcional)</span></legend>
<div class="dos">
<label class="campo" for="nombre">Nombre o apodo<input type="text" id="nombre" name="nombre" maxlength="${LIMITES.nombre}" autocomplete="nickname"></label>
<label class="campo" for="ciudad">Ciudad<input type="text" id="ciudad" name="ciudad" maxlength="${LIMITES.ciudad}" autocomplete="address-level2"></label>
</div>
<label class="campo" for="primera">¿Cuál fue tu primer RBR?<input type="text" id="primera" name="primera" maxlength="${LIMITES.primera}" placeholder="Ciudad y fecha, aunque sea aproximada"></label>
<label class="campo campo-num" for="veces">¿Cuántas veces has ido a un RBR?<input type="number" id="veces" name="veces" inputmode="numeric" min="1" max="${MAX_VECES}" step="1" placeholder="Ej. 3"></label>
</fieldset>

<fieldset>
<label class="permiso" for="permiso"><input type="checkbox" id="permiso" name="permiso"><span>Acepto que se muestre en el muro de Release Before Ready y en sus eventos. Lo revisamos antes de publicarlo. <a href="/privacidad">Qué guardamos</a>.</span></label>
</fieldset>

<div style="display:grid;gap:.8rem">
<button type="submit" class="primario" id="enviar">Enviar</button>
<progress id="progreso" max="100" value="0" hidden></progress>
<p class="hint" id="estado" aria-live="polite"></p>
<p class="error" id="error" role="alert" hidden></p>
</div>
</form>

<section class="ok" id="listo" hidden>
<h1>Gracias. Ya llegó.</h1>
<p class="lead">Lo revisamos antes de mostrarlo y aparece en el muro en cuanto lo aprobemos.</p>
<div class="fila"><a class="boton primario" href="/muro">Ver el muro</a><a class="boton" href="/">Compartir otra cosa</a></div>
</section>
<p class="hint" style="margin-top:3rem"><a href="/muro">Ver el muro</a></p>
</main>
<script>${FORM_JS}</script>`,
  );
}

const FORM_JS = `(()=>{
const $=id=>document.getElementById(id);
const MAX_S=60, MAX_B=${LIMITES.video}, LIGERO=12*1048576, VBPS=1200000, ABPS=96000;
const form=$("aporte"), texto=$("texto"), contador=$("contador");
let blob=null, porComprimir=false, comprimido=null, subido=null, stream=null, rec=null, chunks=[], tick=null, inicio=0;

texto.addEventListener("input",()=>{contador.textContent=[...texto.value].length+" / ${LIMITES.texto}"});

const err=(el,msg)=>{el.textContent=msg||"";el.hidden=!msg};
const mb=b=>(b/1048576).toFixed(1).replace(".0","")+" MB";

function tipoDe(f){
  if(f.type)return f.type;
  const ext=(f.name||"").split(".").pop().toLowerCase();
  return {mp4:"video/mp4",m4v:"video/x-m4v",mov:"video/quicktime",webm:"video/webm","3gp":"video/3gpp"}[ext]||"";
}
function mostrarVista(b,comprimir){
  blob=b; porComprimir=Boolean(comprimir); comprimido=null; subido=null;
  const v=$("vista"); if(v.src)URL.revokeObjectURL(v.src);
  v.src=URL.createObjectURL(b);
  $("vista-info").textContent=porComprimir?"Video listo · lo aligeramos al enviar":"Video listo · "+mb(b.size);
  $("vista-box").hidden=false; $("camara-box").hidden=true; $("video-botones").hidden=true;
}
function apagarCamara(){
  if(tick)clearInterval(tick); tick=null;
  if(stream)stream.getTracks().forEach(t=>t.stop()); stream=null;
  $("camara").srcObject=null;
}
function elegirFormato(){
  if(!window.MediaRecorder)return null;
  const c=["video/mp4;codecs=avc1.42E01E,mp4a.40.2","video/mp4","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"];
  return c.find(t=>MediaRecorder.isTypeSupported(t))||"";
}

$("grabar").addEventListener("click",async()=>{
  err($("video-error"));
  const formato=elegirFormato();
  if(formato===null||!navigator.mediaDevices){err($("video-error"),"Tu navegador no puede grabar aquí. Usa «Elegir de mi galería» y graba con la cámara del teléfono.");return}
  try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user",width:{ideal:1280},height:{ideal:720}},audio:true});
  }catch(e){
    err($("video-error"),"No se pudo abrir la cámara. Revisa que el navegador tenga permiso de cámara y micrófono, o usa «Elegir de mi galería».");return;
  }
  $("camara").srcObject=stream; $("camara-box").hidden=false; $("video-botones").hidden=true;
  $("rec").textContent="Empezar a grabar"; $("rec").dataset.formato=formato;
});

$("rec").addEventListener("click",()=>{
  if(rec&&rec.state==="recording"){rec.stop();return}
  const formato=$("rec").dataset.formato;
  chunks=[];
  try{
    rec=new MediaRecorder(stream,Object.assign({videoBitsPerSecond:VBPS,audioBitsPerSecond:ABPS},formato?{mimeType:formato}:{}));
  }catch(e){err($("video-error"),"No se pudo empezar a grabar. Usa «Elegir de mi galería».");return}
  rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
  rec.onstop=()=>{
    const tipo=(rec.mimeType||formato||"video/webm").split(";")[0];
    apagarCamara(); $("tiempo").hidden=true;
    mostrarVista(new Blob(chunks,{type:tipo}));
  };
  rec.start(1000); inicio=Date.now();
  $("rec").textContent="Detener"; $("tiempo").hidden=false; $("cancelar-cam").hidden=true;
  const pinta=()=>{const s=Math.min(MAX_S,Math.floor((Date.now()-inicio)/1000));$("tiempo").textContent="0:"+String(s).padStart(2,"0")+" / 1:00";if(s>=MAX_S&&rec.state==="recording")rec.stop()};
  pinta(); tick=setInterval(pinta,250);
});

$("cancelar-cam").addEventListener("click",()=>{apagarCamara();$("camara-box").hidden=true;$("video-botones").hidden=false});

$("archivo").addEventListener("change",e=>{
  err($("video-error"));
  const f=e.target.files&&e.target.files[0]; e.target.value="";
  if(!f)return;
  const tipo=tipoDe(f);
  if(!tipo.startsWith("video/")){err($("video-error"),"Ese archivo no es un video.");return}
  mostrarVista(f.type?f:new Blob([f],{type:tipo}),f.size>LIGERO);
  const v=$("vista");
  v.onloadedmetadata=()=>{if(v.duration&&isFinite(v.duration)&&v.duration>MAX_S){porComprimir=true;$("vista-info").textContent="Video listo · usamos el primer minuto y lo aligeramos al enviar"}};
});

/* Re-encodes a gallery video in the phone, in real time: plays it into a canvas at most 1280 px wide
   and records that at about 1.2 Mbit/s, keeping the first minute. The sound goes through an
   AudioContext created during the tap on «Enviar», so it is recorded but not played aloud. */
function comprimirVideo(original,ac,avance){
  return new Promise((ok,mal)=>{
    const formato=elegirFormato(); if(formato===null||!ac)return mal(new Error("sin compresión con audio"));
    const v=document.createElement("video"); v.playsInline=true; v.preload="auto";
    const u=URL.createObjectURL(original); v.src=u;
    let r=null, pistas=[], vivo=true, terminado=false;
    const limpiar=()=>{vivo=false;clearTimeout(plazo);v.pause();if(r&&r.state!=="inactive")try{r.stop()}catch(x){}pistas.forEach(t=>t.stop());v.removeAttribute("src");v.load();URL.revokeObjectURL(u)};
    const falla=e=>{if(terminado)return;terminado=true;limpiar();mal(e instanceof Error?e:new Error("no se pudo"))};
    const plazo=setTimeout(()=>falla(new Error("La compresión tardó demasiado")),90000);
    v.onerror=()=>falla(new Error("no abre"));
    v.onloadedmetadata=async()=>{
      v.onloadedmetadata=null;
      try{
        const k=Math.min(1,1280/Math.max(v.videoWidth||1280,v.videoHeight||720));
        const W=Math.max(2,Math.round((v.videoWidth||1280)*k/2)*2), H=Math.max(2,Math.round((v.videoHeight||720)*k/2)*2);
        const c=document.createElement("canvas"); c.width=W; c.height=H; const g=c.getContext("2d");
        pistas=[...c.captureStream(30).getVideoTracks()];
        const src=ac.createMediaElementSource(v);const dst=ac.createMediaStreamDestination();src.connect(dst);pistas.push(...dst.stream.getAudioTracks());
        r=new MediaRecorder(new MediaStream(pistas),Object.assign({videoBitsPerSecond:VBPS,audioBitsPerSecond:ABPS},formato?{mimeType:formato}:{}));
        const partes=[]; r.ondataavailable=e=>{if(e.data&&e.data.size)partes.push(e.data)};
        const total=Math.min(isFinite(v.duration)?v.duration:MAX_S,MAX_S);
        const parar=()=>{if(!vivo)return;vivo=false;v.pause();if(r.state!=="inactive")r.stop()};
        r.onerror=()=>falla(new Error("Falló la compresión"));
        r.onstop=()=>{if(terminado)return;terminado=true;const b=new Blob(partes,{type:(r.mimeType||formato||"video/webm").split(";")[0]});limpiar();ok(b)};
        const cuadro=()=>{if(!vivo)return;g.drawImage(v,0,0,W,H);avance(Math.min(v.currentTime,total),total);
          if(v.currentTime>=MAX_S)return parar();
          if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(cuadro);else requestAnimationFrame(cuadro)};
        v.onended=parar;
        if(ac&&ac.state==="suspended")await ac.resume();
        r.start(1000); await v.play(); cuadro();
      }catch(e){falla(e)}
    };
  });
}

$("quitar").addEventListener("click",()=>{
  blob=null; subido=null; const v=$("vista"); if(v.src)URL.revokeObjectURL(v.src); v.removeAttribute("src"); v.load();
  $("vista-box").hidden=true; $("video-botones").hidden=false;
});

const MAX_F=${MAX_FOTOS};
let fotos=[];
function pintarFotos(){
  const l=$("fotos-lista"); l.textContent="";
  fotos.forEach((f,k)=>{
    const d=document.createElement("div"); d.className="foto-mini";
    const im=document.createElement("img"); im.src=f.url; im.alt="Foto "+(k+1);
    const b=document.createElement("button"); b.type="button"; b.textContent="Quitar"; b.setAttribute("aria-label","Quitar foto "+(k+1));
    b.addEventListener("click",()=>{URL.revokeObjectURL(f.url);fotos.splice(k,1);pintarFotos()});
    d.append(im,b); l.append(d);
  });
  $("fotos-boton").hidden=fotos.length>=MAX_F;
}
function abrirImagen(file){
  return new Promise((ok,mal)=>{const u=URL.createObjectURL(file);const im=new Image();
    im.onload=()=>{URL.revokeObjectURL(u);ok(im)};im.onerror=()=>{URL.revokeObjectURL(u);mal(new Error("no abre"))};im.src=u});
}
/* Shrinks to 1600 px on the long side and re-encodes as JPEG: the photo weighs little, HEIC from an
   iPhone becomes JPEG, and the location data photos carry is not copied. */
async function achicar(file){
  let img; try{img=await createImageBitmap(file)}catch(e){img=await abrirImagen(file)}
  const w=img.width||img.naturalWidth, h=img.height||img.naturalHeight;
  if(!w||!h)throw new Error("vacía");
  const k=Math.min(1,1600/Math.max(w,h));
  const c=document.createElement("canvas"); c.width=Math.round(w*k); c.height=Math.round(h*k);
  c.getContext("2d").drawImage(img,0,0,c.width,c.height);
  return await new Promise((ok,mal)=>c.toBlob(b=>b?ok(b):mal(new Error("sin blob")),"image/jpeg",0.8));
}
$("fotos-archivo").addEventListener("change",async e=>{
  err($("fotos-error"));
  const elegidas=[...(e.target.files||[])]; e.target.value="";
  const libres=MAX_F-fotos.length;
  if(elegidas.length>libres)err($("fotos-error"),"Puedes subir hasta "+MAX_F+" fotos; tomamos las primeras "+libres+".");
  for(const f of elegidas.slice(0,libres)){
    try{const b=await achicar(f);fotos.push({blob:b,url:URL.createObjectURL(b)})}
    catch(x){err($("fotos-error"),"No pudimos abrir «"+(f.name||"esa foto")+"». Prueba con una foto JPG o PNG.")}
  }
  pintarFotos();
});
async function subirFoto(b){
  const r=await fetch("/api/foto",{method:"POST",headers:{"Content-Type":"image/jpeg"},body:b});
  let j={}; try{j=await r.json()}catch(e){}
  if(!r.ok||!j.fotoId)throw new Error(j.error||"No se pudo subir una foto. Revisa tu conexión e intenta otra vez.");
  return j.fotoId;
}

function subirVideo(b){
  return new Promise((ok,mal)=>{
    const x=new XMLHttpRequest();
    x.open("POST","/api/video");
    x.setRequestHeader("Content-Type",b.type||"video/mp4");
    const p=$("progreso"); p.hidden=false; p.value=0;
    x.upload.onprogress=e=>{if(e.lengthComputable){p.value=Math.round(e.loaded/e.total*100);$("estado").textContent="Subiendo video… "+p.value+"%"}};
    x.onload=()=>{let j={};try{j=JSON.parse(x.responseText)}catch(e){}
      if(x.status>=200&&x.status<300&&j.videoId)ok(j.videoId);else mal(new Error(j.error||"No se pudo subir el video. Revisa tu conexión e intenta otra vez."))};
    x.onerror=()=>mal(new Error("Se cortó la conexión al subir el video. Intenta otra vez con mejor señal o con wifi."));
    x.send(b);
  });
}

form.addEventListener("submit",async e=>{
  e.preventDefault(); err($("error"));
  if(rec&&rec.state==="recording"){err($("error"),"Detén la grabación antes de enviar.");return}
  if(!$("permiso").checked){err($("error"),"Marca la casilla de permiso para poder mostrar tu aporte.");$("permiso").focus();return}
  const vs=$("veces").value.trim();
  if(vs&&!(/^\\d{1,2}$/.test(vs)&&+vs>=1&&+vs<=${MAX_VECES})){err($("error"),"En «¿Cuántas veces has ido?» escribe un número entero entre 1 y ${MAX_VECES}, o déjalo vacío.");$("veces").focus();return}
  if(!texto.value.trim()&&!$("link").value.trim()&&!blob&&!fotos.length){err($("error"),"Escribe algo, deja un link, sube una foto o graba un video: con uno basta.");texto.focus();return}
  const btn=$("enviar"); btn.disabled=true;
  /* Created inside the tap, before any await: phones only let audio start from a gesture. */
  let ac=null;
  if(blob&&porComprimir&&!(comprimido&&comprimido.de===blob)){try{ac=new (window.AudioContext||window.webkitAudioContext)()}catch(x){ac=null}}
  try{
    let videoId=null;
    if(blob){
      let aSubir=blob;
      if(porComprimir){
        if(!(comprimido&&comprimido.de===blob)){
          let b=null;
          try{b=await comprimirVideo(blob,ac,(t,tot)=>{$("estado").textContent="Aligerando video… "+Math.round(t)+" de "+Math.round(tot)+" s · no cierres esta pantalla"})}catch(x){b=null}
          if(!b||!b.size)throw new Error("No pudimos aligerar este video en tu teléfono. Grábalo con «Grabar aquí» o elige uno de menos de 12 MB y hasta un minuto.");
          if(b.size>blob.size&&blob.size<=LIGERO)b=blob;
          comprimido={de:blob,b};
        }
        aSubir=comprimido.b;
      }
      if(aSubir.size>MAX_B)throw new Error("El video sigue pesando "+mb(aSubir.size)+". Grábalo con «Grabar aquí» o elige uno más corto.");
      if(subido&&subido.blob===aSubir)videoId=subido.id; else{ videoId=await subirVideo(aSubir); subido={blob:aSubir,id:videoId}; }
    }
    const fotoIds=[];
    for(let k=0;k<fotos.length;k++){const f=fotos[k];
      if(!f.id){$("estado").textContent="Subiendo fotos… "+(k+1)+" de "+fotos.length;f.id=await subirFoto(f.blob)}
      fotoIds.push(f.id)}
    $("estado").textContent="Enviando…";
    const datos={
      tipos:[...form.querySelectorAll('input[name=tipos]:checked')].map(i=>i.value),
      texto:texto.value, link:$("link").value, nombre:$("nombre").value, ciudad:$("ciudad").value,
      primera:$("primera").value, veces:$("veces").value.trim(),
      consentimiento:true, videoId, fotoIds
    };
    const r=await fetch("/api/aporte",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(datos)});
    let j={}; try{j=await r.json()}catch(e){}
    if(!r.ok){fotos.forEach(f=>{delete f.id});throw new Error(j.error||"No se pudo enviar. Intenta otra vez.")}
    apagarCamara(); form.hidden=true; $("intro").hidden=true; $("listo").hidden=false; window.scrollTo({top:0,behavior:"smooth"});
  }catch(x){
    err($("error"),x.message); $("estado").textContent=""; $("progreso").hidden=true;
  }finally{btn.disabled=false;if(ac)try{ac.close()}catch(x){}}
});
})();`;

/* ---------- Wall ---------- */

/** What the public sees of an aporte: no state, no internal fields. */
export interface AportePublico {
  id: string;
  tipos: string[];
  texto: string;
  link: string;
  nombre: string;
  ciudad: string;
  primera: string;
  veces: number | null;
  video: boolean;
  fotos: string[];
  /** Preview of the link; `imagen` is a path on this site, never the shared site's address. */
  vista: { titulo: string; descripcion: string; sitio: string; imagen: string | null } | null;
}

export const publico = (a: Aporte): AportePublico => ({
  id: a.id,
  tipos: a.tipos.map((t) => TIPOS[t]),
  texto: a.texto,
  link: a.link,
  nombre: a.nombre,
  ciudad: a.ciudad,
  primera: a.primera,
  veces: a.veces,
  video: Boolean(a.video),
  fotos: a.fotos,
  vista: ((v) =>
    v
      ? {
          titulo: v.titulo,
          descripcion: v.descripcion,
          sitio: v.sitio,
          imagen: v.imagen ? `/p/${a.id}?v=${v.version}` : null,
        }
      : null)(vistaVigente(a)),
});

const vecesTexto = (v: number | null) =>
  v ? (v === 1 ? "ha ido 1 vez" : `ha ido ${v} veces`) : "";

function linkVisible(link: string): string {
  try {
    const u = new URL(link);
    const ruta = u.pathname === "/" ? "" : u.pathname;
    const t = `${u.hostname.replace(/^www\./, "")}${ruta}`;
    return t.length > 48 ? `${t.slice(0, 47)}…` : t;
  } catch {
    return link;
  }
}

/** The link as a card: the page's image, its title and the address. Plain address when there is no preview. */
function linkHtml(a: AportePublico): string {
  if (!a.link) return "";
  const atributos = `href="${escapeHtml(a.link)}" target="_blank" rel="noopener noreferrer nofollow"`;
  const v = a.vista;
  if (!v || (!v.imagen && !v.titulo))
    return `<a class="link" ${atributos}>${escapeHtml(linkVisible(a.link))} ↗</a>`;
  return `<a class="vista" ${atributos}>${v.imagen ? `<img src="${escapeHtml(v.imagen)}" alt="Vista previa de ${escapeHtml(v.titulo || v.sitio)}" loading="lazy">` : ""}<span class="vista-texto">${v.titulo ? `<b>${escapeHtml(v.titulo)}</b>` : ""}${v.descripcion ? `<span class="desc">${escapeHtml(v.descripcion)}</span>` : ""}<span class="link">${escapeHtml(linkVisible(a.link))} ↗</span></span></a>`;
}

export function tarjeta(a: AportePublico, extra = ""): string {
  const quien = a.nombre || "Anónimo";
  const meta = [
    a.primera ? `Primer RBR: ${a.primera}` : "",
    vecesTexto(a.veces),
  ]
    .filter(Boolean)
    .join(" · ");
  return `<article class="tarjeta" id="a-${a.id}">
${a.tipos.length ? `<div class="tags">${a.tipos.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</div>` : ""}
${a.video ? `<video src="/v/${a.id}" controls playsinline preload="metadata"></video>` : ""}
${a.fotos.length ? `<div class="galeria n${a.fotos.length}">${a.fotos.map((f, k) => `<a href="/f/${f}" target="_blank" rel="noopener"><img src="/f/${f}" alt="Foto ${k + 1} de ${escapeHtml(quien)}" loading="lazy"></a>`).join("")}</div>` : ""}
${a.texto ? `<p class="texto">${escapeHtml(a.texto)}</p>` : ""}
${linkHtml(a)}
<div><div class="quien">${escapeHtml(quien)}${a.ciudad ? ` <span class="meta">· ${escapeHtml(a.ciudad)}</span>` : ""}</div>${meta ? `<div class="meta">${escapeHtml(meta)}</div>` : ""}</div>
${extra}
</article>`;
}

/* RBR as a whole, not this wall: the wall alone is too small a number to open with.
   Cities: every city with a real edition (check-in by event, 2026-10-24: CDMX, GDL, SF, MTY, BOG, SCL,
   BUE, MDE; Querétaro 29/ago) plus San Luis Potosí, 28/nov. Asistentes, miembros, proyectos e ideas, ediciones:
   Milo, 2026-11-27 (Infobae had 1,700+ on 5 ago 2026). Repiten: 283 of 945 check-ins came back
   (by event, 2026-10-24, without SF). Horas: estimate, 1,800 attendees × 8 to 10 hours. */
export const CIUDADES_RBR: readonly {
  ciudad: string;
  pais: string;
  nueva?: string;
}[] = [
  { ciudad: "Ciudad de México", pais: "México" },
  { ciudad: "Guadalajara", pais: "México" },
  { ciudad: "Monterrey", pais: "México" },
  { ciudad: "Querétaro", pais: "México" },
  { ciudad: "San Luis Potosí", pais: "México", nueva: "28 nov · primera vez" },
  { ciudad: "San Francisco", pais: "Estados Unidos" },
  { ciudad: "Bogotá", pais: "Colombia" },
  { ciudad: "Medellín", pais: "Colombia" },
  { ciudad: "Santiago", pais: "Chile" },
  { ciudad: "Buenos Aires", pais: "Argentina" },
];
const PAISES_RBR = new Set(CIUDADES_RBR.map((c) => c.pais)).size;
export const CIFRAS_RBR: readonly [string, string][] = [
  ["+1,000", "proyectos e ideas trabajados"],
  ["+1,800", "asistentes"],
  ["+750", "miembros"],
  ["+15,000", "horas construyendo"],
  ["+30", "ediciones"],
  [String(CIUDADES_RBR.length), "ciudades"],
  [String(PAISES_RBR), "países"],
  ["3 de 10", "repiten"],
];

const cifrasHtml = () =>
  `<ul class="stats">${CIFRAS_RBR.map(([n, t]) => `<li><b>${escapeHtml(n)}</b><span>${escapeHtml(t)}</span></li>`).join("")}</ul>`;

/** The wall's headline: the event's own name, said by the people who did it. */
export const TITULO_MURO = "Lanzamos antes de estar listos.";

export function muroPage(aportes: AportePublico[]): string {
  const cuerpo = aportes.length
    ? `<div class="muro">${aportes.map((a) => tarjeta(a)).join("")}</div>`
    : `<div class="vacio"><p style="margin:0 0 1rem">Todavía no hay aportes en el muro. Los que llegan se revisan y aparecen aquí al aprobarse.</p><a class="boton primario" href="/">Comparte el tuyo</a></div>`;
  return shell(
    "Muro RBR",
    `<main class="wrap wide">
${MARCA}
<div class="cabeza"><h1>${TITULO_MURO}</h1><div class="fila"><a class="boton primario" href="/">Comparte el tuyo</a><a class="boton" href="/muro?presentar">Modo proyector</a></div></div>
${cifrasHtml()}
<p class="hint ciudades-linea">${CIUDADES_RBR.map((c) => escapeHtml(c.ciudad)).join(" · ")}</p>
${cuerpo}
</main>`,
  );
}

/* ---------- Projector ---------- */

const PRESENTAR_STYLE = `html,body{height:100%;overflow:hidden}
.p{height:100%;display:grid;grid-template-rows:auto 1fr auto;padding:clamp(1.2rem,2.6vw,2.6rem) clamp(1.2rem,4vw,4rem)}
.p .marca .wordmark{font-size:clamp(1.4rem,2vw,2rem)}
.p .linea{margin:1rem calc(50% - 50vw) 0}
#escena{display:grid;align-items:center;min-height:0;min-width:0;overflow:hidden;padding-block:clamp(1rem,3vh,2.5rem)}
.slide>*{min-width:0}
.slide{display:grid;gap:clamp(1.5rem,3.5vw,4rem);align-items:center;min-height:0;animation:entra .5s ease both}
.slide.con-video{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr)}
@media(max-aspect-ratio:1/1){.slide.con-video{grid-template-columns:1fr;grid-template-rows:auto auto}.slide video{max-height:36vh}}
.slide video{width:100%;height:100%;max-height:70vh;object-fit:contain;background:var(--video);border-radius:1.6rem;min-height:0}
.galeriap{display:grid;gap:.6rem;grid-template-columns:1fr 1fr;grid-auto-rows:minmax(0,1fr);height:min(70vh,100%);min-height:0}
.galeriap img{width:100%;height:100%;object-fit:cover;border-radius:1.2rem;min-height:0;display:block;background:var(--video)}
.galeriap.n1{grid-template-columns:1fr}.galeriap.n1 img{object-fit:contain}
.galeriap.n2{grid-auto-rows:1fr}
.galeriap.n3 img:first-child{grid-row:span 2}
@media(max-aspect-ratio:1/1){.galeriap{height:36vh}}
.cita{font:400 var(--t,3.4rem)/1.04 var(--display);letter-spacing:-.02em;color:var(--fuerte);margin:0;white-space:pre-line;text-wrap:pretty;min-width:0;max-width:26em;overflow:hidden}
.quienp{margin-top:1.6rem;font:500 clamp(1.1rem,1.7vw,1.5rem)/1.3 var(--sans);color:var(--acento)}
.quienp span{display:block;font-weight:400;color:var(--fg);font-size:.8em;margin-top:.3rem}
.linkp{display:inline-block;margin-top:1.1rem;font-size:clamp(1rem,1.3vw,1.2rem);color:var(--fg);word-break:break-all}
.linkp b{display:block;font:400 clamp(1.4rem,2.2vw,2.2rem)/1.1 var(--display);letter-spacing:-.01em;color:var(--fuerte);margin-bottom:.35rem;word-break:normal}
.vistap{width:100%;height:auto;max-height:70vh;object-fit:contain;border-radius:1.6rem;display:block;background:var(--video);min-height:0}
@media(max-aspect-ratio:1/1){.vistap{max-height:36vh}}
.tagsp{display:flex;gap:.3rem 1.1rem;flex-wrap:wrap;margin-bottom:1.3rem}
.tagsp .tag{font-size:clamp(.85rem,1vw,1rem);color:var(--acentosuave)}
.portada h1{font-size:clamp(3.4rem,min(9vw,15vh),9rem);margin:0;max-width:12ch}
.portada .stats{max-width:none;grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(1rem,3vh,2rem) 1.6rem;margin-top:clamp(1.2rem,3vh,2.4rem)}
.portada .stats b{font-size:clamp(2.4rem,min(5vw,8vh),5rem)}
.portada .stats span{font-size:clamp(.9rem,1.1vw,1.1rem)}
@media(max-width:48rem),(max-aspect-ratio:1/1){.portada .stats{grid-template-columns:repeat(2,minmax(0,1fr))}.portada .stats b{font-size:clamp(2.2rem,9vw,3.6rem)}}
.ciudades h1,.ejemplos h1{font-size:clamp(3rem,6.5vw,6.5rem);margin:0}
.ciudades ul{list-style:none;margin:clamp(1.4rem,4vh,3rem) 0 0;padding:clamp(1.3rem,2.6vw,2.6rem);background:var(--bloque);border-radius:1.4rem;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:clamp(1.2rem,3vh,2.4rem) clamp(1rem,2vw,2rem)}
@media(max-aspect-ratio:1/1){.ciudades ul{grid-template-columns:repeat(2,minmax(0,1fr))}}
.ciudades li{display:grid;gap:.4rem;align-content:start;min-width:0}
.ciudades b{font:400 clamp(1.6rem,2.7vw,3rem)/1 var(--display);letter-spacing:-.02em;color:var(--bloquemut)}
.ciudades span{font-size:clamp(.8rem,1vw,1rem);color:var(--bloquemut);opacity:.72}
.ciudades .nueva b{color:var(--bloquefg)}
.ciudades .nueva span{opacity:1;justify-self:start;background:var(--bloquefg);color:var(--bloque);border-radius:999px;padding:.2rem .6rem;font-weight:500}
.ejemplos .lista{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(.8rem,1.6vw,1.4rem);margin-top:clamp(1.2rem,3.5vh,2.6rem);align-items:start}
@media(max-aspect-ratio:1/1){.ejemplos .lista{grid-template-columns:1fr}.ejemplos .tarjeta img{display:none}}
.ejemplos .tarjeta{margin:0;min-width:0}
.ejemplos .tarjeta img{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:.9rem;display:block;background:#000}
.ejemplos .tarjeta .texto{font-size:clamp(1.25rem,1.9vw,2rem);display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden}
.barra{display:flex;justify-content:space-between;align-items:center;gap:1rem;font-size:.85rem;color:var(--fg);padding-top:1rem;border-top:1px solid var(--line)}
.barra .fila{justify-content:flex-end}
.barra button,.barra .boton{padding:.55rem .85rem;font-size:.85rem}
.puntos{font-variant-numeric:tabular-nums}
@keyframes entra{from{opacity:.001;transform:translateY(10px)}}
`;

/* Fixed opening slides, built here so names and figures live in one place (CIFRAS_RBR, CIUDADES_RBR). */
const portadaSlide = () =>
  `<div class="slide portada"><div><h1>${escapeHtml(TITULO_MURO)}</h1>${cifrasHtml()}</div></div>`;
const ciudadesSlide = () =>
  `<div class="slide ciudades"><div><h1>${CIUDADES_RBR.length} ciudades, ${PAISES_RBR} países.</h1><ul>${CIUDADES_RBR.map(
    (c) =>
      `<li${c.nueva ? ' class="nueva"' : ""}><b>${escapeHtml(c.ciudad)}</b><span>${escapeHtml(c.nueva ?? c.pais)}</span></li>`,
  ).join("")}</ul></div></div>`;

export function presentarPage(aportes: AportePublico[]): string {
  return shell(
    "Muro RBR · proyector",
    `<div class="p"><div><header class="marca"><span class="wordmark">Release Before Ready®</span></header><hr class="linea"></div><div id="escena"></div>
<div class="barra"><span class="puntos" id="puntos"></span>
<span class="fila"><a class="boton" href="/muro">← Volver al muro</a><button type="button" id="pausa" title="Barra espaciadora">Pausar</button><button type="button" id="completa" title="Tecla F · flechas para moverte">Pantalla completa</button></span></div></div>
<script>window.__MURO__=${jsonEnScript({ aportes })};window.__INTRO__=${jsonEnScript([portadaSlide(), ciudadesSlide()])};
${PRESENTAR_JS}</script>`,
    PRESENTAR_STYLE,
  );
}

const PRESENTAR_JS = `(()=>{
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
let datos=window.__MURO__, i=0, pausado=false, timer=null;
const SEG=14000;
const lista=()=>datos.aportes;
/* Order: cover with RBR's figures, the cities, a few examples from the wall, then every aporte. */
const DUR=[9000,11000,15000];
let intro=[];
const total=()=>intro.length+lista().length;
function tamano(t){const n=[...t].length;return n<80?"clamp(2.4rem,5.6vw,5.6rem)":n<200?"clamp(2rem,4.2vw,4.2rem)":n<380?"clamp(1.7rem,3.3vw,3.3rem)":"clamp(1.5rem,2.9vw,2.9rem)"}
function veces(v){return v?(v===1?"ha ido 1 vez":"ha ido "+v+" veces"):""}
function corto(t){const c=[...t];return c.length>170?c.slice(0,168).join("").trimEnd()+"…":t}
function ejemplos(){
  const img=a=>a.fotos.length?"/f/"+a.fotos[0]:(a.vista&&a.vista.imagen)||"";
  const con=lista().filter(a=>a.texto).map((a,k)=>({a,k})).sort((x,y)=>((img(y.a)?1:0)-(img(x.a)?1:0))||x.k-y.k).slice(0,3).map(x=>x.a);
  if(!con.length)return "";
  return '<div class="slide ejemplos"><div><h1>Algunos ejemplos.</h1><div class="lista">'+con.map(a=>{const quien=a.nombre||"Anónimo";
    return '<article class="tarjeta">'+(img(a)?'<img src="'+esc(img(a))+'" alt="Imagen de '+esc(quien)+'">':'')+'<p class="texto">'+esc(corto(a.texto))+'</p><div class="quien">'+esc(quien)+(a.ciudad?' <span class="meta">· '+esc(a.ciudad)+'</span>':'')+'</div></article>'}).join("")+'</div></div></div>';
}
function escenas(){const e=window.__INTRO__.slice();const ej=ejemplos();if(ej)e.push(ej);intro=e}
function diapo(a){
  const quien=a.nombre||"Anónimo";
  const meta=[a.ciudad,a.primera?"Primer RBR: "+a.primera:"",veces(a.veces)].filter(Boolean).join(" · ");
  let host="";try{const u=new URL(a.link);host=(u.hostname.replace(/^www\\./,"")+(u.pathname==="/"?"":u.pathname)).slice(0,60)}catch(e){}
  const texto=a.texto?'<p class="cita" style="--t:'+tamano(a.texto)+'">'+esc(a.texto)+'</p>':'';
  const lado='<div style="min-width:0">'+(a.tipos.length?'<div class="tagsp">'+a.tipos.map(t=>'<span class="tag">'+esc(t)+'</span>').join("")+'</div>':'')+texto+(a.link?'<a class="linkp" href="'+esc(a.link)+'" target="_blank" rel="noopener noreferrer">'+(a.vista&&a.vista.titulo?'<b>'+esc(a.vista.titulo)+'</b>':'')+esc(host)+' ↗</a>':'')+'<div class="quienp">'+esc(quien)+(meta?'<span>'+esc(meta)+'</span>':'')+'</div></div>';
  const fotosp=a.fotos&&a.fotos.length?'<div class="galeriap n'+a.fotos.length+'">'+a.fotos.map((f,k)=>'<img src="/f/'+esc(f)+'" alt="Foto '+(k+1)+' de '+esc(quien)+'">').join("")+'</div>':'';
  if(a.video)return '<div class="slide con-video"><video id="vid" src="/v/'+esc(a.id)+'" playsinline controls preload="auto"></video>'+lado+'</div>';
  if(fotosp)return '<div class="slide con-video">'+fotosp+lado+'</div>';
  /* A link with nothing else to show: its page takes the place of the photo. */
  if(a.vista&&a.vista.imagen)return '<div class="slide con-video"><img class="vistap" src="'+esc(a.vista.imagen)+'" alt="Vista previa de '+esc(a.vista.titulo||host)+'">'+lado+'</div>';
  return '<div class="slide">'+lado+'</div>';
}
function programar(){
  clearTimeout(timer); if(pausado)return;
  const v=$("vid");
  if(v){ v.onended=()=>{if(!pausado)ir(1)}; v.play().catch(()=>{}); return; }
  timer=setTimeout(()=>ir(1),i<intro.length?(DUR[i]||SEG):SEG);
}
/* A long aporte must fit whole: shrink the quote until its column fits the stage, never cut it. */
function ajustar(){
  const c=document.querySelector("#escena .cita"); if(!c)return;
  const lado=c.parentElement, e=$("escena"), st=getComputedStyle(e);
  const alto=e.clientHeight-parseFloat(st.paddingTop)-parseFloat(st.paddingBottom);
  c.style.fontSize=""; let px=parseFloat(getComputedStyle(c).fontSize), n=0;
  while(lado.scrollHeight>alto&&px>14&&n++<60){px*=.95;c.style.fontSize=px+"px"}
}
addEventListener("resize",ajustar);
if(document.fonts)document.fonts.ready.then(ajustar);
function pintar(){
  const n=total(); i=((i%n)+n)%n;
  $("escena").innerHTML=i<intro.length?intro[i]:diapo(lista()[i-intro.length]);
  ajustar();
  $("puntos").textContent=(i+1)+" / "+n;
  programar();
}
function ir(d){const v=$("vid");if(v)v.pause();i+=d;pintar()}
function alternar(){pausado=!pausado;$("pausa").textContent=pausado?"Seguir":"Pausar";const v=$("vid");if(v){pausado?v.pause():v.play().catch(()=>{})}programar()}
function completa(){if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else document.documentElement.requestFullscreen().catch(()=>{})}
document.addEventListener("keydown",e=>{
  if(e.key==="ArrowRight"||e.key==="PageDown"){e.preventDefault();ir(1)}
  else if(e.key==="ArrowLeft"||e.key==="PageUp"){e.preventDefault();ir(-1)}
  else if(e.key===" "){e.preventDefault();alternar()}
  else if(e.key==="f"||e.key==="F")completa();
});
$("pausa").addEventListener("click",alternar);
$("completa").addEventListener("click",completa);
escenas();
setInterval(async()=>{try{const r=await fetch("/api/muro",{cache:"no-store"});if(r.ok){const actual=i>=intro.length?lista()[i-intro.length]?.id:null;datos=await r.json();escenas();if(actual){const k=lista().findIndex(a=>a.id===actual);if(k>=0)i=k+intro.length}$("puntos").textContent=(i+1)+" / "+total()}}catch(e){}},60000);
pintar();
})();`;

/* ---------- Admin ---------- */

export function loginPage(error = ""): string {
  return shell(
    "Moderar el muro",
    `<main class="wrap">${MARCA}<h1>Moderar el muro</h1>
<form method="post" action="/admin/login" style="gap:1rem">
<label class="campo" for="password">Contraseña<input type="password" id="password" name="password" autocomplete="current-password" required></label>
${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ""}
<button type="submit" class="primario">Entrar</button></form></main>`,
  );
}

const fecha = (iso: string) => {
  try {
    return new Intl.DateTimeFormat("es-MX", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/Mexico_City",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
};

/** Corrects what the person wrote (spelling, a city's accent) without changing its state or its place on the wall. */
function formEditar(a: Aporte): string {
  const campo = (nombre: string, etiqueta: string, valor: string, max: number) =>
    `<label class="campo">${etiqueta}<input type="text" name="${nombre}" value="${escapeHtml(valor)}" maxlength="${max}"></label>`;
  return `<details class="editar"><summary class="boton">Editar</summary><form method="post" action="/admin/accion" style="margin:.8rem 0 0;gap:.8rem"><input type="hidden" name="id" value="${a.id}">
<label class="campo">Texto<textarea name="texto" maxlength="${LIMITES.texto}">${escapeHtml(a.texto)}</textarea></label>
${campo("nombre", "Nombre", a.nombre, LIMITES.nombre)}
${campo("ciudad", "Ciudad", a.ciudad, LIMITES.ciudad)}
${campo("primera", "Primer RBR", a.primera, LIMITES.primera)}
<label class="campo campo-num">Veces que ha ido<input type="number" name="veces" min="1" max="${MAX_VECES}" value="${a.veces ?? ""}"></label>
<label class="campo">Link<input type="url" name="link" value="${escapeHtml(a.link)}" maxlength="${LIMITES.link}"></label>
<div class="fila"><button name="accion" value="editar" class="primario">Guardar cambios</button></div></form></details>`;
}

/** Retry a preview, or take away an image that should not be projected. */
function botonesVista(a: Aporte): string {
  const v = vistaVigente(a);
  const boton = (valor: string, texto: string) =>
    `<button name="accion" value="${valor}">${texto}</button>`;
  const nota = !v
    ? "Sin vista previa del link todavía."
    : v.imagen
      ? ""
      : "El link no tiene imagen de vista previa.";
  return `<form method="post" action="/admin/accion" class="fila" style="margin:0;gap:.5rem"><input type="hidden" name="id" value="${a.id}">${boton("vista", v ? "Volver a generar vista previa" : "Generar vista previa")}${v?.imagen ? boton("quitar-vista", "Quitar imagen del link") : ""}</form>${nota ? `<div class="meta">${nota}</div>` : ""}`;
}

function botones(a: Aporte): string {
  const accion = (valor: string, texto: string, clase = "") =>
    `<button name="accion" value="${valor}"${clase ? ` class="${clase}"` : ""}>${texto}</button>`;
  const cambiar =
    a.estado === "pendiente"
      ? accion("aprobar", "Aprobar", "primario") +
        accion("rechazar", "Rechazar")
      : a.estado === "aprobado"
        ? accion("pendiente", "Quitar del muro")
        : accion("aprobar", "Aprobar", "primario");
  return `<form method="post" action="/admin/accion" class="fila" style="margin:0;gap:.5rem"><input type="hidden" name="id" value="${a.id}">${cambiar}</form>
${formEditar(a)}
${a.link ? botonesVista(a) : ""}
<details><summary class="meta">Borrar para siempre…</summary><form method="post" action="/admin/accion" style="margin:.6rem 0 0"><input type="hidden" name="id" value="${a.id}"><button name="accion" value="borrar">Sí, borrar aporte${a.video ? " y video" : ""}${a.fotos.length ? " y fotos" : ""}</button></form></details>
<div class="meta">Llegó ${escapeHtml(fecha(a.creado))}</div>`;
}

function cupoHtml(c: EstadoCupo): string {
  const pct = Math.min(100, (c.usados / c.tope) * 100);
  const mensaje = {
    ok: `Videos y fotos abiertos. Te avisamos aquí al llegar a ${formatoGB(c.aviso)}.`,
    aviso: `Ya pasaste ${formatoGB(c.aviso)}. Al llegar a ${formatoGB(c.tope)} se cierran videos y fotos. Borrar aportes rechazados o archivos sin aporte libera espacio.`,
    lleno: `Llegaste a ${formatoGB(c.tope)}: el formulario ya no recibe videos ni fotos. Texto y links siguen entrando. Borra aportes rechazados o archivos sin aporte para liberar espacio.`,
  }[c.nivel];
  return `<div class="cupo ${c.nivel}" role="${c.nivel === "ok" ? "status" : "alert"}"><div><b>Espacio usado: ${formatoGB(c.usados)}</b> de ${formatoGB(c.tope)}</div><div class="medidor"><span style="width:${pct.toFixed(1)}%"></span></div><p>${mensaje}</p></div>`;
}

export function adminPage(
  aportes: Aporte[],
  huerfanos: string[],
  fotosSueltas: string[] = [],
  cupo?: EstadoCupo,
): string {
  const grupos: [Aporte["estado"], string][] = [
    ["pendiente", "Por revisar"],
    ["aprobado", "En el muro"],
    ["rechazado", "Rechazados"],
  ];
  const resumen = grupos
    .map(
      ([e, t]) =>
        `<a class="boton" href="#${e}">${t} · ${aportes.filter((a) => a.estado === e).length}</a>`,
    )
    .join("");
  const secciones = grupos
    .map(([estado, titulo]) => {
      const lista = aportes.filter((a) => a.estado === estado);
      return `<section id="${estado}" style="margin-top:2.6rem"><h2>${titulo} · ${lista.length}</h2>${
        lista.length
          ? `<div class="muro" style="margin-top:1rem">${lista.map((a) => tarjeta(publico(a), botones(a))).join("")}</div>`
          : `<p class="hint">Nada aquí.</p>`
      }</section>`;
    })
    .join("");
  const huerfanosHtml = huerfanos.length
    ? `<section style="margin-top:2.6rem"><h2>Videos sin aporte · ${huerfanos.length}</h2><p class="hint">Se subieron, pero la persona no terminó de enviar. Se pueden borrar.</p><div class="muro" style="margin-top:1rem">${huerfanos
        .map(
          (id) =>
            `<article class="tarjeta"><video src="/v/${id}" controls playsinline preload="metadata"></video><form method="post" action="/admin/accion" style="margin:0"><input type="hidden" name="id" value="${id}"><button name="accion" value="borrar-video">Borrar video</button></form></article>`,
        )
        .join("")}</div></section>`
    : "";
  const fotosHtml = fotosSueltas.length
    ? `<section style="margin-top:2.6rem"><h2>Fotos sin aporte · ${fotosSueltas.length}</h2><p class="hint">Se subieron, pero la persona no terminó de enviar. Se pueden borrar.</p><div class="muro" style="margin-top:1rem">${fotosSueltas
        .map(
          (id) =>
            `<article class="tarjeta"><div class="galeria n1"><img src="/f/${id}" alt="Foto sin aporte" loading="lazy"></div><form method="post" action="/admin/accion" style="margin:0"><input type="hidden" name="id" value="${id}"><button name="accion" value="borrar-foto">Borrar foto</button></form></article>`,
        )
        .join("")}</div></section>`
    : "";
  return shell(
    "Moderar el muro",
    `<main class="wrap wide">${MARCA}
<div class="cabeza"><h1>Moderar el muro</h1><div class="fila"><a class="boton" href="/muro" target="_blank">Ver el muro</a><a class="boton" href="/muro?presentar" target="_blank">Modo proyector</a><form method="post" action="/admin/salir" style="margin:0"><button>Salir</button></form></div></div>
<p class="lead">Solo lo aprobado aparece en el muro. Quitar o rechazar lo saca del muro al momento.</p>
${cupo ? cupoHtml(cupo) : ""}
<div class="fila" style="margin-top:1.4rem">${resumen}</div>
${secciones}${huerfanosHtml}${fotosHtml}</main>`,
  );
}

/* ---------- Privacy ---------- */

export function privacidadPage(): string {
  return shell(
    "Qué guardamos",
    `<main class="wrap">${MARCA}<h1>Qué guardamos</h1>
<div class="lead" style="display:grid;gap:1rem">
<p>Guardamos solo lo que tú escribes o subes en el formulario: tu texto, tu link, tu video, tus fotos y, si los pones, tu nombre o apodo, tu ciudad, tu primer RBR y cuántas veces has ido. No pedimos teléfono ni correo, y no guardamos tu dirección IP: solo una huella cifrada que se borra sola en una hora y sirve para frenar abusos.</p>
<p>Si dejas un link, el muro visita esa página una vez para guardar su título y una imagen de vista previa: la que la página ofrece para compartirse o, si no tiene, una captura de cómo se ve. Esa imagen se guarda junto a tu aporte y se borra con él.</p>
<p>Las fotos que eliges en el formulario se reducen en tu teléfono antes de enviarse, y en ese paso pierden los datos de ubicación que guarda la cámara.</p>
<p>Nada aparece en el muro hasta que el equipo de RBR lo revisa y lo aprueba. Lo aprobado lo puede ver cualquiera con el link del muro y se puede mostrar en eventos de Release Before Ready.</p>
<p>Si quieres que quitemos o cambiemos tu aporte, escríbele a la persona que te compartió el link y lo borramos.</p>
</div><p style="margin-top:2rem"><a href="/">Volver al formulario</a></p></main>`,
  );
}
