import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, after, type NextRequest } from "next/server";
import { atenderEventoDeVoz, seguirCampanas } from "@/lib/encuestas/agente_voz";

/**
 * POST /api/encuestas/elevenlabs — el webhook de fin de llamada de ElevenLabs (post-call webhook).
 *
 * Pública (sin sesión) pero firmada: ElevenLabs firma cada envío con el secreto del webhook y aquí se verifica antes de
 * tocar nada. El secreto va en ELEVENLABS_WEBHOOK_SECRET; sin él la ruta contesta 503 y el sistema sigue con la revisión
 * periódica de siempre.
 *
 * Se contesta 200 de inmediato y el registro va después (`after`): ElevenLabs reintenta lo que tarde o falle, y el
 * registro se puede repetir sin duplicar nada. Con la línea libre, se marca a la siguiente persona en ese momento.
 */
const TOLERANCIA_SEG = 30 * 60;

/** Cabecera `ElevenLabs-Signature: t=<unix>,v0=<hex>`; el hash es HMAC-SHA256 de `<t>.<cuerpo>` con el secreto. */
function firmaValida(cuerpo: string, cabecera: string | null, secreto: string) {
  if (!cabecera) return false;
  const partes = cabecera.split(",").map((x) => x.trim());
  const t = partes.find((x) => x.startsWith("t="))?.slice(2);
  const firmas = partes.filter((x) => x.startsWith("v0=")).map((x) => x.slice(3));
  if (!t || !firmas.length || !/^\d+$/.test(t)) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCIA_SEG) return false;
  const esperada = Buffer.from(createHmac("sha256", secreto).update(`${t}.${cuerpo}`).digest("hex"));
  return firmas.some((f) => {
    const b = Buffer.from(f);
    return b.length === esperada.length && timingSafeEqual(b, esperada);
  });
}

export async function POST(req: NextRequest) {
  const secreto = process.env.ELEVENLABS_WEBHOOK_SECRET;
  if (!secreto) return NextResponse.json({ ok: false, error: "Webhook sin configurar (ELEVENLABS_WEBHOOK_SECRET)." }, { status: 503 });
  const cuerpo = await req.text();
  if (!firmaValida(cuerpo, req.headers.get("elevenlabs-signature"), secreto)) return NextResponse.json({ ok: false, error: "Firma inválida." }, { status: 401 });

  let evento: Parameters<typeof atenderEventoDeVoz>[0];
  try {
    evento = JSON.parse(cuerpo);
  } catch {
    return NextResponse.json({ ok: false, error: "El cuerpo no es JSON." }, { status: 400 });
  }

  after(async () => {
    try {
      const r = await atenderEventoDeVoz(evento);
      if (r.registrada) await seguirCampanas(); // su línea quedó libre: la siguiente sale ya
      else if (r.motivo && evento.type !== "post_call_audio") console.warn(`[encuestas] webhook ${evento.data?.conversation_id}: ${r.motivo}`);
    } catch (err) {
      console.error("[encuestas] webhook:", err);
    }
  });
  return NextResponse.json({ ok: true });
}
