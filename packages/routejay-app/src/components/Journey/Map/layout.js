export const CARD_WIDTH = 200;
export const CARD_HEIGHT = 58;
const COLUMN_GAP = 104;
const ROW_GAP = 16;
const MARGIN = 28;

/**
 * Where each card goes: a column per step, and in it the cards near the ones they take values from, so that the
 * threads cross as little as possible.
 */
export const placeCards = ({ columns, links }) => {
  const parents = new Map();
  links.forEach(({ from, to }) => parents.set(to, [...(parents.get(to) || []), from]));

  const cards = new Map();
  columns.forEach((column, columnIndex) => {
    const pull = (node) => {
      const tops = (parents.get(node.uid) || []).map((uid) => cards.get(uid)?.y).filter((y) => y !== undefined);
      return tops.length ? tops.reduce((sum, y) => sum + y, 0) / tops.length : 0;
    };
    let nextTop = MARGIN;
    column
      .map((node, order) => ({ node, order, pull: pull(node) }))
      .sort((a, b) => a.pull - b.pull || a.order - b.order)
      .forEach(({ node, pull: wanted }) => {
        const y = Math.max(nextTop, wanted);
        cards.set(node.uid, { node, x: MARGIN + columnIndex * (CARD_WIDTH + COLUMN_GAP), y });
        nextTop = y + CARD_HEIGHT + ROW_GAP;
      });
  });

  const all = [...cards.values()];
  return {
    cards,
    width: Math.max(0, ...columns.map((_, index) => MARGIN * 2 + index * (CARD_WIDTH + COLUMN_GAP) + CARD_WIDTH)),
    height: all.reduce((bottom, { y }) => Math.max(bottom, y + CARD_HEIGHT + MARGIN), 0)
  };
};

/** The curve from the right side of a card to the left side of another. */
export const curveBetween = (from, to) => {
  const start = { x: from.x + CARD_WIDTH, y: from.y + CARD_HEIGHT / 2 };
  const end = { x: to.x, y: to.y + CARD_HEIGHT / 2 };
  const bend = Math.max(40, Math.abs(end.x - start.x) / 2);
  return {
    path: `M${start.x} ${start.y} C${start.x + bend} ${start.y} ${end.x - bend} ${end.y} ${end.x} ${end.y}`,
    label: { x: end.x - 10, y: end.y - 7 }
  };
};
