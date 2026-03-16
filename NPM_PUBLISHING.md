# npm Publishing

## Current State

This repository is prepared for npm packaging as a public CLI project.

- official registry is pinned through `.npmrc`
- package entry is `xianyu`
- publishable files are whitelisted through `package.json -> files`
- dry-run scripts exist for both `pack` and `publish`

## Verify Before Publish

```powershell
npm.cmd test
npm.cmd run npm:name:check
npm.cmd run pack:dry-run
npm.cmd run publish:dry-run
```

What to expect:

- `npm:name:check`
  If the package does not exist yet, npm will return `404`, which is acceptable for a first publish.
- `pack:dry-run`
  Confirms the tarball contents.
- `publish:dry-run`
  Confirms that npm accepts the package metadata and publish configuration.

## Suggested Publish Flow

1. Authenticate against the official npm registry:

```powershell
npm.cmd login --registry=https://registry.npmjs.org/
```

2. Publish the package:

```powershell
npm.cmd publish --registry=https://registry.npmjs.org/
```

## Suggested Install Flow

After publish, users can install it with:

```powershell
npm install -g xianyu-buyer-cli
xianyu want "我想买一台手机"
```

Or run it directly:

```powershell
npx xianyu-buyer-cli want "我想买一台手机"
```

## Notes

- If the name `xianyu-buyer-cli` becomes unavailable before publish, rename the package in [package.json](D:\cursor\one\package.json) first.
- Keep `publishConfig.access = public` for public npm distribution.
