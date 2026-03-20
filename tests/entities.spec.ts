import { test, expect } from '@playwright/test';
import { setupIITCRoutes, suppressIITCDialogs } from './helpers/iitc-page';

// Map centre that fits all fake entities in the viewport at zoom 15
const MAP_CENTER: [number, number] = [51.5068, -0.1278];
const MAP_ZOOM = 15;

// ── Resistance ──────────────────────────────────────────────────────────────
const RES_HQ      = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1.16';
const RES_OUTPOST = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2.16';
const RES_STATION = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3.16';
const LINK_R1_R2  = 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4.16';
const LINK_R2_R3  = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d5d5d5.16';
const LINK_R1_R3  = 'd6d6d6d6-d6d6-d6d6-d6d6-d6d6d6d6d6d6.16';
const FIELD_RES   = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1.16';

// ── Enlightened ─────────────────────────────────────────────────────────────
const ENL_BASE    = 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1.16';
const ENL_HUB     = 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2.16';
const ENL_NODE    = 'e3e3e3e3-e3e3-e3e3-e3e3-e3e3e3e3e3e3.16';
const LINK_E1_E2  = 'e4e4e4e4-e4e4-e4e4-e4e4-e4e4e4e4e4e4.16';
const LINK_E2_E3  = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5.16';
const LINK_E1_E3  = 'e6e6e6e6-e6e6-e6e6-e6e6-e6e6e6e6e6e6.16';
const FIELD_ENL   = 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2.16';

// ── Neutral ──────────────────────────────────────────────────────────────────
const NEU_POINT   = 'a0a0a0a0-a0a0-a0a0-a0a0-a0a0a0a0a0a0.16';
const NEU_WAYPT   = 'b0b0b0b0-b0b0-b0b0-b0b0-b0b0b0b0b0b0.16';

test.describe('IITC entities', () => {
  test('fake portals, links and fields exist for all factions', async ({ page }) => {
    await page.addInitScript(suppressIITCDialogs);
    await setupIITCRoutes(page);

    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log(`[BROWSER ERROR] ${msg.text()}`);
    });
    page.on('pageerror', (err) => console.log(`[PAGE ERROR] ${err.message}`));

    await page.goto('/');

    await page.waitForSelector('[data-iitc-fully-loaded="true"]', { timeout: 20000 });

    // Move map to the area containing all fake entities
    await page.evaluate(
      ([center, zoom]) => (window as any).map.setView(center, zoom),
      [MAP_CENTER, MAP_ZOOM] as const
    );

    // Wait until all 8 portals are present (3 R + 3 E + 2 N)
    await page.waitForFunction(
      () => Object.keys((window as any).portals ?? {}).length >= 8,
      { timeout: 15000 }
    );

    // ── Portals ──────────────────────────────────────────────────────────────
    const portalGuids: string[] = await page.evaluate(
      () => Object.keys((window as any).portals)
    );

    // Resistance
    expect(portalGuids).toContain(RES_HQ);
    expect(portalGuids).toContain(RES_OUTPOST);
    expect(portalGuids).toContain(RES_STATION);

    // Enlightened
    expect(portalGuids).toContain(ENL_BASE);
    expect(portalGuids).toContain(ENL_HUB);
    expect(portalGuids).toContain(ENL_NODE);

    // Neutral
    expect(portalGuids).toContain(NEU_POINT);
    expect(portalGuids).toContain(NEU_WAYPT);

    // Verify teams via portal data
    const teams: Record<string, string> = await page.evaluate(() => {
      const portals = (window as any).portals as Record<string, any>;
      return Object.fromEntries(
        Object.entries(portals).map(([guid, layer]: [string, any]) => [
          guid,
          layer.options?.data?.team ?? layer.options?.team ?? 'unknown',
        ])
      );
    });
    expect(teams[RES_HQ]).toBe('R');
    expect(teams[ENL_BASE]).toBe('E');
    expect(teams[NEU_POINT]).toBe('N');

    // ── Links ─────────────────────────────────────────────────────────────────
    const linkGuids: string[] = await page.evaluate(
      () => Object.keys((window as any).links ?? {})
    );
    expect(linkGuids).toContain(LINK_R1_R2);
    expect(linkGuids).toContain(LINK_R2_R3);
    expect(linkGuids).toContain(LINK_R1_R3);
    expect(linkGuids).toContain(LINK_E1_E2);
    expect(linkGuids).toContain(LINK_E2_E3);
    expect(linkGuids).toContain(LINK_E1_E3);

    // ── Fields ────────────────────────────────────────────────────────────────
    const fieldGuids: string[] = await page.evaluate(
      () => Object.keys((window as any).fields ?? {})
    );
    expect(fieldGuids).toContain(FIELD_RES);
    expect(fieldGuids).toContain(FIELD_ENL);
  });
});
