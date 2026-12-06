// Narration scripts for the 31 module-intro videos (about 2½ minutes each).
import n1 from "../../prisma/academy/narration/module-01.json";
import n2 from "../../prisma/academy/narration/module-02.json";
import n3 from "../../prisma/academy/narration/module-03.json";
import n4 from "../../prisma/academy/narration/module-04.json";
import n5 from "../../prisma/academy/narration/module-05.json";
import n6 from "../../prisma/academy/narration/module-06.json";
import n7 from "../../prisma/academy/narration/module-07.json";
import n8 from "../../prisma/academy/narration/module-08.json";
import n9 from "../../prisma/academy/narration/module-09.json";
import n10 from "../../prisma/academy/narration/module-10.json";
import n11 from "../../prisma/academy/narration/module-11.json";
import n12 from "../../prisma/academy/narration/module-12.json";
import n13 from "../../prisma/academy/narration/module-13.json";
import n14 from "../../prisma/academy/narration/module-14.json";
import n15 from "../../prisma/academy/narration/module-15.json";
import n16 from "../../prisma/academy/narration/module-16.json";
import n17 from "../../prisma/academy/narration/module-17.json";
import n18 from "../../prisma/academy/narration/module-18.json";
import n19 from "../../prisma/academy/narration/module-19.json";
import n20 from "../../prisma/academy/narration/module-20.json";
import n21 from "../../prisma/academy/narration/module-21.json";
import n22 from "../../prisma/academy/narration/module-22.json";
import n23 from "../../prisma/academy/narration/module-23.json";
import n24 from "../../prisma/academy/narration/module-24.json";
import n25 from "../../prisma/academy/narration/module-25.json";
import n26 from "../../prisma/academy/narration/module-26.json";
import n27 from "../../prisma/academy/narration/module-27.json";
import n28 from "../../prisma/academy/narration/module-28.json";
import n29 from "../../prisma/academy/narration/module-29.json";
import n30 from "../../prisma/academy/narration/module-30.json";
import n31 from "../../prisma/academy/narration/module-31.json";
import audio from "./narration-audio.json";

export type Slide = { heading: string; points: string[]; narration: string };
export type Narration = { module: number; title: string; slides: Slide[] };

export const NARRATION = [n1, n2, n3, n4, n5, n6, n7, n8, n9, n10, n11, n12, n13, n14, n15, n16, n17, n18, n19, n20, n21, n22, n23, n24, n25, n26, n27, n28, n29, n30, n31] as unknown as Narration[];
export const narrationFor = (n: number) => NARRATION.find((x) => x.module === n);

/** Modules with recorded voice files under /audio/modules/module-XX/slide-N.mp3 (written by scripts/make-narration.mjs). */
export const RECORDED: number[] = (audio as { modules: number[] }).modules;
export const minutesOf = (n: Narration) => Math.max(1, Math.round(n.slides.reduce((w, s) => w + s.narration.split(/\s+/).length, 0) / 150));
