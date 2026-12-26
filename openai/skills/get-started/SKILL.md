---
name: get-started
description: Set up Platform (pl4m) after install. Confirms the sign-in worked, says what the connection can do, and offers a first publish. Use right after the plugin is installed.
---

# Get started with Platform

Run this once after the plugin is installed.

1. Call `list_orgs`. It lists the workspaces this connection can act in. If the call fails with a sign-in error, tell the user to open the plugin in the directory and connect it, then stop.
2. Tell the user, in two or three sentences:
   - Which workspace the connection will use (name it).
   - That what they publish starts private. Only they and people they share it with can open it.
   - That a page becomes public only when it is put on a public site, and that you will show what that would change before doing it.
3. Offer one next step: publish something from this conversation, or list what they have already published with `list_artifacts`.

Do not publish, share or put anything on a site in this skill. Wait for the user to ask.
