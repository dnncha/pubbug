const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const base = process.env.PUBBUG_API_URL;
assert.equal(base, "http://127.0.0.1:3973");
const doi = "10.1093/nar/gky318";

async function checkReader(page) {
  const marker = "PRIVATE-NUMERIC-FIXTURE";
  const leaks = [];
  page.on("request", r => {
    if ([r.url(), r.postData(), ...Object.values(r.headers())].some(part => part?.includes(marker))) {
      leaks.push(new URL(r.url()).pathname);
    }
  });
  const button = name => page.getByRole("button", { name, exact:true });
  const search = page.getByRole("searchbox", { name:"Find a paper" });
  const address = () => new URL(page.url()).searchParams;
  await page.goto(base, {waitUntil:"networkidle"});
  await page.keyboard.press("/");
  assert.ok(await search.evaluate(el=>document.activeElement===el));
  const claim = marker+" 3 of 8 (75%) responded.";
  await search.fill(claim);
  await button("Check claim").waitFor();
  assert.equal(address().has("q"), false);
  await search.fill(marker);
  await button("Check claim").waitFor();
  assert.equal(address().has("q"), false);
  await search.fill(claim);
  await search.press("Enter");
  await page.getByRole("region", {name:"Claim review"}).getByText("37.5%", {exact:true}).waitFor();
  assert.equal(address().has("q"), false);
  assert.equal(address().get("claim"), "1");
  await page.getByRole("button", {name:/Back to papers/}).press("Enter");
  await search.waitFor();
  assert.equal(address().has("claim"), false);
  assert.deepEqual(leaks, []);

  await button("v1").press("Enter");
  await search.fill("https://doi.org/"+doi+"?ref="+marker);
  const hits = page.locator("#papers a[data-paper-hit]");
  await hits.first().waitFor();
  await search.press("ArrowDown");
  assert.ok(await hits.first().evaluate(el=>document.activeElement===el));
  await page.keyboard.press("Escape");
  assert.equal(address().get("q"), "https://doi.org/"+doi);
  await button("Clear search").click();
  assert.equal(await button("v1").getAttribute("aria-pressed"), "true");
  await page.reload({waitUntil:"networkidle"});
  assert.equal(await button("v1").getAttribute("aria-pressed"), "true");
  assert.deepEqual(leaks, []);

  const observations = /\/api\/home-data\?part=observations$/;
  const feed = page.getByRole("region",{name:"Findings",exact:true});
  await page.route(observations, route=>route.abort());
  await button("Filter").click();
  await feed.getByRole("button",{name:/Logic & math/}).press("Enter");
  const retry = feed.getByRole("button",{name:"Retry",exact:true});
  await retry.waitFor();
  await page.unroute(observations);
  const loaded = page.waitForResponse(r=>observations.test(r.url()) && r.ok());
  await retry.press("Enter");
  await loaded;
  await retry.waitFor({state:"hidden"});
  await feed.getByText(/^\d+ cases · \d+ observations$/).waitFor();
  await feed.getByRole("button",{name:"Clear filters",exact:true}).click();
  await page.goto(base+"/?papers=1", {waitUntil:"networkidle"});
  const hidden = page.getByRole("checkbox", {name:"Hide findings while I check"});
  const blind = async () => {
    assert.ok(await hidden.isChecked());
    assert.equal(await page.locator('#papers a[href^="/cases/"], #papers a[href^="/paper/"]').count(), 0);
    assert.equal(address().get("hide"), "1");
  };
  await hidden.check();
  const group = page.getByRole("group",{name:"Filter papers"});
  for (const name of ["Several cases","Awaiting review","Disputed"]) {
    const filter = group.getByRole("button",{name,exact:true});
    await filter.click();
    await page.reload({waitUntil:"networkidle"});
    assert.equal(await filter.getAttribute("aria-pressed"),"true");
    await blind();
    if (name === "Several cases") {
      await hits.first().press("Enter");
      await page.waitForURL(/\/second-reading\?/);
      await page.goBack({waitUntil:"networkidle"});
      await blind();
      assert.equal(await filter.getAttribute("aria-pressed"),"true");
    }
  }
  for (const identifier of [doi,"10.1234/isolated-test-unlisted"]) {
    await search.fill(identifier);
    await search.press("Enter");
    await page.waitForFunction(()=>document.activeElement?.id==="papers");
    await blind();
    assert.equal(address().get("q"),identifier);
  }
  await hidden.uncheck();
  await button("Run checks").waitFor();

  await page.goto(base+"/cases/BSN-P-A253D0EE?via=bunsen#discussion", {waitUntil:"networkidle"});
  assert.equal(address().get("via"),"bunsen");
  assert.equal(new URL(page.url()).hash,"#discussion");
  const report = page.getByRole("link",{name:"Bunsen report",exact:true});
  assert.equal(await report.getAttribute("href"),"https://bunsen.science/audits/banerjee-2018-protox-ii/");
  await page.locator('a[href="#case-evidence"]:visible').first().press("Enter");
  const files = page.locator("#case-evidence .brief-tech-script");
  await files.getByRole("link",{name:"Original evidence (JSON)"}).waitFor();
  assert.match(await files.getByRole("link",{name:"Current revision evidence (JSON)"}).getAttribute("href"),/\/revision-evidence\.json$/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));

  await page.goto(base+"/cases",{waitUntil:"networkidle"});
  const query = page.getByRole("searchbox",{name:"Search cases and discussions"});
  for (const term of ["Banerjee 2018", "PB-020", doi]) {
    await query.fill(term);
    await page.locator('a[href="/cases/PB-020"]:visible').first().waitFor();
  }
  await query.fill("zzz-no-such-study-421");
  await page.getByText(/^0 matches in [1-9]/).first().waitFor();
}

(async () => {
  const browser = await chromium.launch({args:["--no-sandbox"]});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
    page.setDefaultTimeout(16000);
    await checkReader(page);
    console.log("Private claim, example, independent reading, evidence links and case search passed");
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
