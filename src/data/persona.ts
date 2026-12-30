export type PersonaModeId = "fighting" | "rubik" | "bricks" | "notes" | "mountains";

export interface PersonaMode {
  id: PersonaModeId;
  /** 10×10 pixel icon: "a" main color, "b" detail, "c" shadow, "." empty. */
  icon: string[];
}

// Interests of the character select on the About page, in order. Names and texts: about.persona.modes.
export const personaModes: PersonaMode[] = [
  {
    id: "fighting",
    icon: [
      "..cccccccc",
      ".caaaaaacc",
      "caaaaaaacc",
      "caaaaaaacc",
      "caaaaaaacc",
      "caaaaaaacc",
      ".caaaaaacc",
      "..cccccccc",
      "..bbbbbb..",
      "..bbbbbb..",
    ],
  },
  {
    id: "rubik",
    icon: [
      "aaa.bbb.aa",
      "aaa.bbb.aa",
      "aaa.bbb.aa",
      "..........",
      "bbb.aaa.bb",
      "bbb.aaa.bb",
      "bbb.aaa.bb",
      "..........",
      "aaa.bbb.aa",
      "aaa.bbb.aa",
    ],
  },
  {
    id: "bricks",
    icon: [
      "..........",
      ".bb....bb.",
      ".bb....bb.",
      "aaaaaaaaaa",
      "aaaaaaaaaa",
      "aaaaaaaaaa",
      "aaaaaaaaaa",
      "aaaaaaaaaa",
      "aaaaaaaaaa",
      "..........",
    ],
  },
  {
    id: "notes",
    icon: [
      "aa......bb",
      "aa.....cbb",
      "..c...c...",
      "...c.c....",
      "...bbb....",
      "...bbbcccc",
      "...bbb..aa",
      "..c.....aa",
      "aa........",
      "aa........",
    ],
  },
  {
    id: "mountains",
    icon: [
      "..........",
      "....bb....",
      "...bbbb...",
      "...abba...",
      "..aaaaaa..",
      "..aaaaaaa.",
      ".aaaaaaaa.",
      ".aaaaaaaaa",
      "aaaaaaaaaa",
      "aaaaaaaaaa",
    ],
  },
];
