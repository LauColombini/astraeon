/**
 * English wording for what the engine describes in Spanish (its first language):
 * design names and summaries, engraving checks and piece names. Only words: nothing here changes
 * what is drawn.
 */
import type { EngravingIssue, ManufacturingProfile, StyleId } from '@astraeon/render-engine';

export const DESIGNS_EN: Readonly<Record<StyleId, { readonly name: string; readonly summary: string }>> = {
  'celestial-noir': { name: 'Celestial Noir', summary: 'Deep black, ivory and generous margins. Only the essential.' },
  'ivory-atlas': { name: 'Ivory Atlas', summary: 'Ivory paper and ink. Editorial, with names and the feel of an atlas.' },
  'midnight-blue': { name: 'Midnight Blue', summary: 'Midnight blue and silver, a double frame and the title on top, like a framed print.' },
  'pure-white': { name: 'Pure White', summary: 'White, black ink and nothing else: a small sky surrounded by silence.' },
  'graphite-plate': { name: 'Graphite', summary: 'Monochrome: a graphite disc on light grey paper, like a photographic plate.' },
  'deep-cosmos': { name: 'Deep Cosmos', summary: 'Deep blue, the Milky Way and stars in their real colours.' },
  'celestial-gold': { name: 'Celestial Gold', summary: 'A golden medal: the title arcs around the sky and a compass rose marks the horizon.' },
  'lunar-silver': { name: 'Lunar Silver', summary: 'Pearl grey and silver; the real Moon phase of that night sits by the title.' },
  eclipse: { name: 'Eclipse', summary: 'Pure black and a sky with a corona of light, like a total eclipse.' },
  aurora: { name: 'Aurora', summary: 'Glows of green and violet on the paper; the sky runs almost edge to edge.' },
  nebula: { name: 'Nebula', summary: 'Plum and dusty pink, fine rays around the disc: luminous and soft.' },
  observatory: { name: 'Observatory', summary: 'A technical chart: grid, ecliptic, graduated rim and a data table.' },
  'vintage-chart': { name: 'Vintage Chart', summary: 'Parchment, sepia and a compass rose; the title in a cartouche, like a navigator’s map.' },
  contemporary: { name: 'Typographic', summary: 'A huge title leads; the sky sits lower right and the data at the foot, on a Swiss grid.' },
  asymmetric: { name: 'Asymmetric', summary: 'The sky against the margin, vertical data and the title below: editorial tension.' },
  architectural: { name: 'Architectural', summary: 'A grid, large coordinates and the sky in a panel with registration marks.' },
  delicate: { name: 'Delicate', summary: 'Dusty pink, very fine lines and a beaded rim; the dedication comes first.' },
  anniversary: { name: 'Anniversary', summary: 'Burgundy and gold, the title arcing over a beaded rim: a seal for a date.' },
  birth: { name: 'Birth', summary: 'Dusty blue and ivory; the name on top and a card with the Moon of that night.' },
  museum: { name: 'Museum', summary: 'A wide bevelled mat and a caption at the foot: the sky as a collection piece.' },
  'high-contrast': { name: 'High Contrast', summary: 'Pure white on black, bold stars and a huge grotesque title.' },
  cyanotype: { name: 'Cyanotype', summary: 'Prussian blue with paper fibre and white line, like a sun print; the sky set to the right.' },
  abstract: { name: 'Abstract', summary: 'Flat fields of colour and a rimless sky floating between them.' },
  organic: { name: 'Organic', summary: 'Concentric ripples around the sky, olive green and sand: like still water.' },
  'heart-noir': { name: 'Heart Noir', summary: 'The sky inside a heart, on deep black with a very fine gold outline.' },
  'heart-ivory': { name: 'Heart Ivory', summary: 'Ivory paper, ink and a double rule; the name on top, in small caps.' },
  'heart-blush': { name: 'Heart Blush', summary: 'Dusty pink and no border: the sky itself draws the heart.' },
  'heart-bordeaux': { name: 'Heart Bordeaux', summary: 'Deep burgundy and an outline of golden beads, like a locket.' },
  'heart-white': { name: 'Heart White', summary: 'White, ink and a barely visible outline. Minimal.' },
  'two-skies-side': { name: 'Diptych', summary: 'Two skies side by side, joined by a gold thread with a star.' },
  'two-skies-stacked': { name: 'Two Nights', summary: 'One sky above and one below, in a zigzag; the title joins them in the middle.' },
  'two-skies-overlap': { name: 'Encounter', summary: 'Two skies that cross, like two lives: the front one covers the other with a margin of paper.' },
  'two-hearts': { name: 'Two Hearts', summary: 'Two heart-shaped skies, side by side, in dusty pink.' },
  'newborn-welcome': { name: 'Welcome', summary: 'Ivory and sand; the sky on top and, below, the name and a card with fine rules.' },
  'newborn-guide-star': { name: 'Guiding Star', summary: 'Dusty sky blue; the name on top, a fine star over the sky and the data in rows.' },
  'newborn-moon': { name: 'Moon of That Night', summary: 'Sage; the real Moon of that night crowns the sky and the card goes below.' },
  'newborn-night': { name: 'Quiet Night', summary: 'Night blue, ivory and a gold thread: the dark, elegant version of the card.' },
  'pet-home': { name: 'You Came Home', summary: 'Warm paper and ink; the name in italics and a tiny paw print as a divider.' },
};

