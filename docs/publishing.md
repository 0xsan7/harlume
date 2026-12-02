# Publish v0.1.0-alpha

Work from the standalone `harlume` repository directory. The parent workspace contains unrelated archives. Apache-2.0 is in [LICENSE](../LICENSE).

Verify the release and confirm that private vulnerability reporting returns `true` before pushing the local history.

```sh
repo='0xsan7/harlume'
gh auth status
gh auth setup-git
node test/verify-build.mjs
gh api "repos/$repo/private-vulnerability-reporting" --jq '.enabled'
git remote add origin "https://github.com/$repo.git"  # Skip if origin is already configured.
git push -u origin main
```

Wait for the **CI** workflow on the initial commit to pass. Verify the file again, then publish the pre-release with the HTML, checksum and license text. [GitHub release CLI](https://cli.github.com/manual/gh_release_create)

```sh
node test/verify-build.mjs
git tag -a v0.1.0-alpha -m "Harlume v0.1.0-alpha"
git push origin refs/tags/v0.1.0-alpha
gh release create v0.1.0-alpha Harlume.html Harlume.html.sha256 LICENSE \
  --repo "$repo" --verify-tag --prerelease --title "Harlume v0.1.0-alpha" \
  --notes-file RELEASE-NOTES.md
```

## Static deployment and rollback

Use GitHub Pages for the existing public repository. The manual workflow publishes the verified file as both `index.html` and `Harlume.html`, with the checksum and license. This avoids a second hosting account or a separate browser build. The HTML enforces its CSP in hosted and offline use. This workflow uses the response headers managed by Pages. [GitHub Pages source settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

### Publish to the GitHub Pages URL

After authorization, push the reviewed commits to `main` and wait for CI. Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. Dispatch the workflow from `main` and verify the URL returned by the job before changing DNS.

```sh
gh workflow run pages.yml --repo "$repo" --ref main
```

### Attach the custom subdomain

The `0xsan7.in` zone uses Cloudflare. Public DNS returned `NXDOMAIN` for `harlume.0xsan7.in` at the deployment assessment. Recheck for an existing record before applying the change. After owner approval, enter `harlume.0xsan7.in` under the repository's **Settings → Pages → Custom domain**, then add this single record in the Cloudflare zone. [GitHub Pages subdomain setup](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)

| Type | Name in `0xsan7.in` | Target | Proxy | TTL |
|---|---|---|---|---|
| CNAME | `harlume` | `0xsan7.github.io` | DNS only | Auto |

Only the `harlume` subdomain routes to Pages. If GitHub requests domain ownership verification, use its exact challenge TXT record and ask for approval for that additional record. Enable **Enforce HTTPS** when Pages has issued the certificate. [Domain verification](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages) · [Pages HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https)

### Verify or roll back

Verify the custom-domain certificate, HTTP redirect, and `text/html` content type. Run `test/hosted.mjs` from the deployed revision with the same Chrome environment documented in the README. It checks the initial HTML bytes, confirms that analysis makes no requests, and compares the downloaded offline HTML byte for byte.

```sh
curl -fsSI https://harlume.0xsan7.in/
curl -sSI http://harlume.0xsan7.in/
HARLUME_TEST_URL=https://harlume.0xsan7.in/ node test/hosted.mjs
```

For a code rollback, dispatch the workflow from `main` with a previously verified full SHA reachable from `main`. The workflow checks and stages that revision's recorded artifact and updates the same site. The alpha tag provides a known baseline. If the domain mapping itself needs rollback, remove only the `harlume` CNAME and remove the corresponding custom-domain setting in Pages.

```sh
gh workflow run pages.yml --repo "$repo" --ref main -f revision="$(git rev-list -1 v0.1.0-alpha)"
```
