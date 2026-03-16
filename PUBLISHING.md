# Publishing

## What is Ready

This repository is already prepared for GitHub publishing:

- clean `README.md`
- `LICENSE`
- `CONTRIBUTING.md`
- GitHub Actions CI in `.github/workflows/ci.yml`
- local `git` repository initialized on `main`

## Recommended Publish Flow

### Option 1: GitHub CLI

```powershell
git add .
git commit -m "chore: prepare GitHub project"
gh repo create <your-repo-name> --public --source . --remote origin --push
```

### Option 2: Create the Repo on GitHub First

```powershell
git add .
git commit -m "chore: prepare GitHub project"
git remote add origin https://github.com/<your-account>/<your-repo-name>.git
git push -u origin main
```

## Finalize Metadata And Release

After `gh auth login`, run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\finalize-github-release.ps1
```

This will:

- update the repository description
- add default topics
- create or update the `v0.1.0` GitHub Release using `RELEASE_NOTES_v0.1.0.md`

## Suggested Repository Settings

- Visibility: `public`
- Default branch: `main`
- Enable Actions
- Enable Issues if you want external feedback

## Current Project Positioning

- local-first buyer CLI
- safe default profile
- `real` live mode is still experimental
- low-risk polling is the recommended workflow
