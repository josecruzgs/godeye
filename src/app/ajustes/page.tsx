"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, RotateCcw, Upload, Trash2, Gauge, PhoneCall } from "lucide-react";
import { apiFetch } from "@/lib/api";
import Card from "@/components/Card";
import { useSession } from "@/lib/session";
import { CITIES, findCity } from "@/lib/timezones";
import { BRAND_NAME } from "@/lib/brand";
import { MOTORES_TOTALES } from "@/lib/motores";

const HOUSE_ACCENT = "#0e7490";
const HOUSE_TITLE = BRAND_NAME;

const AVATAR_SIZE = 256;

/**
 * Reduce la foto a un cuadrado de 256px antes de subirla.
 *
 * Se hace en el navegador y no en el servidor por una razón práctica: la foto
 * que sale de un teléfono pesa varios megas, y mandarla entera para recortarla
 * después sería subir cien veces lo que se va a guardar.
 */
async function toAvatarDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("El navegador no pudo procesar la imagen");

  // Recorte "cover": se llena el cuadrado y se centra, en vez de deformar.
  const scale = Math.max(AVATAR_SIZE / bitmap.width, AVATAR_SIZE / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (AVATAR_SIZE - w) / 2, (AVATAR_SIZE - h) / 2, w, h);
  bitmap.close();

  const webp = canvas.toDataURL("image/webp", 0.85);
  // Safari viejo devuelve un PNG cuando no soporta webp; ahí se fuerza JPEG,
  // que pesa mucho menos que ese PNG de respaldo.
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.85);
}

export default function AjustesPage() {
  const session = useSession();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);

  const [accentColor, setAccentColor] = useState("");
  const [sidebarColor, setSidebarColor] = useState("");
  const [city, setCity] = useState("");
  const [avatar, setAvatar] = useState("");
  const [brandTitle, setBrandTitle] = useState("");
  const [brandSubtitle, setBrandSubtitle] = useState("");

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // La sesión llega por contexto desde el layout; el formulario arranca con lo
  // que ya esté guardado.
  useEffect(() => {
    if (!session) return;
    const p = session.preferences;
    setAccentColor(p.accentColor ?? "");
    setSidebarColor(p.sidebarColor ?? "");
    setCity(p.city ?? "");
    setAvatar(p.avatar ?? "");
    setBrandTitle(p.brandTitle ?? "");
    setBrandSubtitle(p.brandSubtitle ?? "");
  }, [session]);

  async function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    try {
      setAvatar(await toAvatarDataUrl(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await apiFetch("/api/preferences", {
        method: "PUT",
        body: JSON.stringify({ accentColor, sidebarColor, city, avatar, brandTitle, brandSubtitle }),
      });
      // Vuelve a pedir el layout al servidor: es lo que hace que el acento, el
      // menú y el reloj se actualicen en el acto, sin recargar la página.
      router.refresh();
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const selectedCity = findCity(city);

  return (
    <form onSubmit={save} className="flex animate-fade-in-up flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Ajustes</h1>
        <p className="label-mono-sm mt-1">
          Personal · solo cambia cómo ves vos el panel, nadie más lo nota
        </p>
      </div>

      {error && <p className="rounded-xl bg-critical/10 p-3 text-sm text-critical">{error}</p>}

      <Card className="flex flex-col gap-5 p-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">Colores</h2>
          <p className="mt-1 text-[13px] text-ink-secondary">
            El acento reemplaza el oro de la casa en botones, cifras y enlaces. Los cuatro elementos
            —Agua, Viento, Tierra y Fuego— conservan su color en sus propias pantallas: es la señal de
            en qué sección estás.
          </p>
        </div>

        <ColorField
          label="Acento del sistema"
          value={accentColor}
          onChange={setAccentColor}
          fallback={HOUSE_ACCENT}
          hint="Botones, enlaces y métricas generales."
        />

        <ColorField
          label="Color de la barra de navegación"
          value={sidebarColor}
          onChange={setSidebarColor}
          fallback="#0d1a2d"
          hint="Se pinta sólido. El texto y los bordes se ajustan solos para seguir legibles."
        />
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">Tu hora</h2>
          <p className="mt-1 text-[13px] text-ink-secondary">
            El servidor corre en otra zona. Elegí tu ciudad y la barra de arriba muestra tu hora local,
            para confrontarla con tu reloj de un vistazo.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-ink-muted">Ciudad</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="rounded-lg border border-hairline bg-page px-3 py-2 text-sm outline-none focus:border-primary"
            >
              {CITIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label} · {c.state}
                </option>
              ))}
            </select>
          </div>
          <p className="pb-2 font-mono text-[11px] text-ink-muted">
            {selectedCity.timeZone} · ahora{" "}
            <span className="tabular-nums text-ink-secondary">
              <LiveTime timeZone={selectedCity.timeZone} />
            </span>
          </p>
        </div>
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">Tu marca</h2>
          <p className="mt-1 text-[13px] text-ink-secondary">
            Sustituyen al logo y a los textos de arriba del menú. Vacío deja lo de la casa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="" className="h-14 w-14 rounded-full border border-hairline object-cover" />
            ) : (
              <div className="grid h-14 w-14 place-items-center rounded-full border border-dashed border-hairline text-[10px] text-ink-muted">
                logo
              </div>
            )}
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2.5 py-1.5 text-xs transition-colors hover:bg-page"
              >
                <Upload className="h-3.5 w-3.5" /> Subir foto
              </button>
              {avatar && (
                <button
                  type="button"
                  onClick={() => setAvatar("")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2.5 py-1.5 text-xs text-ink-muted transition-colors hover:bg-critical/10 hover:text-critical"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Quitar
                </button>
              )}
            </div>
            <input ref={fileInput} type="file" accept="image/*" onChange={pickFile} className="hidden" />
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-ink-muted">Título</label>
            <input
              value={brandTitle}
              onChange={(e) => setBrandTitle(e.target.value)}
              maxLength={40}
              placeholder={HOUSE_TITLE}
              className="w-56 rounded-lg border border-hairline bg-page px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-ink-muted">Subtítulo</label>
            <input
              value={brandSubtitle}
              onChange={(e) => setBrandSubtitle(e.target.value)}
              maxLength={60}
              placeholder="(sin subtítulo)"
              className="w-72 rounded-lg border border-hairline bg-page px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>
        </div>
      </Card>

      <div className="flex items-center gap-3">
        <button
          disabled={saving}
          className="glow-btn inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-fg shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md disabled:opacity-50"
        >
          <Check className="h-4 w-4" />
          {saving ? "Guardando..." : "Guardar ajustes"}
        </button>
        {saved && <span className="text-[13px] text-ok">Guardado. Ya se ve aplicado.</span>}
      </div>

      {session?.role === "admin" && <MotoresCard />}
      {session?.role === "admin" && <CampanasCard />}
    </form>
  );
}

