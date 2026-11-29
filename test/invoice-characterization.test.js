const test = require('node:test');
const assert = require('node:assert/strict');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');

test('invoice matches the charged total and per-line GST after an eligible coupon', () => {
  const items = [
    { id: 1, name: 'Rice', hsn: '1006', price: 600, qty: 1 },
    { id: 2, name: 'Tea', hsn: '0902', price: 500, qty: 1 }
  ];
  const ledger = pricing.computeTotals(items, 'SAVE10');
  const billedInvoice = invoice.computeInvoiceFigures({ items, coupon: 'SAVE10' });

  assert.equal(billedInvoice.total, ledger.total);
  assert.equal(billedInvoice.tax, ledger.tax);
  assert.deepEqual(billedInvoice.rows.map(row => row.lineTax), ledger.lines.map(line => line.tax));
});

test('invoice uses HSN slab rates when gstRate is absent', () => {
  const items = [
    { id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 },
    { id: 2, name: 'Tea', hsn: '0902', price: 100, qty: 1 }
  ];

  const ledger = pricing.computeTotals(items, '');
  const billedInvoice = invoice.computeInvoiceFigures({ items, coupon: '' });

  assert.equal(ledger.tax, 23);
  assert.equal(ledger.total, 223);
  assert.equal(billedInvoice.tax, ledger.tax);
  assert.equal(billedInvoice.total, ledger.total);
  assert.deepEqual(billedInvoice.rows.map(row => row.gstPercent), [5, 18]);
});

test('invoice applies no coupon discount below the configured minimum', () => {
  const items = [{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
  const order = { items, coupon: 'SAVE10' };

  const ledger = pricing.computeTotals(items, 'SAVE10');
  const billedInvoice = invoice.computeInvoiceFigures(order);

  assert.equal(ledger.discount, 0);
  assert.equal(ledger.total, 105);
  assert.equal(billedInvoice.discount, 0);
  assert.equal(billedInvoice.total, 105);
});

test('GST reconciliation excludes cancelled orders and matches a correctly billed order', () => {
  const db = {
    orders: [
      {
        id: 1,
        date: '2026-01-01',
        customer: 'A',
        items: [{ name: 'Rice', hsn: '1006', price: 100, qty: 1 }],
        coupon: '', subtotal: 100, discount: 0, tax: 5, total: 105
      },
      {
        id: 2,
        status: 'cancelled',
        items: [{ name: 'Rice', hsn: '1006', price: 100, qty: 1 }],
        coupon: '', subtotal: 100, discount: 0, tax: 5, total: 105
      }
    ]
  };

  const result = reports.getGstReconciliation(db);

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].invoiceTax, 5);
  assert.equal(result.rows[0].invoiceTotal, 105);
  assert.equal(result.rows[0].delta, 0);
  assert.equal(result.rows[0].matched, true);
});
