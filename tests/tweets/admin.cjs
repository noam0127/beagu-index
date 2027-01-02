const assert = require("node:assert/strict"),
  { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    await page.setContent(
      '<section id="adminDashboard"><section id="adminPanelContent"></section></section>',
    );
    await page.evaluate(() => {
      window.SUPABASE_URL = "https://db.invalid";
      window.supabaseClient = {
        auth: {
          onAuthStateChange() {},
          getSession: async () => ({
            data: { session: { access_token: "testing" } },
          }),
        },
      };
      window.calls = [];
      window.fetch = async (_, opts) => {
        const data = JSON.parse(opts.body);
        window.calls.push(data);
        const item = {
          id: 33,
          version: 1,
          reason: "abuse",
          body: "<b>가상 본문</b>",
        };
        return Response.json({
          rows: [window.calls.length === 1 ? item : { ...item, appeal: true }],
        });
      };
    });
    await page.addScriptTag({ path: "js/tweet-review.js" });
    assert.equal(await page.evaluate(() => calls.length), 0);
    await page.click("summary");
    await page.waitForSelector("article");
    assert.equal(await page.locator("article b").count(), 0);
    page.on("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "차단", exact: true }).click();
    await page.getByRole("button", { name: "복구", exact: true }).click();
    await page.waitForFunction(() => window.calls.length === 5);
    assert.deepEqual(await page.evaluate(() => calls.map((x) => x.operation)), [
      "queue",
      "block",
      "queue",
      "restore",
      "queue",
    ]);
    await page.evaluate(
      () => (document.querySelector("#adminDashboard").hidden = true),
    );
    await page.waitForFunction(() => !document.querySelector("article"));
    console.log(
      "PASS admin review, appeal, text-only rendering and session cleanup",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