const ISSUES_EN: Readonly<Record<EngravingIssue['code'], string>> = {
  NON_FINITE: 'the geometry has an invalid number',
  INVALID_GEOMETRY: 'the geometry is not valid',
  INCONSISTENT_DIMENSIONS: 'the design and the piece do not have the same dimensions',
  INVALID_PROFILE: 'the piece definition is not consistent',
  PROFILE_PROVISIONAL: 'the piece is a nominal shape that has not been validated with physical tests',
  LEVEL_NOT_ALLOWED: 'this level of detail is not available on this piece (it is too small for it)',
  FACE_NOT_ALLOWED: 'this piece cannot be engraved on that side',
  BACK_SKY_NOT_ALLOWED: 'this piece has no room for a second sky on the back',
  FONT_NOT_ALLOWED: 'that typeface is not allowed on this piece; the default one is used',
  DOT_TOO_SMALL: 'some stars are smaller than the smallest dot this piece allows',
  LINE_TOO_THIN: 'some lines are thinner than this piece allows',
  SEGMENT_TOO_SHORT: 'some line segments are shorter than this piece allows',
  OUT_OF_AREA: 'part of the design falls outside the engravable area',
  IN_FORBIDDEN_ZONE: 'part of the design falls in a zone that must not be engraved',
  SPACING_TOO_SMALL: 'some lines are closer together than this piece recommends',
  LINES_CROSS: 'some lines cross',
  TEXT_TOO_SMALL: 'the text is smaller than this piece allows',
  TEXT_STROKE_THIN: 'the strokes of the text are thinner than this piece allows',
  TEXT_DOES_NOT_FIT: 'some text does not fit and was left out',
  TEXT_TOO_LONG: 'the text is too long',
  UNSUPPORTED_GLYPHS: 'the text has characters that cannot be engraved',
  DENSITY_EXCESSIVE: 'the design is denser than this piece allows',
  LOCAL_DENSITY_EXCESSIVE: 'one area of the design is denser than this piece allows',
  FEATURE_DENSITY_HIGH: 'the design has many small features for this piece',
  EMPTY_FACE: 'there is nothing to engrave on that side',
};

/** One engraving check in English. */
export function describeIssue(issue: EngravingIssue): string {
  const where = `${issue.code}${issue.side === undefined ? '' : ` (${issue.side})`}`;
  // As a warning this one is about constellation lines only, and it comes with a count: say so.
  if (issue.code === 'SPACING_TOO_SMALL' && issue.severity === 'warning' && issue.value !== undefined && issue.limit !== undefined) {
    return `${where}: ${String(issue.value)} pair(s) of constellation lines run closer than ${String(issue.limit)} mm and may merge into one mark. Look at them in the preview and test on scrap`;
  }
  return `${where}: ${ISSUES_EN[issue.code]}`;
}

const FINISHES_EN: Readonly<Record<string, string>> = { polished: 'polished', 'gold-tone-coating': 'gold-tone coating', 'black-coating': 'black coating' };

/** "Round pendant 25 mm, stainless steel, polished". */
export function describePiece(profile: ManufacturingProfile): string {
  return `${profile.geometry.shape === 'circle' ? 'Round' : 'Heart'} pendant ${String(profile.geometry.size)} mm, stainless steel, ${FINISHES_EN[profile.finish] ?? profile.finish}`;
}
