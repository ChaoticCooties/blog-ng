# cooties.io

<p align="center">
  <img src="public/favicon2.svg" alt="The Cooties robot" width="120"/>
</p>

The source for [cooties.io](https://cooties.io), the personal site of Chegne Eu
Joe, and [Cooties@Blog](https://cooties.io/blog), a research blog on AI security,
AI safety, and cybersecurity.

## Run the site

```sh
npm install
npm run dev
```

To check the creatures and the field, run `npm test`. To build the site into
`dist/`, run `npm run build`.

## Where things are

- `src/content/blog/` holds the posts, in MDX.
- `src/pages/index.astro` is the home page. To change the featured posts, edit
  `SELECTED`.
- `src/pages/blog/` holds the post list and the post template.
- `src/life/` runs Conway's Game of Life and draws it. `creatures.ts` holds the 13
  creatures, with their speed and discoverer. `field.ts` sends them across on
  paths that don't meet, and clears debris that has stopped changing. Clearing
  debris is the one departure from Conway's rule.
- `src/life/melt.ts` makes the band of lit pixels between the field and the page.
- `src/styles/global.css` holds the palette. Figures use the same variables.

Visitors who prefer reduced motion get a still frame of the field.

## Deploy the site

A push to `main` publishes the site to GitHub Pages through
`.github/workflows/deploy.yml`.

## Credits

- Creature patterns and facts come from the
  [Life Lexicon](https://conwaylife.com/ref/lexicon/lex_home.htm).
- The look takes inspiration from
  [ASCII Animals](https://github.com/Pawan-webdeveloper/Ascii-Animals-extension).
  This project shares no code with it.
