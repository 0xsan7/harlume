# Security policy

Use **GitHub Private Vulnerability Reporting**. In the repository, open **Security and quality → Advisories → Report a vulnerability**. Keep potential vulnerabilities and their details out of public issues and pull requests. If the private reporting button is unavailable, ask the maintainers to enable it without describing the vulnerability publicly. [GitHub reporting instructions](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately)

Include the Harlume version and HTML SHA-256, browser and OS versions, a synthetic reproduction, expected behavior, and impact. Describe exposed field categories using synthetic values. Keep production HARs, tokens, cookies, customer information and raw private URLs out of reports.

Harlume is an alpha preview. The application processes captures locally. Its export intentionally reveals endpoint relationships and HTTP statuses. Extensions, device compromise, and clipboard handling after copy are outside the app's control.
