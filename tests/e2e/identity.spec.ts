import { expect, test } from "@playwright/test";

test.skip(!process.env.TEST_DATABASE_URL, "Requiere el servidor aislado del runner.");

test("identidad: ícono, ícono de iPhone, manifiesto y color de tema sin iniciar sesión", async ({ request, page }) => {
  const icon = await request.get("/icon.svg");
  expect(icon.status()).toBe(200);
  expect(icon.headers()["content-type"]).toContain("image/svg+xml");
  expect(await icon.text()).toContain("MASTER GYM");
  const apple = await request.get("/apple-icon.png");
  expect(apple.status()).toBe(200);
  expect(apple.headers()["content-type"]).toBe("image/png");

  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ short_name: "MASTER GYM", display: "standalone", start_url: "/dashboard" });
  const purposes = manifest.icons.map((i: { purpose: string }) => i.purpose);
  expect(purposes).toEqual(expect.arrayContaining(["any", "maskable"]));
  for (const { src, sizes } of manifest.icons as { src: string; sizes: string }[]) {
    const res = await request.get(src);
    expect(res.status(), src).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
    expect(sizes).toMatch(/^\d+x\d+$/);
  }

  await page.goto("/login");
  await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute("href", /icon\.svg/);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
  await expect(page.locator(".brand-symbol svg").first()).toBeVisible();
});
