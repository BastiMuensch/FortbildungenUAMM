-- Schulamtsstatistik (Jahresmeldung an die Regierung von Schwaben).
-- Bestehende Fortbildungen bleiben unverändert; die neuen Spalten sind leer
-- beziehungsweise false und werden erst in der Statistik gepflegt.
-- AlterTable
ALTER TABLE "Fortbildung" ADD COLUMN     "inklusion" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "statistikKategorie" TEXT,
ADD COLUMN     "statistikTage" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "StatistikSchlagwort" (
    "id" TEXT NOT NULL,
    "bezirkId" TEXT NOT NULL,
    "bogen" TEXT NOT NULL,
    "kategorie" TEXT NOT NULL,
    "schlagwort" TEXT NOT NULL,
    "normalisiert" TEXT NOT NULL,

    CONSTRAINT "StatistikSchlagwort_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StatistikNachtrag" (
    "id" TEXT NOT NULL,
    "bezirkId" TEXT NOT NULL,
    "jahr" INTEGER NOT NULL,
    "bogen" TEXT NOT NULL,
    "kategorie" TEXT NOT NULL,
    "tage" DOUBLE PRECISION NOT NULL,
    "anzahl" INTEGER NOT NULL DEFAULT 1,
    "teilnehmer" INTEGER NOT NULL,
    "davonWochenende" INTEGER NOT NULL DEFAULT 0,
    "inklusion" BOOLEAN NOT NULL DEFAULT false,
    "datum" DATE,
    "thema" TEXT,
    "ort" TEXT,
    "bemerkung" TEXT,
    "erstelltVonId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "StatistikNachtrag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StatistikSchlagwort_bezirkId_idx" ON "StatistikSchlagwort"("bezirkId");

-- CreateIndex
CREATE UNIQUE INDEX "StatistikSchlagwort_bezirkId_bogen_normalisiert_key" ON "StatistikSchlagwort"("bezirkId", "bogen", "normalisiert");

-- CreateIndex
CREATE INDEX "StatistikNachtrag_bezirkId_jahr_idx" ON "StatistikNachtrag"("bezirkId", "jahr");

-- AddForeignKey
ALTER TABLE "StatistikSchlagwort" ADD CONSTRAINT "StatistikSchlagwort_bezirkId_fkey" FOREIGN KEY ("bezirkId") REFERENCES "Bezirk"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StatistikNachtrag" ADD CONSTRAINT "StatistikNachtrag_bezirkId_fkey" FOREIGN KEY ("bezirkId") REFERENCES "Bezirk"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Ausgangswerte für das Schulamt Memmingen-Unterallgäu: Die sechs in FIBS
-- vergebenen Schlagworte entsprechen je einer Zeile des Bogens
-- „Fortbildungsveranstaltungen der Staatlichen Schulämter“. Andere Schulämter
-- pflegen ihre Begriffe selbst unter Berichte → Statistik.
INSERT INTO "StatistikSchlagwort" ("id", "bezirkId", "bogen", "kategorie", "schlagwort", "normalisiert")
SELECT gen_random_uuid(), b."id", 'LFB', v.kategorie, v.schlagwort, v.normalisiert
FROM "Bezirk" b
CROSS JOIN (VALUES
  ('SCHWERPUNKT',     'SchwerpunktthemenUAMM',                      'schwerpunktthemenuamm'),
  ('SCHULPAEDAGOGIK', 'SchulpädagogikUAMM',                         'schulpädagogikuamm'),
  ('FACHDIDAKTIK_GS', 'Fachdidaktik GS UAMM',                       'fachdidaktik gs uamm'),
  ('FACHDIDAKTIK_MS', 'Fachdidaktik MS UAMM',                       'fachdidaktik ms uamm'),
  ('DIENSTAUFGABEN',  'Lehrgänge für besondere Dienstaufgaben UAMM', 'lehrgänge für besondere dienstaufgaben uamm'),
  ('SONSTIGE',        'Sonstige Veranstaltungen UAMM',              'sonstige veranstaltungen uamm')
) AS v(kategorie, schlagwort, normalisiert)
WHERE b."id" = '00000000-0000-4000-8000-000000000001'
ON CONFLICT DO NOTHING;

-- Dieselben Begriffe als Schlagworte anlegen und für die FIBS-Suche markieren,
-- damit der einmalige Abgleich die Lehrgänge findet und die Statistikzeile
-- gleich mitbringt. Nur, wenn es den Bezirk in dieser Installation gibt.
INSERT INTO "Schlagwort" ("id", "name", "normalisiert", "fuerFibsImport")
SELECT gen_random_uuid(), s."schlagwort", s."normalisiert", true
FROM "StatistikSchlagwort" s
WHERE s."bezirkId" = '00000000-0000-4000-8000-000000000001'
ON CONFLICT DO NOTHING;

UPDATE "Schlagwort" w SET "fuerFibsImport" = true
FROM "StatistikSchlagwort" s
WHERE s."bezirkId" = '00000000-0000-4000-8000-000000000001' AND s."normalisiert" = w."normalisiert";