function ColorField({
  label,
  value,
  onChange,
  fallback,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  fallback: string;
  hint: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <input
        type="color"
        value={value || fallback}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className="h-9 w-12 cursor-pointer rounded-lg border border-hairline bg-page p-1"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{label}</p>
        <p className="text-xs text-ink-muted">{hint}</p>
      </div>
      <span className="font-mono text-[11px] text-ink-muted">{value || "de la casa"}</span>
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          title="Volver al color de la casa"
          className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2.5 py-1.5 text-xs text-ink-muted transition-colors hover:bg-page hover:text-ink"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Restablecer
        </button>
      )}
    </div>
  );
}

/** Hora de la ciudad elegida, para confirmar la elección sin guardar. */
function LiveTime({ timeZone }: { timeZone: string }) {
  const [now, setNow] = useState<string | null>(null);

  useEffect(() => {
    const paint = () =>
      setNow(new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }));
    paint();
    const id = setInterval(paint, 15000);
    return () => clearInterval(id);
  }, [timeZone]);

  return <>{now ?? "--:--"}</>;
}

type EstadoMotores = {
  online: boolean;
  engines?: { total: number; active: number; wanted: number | null };
};

/**
 * Cuántos motores corre el worker de tareas. A diferencia del resto de la
 * página no es personal ni espera al botón de guardar: cambia la capacidad de
 * la máquina para todos, y se aplica al tocarlo.
 *
 * Lo que se pinta encendido sale del latido del worker, no de lo pedido: así
 * la tarjeta no dice "5" hasta que el worker de verdad prendió los cinco.
 */
