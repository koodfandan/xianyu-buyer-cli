# Contributing

## Local Setup

```powershell
npm.cmd run start -- init
npm.cmd test
```

## Development Notes

- Keep `safe` profile as the default path.
- Treat `real` live mode as experimental.
- Add or update tests for CLI behavior changes.
- Do not introduce login-required automation as the default flow.

## Pull Request Checklist

- Update docs when user-facing commands change.
- Run `npm.cmd test`.
- Keep examples Windows-friendly.
- Preserve local-first and low-risk defaults.
