-- SchiLf-Nachträge: „mehrtägig“ meint auf dem Bogen auch mehrere Nachmittage
-- zu einer Thematik, unabhängig von der Summe der Tage.
ALTER TABLE "StatistikNachtrag" ADD COLUMN "mehrereTermine" BOOLEAN NOT NULL DEFAULT false;
