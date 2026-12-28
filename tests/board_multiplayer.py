"""Browser multiplayer checks against IRC, optionally serving assets from the checkout."""

import json
import mimetypes
import os
import re
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1] / "docs"
URL = os.getenv("IRCGAMES_TEST_URL", "https://bettisfr.github.io/ircgames/")
ORIGIN = urlsplit(URL).netloc
BASE = urlsplit(URL).path.rstrip("/") + "/"


def checkout_assets(route):
    url = urlsplit(route.request.url)
    relative = unquote(url.path.removeprefix(BASE)) or "index.html"
    path = (ROOT / relative).resolve()
    if not path.is_relative_to(ROOT) or not path.is_file():
        route.fulfill(status=404)
        return
    content_type = mimetypes.guess_type(path)[0] or "application/octet-stream"
    route.fulfill(path=path, content_type=content_type)


def make_table(browser, title):
    contexts = [browser.new_context(),
                browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)]
    names = [f"qa-{uuid4().hex[:8]}" for _ in contexts]
    pages = []
    errors = []
    frames = []
    for context, name in zip(contexts, names):
        if os.getenv("IRCGAMES_TEST_CHECKOUT"):
            context.route(f"https://{ORIGIN}{BASE}**", checkout_assets)
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("websocket", lambda socket: socket.on("framereceived", lambda frame: frames.append(frame)))
        page.goto(URL)
        page.get_by_label("Your name at the table").fill(name)
        page.get_by_role("button", name="Save").click()
        page.get_by_role("link", name=re.compile(f"^{title}\\b")).click()
        expect(page.get_by_text("Connected", exact=True)).to_be_visible(timeout=20000)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        pages.append(page)
    host, guest = pages
    host.get_by_role("button", name="Invite friends").click()
    room = json.loads(host.evaluate("sessionStorage.room"))["channel"].removeprefix("#ircgames-")
    guest.goto(guest.url.replace("#", f"?table={room}#"))
    host.get_by_role("button", name="Start").click()
    # Who starts is drawn: the first player comes first, on either screen.
    expect(host.locator(".game-status.your-turn, .game-status.waiting-turn")).to_have_count(1, timeout=20000)
    if host.locator(".game-status.waiting-turn").count():
        host, guest = guest, host
    return host, guest, contexts, errors, frames


def chess_moves(host, guest, frames):
    for index, (source, target, color) in enumerate([
        ("g1", "f3", "white"), ("g8", "f6", "black"),
        ("b1", "c3", "white"), ("b8", "c6", "black"),
        ("f3", "g1", "white"), ("f6", "g8", "black"),
        ("c3", "b1", "white"), ("c6", "b8", "black"),
    ]):
        current = [host, guest][index % 2]
        current.locator(f'[data-square="{source}"]').click(timeout=20000)
        expect(current.locator(f'[data-square="{target}"]')).to_have_attribute("aria-description", "Legal destination")
        current.locator(f'[data-square="{target}"]').click()
        label = f"{target}, {color} knight"
        for page in [host, guest]:
            expect(page.get_by_role("button", name=label, exact=True)).to_have_attribute("aria-current", "true", timeout=20000)
        if index == 4:
            before = len(frames)
            guest.reload()
            expect(guest.get_by_role("button", name=label, exact=True)).to_be_visible(timeout=20000)
            assert any("ig1 part " in str(frame) for frame in frames[before:])
    assert any("ig1 step " in str(frame) for frame in frames)


def checkers_moves(host, guest, _frames):
    host.get_by_role("button", name=re.compile(r"^Square 21,")).click(timeout=20000)
    expect(host.get_by_role("button", name="Square 17", exact=True)).to_have_attribute("aria-description", "Legal destination")
    host.get_by_role("button", name="Square 17", exact=True).click()
    expect(guest.get_by_role("button", name="Square 17, White man", exact=True)).to_have_attribute("aria-current", "true", timeout=20000)
    guest.get_by_role("button", name=re.compile(r"^Square 9,")).click()
    guest.get_by_role("button", name="Square 13", exact=True).click()
    expect(guest.get_by_role("button", name="Square 13, Black man", exact=True)).to_be_visible(timeout=20000)
    host.reload()
    expect(host.get_by_role("button", name="Square 13, Black man", exact=True)).to_be_visible(timeout=20000)


