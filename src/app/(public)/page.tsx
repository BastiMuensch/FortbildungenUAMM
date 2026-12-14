import { KalenderInhalt } from "@/components/public/KalenderInhalt";
import type { SuchParameter } from "@/lib/filter";

export const dynamic = "force-dynamic";

export default function Startseite({ searchParams }: { searchParams: Promise<SuchParameter> }) {
  return <KalenderInhalt searchParams={searchParams} startseite />;
}
