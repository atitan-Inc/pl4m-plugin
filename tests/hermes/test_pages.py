"""What the plugin can tell about a page by itself, and the `data:` address."""

import base64
import hashlib
import os
import unittest

from support import TempCase

from hermes import inline, pages


class Facts(TempCase):
    def title(self, text: str, name: str = "spring-sale.html") -> str:
        return pages.title_of(text.encode(), self.folder / name)

    def test_the_title_is_one_short_line_of_plain_text(self) -> None:
        self.assertEqual(self.title("<title>\n Spring \t sale &amp; more\n</title>"), "Spring sale & more")
        self.assertEqual(self.title("<title>a\N{RIGHT-TO-LEFT OVERRIDE}b\N{ZERO WIDTH SPACE}c\0</title>"), "abc")
        self.assertEqual(len(self.title(f"<title>{'x' * 500}</title>")), pages.MAX_TITLE)
        # Text, whatever it looks like.
        self.assertEqual(self.title("<title><b>x</b></title>"), "<b>x</b>")

    def test_without_a_title_the_name_is_used(self) -> None:
        self.assertEqual(self.title("<h1>x</h1>"), "spring-sale")
        self.assertEqual(self.title("", "my-site/index.html"), "my-site")
        self.assertEqual(self.title("<svg><title>icon</title></svg><title>Page</title>"), "icon")

    def test_a_page_that_needs_other_files(self) -> None:
        for text in (
            '<img src="a.png">',
            "<script src=./a.js></script>",
            '<link rel="stylesheet" href="/style.css">',
            '<img srcset="https://x.example/a.png 1x, b.png 2x">',
            "<style>@import 'x.css'</style>",
            "<style>body{background:url(a.png)}</style>",
            '<p style="background:url(a.png)">',
            "<script type=module>import x from './x.js'</script>",
            "<script>fetch('/data.json')</script>",
            "<script>fetch('data.json').then(draw)</script>",
            '<script>await fetch( "data/2026.csv", {})</script>',
        ):
            self.assertTrue(pages.needs_other_files(text.encode()), text)

    def test_a_page_that_stands_alone(self) -> None:
        for text in (
            '<img src="data:image/png;base64,xx">',
            '<img src="https://x.example/a.png"><script src="//cdn.example/x.js"></script>',
            '<a href="other.html">a link is not needed to show the page</a>',
            '<link rel="canonical" href="/x">',
            "<style>a{fill:url(#gradient)}</style>",
            "<script>const a = 'x/y'</script>",
            "<script type=module>import React from 'react'; import 'three'; await import('chart.js')</script>",
            "<script>fetch('https://x.example/a.json'); fetch('//x.example/a'); fetch('data:,x'); fetch('blob:x'); fetch(url)</script>",
            "",
        ):
            self.assertFalse(pages.needs_other_files(text.encode()), text)

    def test_saves_data(self) -> None:
        for text in ("localStorage.x=1", "document.cookie='a'", "indexedDB.open('x')", "claude.use('db')"):
            self.assertTrue(pages.saves_data(text.encode()), text)
            self.assertTrue(pages.saves_data(text.encode("utf-16")), text)
        self.assertFalse(pages.saves_data(b"<p>a cookie recipe</p>"))

    def test_reading(self) -> None:
        file = self.page("a.html", "x" * 100)
        os.utime(file, ns=(5, 5_000_000_000))
        self.assertEqual(pages.read_page(file, 100), pages.OnePage(b"x" * 100, 5_000_000_000))
        with self.assertRaises(pages.TooBig):
            pages.read_page(file, 99)
        (self.folder / "linked").symlink_to(self.folder)
        with self.assertRaises(OSError):
            pages.read_page(self.folder / "linked/a.html")
        link = self.folder / "link.html"
        link.symlink_to(file)
        with self.assertRaises(OSError):
            pages.read_page(link)
        with self.assertRaises(OSError):
            pages.read_page(self.folder)
        if hasattr(os, "mkfifo"):
            os.mkfifo(self.folder / "pipe.html")
            with self.assertRaises(OSError):
                pages.read_page(self.folder / "pipe.html")


class Address(unittest.TestCase):
    def test_the_vector_both_programs_share(self) -> None:
        page = bytes.fromhex("efbbbf612622ff2426") + b"%PL4M_PAGE%"
        self.assertEqual(
            inline.data_address('<p title="%PL4M_PAGE%"></p>', page),
            "data:text/html;charset=utf-8;base64,PHAgdGl0bGU9ImEmYW1wOyZxdW90O++/vSQmYW1wOyVQTDRNX1BBR0UlIj48L3A+",
        )

    def test_the_limit_is_on_the_whole_address(self) -> None:
        shell = "%PL4M_PAGE%"
        room = (inline.MAX_ADDRESS_BYTES - len(inline.PREFIX)) // 4 * 3
        address = inline.data_address(shell, b"x" * room)
        self.assertLessEqual(len(address), inline.MAX_ADDRESS_BYTES)
        self.assertIsNone(inline.data_address(shell, b"x" * (room + 3)))
        # It counts after escaping: six bytes for each of these.
        self.assertIsNone(inline.data_address(shell, b'"' * (room // 5)))

    def test_the_committed_outer_page(self) -> None:
        """Changed by hand, it would be another policy than production's. `tools/check-page-shell.mjs` takes a new one."""
        data = inline.SHELL_FILE.read_bytes()
        self.assertEqual(hashlib.sha256(data).hexdigest(), "c5cfbc94e9a55c23aaba2144da88202dd93333b45cdd00e36efa0d71c0705550")
        self.assertEqual(data.count(inline.PLACEHOLDER.encode()), 1)
        self.assertIn(b"frame-src 'none'", data)

    def test_a_page_ends_up_inside_the_frame(self) -> None:
        address = inline.data_address(inline.own_shell(), b'<p class="x">&amp;</p>"></iframe><script>')
        outer = base64.b64decode(address.removeprefix(inline.PREFIX)).decode()
        self.assertIn('srcdoc="<p class=&quot;x&quot;>&amp;amp;</p>&quot;></iframe><script>"></iframe>', outer)


class WhichIsOlder(TempCase):
    def test_which_side_is_older(self) -> None:
        cli = self.folder / "pl4m.mjs"
        self.assertIsNone(inline.compare_shells(cli, "9.0.0"))
        shell = self.folder / "page-shell.html"
        shell.write_bytes(inline.SHELL_FILE.read_bytes())
        self.assertIsNone(inline.compare_shells(cli, "9.0.0"))
        shell.write_text("another")
        self.assertEqual(inline.compare_shells(cli, "9.0.0"), "plugin")
        self.assertEqual(inline.compare_shells(cli, "0.0.9"), "cli")
        # The releases on both sides of the one that our copy is from.
        self.assertEqual(inline.compare_shells(cli, "0.4.1"), "cli")
        self.assertEqual(inline.compare_shells(cli, "0.4.2"), "plugin")
        self.assertEqual(inline.compare_shells(cli, "nonsense"), "cli")


if __name__ == "__main__":
    unittest.main()
