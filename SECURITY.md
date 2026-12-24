# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Crazy Chess, please open a private security advisory or contact the repository maintainer directly rather than filing a public issue with exploit details.

## Security Practices

- **Server-Authoritative Game State**: All move validation, clock ticks, Elo calculations, and ranked matchmaking happen on the server.
- **Authentication**: Ranked endpoints and WebSocket ranked actions verify Firebase ID tokens server-side using `firebase-admin`.
- **Secrets Management**: Never commit `.env` files, API keys, or service-account JSON credentials. Local secrets are excluded via `.gitignore` and `.dockerignore`.
- **Input Sanitization**: In-game chat messages and display names are length-limited, trimmed, and rate-limited server-side.
