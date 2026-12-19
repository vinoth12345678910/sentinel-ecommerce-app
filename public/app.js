// Plain browser script: API text is always written as text nodes (checked in test/frontend.test.js).
const $ = (id) => document.getElementById(id);

/** Format integer cents as dollars. */
const money = (cents) => `$${(cents / 100).toFixed(2)}`;

/** Create an element with optional class and text. */
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/** Call the JSON API with the session cookie; throws Error(message) on non-2xx. */
async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: options.body ? { 'content-type': 'application/json' } : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON body */ }
  if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
  return data;
}

function setStatus(message, isError = false) {
  const s = $('status');
  s.textContent = message;
  s.className = isError ? 'status error' : 'status';
}

function renderProducts(products) {
  const list = $('products');
  list.replaceChildren();
  if (products.length === 0) {
    list.append(el('li', 'No products match your search.'));
    return;
  }
  for (const p of products) {
    const li = el('li', undefined, 'card');
    li.append(el('span', p.image_emoji, 'emoji'));
    li.lastChild.setAttribute('aria-hidden', 'true');
    li.append(el('h3', p.name), el('p', p.description), el('p', money(p.price_cents), 'price'));
    const out = p.stock <= 0;
    li.append(el('p', out ? 'Out of stock' : `${p.stock} in stock`, out ? 'badge' : undefined));
    const btn = el('button', out ? 'Out of stock' : 'Add to cart', 'btn');
    btn.type = 'button';
    btn.disabled = out;
    btn.setAttribute('aria-label', `${out ? 'Out of stock' : 'Add to cart'}: ${p.name}`);
    btn.addEventListener('click', () => addToCart(p));
    li.append(btn);
    list.append(li);
  }
}

function renderCart(cart) {
  const list = $('cart-items');
  list.replaceChildren();
  let count = 0;
  for (const line of cart.items) {
    count += line.quantity;
    const li = el('li');
    li.append(el('span', `${line.name} — ${money(line.unit_price_cents)} each`));
    const row = el('div', undefined, 'row');
    const label = el('label', 'Qty');
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '1';
    input.value = String(line.quantity);
    input.id = `qty-${line.productId}`;
    label.htmlFor = input.id;
    label.setAttribute('aria-label', `Quantity for ${line.name}`);
    input.addEventListener('change', () => changeQty(line.productId, Number(input.value)));
    const rm = el('button', 'Remove', 'btn');
    rm.type = 'button';
    rm.setAttribute('aria-label', `Remove ${line.name}`);
    rm.addEventListener('click', () => removeItem(line.productId));
    row.append(label, input, el('span', money(line.line_total_cents)), rm);
    li.append(row);
    list.append(li);
  }
  $('cart-count').textContent = String(count);
  $('cart-total').textContent = money(cart.total_cents);
  $('cart-empty').hidden = cart.items.length > 0;
  $('checkout').disabled = cart.items.length === 0;
}

function cartError(message) {
  $('cart-error').textContent = message;
}

async function loadProducts(q = '') {
  try {
    const query = q ? `?q=${encodeURIComponent(q)}` : '';
    renderProducts(await api(`/api/products${query}`));
    setStatus('');
  } catch (err) {
    setStatus(err.message, true);
  }
}

async function loadCart() {
  try {
    renderCart(await api('/api/cart'));
  } catch (err) {
    cartError(err.message);
  }
}

async function mutateCart(path, method, body) {
  try {
    cartError('');
    renderCart(await api(path, { method, body: JSON.stringify(body) }));
    return true;
  } catch (err) {
    cartError(err.message);
    setStatus(err.message, true);
    await loadCart(); // resync inputs after a rejected change
    return false;
  }
}

async function addToCart(p) {
  if (await mutateCart('/api/cart/items', 'POST', { productId: p.id, quantity: 1 })) {
    setStatus(`Added ${p.name} to cart.`);
  }
}

function changeQty(productId, quantity) {
  return mutateCart(`/api/cart/items/${productId}`, 'PATCH', { quantity });
}

async function removeItem(productId) {
  try {
    cartError('');
    renderCart(await api(`/api/cart/items/${productId}`, { method: 'DELETE' }));
    setStatus('Item removed.');
  } catch (err) {
    cartError(err.message);
  }
}

function showConfirmation(order) {
  $('order-id').textContent = `#${order.id}`;
  $('order-total').textContent = money(order.total_cents);
  const list = $('order-items');
  list.replaceChildren();
  for (const it of order.items) {
    list.append(el('li', `${it.quantity} × ${it.name} — ${money(it.line_total_cents)}`));
  }
  $('confirmation').hidden = false;
  $('confirm-heading').focus();
}

async function checkout() {
  const btn = $('checkout');
  btn.disabled = true;
  try {
    cartError('');
    const order = await api('/api/checkout', { method: 'POST' });
    showConfirmation(order);
    await Promise.all([loadCart(), loadProducts($('q').value.trim())]);
  } catch (err) { // 400 empty cart, 409 insufficient stock
    cartError(err.message);
    await loadCart();
  }
}

$('search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  loadProducts($('q').value.trim());
});
$('checkout').addEventListener('click', checkout);
$('continue').addEventListener('click', () => {
  $('confirmation').hidden = true;
  $('catalog-heading').focus();
});
$('cart-toggle').addEventListener('click', () => {
  const cart = $('cart');
  const collapsed = cart.classList.toggle('collapsed');
  $('cart-toggle').setAttribute('aria-expanded', String(!collapsed));
  if (!collapsed) {
    $('cart-heading').focus();
    cart.scrollIntoView({ block: 'start' });
  }
});
$('cart').classList.add('collapsed');

loadProducts();
loadCart();
