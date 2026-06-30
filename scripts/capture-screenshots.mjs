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

  const baseUrl = process.env.CAPTURE_URL || "http://localhost:8501";
  const routes = [
    { name: "02-interview-prep.png", path: "/interview" },
    { name: "03-application-tracker.png", path: "/tracker" },
    { name: "05-developer-profile.png", path: "/profile" },
  ];

  console.log(`Navigating to ${baseUrl}...`);
  for (const route of routes) {
    try {
      const url = `${baseUrl}${route.path}`;
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
      await page.waitForTimeout(1500);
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
