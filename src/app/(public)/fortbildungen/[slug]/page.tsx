import { FortbildungsDetailInhalt, fortbildungsMetadaten } from "@/components/public/FortbildungsDetailInhalt";
import type { SuchParameter } from "@/lib/filter";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return fortbildungsMetadaten({ params });
}
export default function FortbildungDetail({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SuchParameter> }) {
  return <FortbildungsDetailInhalt params={params} searchParams={searchParams} />;
}
