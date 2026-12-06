#!/usr/bin/env python3
"""Playwright QA for Tiny Kaiju — iPhone 14 portrait, touch."""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright, TimeoutError as PwTimeout

ROOT = Path(__file__).resolve().parents[1]
SHOT = Path(__file__).resolve().parent / "iphone14.png"
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765/"

bugs = []
notes = []


def log(msg: str) -> None:
    print(msg, flush=True)


def main() -> int:
    errors: list[str] = []
    page_errors: list[str] = []

    with sync_playwright() as p:
        iphone = {k: v for k, v in p.devices["iPhone 14"].items() if k != "default_browser_type"}
        browser = p.chromium.launch(
            executable_path="/usr/bin/google-chrome-stable",
            headless=True,
            args=["--no-sandbox", "--disable-dev-shm-usage"],
        )
        context = browser.new_context(
            **iphone,
            locale="en-US",
        )
        # Playwright's iPhone 14 is already portrait + has touch
        page = context.new_page()

        def on_console(msg):
            if msg.type == "error":
                errors.append(f"console.error: {msg.text}")

        def on_page_error(exc):
            page_errors.append(f"pageerror: {exc}")

        page.on("console", on_console)
        page.on("pageerror", on_page_error)

        log(f"Loading {BASE} as iPhone 14…")
        page.goto(BASE, wait_until="networkidle", timeout=30000)
        page.wait_for_timeout(400)

        # Viewport / PWA meta checks
        meta = page.evaluate(
            """() => {
              const m = (name) => document.querySelector(`meta[name="${name}"]`)?.content || null;
              const href = (sel) => document.querySelector(sel)?.getAttribute("href") || null;
              return {
                viewport: m("viewport"),
                appleCapable: m("apple-mobile-web-app-capable"),
                appleTitle: m("apple-mobile-web-app-title"),
                appleIcon: href('link[rel="apple-touch-icon"]'),
                manifest: href('link[rel="manifest"]'),
                sw: "serviceWorker" in navigator,
                size: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio },
                title: document.title,
                hasTK: typeof window.TinyKaiju === "object",
              };
            }"""
        )
        log("meta: " + json.dumps(meta, indent=2))
        if not meta["appleCapable"] or meta["appleCapable"] != "yes":
            bugs.append("Missing or incorrect apple-mobile-web-app-capable meta tag")
        if "user-scalable=no" not in (meta["viewport"] or "") and "maximum-scale=1" not in (meta["viewport"] or ""):
            bugs.append("Viewport does not disable pinch-zoom")
        if not meta["appleIcon"]:
            bugs.append("Missing apple-touch-icon")
        if not meta["manifest"]:
            bugs.append("Missing web manifest")
        if not meta["hasTK"]:
            bugs.append("TinyKaiju global did not boot")
            dump_errors(errors, page_errors)
            context.close()
            browser.close()
            return 1

        # Layout
        box = page.evaluate(
            """() => {
              const app = document.getElementById("app").getBoundingClientRect();
              const shop = document.getElementById("shop").getBoundingClientRect();
              const hud = document.getElementById("hud").getBoundingClientRect();
              const tabs = [...document.querySelectorAll(".tab")].map(t => t.getBoundingClientRect());
              const mute = document.getElementById("btn-mute").getBoundingClientRect();
              return {
                app: {w: app.width, h: app.height},
                shopH: shop.height,
                hudH: hud.height,
                tabMin: Math.min(...tabs.map(t => Math.min(t.width, t.height))),
                mute: {w: mute.width, h: mute.height},
              };
            }"""
        )
        log("layout: " + json.dumps(box))
        if box["tabMin"] < 40:
            bugs.append(f"Tab touch target too small: {box['tabMin']}")
        if box["mute"]["w"] < 40 or box["mute"]["h"] < 40:
            bugs.append(f"Mute button too small: {box['mute']}")

        # Screenshot of the egg screen (phone-size)
        page.screenshot(path=str(SHOT), full_page=False)
        log(f"Wrote screenshot {SHOT}")

        # Hatch by tapping the canvas
        canvas = page.locator("#stage")
        for i in range(8):
            canvas.tap()
            page.wait_for_timeout(180)
        snap = page.evaluate("() => TinyKaiju.snapshot()")
        log("after hatch taps: " + json.dumps(snap))
        if snap["stage"] == "egg":
            bugs.append("Egg did not hatch after 8 taps")
        else:
            notes.append(f"Hatched as {snap['formName']} / {snap['stage']}")

        # Stomp a bunch
        for i in range(20):
            canvas.tap()
            page.wait_for_timeout(80)
        snap = page.evaluate("() => TinyKaiju.snapshot()")
        log("after stomps: " + json.dumps(snap))
        if snap["cash"] <= 0 and snap["totalEarned"] <= 0:
            bugs.append("Stomping did not award cash")
        if snap["totalStomps"] < 10:
            bugs.append(f"Stomp count unexpectedly low: {snap['totalStomps']}")

        # Buy berries if possible
        page.locator(".tab[data-tab='snack']").tap()
        page.wait_for_timeout(200)
        # Inject cash if needed so the shop path is testable, then also test can't-afford later
        page.evaluate("() => { TinyKaiju.grantCash(40); TinyKaiju.saveNow(); }")
        page.wait_for_timeout(100)
        berries = page.locator('[data-buy="food:berries"]')
        if berries.count():
            berries.tap()
            page.wait_for_timeout(200)
        snap = page.evaluate("() => TinyKaiju.snapshot()")
        log("after berries: " + json.dumps(snap))
        if snap["belly"] < 80:
            # started at 80 after hatch, berries add 30 capped at 100 — should be high
            notes.append(f"belly after snack: {snap['belly']}")

        page.locator(".tab[data-tab='train']").tap()
        page.wait_for_timeout(150)
        stomp_btn = page.locator('[data-buy="up:stomp"]')
        if stomp_btn.count():
            stomp_btn.tap()
            page.wait_for_timeout(200)
        snap = page.evaluate("() => TinyKaiju.snapshot()")
        log("after train: " + json.dumps(snap))
        if snap["upgrades"]["stomp"] < 1:
            bugs.append("Could not buy Stomp Power with injected cash")

        # Mute toggle
        muted0 = page.evaluate("() => TinyKaiju.state.muted")
        page.locator("#btn-mute").tap()
        page.wait_for_timeout(150)
        muted1 = page.evaluate("() => TinyKaiju.state.muted")
        if muted0 == muted1:
            bugs.append("Mute toggle did not change state")
        # toggle back so audio tests aren't confusing
        page.locator("#btn-mute").tap()

        # Save / load
        page.evaluate("() => TinyKaiju.saveNow()")
        saved_cash = page.evaluate("() => TinyKaiju.state.cash")
        saved_stage = page.evaluate("() => TinyKaiju.state.stage")
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(500)
        loaded = page.evaluate("() => TinyKaiju.snapshot()")
        log("after reload: " + json.dumps(loaded))
        if loaded["stage"] != saved_stage:
            bugs.append(f"Save/load lost stage: had {saved_stage}, got {loaded['stage']}")
        if abs(loaded["cash"] - saved_cash) > 1.5:
            # tiny passive income may accrue on boot, allow a little
            bugs.append(f"Save/load cash mismatch: had {saved_cash}, got {loaded['cash']}")
        if loaded["upgrades"]["stomp"] < 1:
            bugs.append("Save/load lost Stomp Power upgrade")

        # Offline earnings: set lastSeen 2 hours ago and reload
        # Simulate a 2h absence on a FRESH page so pagehide cannot clobber lastSeen.
        blob = page.evaluate(
            """() => {
              TinyKaiju.state.upgrades.aftershock = Math.max(TinyKaiju.state.upgrades.aftershock, 3);
              TinyKaiju.state.belly = 80;
              TinyKaiju.saveNow();
              return {
                raw: localStorage.getItem(TinyKaiju.SAVE_KEY),
                cash: TinyKaiju.state.cash,
              };
            }"""
        )
        cash_before = blob["cash"]
        data = json.loads(blob["raw"])
        data["upgrades"]["aftershock"] = max(int(data.get("upgrades", {}).get("aftershock") or 0), 3)
        data["belly"] = 80
        data["lastSeen"] = int(time.time() * 1000) - 2 * 60 * 60 * 1000
        offline_ctx = browser.new_context(**iphone, locale="en-US")
        offline_ctx.add_init_script(
            f"localStorage.setItem({json.dumps('tiny-kaiju-v1')}, {json.dumps(json.dumps(data))});"
        )
        offline_page = offline_ctx.new_page()
        offline_page.on("console", on_console)
        offline_page.on("pageerror", on_page_error)
        offline_page.goto(BASE, wait_until="networkidle", timeout=30000)
        offline_page.wait_for_timeout(800)
        offline_ui = offline_page.evaluate(
            """() => {
              const ov = document.getElementById("overlay");
              const title = document.getElementById("modal-title")?.textContent || "";
              const body = document.getElementById("modal-body")?.innerText || "";
              return { hidden: ov.classList.contains("hidden"), title, body, cash: TinyKaiju.state.cash };
            }"""
        )
        cash_after = offline_ui["cash"]
        log("offline ui: " + json.dumps(offline_ui))
        log(f"offline cash {cash_before} -> {cash_after}")
        if offline_ui["hidden"]:
            bugs.append("Offline earnings popup did not appear after 2h away")
        if "away" not in offline_ui["title"].lower() and "away" not in offline_ui["body"].lower():
            bugs.append(f"Offline popup title/body unexpected: {offline_ui['title']!r}")
        if cash_after <= cash_before + 0.5:
            bugs.append(f"Offline earnings did not increase cash ({cash_before} -> {cash_after})")

        # Dismiss modal and switch back
        if not offline_ui["hidden"]:
            offline_page.locator("#modal-actions button").first.tap()
            offline_page.wait_for_timeout(200)
        offline_page.close()
        offline_ctx.close()

        # Cap check: 10 hours should cap around 3h (not 10x 2h amount)
        # Do this via API without another full reload if possible
        cap_info = page.evaluate(
            """() => {
              const st = TinyKaiju.state;
              const now = Date.now();
              const two = TinyKaiju.applyOffline({
                ...st,
                lastSeen: now - 2*3600*1000,
                // clone upgrades/belly already on st; applyOffline mutates, so copy
                aff: {...st.aff}, upgrades: {...st.upgrades}
              }, now);
              // restore? applyOffline mutates the clone above if we spread shallow — cash is copied
              const ten = TinyKaiju.applyOffline({
                ...TinyKaiju.state,
                cash: 0, totalEarned: 0, lifetimeEarned: 0,
                lastSeen: now - 10*3600*1000,
                aff: {...TinyKaiju.state.aff}, upgrades: {...TinyKaiju.state.upgrades}
              }, now);
              return { two: two.earned, twoElapsed: two.elapsed, ten: ten.earned, tenElapsed: ten.elapsed, cap: TinyKaiju.OFFLINE_CAP_MS };
            }"""
        )
        log("offline cap: " + json.dumps(cap_info))
        if cap_info["tenElapsed"] > cap_info["cap"] + 1:
            bugs.append(f"Offline cap not applied: elapsed {cap_info['tenElapsed']} > cap {cap_info['cap']}")
        if cap_info["ten"] > cap_info["two"] * 2.2 + 1:
            # 3h vs 2h should be about 1.5x, not ~5x
            bugs.append(f"Offline cap looks broken: 10h earned {cap_info['ten']} vs 2h {cap_info['two']}")

        # Pacing simulation on a fresh run in this page (reset first)
        pace = page.evaluate(
            """() => {
              TinyKaiju.hardReset();
              const m5 = TinyKaiju.simulate(5 * 60, { tapsPerSec: 2.4, dt: 0.1, buy: true });
              const at5 = { ...m5.snap, log: m5.log, stalled: m5.stalled };
              const m10 = TinyKaiju.simulate(5 * 60, { tapsPerSec: 2.4, dt: 0.1, buy: true });
              return {
                at5,
                at10: { ...m10.snap, log: at5.log.concat(m10.log), stalled: m10.stalled },
              };
            }"""
        )
        log("pacing 5m: " + json.dumps(pace["at5"], indent=2))
        log("pacing 10m: " + json.dumps(pace["at10"], indent=2))
        a5, a10 = pace["at5"], pace["at10"]
        if a5["stalled"] or a10["stalled"]:
            bugs.append("Pacing simulation reported a stall")
        if a5["stage"] == "egg":
            bugs.append("After 5 minutes of simulated play, still an egg")
        if a5["stage"] == "hatchling" and a5["totalEarned"] < 50:
            bugs.append(f"5-minute pacing feels stuck at hatchling with only {a5['totalEarned']} earned")
        if a5["stage"] not in ("juvenile", "giant", "mega"):
            notes.append(f"NOTE: at 5 min stage is {a5['stage']} (wanted juvenile+)")
        if a5["city"] < 1:
            notes.append(f"NOTE: at 5 min still in city {a5['city']} (wanted Town)")
        if a10["stage"] == "hatchling":
            bugs.append("After 10 minutes still a hatchling — pacing is too slow")
        if a10["totalEarned"] <= a5["totalEarned"]:
            bugs.append("No earnings between 5 and 10 minutes")

        # Take a mid-game screenshot after simulation (giant/town hopefully)
        # Hide leftover hint, close overlay
        page.evaluate("() => { TinyKaiju.closeModal(); document.getElementById('hint').classList.add('hidden'); }")
        page.wait_for_timeout(2000)
        mid = Path(__file__).resolve().parent / "iphone14-midgame.png"
        page.screenshot(path=str(mid), full_page=False)
        log(f"Wrote midgame screenshot {mid}")

        # Restore a nice early-game screenshot too? Keep egg shot as primary.
        # Service worker registered?
        sw = page.evaluate(
            """async () => {
              if (!('serviceWorker' in navigator)) return { ok: false, reason: 'no api' };
              const regs = await navigator.serviceWorker.getRegistrations();
              return { ok: regs.length > 0, count: regs.length, scope: regs[0] && regs[0].scope };
            }"""
        )
        log("sw: " + json.dumps(sw))
        if not sw.get("ok"):
            bugs.append("Service worker did not register")

        dump_errors(errors, page_errors)
        for e in errors + page_errors:
            bugs.append(e)

        # Final console after interactions — already collected

        context.close()
        browser.close()

    log("\n===== QA SUMMARY =====")
    if notes:
        log("Notes:")
        for n in notes:
            log("  - " + n)
    if bugs:
        log("Bugs found:")
        for b in bugs:
            log("  - " + b)
        Path(__file__).resolve().parent.joinpath("qa-report.json").write_text(
            json.dumps({"bugs": bugs, "notes": notes}, indent=2)
        )
        return 1
    log("No bugs found.")
    Path(__file__).resolve().parent.joinpath("qa-report.json").write_text(
        json.dumps({"bugs": bugs, "notes": notes, "ok": True}, indent=2)
    )
    return 0


def dump_errors(errors, page_errors):
    if errors:
        log("Console errors: " + json.dumps(errors, indent=2))
    if page_errors:
        log("Page errors: " + json.dumps(page_errors, indent=2))


if __name__ == "__main__":
    # typo guard — I accidentally wrote `def main() -> int` without colon? check below
    raise SystemExit(main())