function MotoresCard() {
  const [estado, setEstado] = useState<EstadoMotores | null>(null);
  const [pidiendo, setPidiendo] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function traer() {
    try {
      setEstado(await apiFetch<EstadoMotores>("/api/worker/status"));
    } catch {
      // Un poll que falla deja lo que ya se veía.
    }
  }

  useEffect(() => {
    traer();
    const id = setInterval(traer, 4000);
    return () => clearInterval(id);
  }, []);

  async function elegir(n: number) {
    setPidiendo(n);
    setError(null);
    try {
      await apiFetch("/api/worker/engines", { method: "PUT", body: JSON.stringify({ engines: n }) });
      await traer();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPidiendo(null);
    }
  }

  const online = estado?.online ?? false;
  const activos = estado?.engines?.active ?? 0;
  const pedido = estado?.engines?.wanted ?? null;
  const aplicando = online && pedido !== null && pedido !== activos;

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div>
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
          <Gauge className="h-4 w-4 text-primary" /> Motores
        </h2>
        <p className="mt-1 text-[13px] text-ink-secondary">
          Cuántas tareas corren a la vez. Afecta a todo el sistema, no solo a vos, y se aplica al
          tocarlo. Cada motor abre un navegador más en AdsPower sobre el VPS: más motores es más RAM y
          más disco. Apagar uno no corta la tarea que tenga en curso; solo deja de tomar la siguiente.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {Array.from({ length: MOTORES_TOTALES }, (_, i) => i + 1).map((n) => {
          const encendido = online && n <= activos;
          const elegido = (pedido ?? activos) === n;
          return (
            <button
              key={n}
              type="button"
              disabled={pidiendo !== null}
              onClick={() => elegir(n)}
              title={`Encender ${n} motor${n === 1 ? "" : "es"}`}
              aria-pressed={elegido}
              className={`grid h-11 w-11 place-items-center rounded-lg border font-mono text-sm font-semibold transition-colors disabled:opacity-50 ${
                encendido
                  ? "border-primary bg-primary text-primary-fg"
                  : "border-hairline bg-surface text-ink-muted hover:bg-page hover:text-ink"
              } ${elegido ? "ring-2 ring-primary ring-offset-2 ring-offset-page" : ""}`}
            >
              {n}
            </button>
          );
        })}
      </div>

      <p className="font-mono text-[11px] text-ink-muted">
        {!estado
          ? "Consultando al worker..."
          : !online
            ? "El worker de tareas no está latiendo: el cambio se aplica cuando vuelva."
            : aplicando
              ? `Aplicando: ${activos} → ${pedido} (el worker lo toma en unos segundos)...`
              : `${activos} de ${MOTORES_TOTALES} encendidos`}
      </p>

      {error && <p className="rounded-xl bg-critical/10 p-3 text-sm text-critical">{error}</p>}
    </Card>
  );
}

type EstadoCampanas = { limite: number; corriendo: number; maximo: number; lineas: number; porSegundo: number; opcionesLineas: number[]; opcionesPorSegundo: number[];
  numeros: { id: string; numero: string; etiqueta: string | null; agente: string | null }[]; elegidos: string[] };

/**
 * Cuántas campañas de encuesta pueden llamar al mismo tiempo. Como los motores, es capacidad compartida y se aplica al
 * tocarlo: las líneas telefónicas se reparten entre las campañas que estén llamando.
 */
