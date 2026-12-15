import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

// Configure test environment before importing app/env
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_super_secret_jwt_key_at_least_32_characters_long';

const { createApp } = await import('../src/app.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { User } = await import('../src/models/User.js');
const { Category } = await import('../src/models/Category.js');
const { Product } = await import('../src/models/Product.js');
const { Customer } = await import('../src/models/Customer.js');
const { ShopSettings } = await import('../src/models/ShopSettings.js');

let replSet;
let app;
let ownerAgent;
let categoryId;
let wireProductId;
let switchProductId;
let customerId;
let supplierId;

describe('ElectroManage End-to-End Business Operations', () => {
  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await connectDB(replSet.getUri());

    await ShopSettings.create({
      key: 'DEFAULT',
      shopName: 'Test Electricals',
      stateCode: '24',
      allowNegativeStockOverride: false,
    });

    const passwordHash = await bcrypt.hash('OwnerPass@123', 10);
    await User.create({
      name: 'Test Owner',
      email: 'owner@test.local',
      passwordHash,
      role: 'owner',
    });

    const cat = await Category.create({ name: 'Wires and Cables' });
    categoryId = cat._id.toString();

    app = createApp();
    ownerAgent = request.agent(app);
  });

  afterAll(async () => {
    await disconnectDB();
    if (replSet) {
      await replSet.stop();
    }
  });

  it('rejects unauthorized API access before login', async () => {
    const res = await request(app).get('/api/products');
    expect(res.status).toBe(401);
  });

  it('logs in owner via HttpOnly cookie and verifies /me', async () => {
    const loginRes = await ownerAgent
      .post('/api/auth/login')
      .send({ email: 'owner@test.local', password: 'OwnerPass@123' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.headers['set-cookie']).toBeDefined();
    expect(loginRes.body.user.email).toBe('owner@test.local');

    const meRes = await ownerAgent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.role).toBe('owner');
  });

  it('creates and edits products including decimal-unit stock', async () => {
    const createWire = await ownerAgent.post('/api/products').send({
      name: 'Polycab 1.5 sq.mm Wire',
      sku: 'WIRE-15',
      hsnCode: '8544',
      category: categoryId,
      brand: 'Polycab',
      purchasePrice: 80,
      sellingPrice: 100,
      gstRate: 18,
      unit: 'Meter',
      stockQty: 50,
      minStockLevel: 10,
    });
    expect(createWire.status).toBe(201);
    wireProductId = createWire.body.data._id;

    const createSwitch = await ownerAgent.post('/api/products').send({
      name: 'Anchor 6A Modular Switch',
      sku: 'SW-6A',
      category: categoryId,
      purchasePrice: 30,
      sellingPrice: 50,
      gstRate: 18,
      unit: 'Piece',
      stockQty: 5,
      minStockLevel: 2,
    });
    expect(createSwitch.status).toBe(201);
    switchProductId = createSwitch.body.data._id;

    const editRes = await ownerAgent.put(`/api/products/${wireProductId}`).send({
      brand: 'Polycab India',
    });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.brand).toBe('Polycab India');
  });

  it('creates a customer with zero opening balance', async () => {
    const res = await ownerAgent.post('/api/customers').send({
      name: 'Ramesh Electrical Contractor',
      mobile: '9876500001',
      address: 'Station Road',
      stateCode: '24',
      openingBalance: 0,
    });
    expect(res.status).toBe(201);
    customerId = res.body.data._id;
  });

  it('processes a Cash sale with decimal quantity and deducts stock', async () => {
    // 2.5m @ ₹100 + 18% GST = ₹250 + ₹45 = ₹295.00
    const res = await ownerAgent.post('/api/sales').send({
      customerId,
      items: [{ productId: wireProductId, quantity: 2.5 }],
      cashPaid: 295,
      upiPaid: 0,
    });

    expect(res.status).toBe(201);
    expect(res.body.data.sale.grandTotalPaise).toBe(29500);
    expect(res.body.data.sale.paymentStatus).toBe('PAID');
    expect(res.body.data.sale.dueAmountPaise).toBe(0);

    const prod = await Product.findById(wireProductId);
    expect(prod.stockQty).toBe(47.5);
  });

  it('processes a UPI sale and generates GST PDF invoice', async () => {
    // 1 pc @ ₹50 + 18% GST = ₹59.00
    const res = await ownerAgent.post('/api/sales').send({
      customerId,
      items: [{ productId: switchProductId, quantity: 1 }],
      cashPaid: 0,
      upiPaid: 59,
      upiReference: 'UPI123456',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.sale.paymentSummary).toBe('UPI');

    const pdfRes = await ownerAgent.get(`/api/sales/${res.body.data.sale._id}/pdf`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
  });

  it('processes credit sales, partial payment, multi-invoice allocation, and advance payment', async () => {
    // Create Invoice A: ₹2,000 approx (let's make exact price: ₹1000 item with 0% or use 18% -> exact grandTotal)
    // Using wireProductId @ ₹100/m + 18% = ₹118/m.
    // Let's create a 0% GST item for crystal-clear round numbers (₹2,000 and ₹3,000)
    const itemRes = await ownerAgent.post('/api/products').send({
      name: 'Copper Lug Pack',
      sku: 'LUG-100',
      category: categoryId,
      purchasePrice: 800,
      sellingPrice: 1000,
      gstRate: 0,
      unit: 'Box',
      stockQty: 20,
    });
    const lugId = itemRes.body.data._id;

    // Credit Sale 1: ₹2,000
    const sale1 = await ownerAgent.post('/api/sales').send({
      customerId,
      items: [{ productId: lugId, quantity: 2 }],
      cashPaid: 0,
      upiPaid: 0,
    });
    expect(sale1.status).toBe(201);
    expect(sale1.body.data.sale.dueAmountPaise).toBe(200000);

    // Credit Sale 2: ₹3,000
    const sale2 = await ownerAgent.post('/api/sales').send({
      customerId,
      items: [{ productId: lugId, quantity: 3 }],
      cashPaid: 0,
      upiPaid: 0,
    });
    expect(sale2.status).toBe(201);
    expect(sale2.body.data.sale.dueAmountPaise).toBe(300000);

    // Customer now owes ₹5,000. Pay ₹4,000 with idempotencyKey -> allocates ₹2,000 to Sale 1 & ₹2,000 to Sale 2
    const idempKey = 'pay-unique-001';
    const pay1 = await ownerAgent.post('/api/payments').send({
      customerId,
      amount: 4000,
      paymentMethod: 'CASH',
      idempotencyKey: idempKey,
    });
    expect(pay1.status).toBe(201);
    expect(pay1.body.data.customer.outstandingBalancePaise).toBe(100000); // ₹1,000 remaining
    expect(pay1.body.data.payment.allocations).toHaveLength(2);

    // Duplicate payment prevention: same idempotencyKey must be rejected!
    const dupPay = await ownerAgent.post('/api/payments').send({
      customerId,
      amount: 4000,
      paymentMethod: 'CASH',
      idempotencyKey: idempKey,
    });
    expect(dupPay.status).toBe(409);

    // Balance must still be ₹1,000
    const custAfterDup = await Customer.findById(customerId);
    expect(custAfterDup.outstandingBalancePaise).toBe(100000);

    // Pay ₹2,500 -> clears ₹1,000 remaining and stores ₹1,500 as advance credit!
    const payAdv = await ownerAgent.post('/api/payments').send({
      customerId,
      amount: 2500,
      paymentMethod: 'UPI',
      idempotencyKey: 'pay-unique-002',
    });
    expect(payAdv.status).toBe(201);
    expect(payAdv.body.data.customer.outstandingBalancePaise).toBe(0);
    expect(payAdv.body.data.customer.advanceBalancePaise).toBe(150000);
    expect(payAdv.body.data.payment.advanceAddedPaise).toBe(150000);

    // Use ₹1,000 of advance on a new ₹1,000 sale
    const saleWithAdv = await ownerAgent.post('/api/sales').send({
      customerId,
      items: [{ productId: lugId, quantity: 1 }],
      advanceAmount: 1000,
      cashPaid: 0,
      upiPaid: 0,
    });
    expect(saleWithAdv.status).toBe(201);
    expect(saleWithAdv.body.data.sale.paymentStatus).toBe('PAID');

    const custFinal = await Customer.findById(customerId);
    expect(custFinal.advanceBalancePaise).toBe(50000); // ₹500 left
    expect(custFinal.outstandingBalancePaise).toBe(0);

    // Verify chronological customer ledger matches net balance (-₹500 advance)
    const ledgerRes = await ownerAgent.get(`/api/customers/${customerId}/ledger`);
    expect(ledgerRes.status).toBe(200);
    expect(ledgerRes.body.data.summary.netBalancePaise).toBe(-50000);
  });

  it('prevents overselling under concurrent sales and maintains stock consistency', async () => {
    // switchProductId started at 5, 1 was sold => 4 remaining
    const req1 = ownerAgent.post('/api/sales').send({
      customerId,
      items: [{ productId: switchProductId, quantity: 3 }],
      cashPaid: 177,
    });
    const req2 = ownerAgent.post('/api/sales').send({
      customerId,
      items: [{ productId: switchProductId, quantity: 3 }],
      cashPaid: 177,
    });

    const [r1, r2] = await Promise.all([req1, req2]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 400]);

    const sw = await Product.findById(switchProductId);
    expect(sw.stockQty).toBe(1);
  });

  it('records supplier purchase, updates stock, and updates supplier balance', async () => {
    const supRes = await ownerAgent.post('/api/suppliers').send({
      name: 'Gujarat Cable Distributors',
      mobile: '9825012345',
      stateCode: '24',
    });
    expect(supRes.status).toBe(201);
    supplierId = supRes.body.data._id;

    const purRes = await ownerAgent.post('/api/purchases').send({
      supplierId,
      supplierInvoiceNumber: 'GCD-889',
      items: [
        {
          productId: switchProductId,
          quantity: 10,
          purchasePrice: 30,
          gstRate: 18,
        },
      ],
      paidAmount: 100,
      paymentMethod: 'CASH',
    });

    expect(purRes.status).toBe(201);
    // 10 * 30 = 300 + 18% (54) = 354; paid 100 => due 254 (25400 paise)
    expect(purRes.body.data.purchase.dueAmountPaise).toBe(25400);

    const sw = await Product.findById(switchProductId);
    expect(sw.stockQty).toBe(11); // 1 + 10
  });

  it('processes stock adjustment and sales return', async () => {
    // Adjust stock: remove 1 damaged switch
    const adjRes = await ownerAgent.post('/api/stock/adjust').send({
      productId: switchProductId,
      adjustmentType: 'REMOVE',
      quantity: 1,
      reason: 'Damaged piece',
    });
    expect(adjRes.status).toBe(200);
    expect(adjRes.body.data.product.stockQty).toBe(10);

    // Create a sale of 2 switches & return 1 switch
    const saleRes = await ownerAgent.post('/api/sales').send({
      customerId,
      items: [{ productId: switchProductId, quantity: 2 }],
      cashPaid: 118,
    });
    expect(saleRes.status).toBe(201);
    const saleId = saleRes.body.data.sale._id;
    const saleItemId = saleRes.body.data.items[0]._id;

    const retRes = await ownerAgent.post('/api/returns').send({
      originalSaleId: saleId,
      reason: 'Customer needed 1 less',
      returnedItems: [{ saleItemId, quantity: 1 }],
      refundMode: 'CASH',
    });
    expect(retRes.status).toBe(201);

    const swAfterRet = await Product.findById(switchProductId);
    expect(swAfterRet.stockQty).toBe(9); // 10 - 2 + 1
  });

  it('serves GSTR-1 tax-slab report, audit logs, and full JSON backup', async () => {
    const gstRes = await ownerAgent.get('/api/reports/gst-summary');
    expect(gstRes.status).toBe(200);
    expect(gstRes.body.data.rows.length).toBeGreaterThan(0);

    const auditRes = await ownerAgent.get('/api/settings/audit-logs');
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.items.length).toBeGreaterThan(0);

    const backupRes = await ownerAgent.get('/api/settings/backup');
    expect(backupRes.status).toBe(200);
    const parsed = JSON.parse(backupRes.text);
    expect(parsed.app).toBe('ElectroManage');
    expect(parsed.collections.products.length).toBeGreaterThan(0);
  });

  it('logs out owner and blocks subsequent protected requests', async () => {
    const logoutRes = await ownerAgent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const blockedRes = await ownerAgent.get('/api/dashboard');
    expect(blockedRes.status).toBe(401);
  });
});
