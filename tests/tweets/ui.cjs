const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
(async () => {
  const { setup, rpc } = await import("./db.mjs");
  const db = await setup(),
    call = rpc(db);
  const { id } = await call(1, "create", {
    body: "수원 전보 이야기",
    chips: [{ name: "전보", type: "topic" }],
  });
  const comment = await call(2, "create", { id, body: "댓글" });
  await call(1, "create", { id: comment.id, body: "대댓글" });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 375, height: 800 },
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    let receiptStatus = "pending";
    let offline = false,
      requests = 0;
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", async (route) => {
      const req = route.request(),
        u = new URL(req.url());
      if (u.pathname.endsWith("/beagu-web-feedback-v1")) {
        const headers = {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "*",
        };
        if (req.method() === "OPTIONS")
          return route.fulfill({ headers, body: "" });
        return route.fulfill({
          headers,
          json: {
            items: [
              {
                id: 1,
                status: receiptStatus,
                kind: "member_lost",
                result_code: "TEST_PRIVATE_CODE",
              },
            ],
          },
        });
      }
      if (u.pathname.endsWith("/beagu-tweet-v1")) {
        requests++;
        if (offline) return route.abort();
        const headers = {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "*",
        };
        if (req.method() === "OPTIONS")
          return route.fulfill({ headers, body: "" });
        const data = req.postDataJSON();
        try {
          return await route.fulfill({
            headers,
            json: await call(2, data.action, data),
          });
        } catch (e) {
          console.error(e.message);
          return route.fulfill({
            headers,
            status: 400,
            json: { error: "INVALID" },
          });
        }
      }
      if (!["baeguindex.com", "preview.invalid"].includes(u.host))
        return route.abort();
      const file = path.resolve("." + u.pathname);
      if (
        file.startsWith(process.cwd() + "/") &&
        fs.existsSync(file) &&
        fs.statSync(file).isFile()
      )
        return route.fulfill({ path: file });
      return route.abort();
    });
    await page.goto("https://preview.invalid/tweet.html");
    assert.equal(requests, 0);
    assert.match(await page.textContent("#twStatus"), /연결되지/);
    await page.goto("https://baeguindex.com/tweet.html?mine=1&scope=post");
    await page.waitForSelector("text=아직 표시할 글이 없어요.");
    await page.setViewportSize({ width: 320, height: 680 });
    await page.click('a[href*="scope=comment"]');
    await page.waitForSelector(".tw-row");
    assert.equal(await page.locator(".tw-row").count(), 1);
    assert.match(await page.locator(".tw-row").textContent(), /🏐 \+10 · ↳ 1/);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.setViewportSize({ width: 375, height: 800 });
    assert.equal(
      await page.locator('.tw-chips [aria-current="page"]').textContent(),
      "댓글·답글",
    );
    await page.goto("https://baeguindex.com/tweet.html");
    await page.waitForSelector(".tw-row");
    assert.equal(await page.locator(".tw-comments article").count(), 0);
    await page.click('[aria-label="댓글 펼치기"]');
    await page.waitForSelector(".depth1");
    assert.equal(await page.locator(".depth2").count(), 0);
    await page.click('[aria-label="답글 펼치기"]');
    await page.waitForSelector(".depth2");
    assert.equal(
      await page.locator('.tw-row [aria-label="더보기"]').count(),
      1,
    );
    await page.click('.depth1 [aria-label="더보기"]');
    await page.click('[aria-label="수정"]');
    await page.fill("textarea", "가".repeat(141));
    assert(await page.isDisabled("#twEditor [type=submit]"));
    await page.fill("textarea", "수정 완료");
    await page.click("#twEditor [type=submit]");
    await page.waitForSelector("text=수정 완료");
    await page.click("#beaguBwFab");
    await page.click('.tw-switch [aria-label="알림"]');
    await page.waitForSelector(".tw-scroll button");
    await page.click('.tw-tabs [data-tab="pen"]');
    await page.waitForSelector('.tw-scroll a[href*="focus="]');
    assert.match(await page.textContent(".tw-scroll"), /#1 댓글 · ♡ 0  ↳ 1/);
    assert(!(await page.textContent(".tw-scroll")).includes("수정 완료"));
    await page.click('.tw-tabs [data-tab="ball"]');
    await page.waitForSelector(".tw-scroll strong");
    receiptStatus = "issued";
    await page.evaluate(() =>
      document
        .querySelector("#beaguBwRoot")
        .dispatchEvent(new Event("beagu:check-receipts")),
    );
    await page.waitForSelector('.tw-tabs [data-new="1"]');
    assert(
      !(await page.locator(".tw-inbox").textContent()).includes(
        "TEST_PRIVATE_CODE",
      ),
    );
    await page.click('.tw-switch [aria-label="채팅방"]');
    assert(await page.isVisible("#beaguBwBody"));
    await page.click("#beaguBwClose");
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.click("#beagu-pocket-toggle:visible,#beagu-nav-toggle:visible");
    await page.waitForSelector('a[href="tweet.html"]:visible');
    console.log("PASS mobile conversation, edit, widget tabs, mobile menu");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("https://baeguindex.com/home.html");
    await page.waitForSelector(".tw-feed", { state: "attached" });
    assert(await page.isVisible(".tw-feed"));
    await page.goto("https://baeguindex.com/home.html?region=수원");
    await page.waitForSelector('.school-card[data-unified-source="search"]');
    console.log("PASS region search");
    await page.goto("https://baeguindex.com/home.html?q=중앙초등학교");
    await page.waitForSelector('.school-card[data-unified-source="search"]');
    assert(
      (await page
        .locator('.school-card[data-unified-source="search"]')
        .count()) > 1,
    );
    console.log("PASS multiple school results");
    await page.goto("https://baeguindex.com/recent-schools.html");
    await page.waitForSelector(".tw-record", { state: "attached" });
    await db.exec(
      "update beagu_private.point_ledger_v1 set points=200 where reason_code='REPLY'",
    );
    await page.goto("https://baeguindex.com/store.html");
    page.once("dialog", (d) => d.accept());
    await page.click('[aria-label="확장권 구매"]');
    await page.waitForSelector(".tw-owned");
    await page.goto("https://baeguindex.com/tweet.html");
    await page.waitForSelector(".tw-row");
    await page.click("#twNew");
    await page.fill("textarea", "한".repeat(280));
    assert.equal(await page.textContent("#twEditor output"), "280/280");
    assert(!(await page.isDisabled("#twEditor [type=submit]")));
    await page.keyboard.press("Escape");
    assert.equal(await page.inputValue("#twEditor textarea"), "");
    assert.equal(await page.textContent("#twEditor output"), "");
    console.log(
      "PASS store, 280 characters, private filters, host isolation and draft cleanup",
    );
    offline = true;
    await page.goto("https://baeguindex.com/recent-schools.html");
    await page.click("#beaguBwFab");
    await page.waitForSelector("#beaguBwBody");
    assert.equal(await page.locator(".tw-switch").count(), 0);
    console.log("PASS original widget when social API is unavailable");
    console.log("page errors", errors);
    assert.equal(errors.length, 0);
  } finally {
    await browser.close();
    await db.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
