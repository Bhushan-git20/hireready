import { chromium } from "playwright";
import fs from "fs";
import path from "path";

async function capture() {
  const outDir = path.resolve(process.cwd(), "docs/screenshots");
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: "dark",
  });
  const page = await context.newPage();

  // Test credentials or direct demo visit
  // If demo redirects to /auth when no session, we can capture /auth or mock session in localStorage
  await page.addInitScript(() => {
    const dummySession = {
      access_token: "dummy-token",
      token_type: "bearer",
      expires_in: 3600,
      refresh_token: "dummy-refresh",
      user: {
        id: "mock-user-id",
        email: "student@hireready.test",
        app_metadata: {},
        user_metadata: { full_name: "Bhushan Damisetti" },
        created_at: new Date().toISOString(),
      },
    };
    window.localStorage.setItem(
      "sb-luplkmdzkfscsqojpvxu-auth-token",
      JSON.stringify(dummySession)
    );
  });

  const routes = [
    { name: "01-jd-analyser.png", path: "/analyse" },
    { name: "02-interview-prep.png", path: "/interview" },
    { name: "03-application-tracker.png", path: "/tracker" },
    { name: "04-rejection-analyser.png", path: "/rejections" },
  ];

  console.log("Navigating to live demo...");
  for (const route of routes) {
    try {
      const url = `https://hireready.vercel.app${route.path}`;
      console.log(`Opening ${url}...`);
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
      await page.waitForTimeout(2000);
      const filePath = path.join(outDir, route.name);
      await page.screenshot({ path: filePath, fullPage: false });
      console.log(`Captured: ${route.name}`);
    } catch (err) {
      console.warn(`Could not capture ${route.path}:`, err.message);
    }
  }

  await browser.close();
}

capture().catch((e) => {
  console.error("Capture failed:", e);
  process.exit(1);
});
