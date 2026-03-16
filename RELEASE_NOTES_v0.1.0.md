# xianyu-buyer-cli v0.1.0

## Highlights

- Buyer-first CLI flow with `want`, `find`, `cheap`, `latest`, `assess`, and `compare`.
- Local subscriptions with `watch`, `poll`, and `notify` for low-risk tracking.
- Reusable buyer presets such as `self-use`, `deal-hunt`, `just-listed`, and `gift-ready`.
- Safety profiles for offline-first and low-risk usage.

## Recommended Usage

- Use `safe` profile by default.
- Prefer `sample` and `manual` data sources for stable workflows.
- Treat `real` source as experimental and low-frequency only.

## Core Commands

```powershell
npm.cmd run start -- want "我想买一台 iPhone 15"
npm.cmd run start -- want continue "预算 4500 128G 国行 电池 90+"
npm.cmd run start -- want subscribe "iPhone 15 预算 4500 128G 国行 电池 90+"
npm.cmd run start -- watch poll --id 1
npm.cmd run start -- notify summary --unread
```

## Notes

- Windows-first workflow.
- Node.js 24+ required.
- MIT licensed.
