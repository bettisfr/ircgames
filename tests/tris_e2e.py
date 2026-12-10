"""Browser acceptance test against the static frontend and a real IRC server."""

import json
import os

from playwright.sync_api import expect, sync_playwright


def exercise(browser, url, moves, result, reload_and_leave=False):
    a = browser.new_context()
    b = browser.new_context()
    host = a.new_page()
    guest = b.new_page()
    errors = []
    for page in (host, guest):
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url)
        page.get_by_role("link", name="Tic-tac-toe").click()
        expect(page.get_by_text("Connected", exact=True)).to_be_visible()

    host.get_by_role("button", name="Create", exact=True).click()
    expect(host.get_by_text("1vs1 · 1/2 players")).to_be_visible()
    expect(host.get_by_role("button", name="Start")).to_be_disabled()

    def join():
        guest.get_by_role("button", name="Join").click()
        guest.get_by_role("button", name="Enter", exact=True).click(timeout=15000)
        for page in (host, guest):
            expect(page.get_by_text("1vs1 · 2/2 players")).to_be_visible()

    join()
    if reload_and_leave:
        guest.get_by_role("button", name="Leave table").click()
        expect(host.get_by_role("button", name="Start")).to_be_disabled()
        join()
    host.get_by_role("button", name="Start").click()

    if reload_and_leave:
        spectator = browser.new_page()
        spectator.goto(url)
        spectator.get_by_role("link", name="Tic-tac-toe").click()
        spectator.get_by_role("button", name="Join").click()
        expect(spectator.get_by_text("No open tables.")).to_be_visible()
        spectator.close()

    for turn, index in enumerate(moves):
        current, other = (host, guest) if turn % 2 == 0 else (guest, host)
        mark = "XO"[turn % 2]
        expect(other.get_by_role("button", name=f"Square {index}", exact=True)).to_be_disabled()
        current.get_by_role("button", name=f"Square {index}", exact=True).click()
        for page in (host, guest):
            expect(page.get_by_role("button", name=f"Square {index}, {mark}")).to_be_disabled()
        if reload_and_leave and turn in (0, 1):
            recovering = guest if turn == 0 else host
            if turn == 0:
                saved = json.loads(guest.evaluate("sessionStorage.getItem('room')"))
                assert saved["state"] is None
            recovering.reload()
            expect(recovering.get_by_role("button", name=f"Square {index}, {mark}")).to_be_visible()

    for page in (host, guest):
        expect(page.get_by_text(result, exact=True)).to_be_visible()
        assert page.locator(".cell:disabled").count() == 9
    assert not errors, errors
    a.close()
    b.close()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("IRCGAMES_CHROMIUM"))
    address = os.getenv("IRCGAMES_TEST_URL", "http://127.0.0.1:8000/")
    exercise(browser, address, [1, 4, 2, 5, 3], "X wins", reload_and_leave=True)
    exercise(browser, address, [1, 2, 3, 5, 4, 6, 8, 7, 9], "Draw")
    browser.close()
    print("OK: lobby, leaving and rejoining, start, discovery, turns, reconnect, win and draw")
