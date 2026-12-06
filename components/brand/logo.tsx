import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Marca finanzasDeYo. Los SVG de /public/brand son los originales de la identidad:
 * acá solo se elige la versión clara u oscura según el tema del sistema y se escalan
 * manteniendo la proporción (el ancho sale del alto, nunca se deforman).
 */
const LOGO_RATIO = 770 / 170;
const ISOTYPE_RATIO = 225 / 170;

function BrandImage({
  name,
  ratio,
  height,
  alt,
  className,
  priority,
}: {
  name: "logo" | "isotipo";
  ratio: number;
  height: number;
  alt: string;
  className?: string;
  priority?: boolean;
}) {
  const width = Math.round(height * ratio);
  const shared = { width, height, unoptimized: true, priority, style: { height, width: "auto" } };
  return (
    <span className={cn("inline-flex shrink-0", className)}>
      <Image src={`/brand/${name}-light.svg`} alt={alt} className="dark:hidden" {...shared} />
      <Image src={`/brand/${name}-dark.svg`} alt={alt} className="hidden dark:block" {...shared} />
    </span>
  );
}

/** Logo completo (isotipo + nombre). */
export function Logo({ height = 40, className, priority }: { height?: number; className?: string; priority?: boolean }) {
  return (
    <BrandImage name="logo" ratio={LOGO_RATIO} height={height} alt="finanzasDeYo" className={className} priority={priority} />
  );
}

/** Isotipo FY, para espacios chicos. Decorativo por defecto (el título de la pantalla ya dice dónde estás). */
export function Isotype({ height = 28, className, alt = "" }: { height?: number; className?: string; alt?: string }) {
  return <BrandImage name="isotipo" ratio={ISOTYPE_RATIO} height={height} alt={alt} className={className} />;
}
