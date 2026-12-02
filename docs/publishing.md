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

## Optional Pages

After separate authorization, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. Dispatch the workflow from `main`. It places the same verified HTML at the site root and at `Harlume.html`, alongside the checksum. The hosted app loads no runtime assets from other origins. Use the downloadable file for fully offline operation. [GitHub Pages source settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

```sh
gh workflow run pages.yml --repo "$repo" --ref main
```
