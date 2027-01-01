"""Closing pages that nobody shows."""

import unittest

import support  # noqa: F401 -- finds the package

from hermes import opened as module
from hermes.opened import OpenPages


class Claims(unittest.TestCase):
    def setUp(self) -> None:
        self.time = 0.0
        self.closed: list[str] = []
        self.pages = OpenPages(self.closed.append, now=lambda: self.time)

    def after(self, seconds: float) -> list[str]:
        self.time += seconds
        self.pages.sweep()
        return self.closed

    def test_a_page_nobody_claims_is_closed_after_three_minutes(self) -> None:
        self.pages.opened("p")
        self.assertEqual(self.after(179), [])
        self.assertEqual(self.after(1), ["p"])
        self.assertFalse(self.pages.claim("p", "h"))

    def test_a_claim_each_minute_keeps_it(self) -> None:
        self.pages.opened("p", "h")
        for _ in range(10):
            self.assertEqual(self.after(60), [])
            self.assertTrue(self.pages.claim("p", "h"))
        self.assertEqual(self.after(179), [])
        self.assertEqual(self.after(1), ["p"])

    def test_the_last_one_to_let_go_closes_it_at_once(self) -> None:
        self.pages.opened("p", "card")
        self.pages.opened("p", "panel")
        self.pages.release("p", "panel")
        self.assertEqual(self.closed, [])
        self.pages.release("p", "nobody")
        self.assertEqual(self.closed, [])
        self.pages.release("p", "card")
        self.assertEqual(self.closed, ["p"])
        self.pages.release("p", "card")
        self.assertEqual(self.closed, ["p"])

    def test_a_browser_tab_keeps_it_for_longer(self) -> None:
        self.pages.opened("p", "panel")
        self.pages.claim("p", module.BROWSER)
        self.pages.release("p", "panel")
        self.assertEqual(self.after(60 * 60), [])
        self.assertEqual(self.after(module.BROWSER_SECONDS), ["p"])

    def test_opening_again_keeps_the_other_holders(self) -> None:
        self.pages.opened("p", "card")
        self.pages.opened("p")
        self.pages.opened("p", "panel")
        self.pages.release("p", "panel")
        self.assertEqual(self.closed, [])

    def test_a_new_viewer_has_no_pages(self) -> None:
        self.pages.opened("p", "h")
        self.pages.forget()
        self.assertFalse(self.pages.claim("p", "h"))
        self.assertEqual(self.after(1000), [])


if __name__ == "__main__":
    unittest.main()
