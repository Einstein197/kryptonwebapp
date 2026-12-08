import { test, expect } from "@playwright/experimental-ct-react";
import { InfoButton } from "@/components/ui/InfoButton";

// Regression test for a bug reported on Android (Telegram's in-app
// WebView, IME active): the info modal rendered positioned/sized wrong
// instead of as a full-viewport overlay, letting other cards show through.
// jsdom can't catch this - it never runs real layout, so "fixed inset-0"
// and any other class look identical to it. This needs a real browser.
test("the modal backdrop covers the full viewport, including after a resize", async ({ mount, page }) => {
  await mount(
    <InfoButton title="Coins & Level">
      <p>Coins buy seeds, animals, feed, grid expansions.</p>
    </InfoButton>
  );

  await page.getByRole("button", { name: "About Coins & Level" }).click();

  const backdrop = page.getByTestId("modal-backdrop");
  await expect(backdrop).toBeVisible();

  const initialViewport = page.viewportSize();
  expect(initialViewport).not.toBeNull();
  let box = await backdrop.boundingBox();
  expect(box).toMatchObject({ x: 0, y: 0, width: initialViewport!.width, height: initialViewport!.height });

  // Simulate an Android on-screen keyboard opening and shrinking the
  // viewport - the exact circumstance the bug was reported under. If any
  // ancestor creates a containing block for this "fixed" element (a
  // transform/filter/etc.), it stops tracking the real viewport and this
  // assertion catches it.
  await page.setViewportSize({ width: 390, height: 400 });
  box = await backdrop.boundingBox();
  expect(box).toMatchObject({ x: 0, y: 0, width: 390, height: 400 });

  // Clicking the backdrop itself closes the modal.
  await backdrop.click({ position: { x: 5, y: 5 } });
  await expect(backdrop).toBeHidden();
});
