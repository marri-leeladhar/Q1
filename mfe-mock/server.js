const express = require('express');
const path = require('path');
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PRODUCTS = [
  { id: 1, name: 'Classic Denim Jacket', price: 2499, currency: 'INR', sizes: ['S', 'M', 'L'] },
  { id: 2, name: 'Cotton Crew Tee', price: 599, currency: 'INR', sizes: ['S', 'M', 'L'] },
  { id: 3, name: 'Slim Fit Chinos', price: 1499, currency: 'INR', sizes: ['S', 'M', 'L'] },
  { id: 4, name: 'Running Sneakers', price: 3299, currency: 'INR', sizes: ['S', 'M', 'L'] },
  { id: 5, name: 'Wool Beanie', price: 399, currency: 'INR', sizes: ['S', 'M', 'L'] },
];
let cart = []; // in-memory: [{productId, size, quantity}]
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const view = (l) => {
  const p = PRODUCTS.find((x) => x.id === l.productId);
  return { productId: l.productId, name: p.name, size: l.size, quantity: l.quantity,
           unitPrice: p.price, total: p.price * l.quantity, currency: 'INR' };
};

// Small base latency so the skeleton is visible even without Playwright interception.
app.get('/api/products', async (req, res) => {
  await wait(Number(req.query.delay) || 300);
  res.json({ products: PRODUCTS });
});
app.get('/api/cart', (req, res) => res.json({ items: cart.map(view) }));

app.post('/api/cart/add', (req, res) => {
  const { productId, size } = req.body || {};
  const p = PRODUCTS.find((x) => x.id === productId);
  if (!p || !p.sizes.includes(size)) return res.status(400).json({ error: 'invalid product or size' });
  let line = cart.find((l) => l.productId === productId && l.size === size);
  if (!line) { line = { productId, size, quantity: 0 }; cart.push(line); }
  line.quantity += 1;
  res.status(201).json(view(line));
});

const setQty = (req, res) => {
  const { productId, size, quantity } = req.body || {};
  const line = cart.find((l) => l.productId === productId && l.size === size);
  if (!line) return res.status(404).json({ error: 'line not found' });
  if (!Number.isInteger(quantity) || quantity < 1) return res.status(400).json({ error: 'quantity must be a positive integer' });
  line.quantity = quantity;
  res.json(view(line));
};
app.post('/api/cart/quantity', setQty);
app.put('/api/cart/quantity', setQty);
app.delete('/api/cart', (req, res) => { cart = []; res.status(204).end(); }); // test reset

app.listen(3000, () => console.log('MockShop running at http://localhost:3000'));
