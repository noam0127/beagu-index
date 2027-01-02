import assert from "node:assert/strict";
Deno.test(
  "Edge session, permissions, identity-free inference and closed failure modes",
  async () => {
    const origin = "https://test.invalid";
    const vars = {
      SUPABASE_URL: "https://database.invalid",
      SUPABASE_SERVICE_ROLE_KEY: "test-secret",
      TWEET_ENABLED: "true",
      TWEET_ORIGINS: origin,
      GEMINI_API_KEY: "test-only",
      TWEET_FLASH_MODEL: "gemini-test-flash",
    };
    const prior = Object.keys(vars).map((k) => [k, Deno.env.get(k)]);
    for (const [key, val] of Object.entries(vars)) Deno.env.set(key, val);
    const seen = [],
      saved = [],
      staff = [],
      reviewed = [],
      tasks = [],
      mockToken = "f".repeat(64);
    let fail = false,
      denied = false,
      schoolSetting = false,
      aiDecision = "allow",
      reviewInspect = null,
      reviewThrow = false;
    const original = globalThis.fetch;
    const originalWait = globalThis.EdgeRuntime;
    globalThis.EdgeRuntime = { waitUntil: (task) => tasks.push(task) };
    globalThis.fetch = async (url, options) => {
      const path = new URL(url).pathname;
      if (path.includes("generateContent")) {
        seen.push(JSON.parse(options.body));
        const result = {
          decision: aiDecision,
          private: false,
          topics: ["전보"],
          feed: true,
          reason: "other",
        };
        return Response.json(
          {
            candidates: [
              { content: { parts: [{ text: JSON.stringify(result) }] } },
            ],
          },
          { status: fail ? 503 : 200 },
        );
      }
      if (path.endsWith("/auth/v1/user"))
        return Response.json({ id: "verified-admin" });
      const args = JSON.parse(options.body);
      if (path.endsWith("/beagu_tweet_staff_v1")) {
        staff.push(args);
        return Response.json({ rows: [] });
      }
      if (path.endsWith("/beagu_tweet_review_v1")) {
        reviewed.push(args);
        if (reviewThrow) throw Error("network down");
        if (args.decision === "inspect")
          return Response.json(reviewInspect || {});
        return Response.json({});
      }
      if (!path.endsWith("/beagu_tweet_v1")) throw Error("unexpected request");
      if (args.p.action === "prepare")
        return Response.json({
          level: denied ? 0 : 1,
          school_chips: schoolSetting,
        });
      saved.push(args);
      return Response.json({ id: 1, awarded: 20 });
    };
    try {
      const { handle } =
        await import("../../supabase/functions/beagu-tweet-v1/handler.ts");
      const send = (data, auth = "", site = origin) =>
        handle(
          new Request(origin, {
            method: "POST",
            headers: {
              Origin: site,
              "X-Beagu-Session": mockToken,
              Authorization: auth,
            },
            body: JSON.stringify(data),
          }),
        );
      const item = {
        action: "create",
        nonce: crypto.randomUUID(),
        body: "매탄초에서 수원으로 전보",
        member_id: "injected",
        length: 0,
        featured: true,
      };
      assert.equal(
        (await send(item, "", "https://untrusted.invalid")).status,
        403,
      );
      assert.equal(
        (await send({ ...item, body: "회원번호: 1234" })).status,
        400,
      );
      assert.equal(
        (await send({ ...item, body: "홍길동 선생님" })).status,
        400,
      );
      denied = true;
      assert.equal((await send(item)).status, 400);
      denied = false;
      assert.equal(seen.length, 0);
      assert.equal((await send(item)).status, 200);
      assert.equal(
        seen[0].contents[0].parts[0].text,
        "[학교]에서 [지역]으로 전보",
      );
      for (const secret of [
        mockToken,
        "test-secret",
        "injected",
        "매탄초",
        "수원",
      ])
        assert(!JSON.stringify(seen[0]).includes(secret));
      assert(!("member_id" in saved[0].p));
      assert.equal(saved[0].p.featured, false);
      assert.notEqual(saved[0].p_digest, mockToken);
      // School chip is OFF by default (settings.school_chips=false).
      assert(!saved[0].p.chips.some((c) => c.type === "school"));
      assert(saved[0].p.chips.some((c) => c.type === "region"));
      // Explicit author opt-in attaches the school chip.
      assert.equal((await send({ ...item, schoolChips: true })).status, 200);
      assert(saved[1].p.chips.some((c) => c.type === "school" && c.name === "매탄초등학교"));
      // Admin setting on attaches it without an explicit choice.
      schoolSetting = true;
      assert.equal((await send(item)).status, 200);
      assert(saved[2].p.chips.some((c) => c.type === "school"));
      schoolSetting = false;
      // Extra create still passes through (duplicate rejection is enforced in SQL).
      assert.equal((await send(item)).status, 200);
      fail = true;
      assert.equal((await send(item)).status, 400);
      assert.equal(saved.length, 4);
      const jwt = (aal) =>
        "Bearer aaa." +
        btoa(
          JSON.stringify({ aal, sub: "verified-admin", session_id: "active" }),
        ).replaceAll("=", "") +
        ".bbb";
      const review = { action: "staff", operation: "queue", staff: "forged" };
      assert.equal((await send(review)).status, 403);
      assert.equal((await send(review, jwt("aal1"))).status, 403);
      assert.equal(staff.length, 0);
      assert.equal((await send(review, jwt("aal2"))).status, 200);
      assert.equal(staff[0].staff, "verified-admin");
      // TWEET_EXP_PENALTY unset -> explicit safe default 0.
      assert.equal(staff[0].penalty, 0);
      // Report triggers the review worker. With penalty 0 and auto-review on,
      // a model "block" stays manual (auto-block gated until 1..100 is set).
      fail = false;
      Deno.env.set("TWEET_AUTO_REVIEW", "true");
      reviewInspect = { body: "신고된 본문", version: 1 };
      aiDecision = "block";
      assert.equal(
        (await send({ action: "report", id: 1, on: true })).status,
        200,
      );
      await Promise.all(tasks);
      const blockCall = reviewed.at(-1);
      assert.equal(blockCall.decision, "manual");
      assert.equal(blockCall.penalty, 0);
      // With a documented penalty (10), auto-block proceeds.
      reviewed.length = 0;
      Deno.env.set("TWEET_EXP_PENALTY", "10");
      assert.equal(
        (await send({ action: "report", id: 1, on: true })).status,
        200,
      );
      await Promise.all(tasks);
      assert.equal(reviewed.at(-1).decision, "block");
      assert.equal(reviewed.at(-1).penalty, 10);
      // A worker failure is logged (no silent catch).
      const errors = [];
      const originalError = console.error;
      console.error = (...a) => errors.push(a.join(" "));
      reviewThrow = true;
      assert.equal(
        (await send({ action: "report", id: 1, on: true })).status,
        200,
      );
      await Promise.all(tasks);
      console.error = originalError;
      assert(errors.some((x) => x.includes("beagu-tweet review failed")));
      Deno.env.delete("TWEET_AUTO_REVIEW");
      Deno.env.delete("TWEET_EXP_PENALTY");
    } finally {
      globalThis.fetch = original;
      if (originalWait === undefined) delete globalThis.EdgeRuntime;
      else globalThis.EdgeRuntime = originalWait;
      for (const [k, v] of prior)
        v === undefined ? Deno.env.delete(k) : Deno.env.set(k, v);
    }
  },
);
