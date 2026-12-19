// @ts-check

/** @type {ReadonlyArray<[string, string, number, number, string]>} name, description, price_cents, stock, emoji */
const PRODUCTS = [
  ['Classic T-Shirt', 'Soft cotton tee in plain white.', 1999, 50, '👕'],
  ['Denim Jacket', 'Mid-wash jacket with brass buttons.', 7999, 15, '🧥'],
  ['Running Shoes', 'Lightweight trainers for daily runs.', 8999, 25, '👟'],
  ['Wool Beanie', 'Warm knit hat for cold mornings.', 1599, 40, '🧢'],
  ['Leather Wallet', 'Slim bifold with six card slots.', 3499, 30, '👛'],
  ['Sunglasses', 'UV400 lenses, black frame.', 2499, 35, '🕶️'],
  ['Backpack', '20L daypack with laptop sleeve.', 5999, 20, '🎒'],
  ['Water Bottle', 'Insulated steel, keeps drinks cold 24h.', 2299, 60, '🍶'],
  ['Wireless Headphones', 'Over-ear Bluetooth, 30h battery.', 9999, 12, '🎧'],
  ['Desk Lamp', 'Dimmable LED lamp with USB port.', 3999, 18, '💡'],
  ['Coffee Mug', 'Ceramic 350ml mug.', 999, 80, '☕'],
  ['Notebook', 'A5 dotted notebook, 120 pages.', 799, 100, '📓'],
];

/**
 * Insert the starter catalog, only when the products table is empty.
 * @param {import('better-sqlite3').Database} db
 * @returns {number} number of rows inserted
 */
export function seed(db) {
  const row = /** @type {{ n: number }} */ (db.prepare('SELECT COUNT(*) AS n FROM products').get());
  if (row.n > 0) return 0;
  const insert = db.prepare(
    'INSERT INTO products (name, description, price_cents, stock, image_emoji) VALUES (?, ?, ?, ?, ?)',
  );
  db.transaction(() => {
    for (const p of PRODUCTS) insert.run(...p);
  })();
  return PRODUCTS.length;
}
