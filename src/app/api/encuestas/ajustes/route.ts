import { NextRequest, NextResponse } from "next/server";
import { withAuth, HttpError } from "@/lib/apiHandler";
import { isAdmin } from "@/lib/auth/dal";
import { campanasSimultaneas, fijarCampanasSimultaneas, campanasCorriendo, CAMPANAS_SIMULTANEAS_MAX } from "@/lib/encuestas/campanas";
import { simultaneas, porSegundo, fijarCapacidad, LINEAS_OPCIONES, POR_SEGUNDO_OPCIONES, numerosDeElevenLabs, numerosElegidos, fijarNumerosDeSalida } from "@/lib/encuestas/agente_voz";

/**
 * La capacidad de las encuestas, de todo el sistema:
 * - `limite`: cuántas campañas pueden estar llamando al mismo tiempo.
 * - `lineas`: cuántas llamadas en la línea a la vez, entre todas las campañas (lo que aguanta el plan de ElevenLabs).
 * - `porSegundo`: cuántas llamadas nuevas arrancan por segundo (lo que aguanta la cuenta de Twilio).
 * - `numeros`: desde qué números de ElevenLabs se llama; con varios, se turnan.
 *
 * Solo el admin los cambia. Bajarlos no corta las llamadas que ya están en la línea: solo frena las siguientes.
 */
export const GET = withAuth(async () => {
  const [limite, corriendo, lineas, ps, numeros, elegidos] = await Promise.all([campanasSimultaneas(), campanasCorriendo(), simultaneas(), porSegundo(), numerosDeElevenLabs(), numerosElegidos()]);
  return NextResponse.json({ limite, corriendo, maximo: CAMPANAS_SIMULTANEAS_MAX, lineas, porSegundo: ps, opcionesLineas: LINEAS_OPCIONES, opcionesPorSegundo: POR_SEGUNDO_OPCIONES, numeros, elegidos });
});

export const PUT = withAuth(async (user, req: NextRequest) => {
  if (!isAdmin(user)) throw new HttpError(403, "Solo un admin puede cambiar la capacidad de las encuestas");
  const body = await req.json();
  if (body.limite !== undefined) {
    const n = Number(body.limite);
    if (!Number.isInteger(n) || n < 1 || n > CAMPANAS_SIMULTANEAS_MAX) throw new HttpError(400, `Van de 1 a ${CAMPANAS_SIMULTANEAS_MAX} campañas`);
    await fijarCampanasSimultaneas(n);
  }
  if (body.lineas !== undefined) {
    const n = Number(body.lineas);
    if (!LINEAS_OPCIONES.includes(n)) throw new HttpError(400, "Ese número de líneas no está en la lista");
    await fijarCapacidad({ lineas: n });
  }
  if (body.porSegundo !== undefined) {
    const n = Number(body.porSegundo);
    if (!POR_SEGUNDO_OPCIONES.includes(n)) throw new HttpError(400, "Ese ritmo no está en la lista");
    await fijarCapacidad({ porSeg: n });
  }
  if (body.numeros !== undefined) {
    const ids = Array.isArray(body.numeros) ? body.numeros.filter((x: unknown): x is string => typeof x === "string") : [];
    if (!ids.length) throw new HttpError(400, "Elige al menos un número para llamar");
    const existen = new Set((await numerosDeElevenLabs()).map((n) => n.id));
    if (ids.some((id: string) => !existen.has(id))) throw new HttpError(400, "Ese número ya no está en ElevenLabs");
    await fijarNumerosDeSalida(ids);
  }
  return NextResponse.json({ ok: true });
});
