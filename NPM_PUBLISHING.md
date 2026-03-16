# npm Publishing

## Current State

This repository is prepared for npm packaging as a CLI project.

- package entry: `xianyu`
- runtime files are whitelisted through `package.json -> files`
- dry-run packaging can be checked without touching a global cache

## Verify The Package

```powershell
npm.cmd test
npm.cmd run pack:dry-run
```

## Suggested Publish Flow

Before publishing, verify that the package name is still available on npm.

If the current name is already taken, rename the package in [package.json](D:\cursor\one\package.json) first.

Then publish:

```powershell
npm.cmd login
npm.cmd publish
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