def othello_moves(host, guest, _frames):
    host.get_by_role("button", name="Square C4", exact=True).click(timeout=20000)
    for page in [host, guest]:
        captured = page.get_by_role("button", name="Square D4, Black", exact=True).locator(".othello-flip")
        expect(captured).to_be_visible(timeout=20000)
        expect(captured).to_have_css("animation-duration", "1s")
        expect(page.get_by_role("button", name="Square C4, Black", exact=True).locator(".othello-flip")).to_have_count(0)
    guest.get_by_role("button", name="Square C3", exact=True).click()
    expect(guest.get_by_role("button", name="Square C3, White", exact=True)).to_be_visible(timeout=20000)
    guest.reload()
    for page in [host, guest]:
        expect(page.get_by_role("button", name="Square C3, White", exact=True)).to_have_attribute("aria-current", "true", timeout=20000)


def go_moves(host, guest, frames):
    expect(host.locator(".go-point")).to_have_count(81, timeout=20000)
    expect(host.locator(".go-star")).to_have_count(5)
    for index, (coordinate, color) in enumerate([("E5", "Black"), ("F5", "White"), ("E6", "Black"), ("F6", "White")]):
        current = [host, guest][index % 2]
        current.get_by_role("button", name=f"Point {coordinate}", exact=True).click(timeout=20000)
        for page in [host, guest]:
            expect(page.get_by_role("button", name=f"Point {coordinate}, {color}", exact=True)).to_have_attribute("aria-current", "true", timeout=20000)
        if index == 2:
            before = len(frames)
            guest.reload()
            expect(guest.get_by_role("button", name=f"Point {coordinate}, {color}", exact=True)).to_be_visible(timeout=20000)
            assert any("ig1 part " in str(frame) for frame in frames[before:])
    host.get_by_role("button", name="Pass", exact=True).click()
    guest.get_by_role("button", name="Pass", exact=True).click(timeout=20000)
    for page in [host, guest]:
        expect(page.get_by_text(re.compile("^You (win|lose) · "))).to_be_visible(timeout=20000)


def connect_four_moves(host, guest, _frames):
    def column(page, index):
        return page.get_by_role("button", name=f"Drop in column {index}", exact=True)

    expect(column(host, 1)).to_be_enabled()
    expect(column(guest, 1)).to_be_disabled()
    for turn, index in enumerate((1, 2, 1, 2, 1, 2, 1)):
        column([host, guest][turn % 2], index).click(timeout=20000)

    for page, result in ((host, "game-won"), (guest, "game-lost")):
        expect(page.locator(f".game-status.{result}")).to_be_visible(timeout=20000)
        expect(page.locator(".connect-four-winning")).to_have_count(4)
    host.get_by_role("button", name="Play again").click()
    guest.get_by_role("button", name="Play again").click()
    expect(guest.locator(".game-status")).to_contain_text("You start")
    expect(column(guest, 4)).to_be_enabled()
    expect(column(host, 4)).to_be_disabled()
    column(guest, 4).click()
    expect(host.locator(".connect-four-last-move")).to_have_count(1)
    expect(column(host, 3)).to_be_enabled(timeout=20000)


CASES = {"Chess": chess_moves, "Italian checkers": checkers_moves, "Othello": othello_moves,
         "Go": go_moves, "Connect Four": connect_four_moves}

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("IRCGAMES_CHROMIUM"))
    for title in sys.argv[1:] or CASES:
        host, guest, contexts, errors, frames = make_table(browser, title)
        try:
            CASES[title](host, guest, frames)
            assert not errors, errors
            print(f"OK: {title} on desktop and phone via IRC", flush=True)
        finally:
            for context in contexts:
                context.close()
    browser.close()
