"""Browser acceptance test against the static frontend and a real IRC server."""

import json
import os
import re
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright


def exercise(browser, url, moves, result, reload_and_leave=False):
    a = browser.new_context()
    b = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    host = a.new_page()
    guest = b.new_page()
    errors = []
    names = [f"host-{uuid4().hex[:6]}", f"guest-{uuid4().hex[:6]}"]

    def open_game(page, name=None):
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url)
        if name:
            page.get_by_label("Your name at the table").fill(name)
            page.get_by_role("button", name="Save").click()
        page.get_by_role("link", name="Tic-tac-toe").click()
        assert not page.evaluate("location.search")
        expect(page.get_by_role("button", name="Invite friends")).to_be_visible()
        expect(page.get_by_role("button", name="Use public test server")).to_have_count(0)

    for page, name in zip((host, guest), names):
        open_game(page, name)
        expect(page.get_by_text("Connected", exact=True)).to_be_visible()
        expect(page.get_by_role("link", name=name)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    host.locator("#settings > summary").click()
    host.get_by_role("button", name="Light theme").click()
    host.keyboard.press("Escape")
    creator = host
    expect(host.locator("html")).to_have_attribute("data-theme", "light")

    if reload_and_leave:
        duplicate = browser.new_page()
        open_game(duplicate, names[0])
        expect(duplicate.get_by_text("This nickname is already in use.")).to_be_visible()
        expect(duplicate.get_by_role("button", name="Invite friends")).to_be_disabled()
        duplicate.close()

    host.get_by_role("button", name="Invite friends").click()
    expect(host.get_by_text("1vs1 · 1/2 players")).to_be_visible()
    expect(host.get_by_role("button", name="Start")).to_be_disabled()

    def join():
        room = json.loads(host.evaluate("sessionStorage.room"))["channel"].removeprefix("#ircgames-")
        guest.goto(guest.url.replace("#", f"?table={room}#"))
        for page in (host, guest):
            expect(page.get_by_text("1vs1 · 2/2 players")).to_be_visible()

    join()
    if reload_and_leave:
        guest.get_by_role("button", name="Leave table").click()
        expect(host.get_by_role("button", name="Start")).to_be_disabled()
        join()
        guest.get_by_role("button", name="Open the table chat").click()   # on a phone the chat is a sheet
        for author, reader, text in [(host, guest, "Good luck!"), (guest, host, "You too!")]:
            author.get_by_role("textbox", name="Message").fill(text)
            author.get_by_role("button", name="Send").click()
            message = reader.get_by_role("log").locator("li").filter(has_text=text)
            expect(message).to_be_visible()
            expect(message.locator("time")).to_have_text(re.compile(r"^\d{2}:\d{2}:\d{2}$"))
            expect(author.get_by_role("log").locator("li").filter(has_text=text).locator("time")).to_be_visible()
        guest.get_by_role("button", name="Close").click()
    host.get_by_role("button", name="Start").click()
    # Who starts is drawn: from here on the host is whoever moves first.
    expect(host.locator(".cell")).to_have_count(9)
    if host.locator(".hourglass").count():
        host, guest = guest, host
        names.reverse()
    expect(host.get_by_text("You start (X)", exact=True)).to_be_visible()
    expect(guest.get_by_text(f"{names[0]} starts (X)", exact=True)).to_be_visible()
    expect(guest.locator(".hourglass")).to_be_visible()
    expect(host.locator(".hourglass")).to_have_count(0)

    if reload_and_leave:
        spectator = browser.new_page()
        open_game(spectator)
        expect(spectator.get_by_text("No open table with these rules: open a new one.")).to_be_visible()
        spectator.close()

    for turn, index in enumerate(moves):
        current, other = (host, guest) if turn % 2 == 0 else (guest, host)
        mark = "XO"[turn % 2]
        expect(other.get_by_role("button", name=f"Square {index}", exact=True)).to_be_disabled()
        current.get_by_role("button", name=f"Square {index}", exact=True).click()
        for page in (host, guest):
            square = page.get_by_role("button", name=f"Square {index}, {mark}")
            expect(square).to_be_disabled()
            expect(square).to_have_attribute("aria-current", "true")
            expect(page.locator(".last-move")).to_have_count(1)
            assert square.evaluate(
                """(cell, mark) => {
                    const probe = document.createElement('span');
                    probe.style.color = `var(--${mark.toLowerCase()})`;
                    cell.append(probe);
                    const matches = getComputedStyle(cell).borderTopColor === getComputedStyle(probe).color;
                    probe.remove();
                    return matches;
                }""", mark
            )
        if turn == 0:
            expect(guest.get_by_text("Your turn (O)", exact=True)).to_be_visible()
            expect(host.get_by_text(f"{names[1]}’s turn (O)", exact=True)).to_be_visible()
            expect(host.locator(".hourglass")).to_be_visible()
        if reload_and_leave and turn in (0, 1):
            recovering = guest if turn == 0 else host
            if recovering != creator:   # the table's state is kept by its creator alone
                saved = json.loads(recovering.evaluate("sessionStorage.getItem('room')"))
                assert saved["state"] is None
            recovering.reload()
            expect(recovering.get_by_role("button", name=f"Square {index}, {mark}")).to_have_attribute("aria-current", "true")
            if recovering == creator:
                expect(creator.locator("html")).to_have_attribute("data-theme", "light")

    for page in (host, guest):
        expect(page.get_by_text(result, exact=True)).to_be_visible()
        assert page.locator(".cell:disabled").count() == 9
        assert page.locator(".winning-line").count() == (0 if result == "Draw" else 1)

    host.get_by_role("button", name="Play again").click()
    expect(guest.get_by_text("Your opponent wants a rematch.")).to_be_visible()
    expect(host.get_by_text(result, exact=True)).to_be_visible()
    guest.get_by_role("button", name="Play again").click()
    for page in (host, guest):
        expect(page.locator(".cell .mark")).to_have_count(0)
        expect(page.locator(".winning-line")).to_have_count(0)
        expect(page.locator(".last-move")).to_have_count(0)
    expect(guest.get_by_text("You start (X)", exact=True)).to_be_visible()
    expect(host.get_by_text(f"{names[1]} starts (X)", exact=True)).to_be_visible()
    expect(host.get_by_role("button", name="Square 1", exact=True)).to_be_disabled()
    guest.get_by_role("button", name="Square 1", exact=True).click()
    expect(host.get_by_role("button", name="Square 1, X", exact=True)).to_be_disabled()
    expect(host.get_by_text("Your turn (O)", exact=True)).to_be_visible()
    assert not errors, errors
    a.close()
    b.close()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("IRCGAMES_CHROMIUM"))
    address = os.getenv("IRCGAMES_TEST_URL", "http://127.0.0.1:8000/?irc=ws%3A%2F%2F127.0.0.1%3A8765%2F")
    exercise(browser, address, [1, 4, 2, 5, 3], re.compile("^You (win|lose)$"), reload_and_leave=True)
    exercise(browser, address, [1, 2, 3, 5, 4, 6, 8, 7, 9], "Draw")
    browser.close()
    print("OK: clean links, mobile layout, nickname collision, lobby, chat, themes, turns, reconnect, win, draw and rematch")
