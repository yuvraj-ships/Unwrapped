# Security & privacy

Unwrapped processes private messages and viewing history, so privacy bugs are security bugs.

**Guarantees**

- Static site, no backend, no analytics, no accounts.
- Production builds set a Content-Security-Policy with `connect-src 'self'`, so the page cannot send data to other servers.
- Nothing is written to storage. Data lives in memory until the tab closes.

**Reporting**

Please use GitHub's private vulnerability reporting (Security → Report a vulnerability) rather than a public issue.
Examples: any way data could leave the device, script injection through crafted export files, or data persisting after the tab closes.