function CampanasCard() {
  const [estado, setEstado] = useState<EstadoCampanas | null>(null);
  const [pidiendo, setPidiendo] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function traer() {
    try {
      setEstado(await apiFetch<EstadoCampanas>("/api/encuestas/ajustes"));
    } catch {
      // Si falla, se queda lo que ya se veía.
    }
  }

  useEffect(() => {
    traer();
  }, []);

  async function elegir(n: number) {
    await cambiar({ limite: n }, n);
  }

  async function cambiar(cambio: { limite?: number; lineas?: number; porSegundo?: number; numeros?: string[] }, marca = 0) {
    setPidiendo(marca);
    setError(null);
    try {
      await apiFetch("/api/encuestas/ajustes", { method: "PUT", body: JSON.stringify(cambio) });
      await traer();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPidiendo(null);
    }
  }

  const maximo = estado?.maximo ?? 10;
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div>
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
          <PhoneCall className="h-4 w-4 text-primary" /> Campañas de encuesta a la vez
        </h2>
        <p className="mt-1 text-[13px] text-ink-secondary">
          Cuántas campañas de llamadas pueden estar llamando al mismo tiempo. Afecta a todo el sistema y se aplica al
          tocarlo. Las {estado?.lineas ?? "—"} líneas telefónicas se reparten entre las que estén llamando: con más campañas a
          la vez, a cada una le tocan menos. Bajarlo no detiene las que ya llaman; solo impide arrancar otra hasta que haya lugar.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {Array.from({ length: maximo }, (_, i) => i + 1).map((n) => {
          const elegido = estado?.limite === n;
          return (
            <button
              key={n}
              type="button"
              disabled={pidiendo !== null || !estado}
              onClick={() => elegir(n)}
              title={`Hasta ${n} campaña${n === 1 ? "" : "s"} a la vez`}
              aria-pressed={elegido}
              className={`grid h-11 w-11 place-items-center rounded-lg border font-mono text-sm font-semibold transition-colors disabled:opacity-50 ${
                elegido ? "border-primary bg-primary text-primary-fg ring-2 ring-primary ring-offset-2 ring-offset-page" : "border-hairline bg-surface text-ink-muted hover:bg-page hover:text-ink"
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>

      <p className="font-mono text-[11px] text-ink-muted">
        {!estado ? "Consultando..." : `${estado.corriendo} llamando ahora · límite ${estado.limite}`}
      </p>

      <div className="flex flex-wrap items-end gap-3 border-t border-hairline pt-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="lineas-voz" className="text-xs text-ink-muted">Llamadas simultáneas (todas las campañas)</label>
          <select
            id="lineas-voz"
            value={estado?.lineas ?? ""}
            disabled={pidiendo !== null || !estado}
            onChange={(e) => cambiar({ lineas: Number(e.target.value) })}
            className="rounded-lg border border-hairline bg-page px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-50"
          >
            {/* Si el valor vigente vino del .env y no está en la lista, también se muestra. */}
            {[...new Set([...(estado?.opcionesLineas ?? []), ...(estado ? [estado.lineas] : [])])].sort((a, b) => a - b).map((n) => (
              <option key={n} value={n}>{n} a la vez</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="ritmo-voz" className="text-xs text-ink-muted">Llamadas nuevas por segundo</label>
          <select
            id="ritmo-voz"
            value={estado?.porSegundo ?? ""}
            disabled={pidiendo !== null || !estado}
            onChange={(e) => cambiar({ porSegundo: Number(e.target.value) })}
            className="rounded-lg border border-hairline bg-page px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-50"
          >
            {[...new Set([...(estado?.opcionesPorSegundo ?? []), ...(estado ? [estado.porSegundo] : [])])].sort((a, b) => a - b).map((n) => (
              <option key={n} value={n}>{n} por segundo</option>
            ))}
          </select>
        </div>
      </div>
      <p className="text-[12px] text-ink-muted">
        Las simultáneas no deben pasar de lo que permite el plan de ElevenLabs: las que sobran no salen. Las llamadas por
        segundo, de lo que tenga autorizado la cuenta de Twilio (empieza en 1; se sube en su consola). Se aplica en la
        siguiente vuelta del motor, sin reiniciar nada.
      </p>

      <div className="flex flex-col gap-2 border-t border-hairline pt-4">
        <p className="text-xs text-ink-muted">Números desde los que se llama (los que tiene importados ElevenLabs). Con varios, se turnan.</p>
        {estado && !estado.numeros.length && <p className="text-[13px] text-warning">ElevenLabs no devolvió números: impórtalos en ElevenLabs → Phone Numbers.</p>}
        {estado?.numeros.map((n) => {
          const marcado = estado.elegidos.includes(n.id);
          const mx = n.numero.startsWith("+52");
          return (
            <label key={n.id} className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={marcado}
                disabled={pidiendo !== null || (marcado && estado.elegidos.length === 1)}
                onChange={() => cambiar({ numeros: marcado ? estado.elegidos.filter((x) => x !== n.id) : [...estado.elegidos, n.id] })}
                className="h-4 w-4 accent-primary"
              />
              <span className="font-mono">{n.numero}</span>
              <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${mx ? "bg-primary/15 text-primary" : "bg-warning/15 text-warning"}`}>{mx ? "México" : "Extranjero"}</span>
              <span className="text-[12px] text-ink-muted">{n.etiqueta}{n.agente ? ` · contesta «${n.agente}» si devuelven la llamada` : ""}</span>
            </label>
          );
        })}
      </div>

      {error && <p className="rounded-xl bg-critical/10 p-3 text-sm text-critical">{error}</p>}
    </Card>
  );
}
