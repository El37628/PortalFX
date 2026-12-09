# GitHub and policy-hosting handoff

No push is needed to build or load the local ZIP. The owner asked to handle any push personally. This workspace was not a Git repository when Phase 7 preparation began; no repository, remote, commit, push, GitHub release or store item has been created by this task.

## If you choose GitHub hosting

Create or choose your own repository, review `.gitignore` and the intended visibility, and initialize/connect/push it yourself. Review staged files before committing; exclude `.env` files, credentials, Chrome profiles and signing keys. The project is MIT as you selected; dependency notices are separate. Generated build directories are ignored. The source icons, policy pages, release docs, media and their provenance are suitable for review with the source.

For a new repository, these are commands for **you** to adapt and execute:

```bash
git init -b main
git add .
git diff --cached --check
git status --short
git commit -m "Prepare local PortalFX beta candidate"
git remote add origin https://github.com/YOUR_ACCOUNT/YOUR_REPOSITORY.git
git push -u origin main
```

If a repository already exists, use its existing branch/history/remote rather than reinitializing. No account or remote URL has been inferred.

## Publish only the privacy page

1. Inspect `docs/PRIVACY_POLICY.md`, the generated `site/privacy.html` and the publisher/contact details required in the release checklist. `pnpm build` regenerates the hosted and bundled copies from that Markdown.
2. After your push, set the repository's Pages source to GitHub Actions and manually run **Publish privacy page manually**. The prepared workflow has only `workflow_dispatch`; it does not run on push. It publishes the reviewed static `site/` directory with no runtime JavaScript, form or tracking code.
3. Verify the resulting HTTPS URL and `/privacy.html` publicly. The URL depends on your account/repository/custom-domain choice; no live address is claimed here. Record it in the release checklist and store dashboard.
4. Re-run the workflow yourself after an approved policy update. GitHub Pages hosting is optional; another HTTPS host can serve the same static files.

The workflow has not been executed here. GitHub permissions/Pages configuration remain account-side setup. Hosting the policy does not release the extension or satisfy hardware/public-site sign-off.

## Store item and identity

After release gates pass, the publisher can upload the verified ZIP as a dashboard draft, obtain its public key/ID, and review upgrade identity before any publication. [Chrome's key/ID guidance](https://developer.chrome.com/docs/extensions/reference/manifest/key). Never commit a private signing key. Store submission, review outcome and public availability are external actions; GitHub push alone does not perform them.
