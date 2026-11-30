---
name: onboarding-docs
description: Use when writing or changing the owner's setup guide (docs/SETUP.md), in-app setup help, error messages about setup, or update instructions for the shop script.
---

# Onboarding docs

The owner is a designer, not an engineer. Setup steps must be exact enough to follow without help.

## Read first
`docs/spec/13-owner-setup-checklist-risks-and.md` and the current `docs/SETUP.md`.

## Rules
1. One action per numbered step. Name the exact button or menu, in bold, in the order it appears on screen (for example **Deploy > New deployment**).
2. Say where to paste what, and into which file or box. Never assume the reader knows Apps Script, GitHub or Terminal.
3. Use full, real addresses with the right capitals (`https://natebaldw.in/Bakedesk/`). Never invent IDs or URLs; use placeholders the owner fills in.
4. Explain scary screens before they appear (for example "Google hasn't verified this app": why it is safe, and the exact links to click).
5. Each step that can fail gets a short "Having trouble?" note with the common errors: a `/dev` URL instead of `/exec`, access not set to Anyone, a different Google account, a missing variable.
6. In-app copy follows the same rules: plain words, no phase names, no file paths shown to customers. Point to the setup guide's step by its heading, not by file path.
7. Keep the guide, the in-app messages and `docs/GLOSSARY.md` using the same words.
8. When the shop script changes, add a `CHANGELOG.md` line and the update steps (paste, then **Deploy > Manage deployments > Edit > New version**; the link stays the same).

## Check
Read the steps start to finish as if you had never seen the project. If any step makes you guess, rewrite it. Answer the owner's setup questions once, consistently, and fix the guide so the question doesn't come up again.
