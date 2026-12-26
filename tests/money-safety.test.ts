/**
 * End-to-end checks for the figures a shop depends on: ledger, stock, credit notes and GST.
 * Needs a migrated throwaway Postgres on this machine:
 *   TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/billbook bun run test
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Server } from "http";
import type { AddressInfo } from "net";

const testDb = process.env.TEST_DATABASE_URL;
if (testDb && !["localhost", "127.0.0.1"].includes(new URL(testDb).hostname)) {
  throw new Error("TEST_DATABASE_URL must point at this machine: these tests write data.");
}

// Set before the app loads, so a local .env can't point the tests at real services.
Object.assign(process.env, {
  DATABASE_URL: testDb ?? "",
  NODE_ENV: "production",
  MASTER_OTP_ENABLED: "false",
  JWT_SECRET: "test-secret-at-least-32-characters-long",
  JWT_REFRESH_SECRET: "test-refresh-secret-at-least-32-characters",
  SMTP_HOST: "",
  SUPABASE_URL: "",
  SUPABASE_SERVICE_ROLE_KEY: "",
  OPENAI_API_KEY: "",
});

type Json = any;
const TODAY = "2026-06-15";

describe.skipIf(!testDb)("money, stock and GST", () => {
  let server: Server;
  let base: string;
  let token: string;
  let closeDb: () => Promise<void>;
  let userId: number;
  let itemId: number;
  let vendorId: number;
  const stamp = Date.now().toString(36);

  async function send(method: string, path: string, body?: unknown, auth = token) {
    const res = await fetch(base + path, {
      method,
      headers: {
        "content-type": "application/json",
        "idempotency-key": crypto.randomUUID(),
        ...(auth ? { authorization: `Bearer ${auth}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as Json };
  }
  async function must(method: string, path: string, body?: unknown): Promise<Json> {
    const res = await send(method, path, body);
    if (res.status >= 300) throw new Error(`${method} ${path}: ${JSON.stringify(res.body)}`);
    return res.body.data;
  }
  const atOnce = (n: number, fn: (i: number) => Promise<{ status: number }>) =>
    Promise.all(Array.from({ length: n }, (_, i) => fn(i))).then((all) => all.map((r) => r.status));

  const customer = async (name: string, state = "Maharashtra") =>
    (await must("POST", "/parties", { name: `${name} ${stamp}`, type: "CUSTOMER", state })).id;
  const batch = async (quantity: string) =>
    (
      await must("POST", "/items/stock-entries", {
        itemId,
        quantity,
        purchaseDate: TODAY,
        purchasePrice: "60.00",
        sellingPrice: "100.00",
      })
    ).id;
  const draft = (body: object) => must("POST", "/invoices", { invoiceDate: TODAY, ...body });
  const finalize = (id: number) => send("POST", `/invoices/${id}/finalize`, {});
  const sale = (partyId: number, stockEntryId: number, quantity: string) =>
    draft({ partyId, items: [{ stockEntryId, quantity }] });
  const balance = async (partyId: number) =>
    (await must("GET", `/parties/${partyId}/balance`)).currentBalance;
  const stock = async (id: number) =>
    Number((await must("GET", `/items/stock-entries/${id}`)).actualQuantity);

  async function finalSale(partyId: number, stockEntryId: number, quantity: string) {
    const { id } = await sale(partyId, stockEntryId, quantity);
    expect((await finalize(id)).status).toBe(200);
    return must("GET", `/invoices/${id}`);
  }
  const saleReturn = (source: Json, quantity: string) =>
    draft({
      partyId: source.partyId,
      invoiceType: "SALE_RETURN",
      sourceInvoiceId: source.id,
      items: [
        {
          stockEntryId: source.items[0].stockEntryId,
          sourceInvoiceItemId: source.items[0].id,
          unitPrice: "100.00",
          quantity,
        },
      ],
    });

  beforeAll(async () => {
    const { createApp } = await import("../src/app.js");
    const { db, pool } = await import("../src/db/client.js");
    const s = await import("../src/db/schema/index.js");
    const { createTokenPair } = await import("../src/utils/jwt.js");
    closeDb = () => pool.end();

    const email = `owner-${stamp}@test.local`;
    const [user] = await db.insert(s.users).values({ email, password_hash: "x" }).returning();
    const [business] = await db
      .insert(s.businesses)
      .values({
        owner_id: user.id,
        name: "Test Shop",
        organization_code: stamp.slice(-6).toUpperCase(),
        phone: "9876543210",
        street: "1 MG Road",
        city: "Mumbai",
        state: "Maharashtra",
        pincode: "400001",
        email,
        gstin: "27AAPFU0939F1ZV",
        business_type: "Retail",
      })
      .returning();
    await db
      .insert(s.businessUsers)
      .values({ business_id: business.id, user_id: user.id, role: "OWNER", is_active: true });

    userId = user.id;
    token = createTokenPair({
      userId,
      email,
      businessId: business.id,
      role: "OWNER",
    }).accessToken;
    server = createApp().listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;

    await must("POST", "/business/bank-accounts", {
      accountHolderName: "Test",
      bankAccountNumber: "123456789",
      bankName: "Bank",
      branchName: "Main",
      ifscCode: "HDFC0000467",
      bankCity: "Mumbai",
      bankState: "Maharashtra",
      isDefault: true,
    });
    const rates = { cgstRate: "9", sgstRate: "9", igstRate: "18" };
    itemId = (await must("POST", "/items", { name: "Pan", type: "STOCK", ...rates })).id;
    vendorId = (
      await must("POST", "/parties", { name: "Vendor", type: "SUPPLIER", state: "Maharashtra" })
    ).id;
  });

  afterAll(async () => {
    server?.close();
    await closeDb?.();
  });

  test("a bill finalized several times at once is posted once", async () => {
    const [party, entry] = [await customer("Once"), await batch("10")];
    const { id } = await sale(party, entry, "2");
    expect(await atOnce(4, () => finalize(id))).toEqual([200, 200, 200, 200]);
    expect(await balance(party)).toBe("236.00");
    expect(await stock(entry)).toBe(8);
  });

  test("the last units are sold once", async () => {
    const [party, entry] = [await customer("Last"), await batch("2")];
    const bills = [];
    for (let i = 0; i < 4; i++) bills.push(await sale(party, entry, "2"));
    const statuses = await atOnce(4, (i) => finalize(bills[i].id));
    expect(statuses.sort()).toEqual([200, 409, 409, 409]);
    expect(await stock(entry)).toBe(0);
  });

  test("different bills for one customer at once all reach the balance", async () => {
    const [party, entry] = [await customer("Busy"), await batch("50")];
    const bills = [];
    for (let i = 0; i < 10; i++) bills.push(await sale(party, entry, "1"));
    await atOnce(10, (i) => finalize(bills[i].id));
    expect(await balance(party)).toBe("1180.00");
  });

  test("a bill can't be cancelled or edited while it is being finalized", async () => {
    const [party, entry] = [await customer("Race"), await batch("50")];
    for (let i = 0; i < 6; i++) {
      const { id } = await sale(party, entry, "1");
      const before = Number(await balance(party));
      await Promise.all([
        finalize(id),
        i % 2
          ? send("DELETE", `/invoices/${id}`, { reason: "changed mind" })
          : send("PUT", `/invoices/${id}`, { discountPercent: "50" }),
      ]);
      const bill = await must("GET", `/invoices/${id}`);
      const posted = Number(await balance(party)) - before;
      expect(posted).toBe(bill.status === "FINAL" ? Number(bill.totalAmount) : 0);
    }
  });

  test("no more can come back than was sold, and sold goods return once", async () => {
    const [party, entry] = [await customer("Returns"), await batch("10")];
    const bill = await finalSale(party, entry, "4");
    const returns = [];
    for (let i = 0; i < 3; i++) returns.push(await saleReturn(bill, "2"));
    const statuses = await atOnce(3, (i) => finalize(returns[i].id));
    expect(statuses.sort()).toEqual([200, 200, 400]);
    expect(await stock(entry)).toBe(10);
    expect(await balance(party)).toBe("0.00");
  });

  test("a credit note for a return settles it without crediting the customer again", async () => {
    const [party, entry] = [await customer("Credit"), await batch("10")];
    const ret = await saleReturn(await finalSale(party, entry, "4"), "3");
    await finalize(ret.id);
    expect(await balance(party)).toBe("118.00");

    const note = await must("POST", "/credit-notes", { invoiceId: ret.id, amount: "354.00" });
    expect(await balance(party)).toBe("118.00");
    await must("DELETE", `/credit-notes/${note.id}`);
    expect(await balance(party)).toBe("118.00");

    const next = await must("POST", "/credit-notes", { invoiceId: ret.id, amount: "10.00" });
    expect(next.creditNoteNumber).not.toBe(note.creditNoteNumber);
  });

  test("a credit note on a sale still lowers what the customer owes, and deleting restores it", async () => {
    const [party, entry] = [await customer("Discount"), await batch("10")];
    const bill = await finalSale(party, entry, "1");
    const note = await must("POST", "/credit-notes", { invoiceId: bill.id, amount: "18.00" });
    expect(await balance(party)).toBe("100.00");
    await must("DELETE", `/credit-notes/${note.id}`);
    expect(await balance(party)).toBe("118.00");
  });

  test("a clock difference between server and database never drops an entry from the balance", async () => {
    const { db } = await import("../src/db/client.js");
    const { partyLedgerEntries } = await import("../src/db/schema/index.js");
    const { eq } = await import("drizzle-orm");
    const [party, entry] = [await customer("Clock"), await batch("10")];
    const bill = await finalSale(party, entry, "1");
    await db
      .update(partyLedgerEntries)
      .set({ created_at: new Date(Date.now() + 60_000) })
      .where(eq(partyLedgerEntries.party_id, party));
    await must("POST", "/credit-notes", { invoiceId: bill.id, amount: "18.00" });
    expect(await balance(party)).toBe("100.00");
    await must("POST", `/invoices/${bill.id}/payments`, { amount: "50.00", paymentMethod: "CASH" });
    expect(await balance(party)).toBe("50.00");
  });

  test("GST keeps sales and purchases apart and subtracts returns", async () => {
    const invoiceDate = "2025-05-10";
    const purchase = await draft({
      invoiceDate,
      partyId: vendorId,
      invoiceType: "PURCHASE_INVOICE",
      items: [
        {
          itemId,
          itemName: "Pan",
          quantity: "20",
          unitPrice: "60.00",
          sellingPrice: "100.00",
          cgstRate: "9",
          sgstRate: "9",
          igstRate: "18",
        },
      ],
    });
    await finalize(purchase.id);
    const entry = (await must("GET", `/invoices/${purchase.id}`)).items[0].stockEntryId;
    const inState = await draft({
      invoiceDate,
      partyId: await customer("In state"),
      items: [{ stockEntryId: entry, quantity: "5" }],
    });
    const outOfState = await draft({
      invoiceDate,
      partyId: await customer("Out of state", "Gujarat"),
      items: [{ stockEntryId: entry, quantity: "3" }],
    });
    await finalize(inState.id);
    await finalize(outOfState.id);
    const ret = await saleReturn(await must("GET", `/invoices/${inState.id}`), "1");
    await must("PUT", `/invoices/${ret.id}`, { invoiceDate });
    await finalize(ret.id);

    const period = "startDate=2025-05-01&endDate=2025-05-31";
    const gst = await must("GET", `/tax/gst-summary?${period}`);
    expect([gst.totalCgst, gst.totalSgst, gst.totalIgst]).toEqual(["36.00", "36.00", "54.00"]);
    expect([gst.input.totalCgst, gst.input.totalSgst]).toEqual(["108.00", "108.00"]);

    const { invoices } = await must("GET", `/tax/itemized-report?${period}`);
    const row = invoices.find((i: Json) => i.invoiceId === ret.id);
    expect([row.taxableAmount, row.cgstAmount]).toEqual(["-100.00", "-9.00"]);
  });

  test("the activity log filters by record, person and Indian calendar day", async () => {
    const { db } = await import("../src/db/client.js");
    const { auditLogs } = await import("../src/db/schema/index.js");
    const { businessId } = await must("GET", "/audit").then((d) => d.logs[0]);
    const at = (created_at: string, resource_type: string) => ({
      business_id: businessId,
      user_id: userId,
      action: "UPDATE",
      resource_type,
      created_at: new Date(created_at),
    });
    // 11:59 pm on 10 Jan and 12:01 am on 11 Jan in India; both are 10 Jan in UTC.
    await db
      .insert(auditLogs)
      .values([at("2025-01-10T18:29:00Z", "PARTY"), at("2025-01-10T18:31:00Z", "ITEM")]);

    const types = async (query: string) =>
      (await must("GET", `/audit?${query}`)).logs.map((l: Json) => l.resourceType);
    expect(await types("startDate=2025-01-10&endDate=2025-01-10")).toEqual(["PARTY"]);
    expect(await types("startDate=2025-01-11&endDate=2025-01-11")).toEqual(["ITEM"]);
    const both = "startDate=2025-01-10&endDate=2025-01-11";
    expect(await types(`${both}&resourceType=ITEM,PARTY&userId=${userId}`)).toHaveLength(2);
    expect(await types(`${both}&resourceType=UNIT`)).toEqual([]);
    expect(await types(`${both}&userId=${userId + 100000}`)).toEqual([]);
    expect(await types(`${both}&action=DELETE`)).toEqual([]);
    expect((await must("GET", "/audit/users")).users.map((u: Json) => u.id)).toContain(userId);
    expect((await send("GET", "/audit?startDate=nonsense")).status).toBe(400);
  });

  test("list totals cover every matching bill, not just the page, and leave drafts out", async () => {
    const buyer = await customer("Totals");
    const stock = await batch("10");
    for (let i = 0; i < 3; i++) {
      const bill = await must("POST", "/invoices", {
        partyId: buyer,
        invoiceDate: TODAY,
        dueDate: TODAY,
        items: [{ stockEntryId: stock, quantity: "1" }],
      });
      if (i < 2) await must("POST", `/invoices/${bill.id}/finalize`);
    }
    const list = await must("GET", `/invoices?partyId=${buyer}&pageSize=1`);
    expect(list.invoices.length).toBe(1);
    expect(list.count).toBe(3);
    expect(list.totals).toMatchObject({
      billed: "236.00",
      collected: "0.00",
      outstanding: "236.00",
    });
    const drafts = await must("GET", `/invoices?partyId=${buyer}&status=DRAFT`);
    expect(drafts.totals.billed).toBe("118.00");
    const found = await must("GET", `/invoices?search=${encodeURIComponent(`Totals ${stamp}`)}`);
    expect(found.totals.billed).toBe("236.00");
  });

  test("balances for a whole list match each customer's own balance", async () => {
    const [owes, clear] = [await customer("Owes"), await customer("Clear")];
    await finalSale(owes, await batch("10"), "1");
    const { balances } = await must("GET", `/parties/balances?ids=${owes},${clear}`);
    const listed = (id: number) =>
      balances.find((b: Json) => b.partyId === id)?.currentBalance ?? "0.00";
    expect(listed(owes)).toBe("118.00");
    expect(listed(owes)).toBe(await balance(owes));
    expect(listed(clear)).toBe(await balance(clear));
    expect((await send("GET", "/parties/balances?ids=1;2")).status).toBe(400);
  });

  test("a customer account is in bill-date order and its last balance is the real one", async () => {
    const buyer = await customer("Backdated");
    const lot = await batch("10");
    const billOn = async (invoiceDate: string, quantity: string) => {
      const bill = await must("POST", "/invoices", {
        partyId: buyer,
        invoiceType: "SALE_INVOICE",
        invoiceDate,
        items: [{ stockEntryId: lot, quantity }],
      });
      expect((await finalize(bill.id)).status).toBe(200);
    };
    await billOn("2026-05-20", "1");
    await billOn("2026-04-10", "2");
    const { entries } = await must("GET", `/parties/${buyer}/ledger`);
    expect(entries.map((e: Json) => [e.entryDate.slice(0, 10), e.runningBalance])).toEqual([
      ["2026-04-10", "0.00"], // opening balance
      ["2026-04-10", "236.00"],
      ["2026-05-20", "354.00"],
    ]);
    expect(await balance(buyer)).toBe("354.00");
    const april = await must(
      "GET",
      `/parties/${buyer}/statement?format=json&startDate=2026-04-01&endDate=2026-04-30`
    );
    expect(april.closingBalance).toBe("236.00");
  });

  test("ageing counts bills only, up to the chosen day", async () => {
    const buyer = await customer("Ageing");
    const lot = await batch("10");
    const { totalDue: before } = (await must("GET", "/reports/receivables-aging?asOf=2026-06-15"))
      .summary;
    const early = await must("GET", "/reports/receivables-aging?asOf=2026-06-14");
    const { id: bill, items } = await finalSale(buyer, lot, "2");
    const back = await draft({
      partyId: buyer,
      invoiceType: "SALE_RETURN",
      sourceInvoiceId: bill,
      items: [{ stockEntryId: lot, quantity: "1", sourceInvoiceItemId: items[0].id }],
    });
    await finalize(back.id);
    const after = await must("GET", "/reports/receivables-aging?asOf=2026-06-15&limit=1");
    expect(Number(after.summary.totalDue) - Number(before)).toBeCloseTo(236, 2);
    const earlyAgain = await must("GET", "/reports/receivables-aging?asOf=2026-06-14");
    expect(earlyAgain.summary.totalDue).toBe(early.summary.totalDue);
  });

  test("saving at the same moment gives every document its own number", async () => {
    const buyer = await customer("Rush");
    const receipt = { partyId: buyer, totalAmount: "10.00", paymentMethod: "CASH" };
    const saved = await atOnce(8, () => send("POST", "/receipts", receipt));
    expect(saved).toEqual(Array(8).fill(201));
    expect(await balance(buyer)).toBe("-80.00");
  });

  test("the same request sent several times at once is saved once", async () => {
    const buyer = await customer("Clicks");
    const key = crypto.randomUUID();
    const replies = await Promise.all(
      Array.from({ length: 4 }, () =>
        fetch(`${base}/receipts`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": key,
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ partyId: buyer, totalAmount: "10.00", paymentMethod: "CASH" }),
        }).then((r) => r.json() as Json)
      )
    );
    expect(new Set(replies.map((r) => r.data?.receiptNumber)).size).toBe(1);
    expect(await balance(buyer)).toBe("-10.00");
  });

  test("a return is settled by a refund or a credit note, never both", async () => {
    const buyer = await customer("Both ways");
    const lot = await batch("50");
    for (let i = 0; i < 8; i++) {
      const { id: bill, items } = await finalSale(buyer, lot, "1");
      const back = await draft({
        partyId: buyer,
        invoiceType: "SALE_RETURN",
        sourceInvoiceId: bill,
        items: [{ stockEntryId: lot, quantity: "1", sourceInvoiceItemId: items[0].id }],
      });
      await finalize(back.id);
      const settled = await Promise.all([
        send("POST", "/payments/outbound", {
          category: "SALE_RETURN_REFUND",
          partyId: buyer,
          invoiceId: back.id,
          amount: "118.00",
          paymentMethod: "CASH",
        }),
        send("POST", "/credit-notes", { invoiceId: back.id, amount: "118.00", reason: "Both" }),
      ]);
      expect(settled.filter((r) => r.status === 201)).toHaveLength(1);
    }
  });

  test("a return is never worth more than the original bill charged", async () => {
    const buyer = await customer("Discounted");
    const lot = await batch("10");
    const bill = await draft({
      partyId: buyer,
      invoiceType: "SALE_INVOICE",
      discountAmount: "50.00",
      items: [{ stockEntryId: lot, quantity: "2" }],
    });
    await finalize(bill.id);
    const { items } = await must("GET", `/invoices/${bill.id}`);
    const giveBack = async (discountAmount: string) => {
      const back = await draft({
        partyId: buyer,
        invoiceType: "SALE_RETURN",
        sourceInvoiceId: bill.id,
        discountAmount,
        items: [{ stockEntryId: lot, quantity: "1", sourceInvoiceItemId: items[0].id }],
      });
      return (await finalize(back.id)).status;
    };
    expect(await giveBack("0")).toBe(400);
    expect(await giveBack("25.00")).toBe(200);
    const padded = await send("POST", "/invoices", {
      partyId: buyer,
      invoiceType: "SALE_RETURN",
      invoiceDate: TODAY,
      sourceInvoiceId: bill.id,
      discountAmount: "25.00",
      roundOffAmount: "5000",
      items: [{ stockEntryId: lot, quantity: "1", sourceInvoiceItemId: items[0].id }],
    });
    expect(padded.status).toBe(400);
  });

  test("a batch can't be adjusted below zero, even at the same moment", async () => {
    const lot = await batch("5");
    const take = { quantity: "-2", reason: "Broken", stockEntryId: lot };
    const taken = await atOnce(4, () => send("POST", `/items/${itemId}/adjust-stock`, take));
    expect(taken.sort()).toEqual([201, 201, 400, 400]);
  });

  test("bad input is refused with a clear 400, not a server error", async () => {
    const buyer = await customer("Bad input");
    const lot = await batch("5");
    const line = { stockEntryId: lot, quantity: "0" };
    const bad = [
      await send("POST", "/invoices", {
        partyId: buyer,
        invoiceType: "SALE_INVOICE",
        invoiceDate: TODAY,
        items: [line],
      }),
      await send("POST", "/parties", { name: "   ", type: "CUSTOMER" }),
      await send("POST", "/invoices", {
        partyId: buyer,
        invoiceType: "SALE_INVOICE",
        invoiceDate: "2026-02-31",
        items: [{ stockEntryId: lot, quantity: "1" }],
      }),
      await send("POST", "/invoices", {
        partyId: buyer,
        invoiceType: "SALE_INVOICE",
        invoiceDate: TODAY,
        roundOffAmount: "-5000",
        items: [{ stockEntryId: lot, quantity: "1" }],
      }),
      await send("GET", "/invoices/99999999999"),
      await send("GET", "/parties?search=%00"),
    ];
    expect(bad.map((r) => r.status)).toEqual([400, 400, 400, 400, 400, 400]);
    const broken = await fetch(`${base}/parties`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: "{broken",
    });
    expect(broken.status).toBe(400);
  });

  test("profit counts what the sold goods cost, not everything bought", async () => {
    const range = "startDate=2026-02-01&endDate=2026-02-28";
    const invoiceDate = "2026-02-10";
    const figures = async () => {
      const d = await must("GET", `/business/dashboard?${range}`);
      return [d.monthProfit, d.grossMarginPercent];
    };
    // Bought 10 at ₹60 with 10% off the bill: ₹54 each. Nothing sold yet, so no loss.
    const bought = await draft({
      partyId: vendorId,
      invoiceType: "PURCHASE_INVOICE",
      invoiceDate,
      discountPercent: "10",
      items: [{ itemId, itemName: "Pan", quantity: "10", unitPrice: "60.00" }],
    });
    expect((await finalize(bought.id)).status).toBe(200);
    expect(await figures()).toEqual([0, 0]);

    const lot = (await must("GET", `/invoices/${bought.id}`)).items[0].stockEntryId;
    const buyer = await customer("Profit");
    const sold = await draft({
      partyId: buyer,
      invoiceType: "SALE_INVOICE",
      invoiceDate,
      items: [{ stockEntryId: lot, quantity: "4", unitPrice: "100.00" }],
    });
    await finalize(sold.id);
    expect(await figures()).toEqual([184, 46]);

    const { items } = await must("GET", `/invoices/${sold.id}`);
    const back = await draft({
      partyId: buyer,
      invoiceType: "SALE_RETURN",
      invoiceDate,
      sourceInvoiceId: sold.id,
      items: [
        {
          stockEntryId: lot,
          quantity: "1",
          unitPrice: "100.00",
          sourceInvoiceItemId: items[0].id,
        },
      ],
    });
    expect((await finalize(back.id)).status).toBe(200);
    expect(await figures()).toEqual([138, 46]);
  });

  test("each device has its own sign-in", async () => {
    const { db } = await import("../src/db/client.js");
    const s = await import("../src/db/schema/index.js");
    const { hashPassword, hashToken } = await import("../src/utils/hash.js");
    const { createTokenPair, verifyRefreshToken } = await import("../src/utils/jwt.js");
    const { authService } = await import("../src/modules/auth/service.js");
    const { eq } = await import("drizzle-orm");

    const { organizationCode, id: businessId } = (await must("GET", "/auth/me")).business;
    const email = `devices-${stamp}@test.local`;
    const [user] = await db
      .insert(s.users)
      .values({ email, password_hash: await hashPassword("x") })
      .returning();
    const [member] = await db
      .insert(s.businessUsers)
      .values({ business_id: businessId, user_id: user.id, role: "STAFF", is_active: true })
      .returning();

    const signIn = async () => {
      const otp = String(Math.floor(100000 + Math.random() * 900000));
      await db.insert(s.otpTokens).values({
        email,
        otp,
        purpose: "LOGIN",
        expires_at: new Date(Date.now() + 600_000),
      });
      return (await authService.verifyLoginOtp(email, otp, organizationCode)).tokens;
    };
    const refresh = (refreshToken: string) =>
      send("POST", "/auth/refresh-token", { refreshToken }, "");
    const renewed = async (refreshToken: string) => {
      const res = await refresh(refreshToken);
      expect(res.status).toBe(200);
      return res.body.data.tokens;
    };

    // Both stay signed in through several renewals.
    let laptop = await signIn();
    let phone = await signIn();
    for (let i = 0; i < 2; i++) {
      laptop = await renewed(laptop.refreshToken);
      phone = await renewed(phone.refreshToken);
    }

    // Signing out of one leaves the other.
    await send("POST", "/auth/logout", {}, laptop.accessToken);
    expect((await refresh(laptop.refreshToken)).status).toBe(401);
    phone = await renewed(phone.refreshToken);

    // A stolen, already-used token ends its own device's session only.
    laptop = await signIn();
    const used = laptop.refreshToken;
    laptop = await renewed(used);
    expect((await refresh(used)).status).toBe(401);
    expect((await refresh(laptop.refreshToken)).status).toBe(401);
    phone = await renewed(phone.refreshToken);

    // One token used twice at once works once.
    laptop = await signIn();
    const both = await atOnce(2, () => refresh(laptop.refreshToken));
    expect(both.sort()).toEqual([200, 401]);

    // Someone signed in before this table existed: no session id in the token.
    const old = createTokenPair({ userId: user.id, email, businessId, role: "STAFF" });
    expect(verifyRefreshToken(old.refreshToken).sessionId).toBeUndefined();
    await db.insert(s.userSessions).values({
      user_id: user.id,
      refresh_token_hash: hashToken(old.refreshToken),
      expires_at: new Date(Date.now() + 600_000),
    });
    await renewed(old.refreshToken);

    // A new password, or being removed from the shop, signs out every device.
    const resetToken = `reset-${stamp}`;
    await db.insert(s.passwordResetTokens).values({
      user_id: user.id,
      token_hash: hashToken(resetToken),
      expires_at: new Date(Date.now() + 600_000),
    });
    await authService.resetPassword(resetToken, "Another-pass-1");
    expect((await refresh(phone.refreshToken)).status).toBe(401);

    const devices = [await signIn(), await signIn()];
    await must("PATCH", `/business/users/${member.id}`, { isActive: false });
    for (const d of devices) expect((await refresh(d.refreshToken)).status).toBe(401);
    expect(
      await db.select().from(s.userSessions).where(eq(s.userSessions.user_id, user.id))
    ).toEqual([]);
  });

  test("cancelling a receipt puts back what the customer owes, once", async () => {
    const [party, entry] = [await customer("Wrong amount"), await batch("5")];
    const bill = await finalSale(party, entry, "1");
    const paid = await must("POST", "/receipts", {
      partyId: party,
      totalAmount: "150.00",
      paymentMethod: "CASH",
      receivedAt: "2026-06-16T06:30:00.000Z",
      allocations: [{ invoiceId: bill.id, amount: "118.00" }],
    });
    expect(await balance(party)).toBe("-32.00");
    const received = async () =>
      (
        await must("GET", "/reports/receipt-register?startDate=2026-06-16&endDate=2026-06-16")
      ).receipts.map((r: Json) => r.id);
    expect(await received()).toContain(paid.id);

    const cancel = () => send("POST", `/receipts/${paid.id}/cancel`);
    expect((await atOnce(4, cancel)).sort()).toEqual([200, 409, 409, 409]);
    expect(await balance(party)).toBe("118.00");
    expect(await received()).not.toContain(paid.id);
    expect((await must("GET", `/invoices/${bill.id}`)).dueAmount).toBe("118.00");
    const again = await must("GET", `/receipts/${paid.id}`);
    expect([again.allocatedAmount, again.unallocatedAmount]).toEqual(["0.00", "0.00"]);
    expect(again.cancelledAt).toBeTruthy();

    const reuse = { allocations: [{ invoiceId: bill.id, amount: "118.00" }] };
    expect((await send("PUT", `/receipts/${paid.id}/allocations`, reuse)).status).toBe(409);
    const { parties } = await must("GET", "/reports/debt-register?limit=500");
    const row = parties.find((p: Json) => p.partyId === party);
    expect([row.totalPaid, row.outstanding]).toEqual(["0.00", "118.00"]);
  });

  test("a receipt re-allocated while it is being cancelled leaves nothing paid", async () => {
    const [party, entry] = [await customer("Cancel race"), await batch("10")];
    for (let i = 0; i < 6; i++) {
      const bill = await finalSale(party, entry, "1");
      const { id } = await must("POST", "/receipts", {
        partyId: party,
        totalAmount: "118.00",
        paymentMethod: "CASH",
        allocations: [{ invoiceId: bill.id, amount: "100.00" }],
      });
      const full = { allocations: [{ invoiceId: bill.id, amount: "118.00" }] };
      await Promise.all([
        send("PUT", `/receipts/${id}/allocations`, full),
        send("POST", `/receipts/${id}/cancel`),
        send("PUT", `/receipts/${id}/allocations`, full),
      ]);
      expect((await must("GET", `/invoices/${bill.id}`)).dueAmount).toBe("118.00");
    }
  });

  test("a vendor payment keeps the day it was made, and cancelling it undoes it", async () => {
    const bill = await draft({
      partyId: vendorId,
      invoiceType: "PURCHASE_INVOICE",
      items: [{ itemId, itemName: "Pan", quantity: "1", unitPrice: "100.00" }],
    });
    expect((await finalize(bill.id)).status).toBe(200);
    const before = await balance(vendorId);
    const register = async () =>
      (
        await must("GET", "/reports/payout-register?startDate=2026-06-10&endDate=2026-06-10")
      ).payouts.map((p: Json) => p.id);

    const paid = await must("POST", `/invoices/${bill.id}/supplier-payments`, {
      amount: "50.00",
      paymentMethod: "CASH",
      paidAt: "2026-06-10T06:30:00.000Z",
    });
    const id = paid.payment.id;
    expect(paid.payment.paidAt).toBe("2026-06-10T06:30:00.000Z");
    expect(await register()).toContain(id);
    expect(await balance(vendorId)).not.toBe(before);

    const cancel = () => send("POST", `/payments/outbound/${id}/cancel`);
    expect((await atOnce(4, cancel)).sort()).toEqual([200, 409, 409, 409]);
    expect(await balance(vendorId)).toBe(before);
    expect(await register()).not.toContain(id);
    const after = await must("GET", `/invoices/${bill.id}`);
    expect([after.paidAmount, after.payments]).toEqual(["0.00", []]);

    const rent = await must("POST", "/payments/outbound", {
      category: "EXPENSE",
      payeeName: "Landlord",
      amount: "500.00",
      paymentMethod: "CASH",
      paidAt: "2026-06-10T06:30:00.000Z",
    });
    expect(await register()).toContain(rent.id);
    expect((await send("POST", `/payments/outbound/${rent.id}/cancel`)).status).toBe(200);
    expect(await register()).not.toContain(rent.id);
  });

  test("cancelling a refund makes the return owed to the customer again", async () => {
    const [party, entry] = [await customer("Refund undone"), await batch("5")];
    const back = await saleReturn(await finalSale(party, entry, "1"), "1");
    expect((await finalize(back.id)).status).toBe(200);
    const [balanceBefore, before] = [
      await balance(party),
      await must("GET", `/invoices/${back.id}`),
    ];
    const refund = await must("POST", "/payments/outbound", {
      category: "SALE_RETURN_REFUND",
      partyId: party,
      invoiceId: back.id,
      amount: "118.00",
      paymentMethod: "CASH",
    });
    expect(await balance(party)).not.toBe(balanceBefore);
    expect((await send("POST", `/payments/outbound/${refund.id}/cancel`)).status).toBe(200);
    expect(await balance(party)).toBe(balanceBefore);
    const after = await must("GET", `/invoices/${back.id}`);
    expect([after.dueAmount, after.payments]).toEqual([before.dueAmount, []]);
  });

  test("staff can't cancel payments, change settings or see full account numbers", async () => {
    const { db } = await import("../src/db/client.js");
    const s = await import("../src/db/schema/index.js");
    const { createTokenPair } = await import("../src/utils/jwt.js");
    const businessId = (await must("GET", "/auth/me")).business.id;
    const email = `staff-${stamp}@test.local`;
    const [user] = await db.insert(s.users).values({ email, password_hash: "x" }).returning();
    const [group] = await db
      .insert(s.roleGroups)
      .values({ business_id: businessId, name: `Old ${stamp}`, is_active: true })
      .returning();
    const pages = ["page.invoices", "page.receipts", "page.payments_outbound", "page.profile"];
    await db
      .insert(s.roleGroupPermissions)
      .values(
        [...pages, "page.settings"].map((key) => ({ role_group_id: group.id, permission_key: key }))
      );
    await db.insert(s.businessUsers).values({
      business_id: businessId,
      user_id: user.id,
      role: "STAFF",
      role_group_id: group.id,
      is_active: true,
    });
    // A group saved before settings became owner-only can still be opened and saved.
    const old = await must("GET", `/business/role-groups/${group.id}`);
    expect(old.permissionKeys).toContain("page.settings");
    await must("PUT", `/business/role-groups/${group.id}`, { permissionKeys: old.permissionKeys });
    expect((await must("GET", "/business/permissions/catalog")).keys).not.toContain(
      "page.settings"
    );

    const staff = createTokenPair({
      userId: user.id,
      email,
      businessId,
      role: "STAFF",
    }).accessToken;
    const as = (method: string, path: string, body?: unknown) => send(method, path, body, staff);

    expect((await as("GET", "/auth/me")).body.data.user.pages).not.toContain("page.settings");
    const [account] = (await as("GET", "/business/bank-accounts")).body.data.bankAccounts;
    expect(account.bankAccountNumber).toBe("XXXXX6789");
    const profile = await as("GET", "/business/profile");
    expect(JSON.stringify(profile.body)).not.toContain("123456789");

    const party = await customer("Staff");
    const receipt = await must("POST", "/receipts", {
      partyId: party,
      totalAmount: "10.00",
      paymentMethod: "CASH",
    });
    const refused = await Promise.all([
      as("POST", `/receipts/${receipt.id}/cancel`),
      as("POST", "/payments/outbound/1/cancel"),
      as("PUT", "/business/settings", { defaultDueDays: 1 }),
      as("PATCH", `/business/bank-accounts/${account.id}`, { bankName: "Mine" }),
      as("DELETE", `/business/bank-accounts/${account.id}`),
      as("POST", "/business/bank-accounts", {}),
    ]);
    expect(refused.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403]);
  });

  test("the balance of a customer who isn't yours is not found", async () => {
    expect((await send("GET", "/parties/99999999/balance")).status).toBe(404);
  });

  test("the request limit is per user, and a made-up token gets no extra allowance", async () => {
    const { RATE_LIMIT } = await import("../src/constants/index.js");
    const hit = async (auth: string) => (await send("GET", "/invoices", undefined, auth)).status;
    for (let i = 0; i < RATE_LIMIT.MAX_ANONYMOUS_REQUESTS; i++) await hit(`fake-${i}`);
    expect(await hit("fake-again")).toBe(429);
    expect(await hit(token)).toBe(200);
  });
});

test("a receipt with its italic amount in words renders to a PDF", async () => {
  const { renderReceiptPdf } = await import("../src/utils/receipt-pdf.js");
  const bytes = await renderReceiptPdf({
    receiptNumber: "REC-1",
    receivedAt: new Date(),
    businessName: "Test shop",
    partyName: "Buyer",
    totalAmount: "300.00",
    paymentMethod: "CASH",
  } as Parameters<typeof renderReceiptPdf>[0]);
  expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
});

test("updating one field never resets the others to their defaults", async () => {
  const { UpdateItemSchema, UpdatePartySchema } = await import("../src/utils/validation/index.js");
  expect(UpdateItemSchema.parse({ name: "Pan" })).toEqual({ name: "Pan" });
  expect(UpdatePartySchema.parse({ phone: "9811111111" })).toEqual({ phone: "9811111111" });
});

test("days and financial years follow Indian time wherever the server runs", async () => {
  await import("../src/config.js");
  const { computeFinancialYear } = await import("../src/utils/financial-year.js");
  expect(computeFinancialYear(new Date("2026-03-31T19:00:00Z"), 4)).toBe("2026-2027");
  expect(computeFinancialYear(new Date("2026-03-31T18:00:00Z"), 4)).toBe("2025-2026");
});

test("page access for bills does not open the reports or GST summary", async () => {
  const { expandRoleGroupStoredKeysToCapabilities } =
    await import("../src/constants/permissions.js");
  const can = expandRoleGroupStoredKeysToCapabilities(["page.invoices.sales"]);
  expect([can.has("invoice.create"), can.has("reports.view"), can.has("tax.view")]).toEqual([
    true,
    false,
    false,
  ]);
});

test("a formula typed as a name exports as plain text", async () => {
  const { rowsToCsv } = await import("../src/utils/report-csv.js");
  const csv = rowsToCsv(["name", "due"], [{ name: "=1+1", due: "-120.00" }]);
  expect(csv).toBe("name,due\r\n'=1+1,-120.00");
});
