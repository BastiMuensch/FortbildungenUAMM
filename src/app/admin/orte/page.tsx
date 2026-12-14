import { Globe, Power } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { requireRole, fortbildungScope } from "@/lib/auth";
import { ladeBezirke } from "@/lib/bezirke";
import { setzeOrtAktiv } from "@/actions/stammdaten";
import { OrtFormular } from "@/components/admin/OrtFormular";
import { Schulimport } from "@/components/admin/Schulimport";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata = { title: "Veranstaltungsorte" };

export default async function OrtePage() {
  const user = await requireRole("RVS", "ADMIN", "SCHULAMT");
  const bezirke = await ladeBezirke(user);

  const orte = await prisma.veranstaltungsort.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      ort: true,
      strasse: true,
      schulnummer: true,
      schulamt: { select: { name: true } },
      istOnline: true,
      aktiv: true,
      _count: { select: { fortbildungen: { where: fortbildungScope(user) } } },
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Veranstaltungsorte</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Orte werden nicht gelöscht, sondern stillgelegt — an ihnen hängen
          vergangene Termine, deren Ortsangabe erhalten bleiben muss.
          Stillgelegte Orte stehen im Formular nicht mehr zur Auswahl.
        </p>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Importieren Sie das Schulverzeichnis Ihres Schulamts oder legen Sie
          zusätzliche Veranstaltungsorte einzeln an.
        </p>
      </div>

      <Schulimport bezirke={bezirke} />
      <OrtFormular bezirke={bezirke} />

      <div className="overflow-x-auto border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-56">Name</TableHead>
              <TableHead>Ort</TableHead>
              <TableHead>Adresse</TableHead>
              <TableHead>Schulamt</TableHead>
              <TableHead className="text-right">Termine</TableHead>
              <TableHead className="w-32">Status</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {orte.map((o) => (
              <TableRow key={o.id} className={o.aktiv ? undefined : "opacity-50"}>
                <TableCell className="font-medium">
                  <span className="flex items-center gap-1.5">
                    {o.istOnline ? (
                      <Globe className="size-3.5 text-muted-foreground" aria-hidden />
                    ) : null}
                    {o.name}
                  </span>
                  {o.schulnummer ? (
                    <span className="text-xs text-muted-foreground">
                      Schulnummer {o.schulnummer}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {o.ort ?? "—"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {o.strasse ?? "—"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {o.schulamt?.name ?? (o.istOnline ? "—" : "Noch nicht zugeordnet")}
                </TableCell>
                <TableCell className="text-right zahl">
                  {o._count.fortbildungen}
                </TableCell>
                <TableCell>
                  {o.istOnline ? (
                    <Badge variant="secondary">immer aktiv</Badge>
                  ) : (
                    <form action={setzeOrtAktiv.bind(null, o.id, !o.aktiv)}>
                      <Button type="submit" variant="ghost" size="sm">
                        <Power className="size-3.5" aria-hidden />
                        {o.aktiv ? "stilllegen" : "aktivieren"}
                      </Button>
                    </form>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
