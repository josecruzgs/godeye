"use client";

import { useFormStatus } from "react-dom";

/**
 * El botón de un formulario que se apaga mientras el servidor procesa el clic: un doble clic en «Reanudar» no manda dos
 * veces la acción (ni cae en el botón que aparece en su lugar).
 */
export default function BotonEnviar({ disabled, className, children }: { disabled?: boolean; className?: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={disabled || pending} aria-busy={pending} className={className}>
      {children}
    </button>
  );
}
